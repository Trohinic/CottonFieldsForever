/** Последовательное выполнение заранее проверенных эффектов без масштабирования и отката. */

import { GameRules } from "../core/constants.js"
import { validateEffectList } from "../validation/effects.js"
import { rollChance, chooseWeighted } from "../utils/random.js"
import {
	addBuilding,
	removeBuildings,
	startConstructionFromEffect,
} from "./buildings.js"
import {
	addJob,
	removeJobs,
	changeJobProgress,
	reconcileAssignments,
	assignFreeSlaves,
} from "./jobs.js"
import { calculateModifiedValue } from "./modifiers.js"
import {
	addStatus,
	removeStatuses,
	setStatusDuration,
	changeStatusDuration,
	changeStatusVisibility,
} from "./statuses.js"
import {
	addDecision,
	removeDecisions,
	setDecisionCooldown,
	changeDecisionCooldown,
} from "./decisions.js"
import { enqueueEvent } from "./events.js"
import { checkCondition, checkConditions } from "./conditions.js"

/** @typedef {import("../core/game_state.js").GameStateData} GameStateData */
/** @typedef {import("../core/registry.js").EntityContext} EntityContext */

/**
 * Выполняет одну числовую операцию с округлением вниз и проверкой переполнения.
 * @param {number} current_value Текущее значение.
 * @param {Object} effect Числовой эффект.
 * @returns {number} Целый результат до ограничения диапазоном показателя.
 */
function changeNumber(current_value, effect) {
	const result =
		effect.mode === "add"
			? current_value + effect.amount
			: current_value * effect.amount
	if (!Number.isFinite(result))
		throw new Error("Числовая операция дала бесконечный результат")
	return Math.floor(result)
}

/** Изменение стресса до ограничения 0–100; используется также чистым прогнозом. */
export function calculateStressValue(current, effect, read_state) {
	if (effect.amount === (effect.mode === "add" ? 0 : 1)) return current
	const increasing = effect.mode === "add" ? effect.amount > 0 : effect.amount > 1
	const factor = Math.max(GameRules.MIN_STRESS_CHANGE_FACTOR,
		calculateModifiedValue(read_state, increasing ? "modf_stressGain" : "modf_stressReduction"))
	return changeNumber(current, { ...effect, amount: effect.amount * factor })
}

/**
 * Готовые обработчики известных типов: (state, effect, context) → void.
 * Решения поддерживают применение и кулдауны, события — постановку в очередь; добавление и удаление решений отложены.
 * @type {Object<string, function(GameStateData, Object, EntityContext=): void>}
 */
export const EffectHandlers = {
	effct_changeMoney(state, effect) {
		state.money = changeNumber(state.money, effect)
	},
	effct_changeStress(state, effect, context) {
		state.stress = Math.min(
			GameRules.MAX_STRESS,
			Math.max(
				GameRules.MIN_STRESS,
				calculateStressValue(state.stress, effect, context?.read_state ?? state),
			),
		)
	},
	effct_changeGrace(state, effect, context) {
		const delta = effect.mode === "add" ? effect.amount : state.grace * (effect.amount - 1)
		const factor = delta < 0
			? Math.max(0, calculateModifiedValue(context?.read_state ?? state, "modf_graceDecline"))
			: 1
		state.grace = Math.min(
			GameRules.MAX_GRACE,
			Math.max(GameRules.MIN_GRACE, changeNumber(state.grace, {
				mode: "add", amount: delta * factor,
			})),
		)
	},
	effct_changeSlaves(state, effect, context) {
		state.slaves = Math.max(0, changeNumber(state.slaves, effect))
		reconcileAssignments(state, context)
	},
	effct_changeJobProgress(state, effect, context) {
		changeJobProgress(state, effect, effect.mode, effect.amount, context)
	},
	effct_changeStatusDuration(state, effect, context) {
		changeStatusDuration(state, effect, effect.mode, effect.amount, context)
	},
	effct_changeStatusVisibility(state, effect, context) {
		changeStatusVisibility(state, effect, effect.visibility, context)
	},
	effct_changeDecisionCooldown(state, effect, context) {
		changeDecisionCooldown(
			state,
			effect,
			effect.mode,
			effect.amount,
			context,
		)
	},
	effct_addBuilding(state, effect, context) {
		addBuilding(state, effect.definition_id, effect.amount, context)
	},
	effct_startConctruction(state, effect) {
		startConstructionFromEffect(state, effect.id, effect.production_cost)
	},
	effct_addJob(state, effect, context) {
		addJob(
			state,
			effect.job ?? { definition_id: effect.definition_id },
			context,
		)
	},
	effct_assignFreeSlaves(state, effect, context) {
		assignFreeSlaves(state, effect, effect.amount, context)
	},
	effct_addStatus(state, effect, context) {
		addStatus(
			state,
			effect.status ?? { definition_id: effect.definition_id },
			effect.turns,
			context,
		)
	},
	effct_addDecision(state, effect, context) {
		addDecision(
			state,
			effect.decision ?? { definition_id: effect.definition_id },
			context,
		)
	},
	effct_addEventToQueue(state, effect, context) {
		enqueueEvent(
			state,
			effect.event === undefined
				? { definition_id: effect.definition_id }
				: { event: effect.event },
			context,
		)
	},
	effct_setStatusDuration(state, effect, context) {
		setStatusDuration(state, effect, effect.turns_left, context)
	},
	effct_setDecisionCooldown(state, effect, context) {
		setDecisionCooldown(state, effect, effect.cooldown, context)
	},
	effct_removeBuilding(state, effect, context) {
		removeBuildings(state, effect, context, effect.amount)
	},
	effct_removeJob(state, effect, context) {
		removeJobs(state, effect, context)
	},
	effct_removeStatus(state, effect, context) {
		removeStatuses(state, effect, context)
	},
	effct_removeDecision(state, effect, context) {
		removeDecisions(state, effect, context)
	},
	effct_setFlag(state, effect) {
		if (effect.value) {
			if (!state.flags.includes(effect.flag))
				state.flags.push(effect.flag)
		} else {
			state.flags = state.flags.filter((flag) => flag !== effect.flag)
		}
	},
	effct_setData(state, effect) {
		Object.defineProperty(state.data, effect.key, {
			value: structuredClone(effect.value),
			writable: true,
			enumerable: true,
			configurable: true,
		})
	},
	effct_changeData(state, effect) {
		if (!Object.hasOwn(state.data, effect.key)) {
			EffectHandlers.effct_setData(state, { key: effect.key, value: effect.amount })
			return
		}
		const current = state.data[effect.key]
		if (!Number.isFinite(current))
			throw new Error(`data[${JSON.stringify(effect.key)}]: ожидалось конечное число`)
		const result = effect.mode === "add" ? current + effect.amount : current * effect.amount
		if (!Number.isFinite(result))
			throw new Error("Числовая операция дала бесконечный результат")
		state.data[effect.key] = result
	},
	effct_if(state, effect, context) {
		const passed = Array.isArray(effect.condition)
			? checkConditions(state, effect.condition, context)
			: checkCondition(state, effect.condition, context)
		if (!passed && !Object.hasOwn(effect, "else")) return
		const branch = passed ? effect.then : effect.else
		executeEffects(
			state,
			Array.isArray(branch) ? branch : [branch],
			context,
		)
	},
	effct_randomChance(state, effect, context) {
		const branch = rollChance(state.random_state, effect.chance)
			? effect.success
			: effect.failure
		executeEffects(state, branch, context)
	},
	effct_randomList(state, effect, context) {
		const selected = chooseWeighted(state.random_state, effect.options)
		if (selected !== null) executeEffects(state, selected.effects, context)
	},
}

/**
 * Исполняет проверенный список, включая вложенные ветви на месте обёртки.
 * @param {GameStateData} state Изменяемое состояние.
 * @param {Object[]} effects Проверенные эффекты.
 * @param {EntityContext} [context] Источник эффектов.
 * @returns {void}
 */
function executeEffects(state, effects, context) {
	for (const effect of effects) {
		if (
			context?.stop_on_job_removal &&
			!state.jobs.some((job) => job.id === context.job.id)
		)
			return
		if (
			context?.stop_on_status_removal &&
			!state.active_statuses.includes(context.status)
		)
			return
		try {
			EffectHandlers[effect.type](state, effect, context)
		} catch (error) {
			throw new Error(`${effect.type}: ${error.message}`, {
				cause: error,
			})
		}
	}
}

/**
 * Проверяет весь список и все ветви до первого изменения, затем исполняет по порядку.
 * Ошибки исполнения не откатывают уже выполненные изменения.
 * @param {GameStateData} state Изменяемое состояние.
 * @param {Object[]} effects Список эффектов.
 * @param {EntityContext} [context] Источник и текущие сущности.
 * @returns {void}
 */
export function applyEffects(state, effects, context) {
	try {
		validateEffectList(effects)
		executeEffects(state, effects, context)
	} catch (error) {
		const source_id = context?.source?.id
		throw new Error(
			`${source_id ? `Источник ${source_id}: ` : ""}${error.message}`,
			{ cause: error },
		)
	}
}

/**
 * Проверяет и исполняет один эффект с теми же правилами, что и список.
 * @param {GameStateData} state Изменяемое состояние.
 * @param {Object} effect Эффект.
 * @param {EntityContext} [context] Источник и текущие сущности.
 * @returns {void}
 */
export function applyEffect(state, effect, context) {
	applyEffects(state, [effect], context)
}
