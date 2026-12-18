// Решения из каталога; состояние хранит только счётчики использованных решений и изменённые кулдауны.

import {
	Registry,
	getDefinition,
	hasTag,
	resolveEntitySelector,
} from "../core/entities/registry.js"
import * as DecisionValidation from "../validation/decisions.js"
import * as Conditions from "./conditions.js"
import * as Effects from "./effects/effects.js"
import * as Timers from "./timers.js"

// Возвращает сохранённые счётчики либо независимые начальные значения без изменения состояния.
function getUsage(state, definition_id)
{
	return (
		state.decisions.find(
			// Находит запись использования по ID.
			(entry) => entry.id === definition_id,
		) ?? {
			id: definition_id,
			cooldown: 0,
			uses: 0,
			used_this_turn: false,
		}
	)
}

// Создаёт запись только при изменении фактов; общий счётчик runtime ID не используется.
function ensureUsageRecord(state, definition_id)
{
	const usage = getUsage(state, definition_id)
	if (!state.decisions.includes(usage))
	{
		state.decisions.push(usage)
	}
	return usage
}

// Проверяет определение каталога и соответствие его ID ключу.
function getValidatedDefinition(definition_id)
{
	const definition = getDefinition("decision", definition_id)
	DecisionValidation.validateDecisionDefinition(definition)
	if (definition.id !== definition_id)
	{
		throw new Error(`Решение ${definition_id}: id не совпадает с ключом каталога`)
	}
	return definition
}

// Проверяет видимость и остаток использований.
function isVisible(state, decision, usage)
{
	return (
		(decision.max_uses === -1 || usage.uses < decision.max_uses) &&
		Conditions.areAllMet(state, decision.is_visible_conditions ?? [], {
			source: decision,
			decision,
		})
	)
}

// Проверяет ожидание, использование в этом месяце и условия.
function isAvailable(state, decision, usage)
{
	return (
		usage.cooldown === 0 &&
		!usage.used_this_turn &&
		Conditions.areAllMet(state, decision.take_conditions ?? [], {
			source: decision,
			decision,
		})
	)
}

/**
 * Возвращает видимые решения в порядке каталога без изменения состояния и генератора.
 * decision содержит копию определения и текущие счётчики; причин отказа нет.
 * @returns {{decision: Object, is_available: boolean}[]}
 */
export function getOptions(state, { include_hidden = false } = {})
{
	const options = []
	for (const id of Object.keys(Registry.decision))
	{
		const decision = getValidatedDefinition(id)
		const usage = getUsage(state, id)
		const is_visible = isVisible(state, decision, usage)
		if (!is_visible && !include_hidden)
		{
			continue
		}
		options.push({
			...(include_hidden ? { is_visible } : {}),
			decision: { ...structuredClone(decision), ...usage },
			is_available: isAvailable(state, decision, usage),
		})
	}
	return options
}

/**
 * Повторно проверяет доступность, выполняет эффекты и затем сохраняет успешное использование.
 * Проверка фазы принадлежит публичному API. Технические ошибки выбрасываются без отката.
 * @returns {{success: boolean}}
 */
export function takeDecision(state, definition_id)
{
	const decision = getValidatedDefinition(definition_id)
	const usage = getUsage(state, definition_id)
	if (!isVisible(state, decision, usage) || !isAvailable(state, decision, usage))
	{
		return { success: false }
	}
	if (!Number.isSafeInteger(usage.uses + 1))
	{
		throw new Error(`Решение ${definition_id}: переполнение uses`)
	}
	Effects.validateAndApplyEffects(state, decision.take_effects ?? [], {
		source: decision,
		decision,
	})
	const saved = ensureUsageRecord(state, definition_id)
	saved.uses += 1
	saved.cooldown = decision.base_cooldown
	saved.used_this_turn = true
	return { success: true }
}

// Уменьшает кулдауны исходных записей и сбрасывает использование, сохраняя снимок месяца.
export function updateTimers(state, context)
{
	const sources = context?.read_state?.decisions ?? state.decisions
	for (const source of sources)
	{
		const usage = state.decisions.find(
			// Находит текущее использование по исходной записи.
			(entry) => entry.id === source.id,
		)
		if (!usage)
		{
			continue
		}
		usage.cooldown = Timers.calculateRemainingTurns(usage.cooldown, "add", -1)
		usage.used_this_turn = false
	}
}

// Выбирает определения, включая ещё не использованные и скрытые решения.
function selectDecisions(selector, context)
{
	selector = resolveEntitySelector("decision", selector, context)
	const ids = Object.keys(Registry.decision).filter(
		// Сравнивает ID или теги с селектором.
		(id) =>
		{
			if (Object.hasOwn(selector, "id"))
			{
				return id === selector.id
			}
			if (Object.hasOwn(selector, "definition_id"))
			{
				return id === selector.definition_id
			}
			return hasTag(getDefinition("decision", id), selector.tag)
		},
	)
	return ids.map(getValidatedDefinition)
}

// Устанавливает кулдаун, при необходимости создавая запись с нулевым числом использований.
export function setCooldown(state, selector, cooldown, context)
{
	DecisionValidation.validateDecisionCooldown(cooldown)
	for (const decision of selectDecisions(selector, context))
	{
		ensureUsageRecord(state, decision.id).cooldown = cooldown
	}
}

// Меняет только кулдаун: add/multiply, округление вниз и нижняя граница ноль.
export function changeCooldown(state, selector, mode, amount, context)
{
	Timers.calculateRemainingTurns(0, mode, amount)
	for (const decision of selectDecisions(selector, context))
	{
		const cooldown = Timers.calculateRemainingTurns(
			getUsage(state, decision.id).cooldown,
			mode,
			amount,
		)
		ensureUsageRecord(state, decision.id).cooldown = cooldown
	}
}
