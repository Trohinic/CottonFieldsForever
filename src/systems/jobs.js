// Назначения, подготовка месячных эффектов, производство и жизненный цикл работ. DOM и запуск строительства сюда не входят.

import * as EntityIds from "../core/entities/entity_ids.js"
import { Balance, GameRules } from "../core/constants.js"
import {
	getDefinition,
	resolveEntity,
	hasTag,
	matchesEntitySelector,
	resolveEntitySelector,
} from "../core/entities/registry.js"
import * as JobValidation from "../validation/jobs.js"
import * as EffectScaling from "./effects/scaling.js"
import * as Modifiers from "./modifiers/modifiers.js"
import * as Effects from "./effects/effects.js"

// Объекты, чьи эффекты завершения уже исполняются; в сохраняемое состояние не входят.
const CompletingJobs = new WeakSet()

/**
 * Получает активную работу; ID определений без runtime-записи недостаточно.
 * @param {Object} state Состояние.
 * @param {string} instance_id ID.
 * @returns {Object} Активная запись.
 */
function getActiveInstance(state, instance_id)
{
	const job = state.jobs.find(
		// Сопоставляет ID работы с запросом.
		(entry) => entry.id === instance_id,
	)
	if (!job)
	{
		throw new Error(`Нет активной работы: ${instance_id}`)
	}
	return job
}

/**
 * Считает свободных рабочих без изменения состояния.
 * @param {Object} state Состояние.
 * @returns {number} Свободное количество.
 */
export function getFreeSlaves(state)
{
	JobValidation.validateJobInteger(state.slaves, "slaves")
	return Math.max(
		0,
		state.slaves -
			state.jobs.reduce(
				// Проверяет и суммирует назначения.
				(total, job) =>
				{
					JobValidation.validateJobInteger(job.assigned_slaves, "assigned_slaves")
					return total + job.assigned_slaves
				},
				0,
			),
	)
}

/**
 * Устанавливает назначение, ограничивая запрос вместимостью и доступными рабочими.
 * @param {Object} state Состояние.
 * @param {string} instance_id ID активной работы.
 * @param {number} amount Новое неотрицательное целое назначение.
 * @returns {void}
 */
export function assignSlaves(state, instance_id, amount)
{
	JobValidation.validateJobInteger(amount, "amount")
	const job = getActiveInstance(state, instance_id)
	const capacity = calculateJobCapacity(state, job)
	const available = getFreeSlaves(state) + job.assigned_slaves
	job.assigned_slaves = Math.min(amount, available, capacity === -1 ? available : capacity)
}

/**
 * Добавляет назначения из общего бюджета по ID либо тегу, в порядке jobs; -1 расходует всех свободных.
 * @param {Object} state Состояние.
 * @param {Object} selector Ровно одно из id/definition_id/tag.
 * @param {number} amount Общий бюджет либо -1.
 * @param {Object} [context] Источник для self.
 * @returns {void}
 */
export function assignFreeSlaves(state, selector, amount, context)
{
	JobValidation.validateJobAssignment(selector, amount)
	selector = resolveEntitySelector("job", selector, context)
	const jobs = state.jobs.filter(
		// Выбирает цели назначения по селектору.
		(job) => matchesEntitySelector("job", job, selector),
	)
	if (Object.hasOwn(selector, "id") && jobs.length === 0)
	{
		getActiveInstance(state, selector.id)
	}
	let remaining = amount === -1 ? getFreeSlaves(state) : Math.min(amount, getFreeSlaves(state))
	for (const job of jobs)
	{
		if (remaining === 0)
		{
			break
		}
		const previous = job.assigned_slaves
		assignSlaves(state, job.id, previous + remaining)
		remaining -= job.assigned_slaves - previous
	}
}

/**
 * Вычисляет конечную вместимость либо -1; бонусы не меняют работу без собственного лимита.
 * @param {Object} state Данные для расчёта.
 * @param {Object} job Работа или её runtime-ссылка.
 * @returns {number} Целый лимит либо -1.
 */
export function calculateJobCapacity(state, job)
{
	const definition = resolveEntity("job", job)
	const capacity = definition.base_capacity ?? -1
	JobValidation.validateJobInteger(capacity, "base_capacity", -1)
	if (capacity === -1)
	{
		return -1
	}
	const result = capacity + Modifiers.calculateModifiedValue(state, "modf_jobCapacity", job)
	if (!Number.isFinite(result))
	{
		throw new Error(`Работа ${job.id}: переполнение вместимости`)
	}
	return Math.max(0, Math.floor(result))
}

/**
 * Рассчитывает коэффициент стресса: 0 при нуле, 1 при 30 и выше.
 * @param {Object} state Данные для чтения.
 * @returns {number} Коэффициент 0–1.
 */
export function calculateStressEfficiency(state)
{
	if (!Number.isFinite(state.stress))
	{
		throw new Error("stress должен быть конечным числом")
	}
	return Math.min(1, Math.max(0, state.stress) / GameRules.FULL_EFFICIENCY_STRESS)
}

/**
 * Умножает стресс на множитель эффективности, а для тега construction — также на скорость стройки.
 * @param {Object} state Переданное состояние для расчёта.
 * @param {Object} job Работа.
 * @returns {number} Неотрицательный коэффициент без верхнего ограничения.
 */
export function calculateJobEfficiency(state, job)
{
	const definition = resolveEntity("job", job)
	let efficiency =
		calculateStressEfficiency(state) *
		Modifiers.calculateModifiedValue(state, "modf_jobEfficiency", job)
	if (hasTag(definition, "construction"))
	{
		efficiency *= Modifiers.calculateModifiedValue(state, "modf_constructionSpeed")
	}
	if (!Number.isFinite(efficiency))
	{
		throw new Error(`Работа ${job.id}: переполнение эффективности`)
	}
	return Math.max(0, efficiency)
}

/**
 * Вычисляет месячное производство с единой базой, округляя только конечный результат.
 * @param {Object} state Данные для чтения.
 * @param {Object} job Runtime-работа с производством.
 * @returns {number} Неотрицательное целое производство.
 */
export function calculateJobProduction(state, job)
{
	JobValidation.validateJobInteger(job.assigned_slaves, "assigned_slaves")
	const production = Math.floor(
		Balance.BASE_PRODUCTION_PER_SLAVE * job.assigned_slaves * calculateJobEfficiency(state, job),
	)
	JobValidation.validateJobInteger(production, "production")
	return production
}

/**
 * Копирует и масштабирует один эффект; награды случайных ветвей и операции сущностей не размножаются.
 * @param {Object} state Данные для чтения.
 * @param {Object} job Runtime-работа источника.
 * @param {Object} effect Исходный эффект.
 * @returns {Object} Независимая подготовленная копия.
 */
export function scaleJobEffect(state, job, effect)
{
	JobValidation.validateJobInteger(job.assigned_slaves, "assigned_slaves")
	const scale = job.assigned_slaves * calculateJobEfficiency(state, job)
	return EffectScaling.scaleEffect(effect, scale)
}

/**
 * Подготавливает месячные эффекты одной работы без изменения переданного состояния.
 * @param {Object} state Данные для расчёта.
 * @param {Object} job Runtime-работа.
 * @returns {Object[]} Независимые эффекты; при нулевом назначении или эффективности список пуст.
 */
export function getScaledEffects(state, job)
{
	JobValidation.validateJobInteger(job.assigned_slaves, "assigned_slaves")
	if (job.assigned_slaves === 0 || calculateJobEfficiency(state, job) === 0)
	{
		return []
	}
	const definition = resolveEntity("job", job)
	return (definition.per_slave_effects ?? []).map(
		// Масштабирует отдельный эффект.
		(effect) => scaleJobEffect(state, job, effect),
	)
}

/**
 * Прибавляет производство; в compute завершение выполняет отдельный проход.
 * @param {Object} state Изменяемое состояние.
 * @param {string} instance_id ID активной работы с производством.
 * @param {number} amount Неотрицательное целое производство.
 * @param {Object} [context] Контекст эффектов завершения.
 * @returns {void}
 */
export function addJobProduction(state, instance_id, amount, context)
{
	JobValidation.validateJobInteger(amount, "production")
	const job = getActiveInstance(state, instance_id)
	if (!hasProductionTarget(job))
	{
		throw new Error("Производство получает только работа с production_required")
	}
	job.production_gained = calculateUpdatedProgress(job.production_gained ?? 0, "add", amount)
	if (state.phase !== "compute")
	{
		completeJob(state, job, context)
	}
}

// Наличие цели производства не зависит от постоянности работы.
export function hasProductionTarget(job)
{
	return Object.hasOwn(resolveEntity("job", job), "production_required")
}

// Выполняет готовые циклы; временную работу удаляет, постоянной сохраняет остаток.
function completeJob(state, job, context)
{
	if (!state.jobs.includes(job) || !hasProductionTarget(job) || CompletingJobs.has(job))
	{
		return
	}
	const definition = resolveEntity("job", job)
	const required = definition.production_required
	if ((job.production_gained ?? 0) < required)
	{
		return
	}
	CompletingJobs.add(job)
	try
	{
		// Число циклов фиксируется до эффектов: самоприбавка не создаёт бесконечный цикл.
		const cycles = job.mode === "temporary" ? 1 : Math.floor(job.production_gained / required)
		for (
			let cycle = 0;
			cycle < cycles && state.jobs.includes(job) && job.production_gained >= required;
			cycle++
		)
		{
			if (job.mode === "permanent")
			{
				job.production_gained -= required
			}
			Effects.validateAndApplyEffects(state, definition.on_complete_effects ?? [], {
				...context,
				source: job,
				job,
				stop_on_job_removal: false,
			})
			if (job.mode === "temporary")
			{
				state.jobs = state.jobs.filter(
					// Исключает завершённую временную работу.
					(entry) => entry !== job,
				)
				reconcileAssignments(state)
			}
		}
	}
	finally
	{
		CompletingJobs.delete(job)
	}
}

/**
 * Завершает уже достигшие цели работы, не начисляя производство.
 * @param {Object} state Основное состояние.
 * @param {Object} [context] Контекст эффектов.
 * @param {string[]} [instance_ids] Выбранные исходные ID; по умолчанию все текущие работы.
 * @returns {void}
 */
export function completeJobs(
	state,
	context,
	instance_ids = state.jobs.map(
		// Собирает ID исходных работ.
		(job) => job.id,
	),
)
{
	for (const id of instance_ids)
	{
		const job = state.jobs.find(
			// Ищет сохранившуюся работу по ID.
			(entry) => entry.id === id,
		)
		if (job)
		{
			completeJob(state, job, context)
		}
	}
}

/**
 * Добавляет копию dynamic-работы либо defined-ссылку с нулевым назначением; деньги не списывает.
 * @param {Object} state Основное состояние.
 * @param {Object} job Ссылка {definition_id} либо полное определение.
 * @returns {void}
 */
export function addJob(state, job)
{
	JobValidation.validateJobAddition(job)
	const defined = Object.keys(job).length === 1
	const definition = defined ? getDefinition("job", job.definition_id) : job
	if (definition.mode === "permanent")
	{
		if (
			!state.buildings.some(
				// Ищет готовое здание, дающее эту работу.
				(building) =>
					building.amount > 0 &&
					getDefinition("building", building.definition_id).job_ids?.includes(definition.id),
			)
		)
		{
			throw new Error(`Постоянная работа ${definition.id} должна иметь источник в здании`)
		}
		if (
			state.jobs.some(
				// Проверяет наличие общей постоянной работы.
				(entry) => entry.mode === "permanent" && entry.definition_id === definition.id,
			)
		)
		{
			throw new Error(`Постоянная работа ${definition.id} уже существует`)
		}
	}
	const instance = defined
		? {
				mode: definition.mode,
				assigned_slaves: 0,
				...(definition.mode === "temporary" ? { paid_money: 0 } : {}),
			}
		: {
				icon: [],
				base_capacity: -1,
				paid_money: 0,
				per_slave_effects: [],
				per_slave_modifiers: [],
				on_complete_effects: [],
				...structuredClone(job),
				assigned_slaves: 0,
			}
	Object.assign(instance, EntityIds.createEntityIdentity(state, definition.id))
	if (Object.hasOwn(definition, "production_required"))
	{
		instance.production_gained = definition.production_gained ?? 0
	}
	state.jobs.push(instance)
	reconcileAssignments(state)
}

/**
 * Удаляет все совпадения без возврата; перед удалением запрещает затрагивать работы существующих зданий.
 * @param {Object} state Основное состояние.
 * @param {Object|string|string[]} selector Выбор id/definition_id/tag либо прямой тег.
 * @returns {void}
 */
export function removeMatchingJobs(state, selector, context)
{
	if (typeof selector === "string" || Array.isArray(selector))
	{
		selector = { tag: selector }
	}
	selector = resolveEntitySelector("job", selector, context)
	const jobs = state.jobs.filter(
		// Сопоставляет работу с селектором удаления.
		(job) => matchesEntitySelector("job", job, selector),
	)
	for (const job of jobs)
	{
		if (job.mode === "permanent")
		{
			throw new Error(`Работа ${job.id} принадлежит зданию и не может быть удалена`)
		}
	}
	state.jobs = state.jobs.filter(
		// Оставляет работы вне выборки.
		(job) => !jobs.includes(job),
	)
	reconcileAssignments(state)
}

/**
 * Выполняет числовую операцию прогресса без верхнего ограничения.
 * @param {number} current Текущий прогресс.
 * @param {string} mode add либо multiply.
 * @param {number} amount Прибавка либо множитель.
 * @returns {number} Неотрицательное безопасное целое.
 */
function calculateUpdatedProgress(current, mode, amount)
{
	JobValidation.validateJobInteger(current, "production_gained")
	const changed = mode === "add" ? current + amount : current * amount
	if (!Number.isFinite(changed))
	{
		throw new Error("Переполнение прогресса работы")
	}
	const result = Math.max(0, Math.floor(changed))
	JobValidation.validateJobInteger(result, "production_gained")
	return result
}

/**
 * Меняет прогресс выбранных в начале операции ID по порядку jobs; новые ID не захватывает.
 * @param {Object} state Основное состояние.
 * @param {Object|string|string[]} selector ID, тег либо все запрошенные теги.
 * @param {string} mode add либо multiply.
 * @param {number} amount Конечное число.
 * @param {Object} [context] Контекст эффектов.
 * @returns {void}
 */
export function changeJobProgress(state, selector, mode, amount, context)
{
	// Строка сохраняет контракт прямых вызовов по тегу.
	if (typeof selector === "string" || Array.isArray(selector))
	{
		selector = { tag: selector }
	}
	selector = resolveEntitySelector("job", selector, context)
	if (!["add", "multiply"].includes(mode) || !Number.isFinite(amount))
	{
		throw new Error("Некорректная операция прогресса")
	}
	const jobs = state.jobs.filter(
		// Выбирает работы с целью и подходящим селектором.
		(job) => hasProductionTarget(job) && matchesEntitySelector("job", job, selector),
	)
	for (const job of jobs)
	{
		if (!state.jobs.includes(job))
		{
			continue
		}
		job.production_gained = calculateUpdatedProgress(job.production_gained ?? 0, mode, amount)
		if (state.phase !== "compute")
		{
			completeJob(state, job, context)
		}
	}
}

/**
 * Ограничивает назначения вместимостью, затем снимает общий недостаток с конца jobs.
 * @param {Object} state Основное состояние.
 * @returns {void}
 */
export function reconcileAssignments(state)
{
	JobValidation.validateJobInteger(state.slaves, "slaves")
	for (const job of state.jobs)
	{
		JobValidation.validateJobInteger(job.assigned_slaves, "assigned_slaves")
		const capacity = calculateJobCapacity(state, job)
		if (capacity !== -1)
		{
			job.assigned_slaves = Math.min(job.assigned_slaves, capacity)
		}
	}
	let excess =
		state.jobs.reduce(
			// Суммирует текущие назначения.
			(total, job) => total + job.assigned_slaves,
			0,
		) - state.slaves
	for (let index = state.jobs.length - 1; index >= 0 && excess > 0; index--)
	{
		const job = state.jobs[index]
		const removed = Math.min(excess, job.assigned_slaves)
		job.assigned_slaves -= removed
		excess -= removed
	}
}

/**
 * Отменяет временную работу и возвращает половину реально уплаченных денег без эффектов завершения.
 * @param {Object} state Основное состояние.
 * @param {string} instance_id ID активной временной работы.
 * @returns {void}
 */
export function cancelTemporaryJob(state, instance_id)
{
	const job = getActiveInstance(state, instance_id)
	if (job.mode !== "temporary")
	{
		throw new Error("Отменить можно только временную работу")
	}
	const money = state.money + Math.floor((job.paid_money ?? 0) * GameRules.CONSTRUCTION_REFUND_RATE)
	if (!Number.isSafeInteger(money))
	{
		throw new Error("Переполнение денег при отмене работы")
	}
	state.money = money
	state.jobs = state.jobs.filter(
		// Исключает отменённую работу по ID.
		(entry) => entry.id !== job.id,
	)
	reconcileAssignments(state)
}
