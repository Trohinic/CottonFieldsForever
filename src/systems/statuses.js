// Независимые defined/dynamic экземпляры статусов; новые обрабатываются первыми, уникальные runtime ID и исходные definition_id.

import {
	matchesEntitySelector,
	resolveEntity,
	resolveEntitySelector,
} from "../core/entities/registry.js"
import * as StatusValidation from "../validation/statuses.js"
import * as EntityIds from "../core/entities/entity_ids.js"
import * as Timers from "./timers.js"
import * as Effects from "./effects/effects.js"
import * as Jobs from "./jobs.js"

// Экземпляры в процессе истечения.
const ExpiringStatuses = new WeakSet()
// Завершённые истечения не запускаются повторно при вложенных массовых операциях.
const ExpiredStatuses = new WeakSet()

/** @typedef {import("../core/session/game_state.js").GameStateData} GameStateData */
/** @typedef {import("../core/entities/registry.js").EntityContext} EntityContext */

/**
 * Возвращает исходные объекты и данные чтения, сопоставляя только точные runtime ID.
 * @param {GameStateData} state Основное состояние.
 * @param {EntityContext} [context] Снимок расчёта.
 * @returns {{status: Object, snapshot: Object}[]} Источники, новые первыми.
 */
function getTurnStatusSources(state, context)
{
	if (!context?.read_state)
	{
		return state.active_statuses.map(
			// Создаёт снимок при отсутствии общего снимка.
			(status) => ({
				status,
				snapshot: structuredClone(status),
			}),
		)
	}
	return context.read_state.active_statuses
		.map(
			// Сопоставляет исходную запись с текущей.
			(snapshot) => ({
				snapshot,
				status: state.active_statuses.find(
					// Ищет статус с тем же ID.
					(status) => status.id === snapshot.id,
				),
			}),
		)
		.filter(
			// Отбрасывает отсутствующие экземпляры.
			(source) => source.status,
		)
}

/**
 * Уменьшает положительные сроки исходных живых экземпляров без эффектов истечения.
 * @param {GameStateData} state Основное состояние.
 * @param {EntityContext} [context] Общий снимок месяца.
 * @returns {void}
 */
export function tickStatusDurations(state, context)
{
	for (const { status } of getTurnStatusSources(state, context))
	{
		StatusValidation.validateStatusDuration(status.turns_left)
		if (state.active_statuses.includes(status) && status.turns_left > 0)
		{
			status.turns_left -= 1
		}
	}
	Jobs.reconcileAssignments(state, context)
}

/**
 * Выполняет месячные списки из снимка; удаление конкретного источника останавливает его список.
 * @param {GameStateData} state Основное состояние.
 * @param {EntityContext} [context] Снимок для чтения формул.
 * @returns {void}
 */
export function applyTurnEffects(state, context)
{
	for (const { status, snapshot } of getTurnStatusSources(state, context))
	{
		if (snapshot.turns_left === 0 || !state.active_statuses.includes(status))
		{
			continue
		}
		Effects.validateAndApplyEffects(
			state,
			resolveEntity("active_status", snapshot).on_turn_effects ?? [],
			{
				...context,
				source: snapshot,
				status,
				stop_on_job_removal: false,
				stop_on_status_removal: true,
			},
		)
	}
}

/**
 * Выполняет одно истечение; удаляет только этот объект, сохраняя новые экземпляры того же ID.
 * @param {GameStateData} state Основное состояние.
 * @param {Object} status Истекающий экземпляр из заранее выбранного набора.
 * @param {EntityContext} [context] Контекст чтения.
 * @returns {void}
 */
function expireStatus(state, status, context)
{
	if (ExpiringStatuses.has(status) || ExpiredStatuses.has(status))
	{
		return
	}
	ExpiringStatuses.add(status)
	try
	{
		Effects.validateAndApplyEffects(
			state,
			resolveEntity("active_status", status).on_expire_effects ?? [],
			{
				...context,
				source: status,
				status,
				stop_on_job_removal: false,
				stop_on_status_removal: false,
			},
		)
		state.active_statuses = state.active_statuses.filter(
			// Исключает истёкший экземпляр.
			(entry) => entry !== status,
		)
		ExpiredStatuses.add(status)
		Jobs.reconcileAssignments(state, context)
	}
	finally
	{
		ExpiringStatuses.delete(status)
	}
}

/**
 * После содержания обрабатывает фиксированный набор нулевых экземпляров, новые первыми.
 * @param {GameStateData} state Основное состояние.
 * @param {EntityContext} [context] Общий снимок месяца.
 * @returns {void}
 */
export function expireStatuses(state, context)
{
	const statuses = state.active_statuses.filter(
		// Отбирает экземпляры с нулевым сроком.
		(status) => status.turns_left === 0,
	)
	for (const status of statuses)
	{
		expireStatus(state, status, context)
	}
}

/**
 * Создаёт независимый экземпляр в начале списка; повторное добавление определения не заменяет старые записи.
 * @param {GameStateData} state Основное состояние.
 * @param {Object} status Ссылка {definition_id} или полное определение.
 * @param {number} [turns] Переопределённый ненулевой срок.
 * @param {EntityContext} [context] Контекст операции.
 * @returns {void}
 */
export function addStatus(state, status, turns, context)
{
	const definition = StatusValidation.validateStatusAddition(status, turns)
	const instance = Object.hasOwn(status, "tags")
		? {
				...structuredClone(definition),
				is_visible: definition.is_visible ?? true,
				modifiers: structuredClone(definition.modifiers ?? []),
				on_turn_effects: structuredClone(definition.on_turn_effects ?? []),
				on_expire_effects: structuredClone(definition.on_expire_effects ?? []),
			}
		: {}
	Object.assign(instance, EntityIds.createEntityIdentity(state, definition.id))
	instance.turns_left = turns ?? definition.turns_left ?? -1
	state.active_statuses.unshift(instance)
	Jobs.reconcileAssignments(state, context)
}

/**
 * Фиксирует все совпадения по ID или пересечению тегов до начала массовой операции.
 * @param {GameStateData} state Основное состояние.
 * @param {Object} selector Ровно одно из id/definition_id/tag.
 * @returns {Object[]} Выбранные экземпляры, новые первыми.
 */
function selectStatuses(state, selector, context)
{
	selector = resolveEntitySelector("active_status", selector, context)
	return state.active_statuses.filter(
		// Проверяет совпадение экземпляра статуса.
		(status) => matchesEntitySelector("active_status", status, selector),
	)
}

/**
 * Удаляет все совпавшие экземпляры без эффектов истечения.
 * @param {GameStateData} state Основное состояние.
 * @param {Object} selector Ровно одно из id/definition_id/tag.
 * @param {EntityContext} [context] Контекст операции.
 * @returns {void}
 */
export function removeMatchingStatuses(state, selector, context)
{
	const statuses = new Set(selectStatuses(state, selector, context))
	state.active_statuses = state.active_statuses.filter(
		// Оставляет экземпляры вне выборки.
		(status) => !statuses.has(status),
	)
	Jobs.reconcileAssignments(state, context)
}

/**
 * Устанавливает срок всем выбранным экземплярам, включая бессрочные; ноль немедленно истекает.
 * @param {GameStateData} state Основное состояние.
 * @param {Object} selector Ровно одно из id/definition_id/tag.
 * @param {number} turns_left Новый срок.
 * @param {EntityContext} [context] Контекст операции.
 * @returns {void}
 */
export function setStatusDuration(state, selector, turns_left, context)
{
	StatusValidation.validateStatusDuration(turns_left)
	const statuses = selectStatuses(state, selector, context)
	for (const status of statuses)
	{
		if (ExpiringStatuses.has(status) || ExpiredStatuses.has(status))
		{
			continue
		}
		status.turns_left = turns_left
		if (turns_left === 0)
		{
			expireStatus(state, status, context)
		}
	}
	Jobs.reconcileAssignments(state, context)
}

/**
 * Меняет текущие сроки всех выбранных экземпляров; бессрочные пропускает, нулевые сразу истекают.
 * @param {GameStateData} state Основное состояние.
 * @param {Object} selector Ровно одно из id/definition_id/tag.
 * @param {string} mode add либо multiply.
 * @param {number} amount Величина изменения.
 * @param {EntityContext} [context] Контекст операции.
 * @returns {void}
 */
export function changeStatusDuration(state, selector, mode, amount, context)
{
	Timers.calculateRemainingTurns(0, mode, amount)
	for (const status of selectStatuses(state, selector, context))
	{
		if (status.turns_left === -1 || ExpiringStatuses.has(status) || ExpiredStatuses.has(status))
		{
			continue
		}
		status.turns_left = Timers.calculateRemainingTurns(status.turns_left, mode, amount)
		if (status.turns_left === 0)
		{
			expireStatus(state, status, context)
		}
	}
	Jobs.reconcileAssignments(state, context)
}

/**
 * Меняет только видимость всех совпадений; defined-определения не изменяются.
 * @param {GameStateData} state Основное состояние.
 * @param {Object} selector Ровно одно из id/definition_id/tag.
 * @param {boolean} visibility Новая видимость.
 * @param {EntityContext} [context] Источник для self.
 * @returns {void}
 */
export function changeStatusVisibility(state, selector, visibility, context)
{
	if (typeof visibility !== "boolean")
	{
		throw new Error("visibility: ожидалось boolean")
	}
	for (const status of selectStatuses(state, selector, context))
	{
		status.is_visible = visibility
	}
}
