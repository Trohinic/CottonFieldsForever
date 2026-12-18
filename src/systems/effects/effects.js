// Последовательное выполнение заранее проверенных эффектов без масштабирования и отката.

import { GameRules } from "../../core/constants.js"
import * as EffectValidation from "../../validation/effects.js"
import * as RandomGenerator from "../../utils/random.js"
import * as Buildings from "../buildings.js"
import * as Jobs from "../jobs.js"
import * as Modifiers from "../modifiers/modifiers.js"
import * as Statuses from "../statuses.js"
import * as Decisions from "../decisions.js"
import * as Events from "../events.js"
import * as Conditions from "../conditions.js"

/** @typedef {import("../../core/session/game_state.js").GameStateData} GameStateData */
/** @typedef {import("../../core/entities/registry.js").EntityContext} EntityContext */

/**
 * Выполняет одну числовую операцию с округлением вниз и проверкой переполнения.
 * @param {number} current_value Текущее значение.
 * @param {Object} effect Числовой эффект.
 * @returns {number} Целый результат до ограничения диапазоном показателя.
 */
function calculateUpdatedValue(current_value, effect)
{
	const result =
		effect.mode === "add" ? current_value + effect.amount : current_value * effect.amount
	if (!Number.isFinite(result))
	{
		throw new Error("Числовая операция дала бесконечный результат")
	}
	return Math.floor(result)
}

// Изменение стресса до ограничения 0–100; используется также чистым прогнозом.
export function calculateStressValue(current, effect, read_state)
{
	if (effect.amount === (effect.mode === "add" ? 0 : 1))
	{
		return current
	}
	const increasing = effect.mode === "add" ? effect.amount > 0 : effect.amount > 1
	const factor = Math.max(
		GameRules.MIN_STRESS_CHANGE_FACTOR,
		Modifiers.calculateModifiedValue(
			read_state,
			increasing ? "modf_stressGain" : "modf_stressReduction",
		),
	)
	return calculateUpdatedValue(current, { ...effect, amount: effect.amount * factor })
}

/**
 * Готовые обработчики известных типов: (state, effect, context) → void.
 * Решения поддерживают применение и кулдауны, события — постановку в очередь; добавление и удаление решений отложены.
 * @type {Object<string, function(GameStateData, Object, EntityContext=): void>}
 */
export const EffectHandlers = {
	// Меняет сумму денег.
	effct_changeMoney(state, effect)
	{
		state.money = calculateUpdatedValue(state.money, effect)
	},
	// Применяет пересчёт стресса.
	effct_changeStress(state, effect, context)
	{
		state.stress = Math.min(
			GameRules.MAX_STRESS,
			Math.max(
				GameRules.MIN_STRESS,
				calculateStressValue(state.stress, effect, context?.read_state ?? state),
			),
		)
	},
	// Меняет благодать в пределах правил.
	effct_changeGrace(state, effect, context)
	{
		const delta = effect.mode === "add" ? effect.amount : state.grace * (effect.amount - 1)
		const factor =
			delta < 0
				? Math.max(
						0,
						Modifiers.calculateModifiedValue(context?.read_state ?? state, "modf_graceDecline"),
					)
				: 1
		state.grace = Math.min(
			GameRules.MAX_GRACE,
			Math.max(
				GameRules.MIN_GRACE,
				calculateUpdatedValue(state.grace, {
					mode: "add",
					amount: delta * factor,
				}),
			),
		)
	},
	// Меняет число работников и сверяет назначения.
	effct_changeSlaves(state, effect, context)
	{
		state.slaves = Math.max(0, calculateUpdatedValue(state.slaves, effect))
		Jobs.reconcileAssignments(state, context)
	},
	// Изменяет прогресс выбранных работ.
	effct_changeJobProgress(state, effect, context)
	{
		Jobs.changeJobProgress(state, effect, effect.mode, effect.amount, context)
	},
	// Меняет оставшийся срок статусов.
	effct_changeStatusDuration(state, effect, context)
	{
		Statuses.changeStatusDuration(state, effect, effect.mode, effect.amount, context)
	},
	// Меняет видимость статусов.
	effct_changeStatusVisibility(state, effect, context)
	{
		Statuses.changeStatusVisibility(state, effect, effect.visibility, context)
	},
	// Меняет ожидание решений.
	effct_changeDecisionCooldown(state, effect, context)
	{
		Decisions.changeCooldown(state, effect, effect.mode, effect.amount, context)
	},
	// Добавляет готовые здания.
	effct_addBuilding(state, effect, context)
	{
		Buildings.addCompletedBuildings(state, effect.definition_id, effect.amount, context)
	},
	// Запускает стройку через эффект по полю id.
	effct_startConctruction(state, effect)
	{
		Buildings.startConstructionFromEffect(state, effect.id, effect.production_cost)
	},
	// Добавляет работу по ссылке или встроенным данным.
	effct_addJob(state, effect, context)
	{
		Jobs.addJob(state, effect.job ?? { definition_id: effect.definition_id }, context)
	},
	// Распределяет свободных работников.
	effct_assignFreeSlaves(state, effect, context)
	{
		Jobs.assignFreeSlaves(state, effect, effect.amount, context)
	},
	// Создаёт статус с заданным сроком.
	effct_addStatus(state, effect, context)
	{
		Statuses.addStatus(
			state,
			effect.status ?? { definition_id: effect.definition_id },
			effect.turns,
			context,
		)
	},
	// Старые пакеты могут содержать эти ключи даже в невыбранных ветвях.
	// Сообщает о неподдерживаемом добавлении решения при исполнении ветви.
	effct_addDecision()
	{
		throw new Error("addDecision: операция ещё не реализована")
	},
	// Ставит событие в очередь.
	effct_addEventToQueue(state, effect)
	{
		Events.enqueueEvent(
			state,
			effect.event === undefined
				? { definition_id: effect.definition_id }
				: { event: effect.event },
		)
	},
	// Устанавливает срок статуса.
	effct_setStatusDuration(state, effect, context)
	{
		Statuses.setStatusDuration(state, effect, effect.turns_left, context)
	},
	// Устанавливает ожидание решения.
	effct_setDecisionCooldown(state, effect, context)
	{
		Decisions.setCooldown(state, effect, effect.cooldown, context)
	},
	// Удаляет здания по селектору.
	effct_removeBuilding(state, effect, context)
	{
		Buildings.removeMatchingBuildings(state, effect, context, effect.amount)
	},
	// Удаляет работы по селектору.
	effct_removeJob(state, effect, context)
	{
		Jobs.removeMatchingJobs(state, effect, context)
	},
	// Удаляет статусы по селектору.
	effct_removeStatus(state, effect, context)
	{
		Statuses.removeMatchingStatuses(state, effect, context)
	},
	// Сообщает о неподдерживаемом удалении решения при исполнении ветви.
	effct_removeDecision()
	{
		throw new Error("removeDecisions: операция ещё не реализована")
	},
	// Устанавливает или снимает флаг.
	effct_setFlag(state, effect)
	{
		if (effect.value)
		{
			if (!state.flags.includes(effect.flag))
			{
				state.flags.push(effect.flag)
			}
		}
		else
		{
			state.flags = state.flags.filter(
				// Исключает снимаемый флаг.
				(flag) => flag !== effect.flag,
			)
		}
	},
	// Сохраняет независимую копию значения по ключу.
	effct_setData(state, effect)
	{
		Object.defineProperty(state.data, effect.key, {
			value: structuredClone(effect.value),
			writable: true,
			enumerable: true,
			configurable: true,
		})
	},
	// Меняет числовое поле данных или задаёт начальное значение.
	effct_changeData(state, effect)
	{
		if (!Object.hasOwn(state.data, effect.key))
		{
			EffectHandlers.effct_setData(state, { key: effect.key, value: effect.amount })
			return
		}
		const current = state.data[effect.key]
		if (!Number.isFinite(current))
		{
			throw new Error(`data[${JSON.stringify(effect.key)}]: ожидалось конечное число`)
		}
		const result = effect.mode === "add" ? current + effect.amount : current * effect.amount
		if (!Number.isFinite(result))
		{
			throw new Error("Числовая операция дала бесконечный результат")
		}
		state.data[effect.key] = result
	},
	// Выполняет подходящую ветку условия.
	effct_if(state, effect, context)
	{
		const passed = Array.isArray(effect.condition)
			? Conditions.areAllMet(state, effect.condition, context)
			: Conditions.isMet(state, effect.condition, context)
		if (!passed && !Object.hasOwn(effect, "else"))
		{
			return
		}
		const branch = passed ? effect.then : effect.else
		applyEffects(state, Array.isArray(branch) ? branch : [branch], context)
	},
	// Выбирает ветку по вероятности.
	effct_randomChance(state, effect, context)
	{
		const branch = RandomGenerator.rollChance(state.random_state, effect.chance)
			? effect.success
			: effect.failure
		applyEffects(state, branch, context)
	},
	// Выбирает вариант по весам.
	effct_randomList(state, effect, context)
	{
		const selected = RandomGenerator.chooseWeighted(state.random_state, effect.options)
		if (selected !== null)
		{
			applyEffects(state, selected.effects, context)
		}
	},
}

/**
 * Исполняет проверенный список, включая вложенные ветви на месте обёртки.
 * @param {GameStateData} state Изменяемое состояние.
 * @param {Object[]} effects Проверенные эффекты.
 * @param {EntityContext} [context] Источник эффектов.
 * @returns {void}
 */
function applyEffects(state, effects, context)
{
	for (const effect of effects)
	{
		if (
			context?.stop_on_job_removal &&
			!state.jobs.some(
				// Проверяет, осталась ли работа в состоянии.
				(job) => job.id === context.job.id,
			)
		)
		{
			return
		}
		if (context?.stop_on_status_removal && !state.active_statuses.includes(context.status))
		{
			return
		}
		try
		{
			EffectHandlers[effect.type](state, effect, context)
		}
		catch (error)
		{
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
export function validateAndApplyEffects(state, effects, context)
{
	try
	{
		EffectValidation.validateEffectList(effects)
		applyEffects(state, effects, context)
	}
	catch (error)
	{
		const source_id = context?.source?.id
		throw new Error(`${source_id ? `Источник ${source_id}: ` : ""}${error.message}`, {
			cause: error,
		})
	}
}

/**
 * Проверяет и исполняет один эффект с теми же правилами, что и список.
 * @param {GameStateData} state Изменяемое состояние.
 * @param {Object} effect Эффект.
 * @param {EntityContext} [context] Источник и текущие сущности.
 * @returns {void}
 */
export function applyEffect(state, effect, context)
{
	validateAndApplyEffects(state, [effect], context)
}
