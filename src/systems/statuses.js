/**
 * Жизненный цикл defined/dynamic статусов. Повторный ID заменяет статус и его срок.
 * Статус сначала виден игроку, затем действует на следующий месячный расчёт и лишь после него истекает.
 */

/** @typedef {import("../core/game_state.js").GameStateData} GameStateData */

/**
 * Добавляет статус или заменяет его новым объектом с тем же ID и новым turns_left.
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
 * После месячных эффектов уменьшает turns_left только у исходных, не заменённых объектов; -1 не меняет.
 * Затем для всех статусов с turns_left = 0 выполняет on_expire_effects и удаление.
 * @param {GameStateData} state Состояние.
 * @param {Object} turn_scope Снимок со ссылками на исходные объекты статусов; замены определяются сравнением ссылок.
 * @returns {void}
 */
export function expireStatuses(state, turn_scope) {}
