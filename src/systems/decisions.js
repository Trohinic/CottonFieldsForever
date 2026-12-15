/** Видимость решений, ограничения использования и эффекты. Defined-решения имеют runtime-экземпляры, dynamic хранят полное определение. */

import { matchesEntitySelector, resolveEntitySelector } from "../core/registry.js"
import { changeTimer } from "./timers.js"

/** @typedef {import("../core/game_state.js").GameStateData} GameStateData */

/**
 * Отбирает решения только по is_visible_conditions; доступность проверяет отдельно.
 * Кулдаун и used_this_turn не скрывают решение: оно остаётся видимым, тёмным и неактивным.
 * @param {GameStateData} state Состояние для чтения.
 * @returns {{decision: Object, is_available: boolean, is_dimmed: boolean, reasons: string[]}[]} Модели решений; is_dimmed отмечает недоступные действия.
 */
export function getDecisionOptions(state) {}

/**
 * Применяет take_effects, увеличивает uses, ставит used_this_turn и base_cooldown; повторно проверяет доступность.
 * @param {GameStateData} state Состояние.
 * @param {string} decision_id ID решения.
 * @returns {void}
 */
export function takeDecision(state, decision_id) {}

/**
 * Уменьшает текущие cooldown не ниже нуля и сбрасывает used_this_turn.
 * @param {GameStateData} state Состояние.
 * @returns {void}
 */
export function updateDecisionTimers(state) {}

/**
 * Контракт добавления: независимый id из общего счётчика, исходный definition_id, полное dynamic-определение либо defined-ссылка.
 * @param {import("../core/game_state.js").GameStateData} state Изменяемое состояние.
 * @param {Object} decision Полное определение либо {definition_id}.
 * @param {import("../core/registry.js").EntityContext} [context] Источник операции.
 * @returns {void}
 */
export function addDecision(state, decision, context) {
	throw new Error("addDecision: операция ещё не реализована")
}

/**
 * Удаляет решения по id, definition_id или тегу.
 * @param {import("../core/game_state.js").GameStateData} state Изменяемое состояние.
 * @param {Object} selector Ровно одно из id/definition_id/tag; id: self использует текущий контекст.
 * @param {import("../core/registry.js").EntityContext} [context] Источник операции.
 * @returns {void}
 */
export function removeDecisions(state, selector, context) {
	throw new Error("removeDecisions: операция ещё не реализована")
}

/**
 * Устанавливает кулдаун выбранных решений; реализация отдельным этапом.
 * @param {import("../core/game_state.js").GameStateData} state Изменяемое состояние.
 * @param {Object} selector Выбор id/definition_id/tag.
 * @param {number} cooldown Неотрицательный срок.
 * @param {import("../core/registry.js").EntityContext} [context] Источник операции.
 * @returns {void}
 */
export function setDecisionCooldown(state, selector, cooldown, context) {
	throw new Error("setDecisionCooldown: операция ещё не реализована")
}

/** Меняет только текущий cooldown, сохраняя used_this_turn и счётчик использований. */
export function changeDecisionCooldown(state, selector, mode, amount, context) {
	selector = resolveEntitySelector("decision", selector, context)
	changeTimer(0, mode, amount)
	for (const decision of state.decisions.filter((entry) => matchesEntitySelector("decision", entry, selector))) {
		decision.cooldown = changeTimer(decision.cooldown, mode, amount)
	}
}
