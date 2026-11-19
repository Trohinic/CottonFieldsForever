/** Видимость решений, ограничения использования и эффекты. Defined-решения имеют runtime-экземпляры, dynamic хранят полное определение. */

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
