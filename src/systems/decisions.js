/** Видимость решений, ограничения использования и эффекты. Defined-решения имеют runtime-экземпляры, dynamic хранят полное определение. */

/** @typedef {import("../core/game_state.js").GameStateData} GameStateData */

/**
 * Возвращает видимые решения с проверкой условий, used_this_turn, cooldown и max_uses.
 * @param {GameStateData} state Состояние для чтения.
 * @returns {Object[]} Модели решений с доступностью и причинами запрета.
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
 * Добавляет dynamic-решение с cooldown = 0, uses = 0 и used_this_turn = false; повторный активный ID — ошибка.
 * @param {GameStateData} state Состояние.
 * @param {Object} decision Полное определение.
 * @returns {void}
 */
export function addDecision(state, decision) {}

/**
 * Удаляет все сохранённые решения по тегу; не изменяет каталог определений.
 * @param {GameStateData} state Состояние.
 * @param {string} tag Один тег либо all.
 * @returns {void}
 */
export function removeDecisions(state, tag) {}

/**
 * Уменьшает исходные cooldown не ниже нуля и сбрасывает used_this_turn; новые таймеры месяца не тикают.
 * @param {GameStateData} state Состояние.
 * @param {Object} turn_scope Снимок таймеров начала месяца.
 * @returns {void}
 */
export function updateDecisionTimers(state, turn_scope) {}
