/** Независимые defined/dynamic экземпляры статусов; новые обрабатываются первыми, ID могут повторяться. */

import { matchesEntitySelector, resolveEntity } from "../core/registry.js"
import { validateEntitySelector } from "../validation/selectors.js"
import { validateStatusAddition, validateStatusDuration } from "../validation/statuses.js"
import { changeTimer } from "./timers.js"
import { applyEffects } from "./effects.js"
import { reconcileAssignments } from "./jobs.js"

/** Экземпляры в процессе истечения. */
const ExpiringStatuses = new WeakSet()
/** Завершённые истечения не запускаются повторно при вложенных массовых операциях. */
const ExpiredStatuses = new WeakSet()
/** Связь объектов снимка с живыми экземплярами; служебные ссылки не входят в GameState и JSON. */
const StatusTurns = new WeakMap()

/** @typedef {import("../core/game_state.js").GameStateData} GameStateData */
/** @typedef {import("../core/registry.js").EntityContext} EntityContext */

/**
 * Запоминает исходные экземпляры сразу после создания независимого frame.
 * @param {GameStateData} state Основное состояние.
 * @param {GameStateData} frame Снимок месяца.
 * @returns {void}
 */
export function prepareStatusTurn(state, frame) {
	StatusTurns.set(frame, {
		state,
		sources: state.active_statuses.map((status, index) => ({ status, snapshot: frame.active_statuses[index] })),
	})
}

/**
 * Возвращает исходные объекты и данные чтения, не сопоставляя повторяющиеся ID.
 * @param {GameStateData} state Основное состояние.
 * @param {EntityContext} [context] Снимок расчёта.
 * @returns {{status: Object, snapshot: Object}[]} Источники, новые первыми.
 */
function getTurnSources(state, context) {
	if (!context?.read_state) return state.active_statuses.map((status) => ({ status, snapshot: structuredClone(status) }))
	const turn = StatusTurns.get(context.read_state)
	if (!turn || turn.state !== state) throw new Error("Передайте снимок prepareTurn для этого состояния")
	return turn.sources
}

/**
 * Уменьшает положительные сроки исходных живых экземпляров без эффектов истечения.
 * @param {GameStateData} state Основное состояние.
 * @param {EntityContext} [context] Общий снимок месяца.
 * @returns {void}
 */
export function tickStatusDurations(state, context) {
	for (const { status } of getTurnSources(state, context)) {
		validateStatusDuration(status.turns_left)
		if (state.active_statuses.includes(status) && status.turns_left > 0) status.turns_left -= 1
	}
	reconcileAssignments(state, context)
}

/**
 * Выполняет месячные списки из снимка; удаление конкретного источника останавливает его список.
 * @param {GameStateData} state Основное состояние.
 * @param {EntityContext} [context] Снимок для чтения формул.
 * @returns {void}
 */
export function processStatuses(state, context) {
	for (const { status, snapshot } of getTurnSources(state, context)) {
		if (snapshot.turns_left === 0 || !state.active_statuses.includes(status)) continue
		applyEffects(state, resolveEntity("active_status", snapshot).on_turn_effects ?? [], {
			...context, source: snapshot, status, stop_on_job_removal: false, stop_on_status_removal: true,
		})
	}
}

/**
 * Выполняет одно истечение; удаляет только этот объект, сохраняя новые экземпляры того же ID.
 * @param {GameStateData} state Основное состояние.
 * @param {Object} status Истекающий экземпляр из заранее выбранного набора.
 * @param {EntityContext} [context] Контекст чтения.
 * @returns {void}
 */
function expireStatus(state, status, context) {
	if (ExpiringStatuses.has(status) || ExpiredStatuses.has(status)) return
	ExpiringStatuses.add(status)
	try {
		applyEffects(state, resolveEntity("active_status", status).on_expire_effects ?? [], {
			...context, source: status, status, stop_on_job_removal: false, stop_on_status_removal: false,
		})
		state.active_statuses = state.active_statuses.filter((entry) => entry !== status)
		ExpiredStatuses.add(status)
		reconcileAssignments(state, context)
	} finally {
		ExpiringStatuses.delete(status)
	}
}

/**
 * После содержания обрабатывает фиксированный набор нулевых экземпляров, новые первыми.
 * @param {GameStateData} state Основное состояние.
 * @param {EntityContext} [context] Общий снимок месяца.
 * @returns {void}
 */
export function expireStatuses(state, context) {
	const statuses = state.active_statuses.filter((status) => status.turns_left === 0)
	for (const status of statuses) expireStatus(state, status, context)
}

/**
 * Создаёт независимый экземпляр в начале списка; одинаковый ID не заменяет старые записи.
 * @param {GameStateData} state Основное состояние.
 * @param {Object} status Ссылка {id} или полное определение.
 * @param {number} [turns] Переопределённый ненулевой срок.
 * @param {EntityContext} [context] Контекст операции.
 * @returns {void}
 */
export function addStatus(state, status, turns, context) {
	const definition = validateStatusAddition(status, turns)
	const instance = Object.hasOwn(status, "tags") ? {
		...structuredClone(definition),
		is_visible: definition.is_visible ?? true,
		modifiers: structuredClone(definition.modifiers ?? []),
		on_turn_effects: structuredClone(definition.on_turn_effects ?? []),
		on_expire_effects: structuredClone(definition.on_expire_effects ?? []),
	} : { id: definition.id }
	instance.turns_left = turns ?? definition.turns_left ?? -1
	state.active_statuses.unshift(instance)
	reconcileAssignments(state, context)
}

/**
 * Фиксирует все совпадения по ID или пересечению тегов до начала массовой операции.
 * @param {GameStateData} state Основное состояние.
 * @param {Object} selector Ровно одно из id/tag.
 * @returns {Object[]} Выбранные экземпляры, новые первыми.
 */
function selectStatuses(state, selector) {
	validateEntitySelector(selector)
	return state.active_statuses.filter((status) => matchesEntitySelector("active_status", status, selector))
}

/**
 * Удаляет все совпавшие экземпляры без эффектов истечения.
 * @param {GameStateData} state Основное состояние.
 * @param {Object} selector Ровно одно из id/tag.
 * @param {EntityContext} [context] Контекст операции.
 * @returns {void}
 */
export function removeStatuses(state, selector, context) {
	const statuses = new Set(selectStatuses(state, selector))
	state.active_statuses = state.active_statuses.filter((status) => !statuses.has(status))
	reconcileAssignments(state, context)
}

/**
 * Устанавливает срок всем выбранным экземплярам, включая бессрочные; ноль немедленно истекает.
 * @param {GameStateData} state Основное состояние.
 * @param {Object} selector Ровно одно из id/tag.
 * @param {number} turns_left Новый срок.
 * @param {EntityContext} [context] Контекст операции.
 * @returns {void}
 */
export function setStatusDuration(state, selector, turns_left, context) {
	validateStatusDuration(turns_left)
	const statuses = selectStatuses(state, selector)
	for (const status of statuses) {
		if (ExpiringStatuses.has(status) || ExpiredStatuses.has(status)) continue
		status.turns_left = turns_left
		if (turns_left === 0) expireStatus(state, status, context)
	}
	reconcileAssignments(state, context)
}

/**
 * Меняет текущие сроки всех выбранных экземпляров; бессрочные пропускает, нулевые сразу истекают.
 * @param {GameStateData} state Основное состояние.
 * @param {Object} selector Ровно одно из id/tag.
 * @param {string} mode add либо multiply.
 * @param {number} amount Величина изменения.
 * @param {EntityContext} [context] Контекст операции.
 * @returns {void}
 */
export function changeStatusDuration(state, selector, mode, amount, context) {
	changeTimer(0, mode, amount)
	for (const status of selectStatuses(state, selector)) {
		if (status.turns_left === -1 || ExpiringStatuses.has(status) || ExpiredStatuses.has(status)) continue
		status.turns_left = changeTimer(status.turns_left, mode, amount)
		if (status.turns_left === 0) expireStatus(state, status, context)
	}
	reconcileAssignments(state, context)
}

/**
 * Меняет только видимость всех совпадений; defined-определения не изменяются.
 * @param {GameStateData} state Основное состояние.
 * @param {Object} selector Ровно одно из id/tag.
 * @param {boolean} visibility Новая видимость.
 * @returns {void}
 */
export function changeStatusVisibility(state, selector, visibility) {
	if (typeof visibility !== "boolean") throw new Error("visibility: ожидалось boolean")
	for (const status of selectStatuses(state, selector)) status.is_visible = visibility
}
