/** Решения из каталога; состояние хранит только счётчики использованных решений и изменённые кулдауны. */

import {
	Registry,
	getDefinition,
	hasTag,
	resolveEntitySelector,
} from "../core/registry.js"
import {
	validateDecisionDefinition,
	validateDecisionCooldown,
} from "../validation/decisions.js"
import { checkConditions } from "./conditions.js"
import { applyEffects } from "./effects.js"
import { changeTimer } from "./timers.js"

/** Возвращает сохранённые счётчики либо независимые начальные значения без изменения состояния. */
function getUsage(state, id) {
	return (
		state.decisions.find((entry) => entry.id === id) ?? {
			id,
			cooldown: 0,
			uses: 0,
			used_this_turn: false,
		}
	)
}

/** Создаёт запись только при изменении фактов; общий счётчик runtime ID не используется. */
function saveUsage(state, id) {
	const usage = getUsage(state, id)
	if (!state.decisions.includes(usage)) state.decisions.push(usage)
	return usage
}

/** Проверяет определение каталога и соответствие его ID ключу. */
function getDecision(id) {
	const definition = getDefinition("decision", id)
	validateDecisionDefinition(definition)
	if (definition.id !== id)
		throw new Error(`Решение ${id}: id не совпадает с ключом каталога`)
	return definition
}

function isVisible(state, decision, usage) {
	return (
		(decision.max_uses === -1 || usage.uses < decision.max_uses) &&
		checkConditions(state, decision.is_visible_conditions ?? [], {
			source: decision,
			decision,
		})
	)
}

function isAvailable(state, decision, usage) {
	return (
		usage.cooldown === 0 &&
		!usage.used_this_turn &&
		checkConditions(state, decision.take_conditions ?? [], {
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
export function getDecisionOptions(state, { include_hidden = false } = {}) {
	const options = []
	for (const id of Object.keys(Registry.decision)) {
		const decision = getDecision(id)
		const usage = getUsage(state, id)
		const is_visible = isVisible(state, decision, usage)
		if (!is_visible && !include_hidden) continue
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
export function takeDecision(state, decision_id) {
	const decision = getDecision(decision_id)
	const usage = getUsage(state, decision_id)
	if (
		!isVisible(state, decision, usage) ||
		!isAvailable(state, decision, usage)
	)
		return { success: false }
	if (!Number.isSafeInteger(usage.uses + 1))
		throw new Error(`Решение ${decision_id}: переполнение uses`)
	applyEffects(state, decision.take_effects ?? [], {
		source: decision,
		decision,
	})
	const saved = saveUsage(state, decision_id)
	saved.uses += 1
	saved.cooldown = decision.base_cooldown
	saved.used_this_turn = true
	return { success: true }
}

/** Уменьшает кулдауны исходных записей и сбрасывает использование, сохраняя снимок месяца. */
export function updateDecisionTimers(state, context) {
	const sources = context?.read_state?.decisions ?? state.decisions
	for (const source of sources) {
		const usage = state.decisions.find((entry) => entry.id === source.id)
		if (!usage) continue
		usage.cooldown = changeTimer(usage.cooldown, "add", -1)
		usage.used_this_turn = false
	}
}

/** Добавление и dynamic-решения отложены: доступностью управляют условия каталога. */
export function addDecision(state, decision, context) {
	throw new Error("addDecision: операция ещё не реализована")
}

/** Удаление решений отложено; исчерпанные и невидимые решения сохраняют свои счётчики. */
export function removeDecisions(state, selector, context) {
	throw new Error("removeDecisions: операция ещё не реализована")
}

/** Выбирает определения, включая ещё не использованные и скрытые решения. */
function selectDecisions(selector, context) {
	selector = resolveEntitySelector("decision", selector, context)
	const ids = Object.keys(Registry.decision).filter((id) => {
		if (Object.hasOwn(selector, "id")) return id === selector.id
		if (Object.hasOwn(selector, "definition_id"))
			return id === selector.definition_id
		return hasTag(getDefinition("decision", id), selector.tag)
	})
	return ids.map(getDecision)
}

/** Устанавливает кулдаун, при необходимости создавая запись с нулевым числом использований. */
export function setDecisionCooldown(state, selector, cooldown, context) {
	validateDecisionCooldown(cooldown)
	for (const decision of selectDecisions(selector, context))
		saveUsage(state, decision.id).cooldown = cooldown
}

/** Меняет только кулдаун: add/multiply, округление вниз и нижняя граница ноль. */
export function changeDecisionCooldown(state, selector, mode, amount, context) {
	changeTimer(0, mode, amount)
	for (const decision of selectDecisions(selector, context)) {
		const cooldown = changeTimer(
			getUsage(state, decision.id).cooldown,
			mode,
			amount,
		)
		saveUsage(state, decision.id).cooldown = cooldown
	}
}
