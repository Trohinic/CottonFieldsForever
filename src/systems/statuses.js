/**
 * Жизненный цикл defined/dynamic статусов. Повторный ID заменяет статус и его срок.
 * Статус сначала виден игроку, затем действует на следующий месячный расчёт и лишь после него истекает.
 */

/** @typedef {import("../core/game_state.js").GameStateData} GameStateData */

/**
 * Добавляет или заменяет статус; сохраняет applied_turn для защиты новой версии от истечения старой.
 * @param {GameStateData} state Состояние.
 * @param {Object} status Ссылка {id} либо полное определение.
 * @returns {void}
 */
export function addStatus(state, status) {}

/**
 * Удаляет все статусы по тегу без on_expire_effects; те выполняются только при естественном истечении.
 * @param {GameStateData} state Состояние.
 * @param {string} tag Один тег либо all.
 * @returns {void}
 */
export function removeStatuses(state, tag) {}

/**
 * Применяет on_turn_effects исходных статусов до уменьшения срока; новые и заменённые в расчёте статусы ждут следующего месяца.
 * @param {GameStateData} state Состояние.
 * @param {Object} turn_scope Исходные статусы месяца.
 * @returns {void}
 */
export function processStatuses(state, turn_scope) {}

/**
 * После месячных эффектов уменьшает сроки, кроме -1; при нуле применяет on_expire_effects и удаляет именно исходную версию.
 * @param {GameStateData} state Состояние.
 * @param {Object} turn_scope Снимок с applied_turn исходных статусов.
 * @returns {void}
 */
export function expireStatuses(state, turn_scope) {}
