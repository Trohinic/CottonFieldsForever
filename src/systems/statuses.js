/**
 * Жизненный цикл defined/dynamic статусов. Повторный ID заменяет статус и его срок.
 * Модификаторы действуют сразу; месячные эффекты и сроки используют текущее состояние своей фазы.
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
 * Применяет on_turn_effects текущих действующих статусов до уменьшения срока.
 * @param {GameStateData} state Состояние.
 * @returns {void}
 */
export function processStatuses(state) {}

/**
 * После месячных эффектов уменьшает положительные turns_left текущих статусов; -1 не меняет.
 * Затем для всех статусов с turns_left = 0 выполняет on_expire_effects и удаление.
 * @param {GameStateData} state Состояние.
 * @returns {void}
 */
export function expireStatuses(state) {}
