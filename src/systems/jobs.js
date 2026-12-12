/** Назначения, подготовка месячных эффектов, производство и жизненный цикл работ. DOM и запуск строительства сюда не входят. */

import { Balance, GameRules } from "../core/constants.js"
import { getDefinition, resolveEntity, hasTag } from "../core/registry.js"
import {
	validateJobAddition,
	validateJobInteger,
	validateJobAssignment,
} from "../validation/jobs.js"
import { validateEffect } from "../validation/effects.js"
import { calculateModifiedValue } from "./modifiers.js"
import { applyEffects } from "./effects.js"

/** Объекты, чьи эффекты завершения уже исполняются; в сохраняемое состояние не входят. */
const CompletingJobs = new WeakSet()

/**
 * Получает активную работу; ID определений без runtime-записи недостаточно.
 * @param {Object} state Состояние.
 * @param {string} job_id ID.
 * @returns {Object} Активная запись.
 */
function getActiveJob(state, job_id) {
	const job = state.jobs.find((entry) => entry.id === job_id)
	if (!job) throw new Error(`Нет активной работы: ${job_id}`)
	return job
}

/**
 * Считает свободных рабочих без изменения состояния.
 * @param {Object} state Состояние.
 * @returns {number} Свободное количество.
 */
export function getFreeSlaves(state) {
	validateJobInteger(state.slaves, "slaves")
	return Math.max(
		0,
		state.slaves -
			state.jobs.reduce((total, job) => {
				validateJobInteger(job.assigned_slaves, "assigned_slaves")
				return total + job.assigned_slaves
			}, 0),
	)
}

/**
 * Устанавливает назначение, ограничивая запрос вместимостью и доступными рабочими.
 * @param {Object} state Состояние.
 * @param {string} job_id ID активной работы.
 * @param {number} amount Новое неотрицательное целое назначение.
 * @returns {void}
 */
export function assignSlaves(state, job_id, amount) {
	validateJobInteger(amount, "amount")
	const job = getActiveJob(state, job_id)
	const capacity = calculateJobCapacity(state, job)
	const available = getFreeSlaves(state) + job.assigned_slaves
	job.assigned_slaves = Math.min(
		amount,
		available,
		capacity === -1 ? available : capacity,
	)
}

/**
 * Добавляет назначения из общего бюджета по ID либо тегу, в порядке jobs; -1 расходует всех свободных.
 * @param {Object} state Состояние.
 * @param {Object} selector Ровно одно из id/tag.
 * @param {number} amount Общий бюджет либо -1.
 * @returns {void}
 */
export function assignFreeSlaves(state, selector, amount) {
	validateJobAssignment(selector, amount)
	const jobs = Object.hasOwn(selector, "id")
		? [getActiveJob(state, selector.id)]
		: state.jobs.filter((job) =>
				hasTag(resolveEntity("job", job), selector.tag),
			)
	let remaining =
		amount === -1
			? getFreeSlaves(state)
			: Math.min(amount, getFreeSlaves(state))
	for (const job of jobs) {
		if (remaining === 0) break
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
export function calculateJobCapacity(state, job) {
	const definition = resolveEntity("job", job)
	const capacity = definition.base_capacity ?? -1
	validateJobInteger(capacity, "base_capacity", -1)
	if (capacity === -1) return -1
	const result =
		capacity + calculateModifiedValue(state, "modf_jobCapacity", job)
	if (!Number.isFinite(result))
		throw new Error(`Работа ${job.id}: переполнение вместимости`)
	return Math.max(0, Math.floor(result))
}

/**
 * Рассчитывает коэффициент стресса: 0 при нуле, 1 при 30 и выше.
 * @param {Object} state Данные для чтения.
 * @returns {number} Коэффициент 0–1.
 */
export function calculateStressEfficiency(state) {
	if (!Number.isFinite(state.stress))
		throw new Error("stress должен быть конечным числом")
	return Math.min(
		1,
		Math.max(0, state.stress) / GameRules.FULL_EFFICIENCY_STRESS,
	)
}

/**
 * Умножает стресс на множитель эффективности, а для тега construction — также на скорость стройки.
 * @param {Object} state Переданное состояние для расчёта.
 * @param {Object} job Работа.
 * @returns {number} Неотрицательный коэффициент без верхнего ограничения.
 */
export function calculateJobEfficiency(state, job) {
	const definition = resolveEntity("job", job)
	let efficiency =
		calculateStressEfficiency(state) *
		calculateModifiedValue(state, "modf_jobEfficiency", job)
	if (hasTag(definition, "construction"))
		efficiency *= calculateModifiedValue(state, "modf_constructionSpeed")
	if (!Number.isFinite(efficiency))
		throw new Error(`Работа ${job.id}: переполнение эффективности`)
	return Math.max(0, efficiency)
}

/**
 * Вычисляет месячное производство с единой базой, округляя только конечный результат.
 * @param {Object} state Данные для чтения.
 * @param {Object} job Временная runtime-работа.
 * @returns {number} Неотрицательное целое производство.
 */
export function calculateJobProduction(state, job) {
	validateJobInteger(job.assigned_slaves, "assigned_slaves")
	const production = Math.floor(
		Balance.BASE_PRODUCTION_PER_SLAVE *
			job.assigned_slaves *
			calculateJobEfficiency(state, job),
	)
	validateJobInteger(production, "production")
	return production
}

/**
 * Копирует и масштабирует один эффект; награды случайных ветвей и операции сущностей не размножаются.
 * @param {Object} state Данные для чтения.
 * @param {Object} job Runtime-работа источника.
 * @param {Object} effect Исходный эффект.
 * @returns {Object} Независимая подготовленная копия.
 */
export function scaleJobEffect(state, job, effect) {
	validateEffect(effect)
	validateJobInteger(job.assigned_slaves, "assigned_slaves")
	const scaled = structuredClone(effect)
	const scale = job.assigned_slaves * calculateJobEfficiency(state, job)
	const numeric_types = [
		"effct_changeMoney",
		"effct_changeStress",
		"effct_changeGrace",
		"effct_changeSlaves",
		"effct_changeJobProgress",
	]
	if (numeric_types.includes(effect.type)) {
		scaled.amount =
			effect.mode === "multiply"
				? 1 + (effect.amount - 1) * scale
				: effect.amount * scale
		if (!Number.isFinite(scaled.amount))
			throw new Error(`Работа ${job.id}: переполнение масштаба эффекта`)
	} else if (effect.type === "effct_randomChance") {
		scaled.chance = Math.min(100, Math.max(0, effect.chance * scale))
	}
	return scaled
}

/**
 * Подготавливает месячные эффекты одной работы без изменения переданного состояния.
 * @param {Object} state Данные для расчёта.
 * @param {Object} job Runtime-работа.
 * @returns {Object[]} Независимые эффекты; при нулевом назначении или эффективности список пуст.
 */
export function getJobEffects(state, job) {
	validateJobInteger(job.assigned_slaves, "assigned_slaves")
	if (job.assigned_slaves === 0 || calculateJobEfficiency(state, job) === 0) return []
	const definition = resolveEntity("job", job)
	return (definition.per_slave_effects ?? []).map((effect) => scaleJobEffect(state, job, effect))
}

/**
 * Прибавляет заранее рассчитанное производство и немедленно проверяет завершение.
 * @param {Object} state Изменяемое состояние.
 * @param {string} job_id ID активной временной работы.
 * @param {number} amount Неотрицательное целое производство.
 * @param {Object} [context] Контекст эффектов завершения.
 * @returns {void}
 */
export function addJobProduction(state, job_id, amount, context) {
	validateJobInteger(amount, "production")
	const job = getActiveJob(state, job_id)
	if (job.mode !== "temporary") throw new Error("Производство получает только временная работа")
	job.production_gained = addProgress(job.production_gained, "add", amount)
	completeJob(state, job, context)
}

/**
 * Завершает достигший цели объект один раз; его бонусы действуют до конца побочного списка.
 * @param {Object} state Основное состояние.
 * @param {Object} job Объект работы.
 * @param {Object} [context] Контекст эффектов.
 * @returns {void}
 */
function completeJob(state, job, context) {
	if (
		!state.jobs.some((entry) => entry.id === job.id) ||
		job.mode !== "temporary" ||
		CompletingJobs.has(job)
	)
		return
	if (job.production_gained < job.production_required) return
	CompletingJobs.add(job)
	try {
		applyEffects(state, job.on_complete_effects, {
			...context,
			source: job,
			job,
			stop_on_job_removal: false,
		})
		state.jobs = state.jobs.filter((entry) => entry.id !== job.id)
		reconcileAssignments(state)
	} finally {
		CompletingJobs.delete(job)
	}
}

/**
 * Завершает уже достигшие цели работы, не начисляя производство.
 * @param {Object} state Основное состояние.
 * @param {Object} [context] Контекст эффектов.
 * @returns {void}
 */
export function completeJobs(state, context) {
	for (const id of state.jobs.map((job) => job.id)) {
		const job = state.jobs.find((entry) => entry.id === id)
		if (job) completeJob(state, job, context)
	}
}

/**
 * Добавляет копию dynamic-работы либо defined-ссылку с нулевым назначением; деньги не списывает.
 * @param {Object} state Основное состояние.
 * @param {Object} job Ссылка {id} либо полное определение.
 * @returns {void}
 */
export function addJob(state, job) {
	validateJobAddition(job)
	if (state.jobs.some((entry) => entry.id === job.id))
		throw new Error(`Работа ${job.id} уже существует`)
	const instance =
		job.mode === "temporary"
			? {
					icon: [],
					base_capacity: -1,
					production_gained: 0,
					paid_money: 0,
					per_slave_effects: [],
					per_slave_modifiers: [],
					on_complete_effects: [],
					...structuredClone(job),
					assigned_slaves: 0,
				}
			: { id: job.id, mode: "permanent", assigned_slaves: 0 }
	state.jobs.push(instance)
	reconcileAssignments(state)
}

/**
 * Удаляет все совпадения без возврата; перед удалением запрещает затрагивать работы существующих зданий.
 * @param {Object} state Основное состояние.
 * @param {string} tag Тег либо all.
 * @returns {void}
 */
export function removeJobs(state, tag) {
	const jobs = state.jobs.filter((job) =>
		hasTag(resolveEntity("job", job), tag),
	)
	for (const job of jobs) {
		const protected_job =
			job.mode === "permanent" &&
			state.buildings.some((building) => {
				return (
					building.amount > 0 &&
					getDefinition("building", building.id).job_ids?.includes(
						job.id,
					)
				)
			})
		if (protected_job)
			throw new Error(
				`Работа ${job.id} принадлежит существующему зданию и не может быть удалена`,
			)
	}
	state.jobs = state.jobs.filter((job) => !jobs.includes(job))
	reconcileAssignments(state)
}

/**
 * Выполняет числовую операцию прогресса без верхнего ограничения.
 * @param {number} current Текущий прогресс.
 * @param {string} mode add либо multiply.
 * @param {number} amount Прибавка либо множитель.
 * @returns {number} Неотрицательное безопасное целое.
 */
function addProgress(current, mode, amount) {
	validateJobInteger(current, "production_gained")
	const changed = mode === "add" ? current + amount : current * amount
	if (!Number.isFinite(changed))
		throw new Error("Переполнение прогресса работы")
	const result = Math.max(0, Math.floor(changed))
	validateJobInteger(result, "production_gained")
	return result
}

/**
 * Меняет прогресс выбранных в начале операции ID по порядку jobs; новые ID не захватывает.
 * @param {Object} state Основное состояние.
 * @param {string} tag Тег либо all.
 * @param {string} mode add либо multiply.
 * @param {number} amount Конечное число.
 * @param {Object} [context] Контекст эффектов.
 * @returns {void}
 */
export function changeJobProgress(state, tag, mode, amount, context) {
	if (!["add", "multiply"].includes(mode) || !Number.isFinite(amount))
		throw new Error("Некорректная операция прогресса")
	const ids = state.jobs.filter(
		(job) => job.mode === "temporary" && hasTag(resolveEntity("job", job), tag),
	).map((job) => job.id)
	for (const id of ids) {
		const job = state.jobs.find((entry) => entry.id === id)
		if (!job || job.mode !== "temporary") continue
		job.production_gained = addProgress(job.production_gained, mode, amount)
		completeJob(state, job, context)
	}
}

/**
 * Ограничивает назначения вместимостью, затем снимает общий недостаток с конца jobs.
 * @param {Object} state Основное состояние.
 * @returns {void}
 */
export function reconcileAssignments(state) {
	validateJobInteger(state.slaves, "slaves")
	for (const job of state.jobs) {
		validateJobInteger(job.assigned_slaves, "assigned_slaves")
		const capacity = calculateJobCapacity(state, job)
		if (capacity !== -1)
			job.assigned_slaves = Math.min(job.assigned_slaves, capacity)
	}
	let excess =
		state.jobs.reduce((total, job) => total + job.assigned_slaves, 0) -
		state.slaves
	for (let index = state.jobs.length - 1; index >= 0 && excess > 0; index--) {
		const job = state.jobs[index]
		const removed = Math.min(excess, job.assigned_slaves)
		job.assigned_slaves -= removed
		excess -= removed
	}
}

/**
 * Отменяет временную работу и возвращает половину реально уплаченных денег без эффектов завершения.
 * @param {Object} state Основное состояние.
 * @param {string} job_id ID активной временной работы.
 * @returns {void}
 */
export function cancelTemporaryJob(state, job_id) {
	const job = getActiveJob(state, job_id)
	if (job.mode !== "temporary")
		throw new Error("Отменить можно только временную работу")
	const money =
		state.money +
		Math.floor(job.paid_money * GameRules.CONSTRUCTION_REFUND_RATE)
	if (!Number.isSafeInteger(money))
		throw new Error("Переполнение денег при отмене работы")
	state.money = money
	state.jobs = state.jobs.filter((entry) => entry.id !== job.id)
	reconcileAssignments(state)
}
