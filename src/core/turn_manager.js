/**
 * Порядок месячного расчёта, переходы фаз и общая фаза содержания.
 * Начало месяца фиксирует источники: новые работы, здания и статусы не получают месячного тика до следующего хода.
 * Январь 1866 — граница: сменить дату и фазу на finished, дальнейший расчёт не выполнять.
 */

/** @typedef {import("./game_state.js").GameStateData} GameStateData */

/**
 * Запускает месяц из player; выполняет фазы, затем открывает очередь событий либо ход игрока.
 * @param {GameStateData} state Единственное состояние игры.
 * @returns {void}
 */
export function advanceTurn(state) {}

/**
 * Фиксирует исходные источники, их количества и назначения для месячного расчёта.
 * @param {GameStateData} state Состояние до смены даты.
 * @returns {Object} Снимок источников и таймеров; не сохраняется и не изменяет state.
 */
export function createTurnScope(state) {}

/**
 * Завершает разбор событий: возвращает управление игроку и проверяет январское автосохранение.
 * @param {GameStateData} state Состояние с пустой очередью.
 * @returns {void}
 */
export function enterPlayerPhase(state) {}

/**
 * Проверяет календарную границу января 1866 без расчёта месяца.
 * @param {GameStateData} state Текущее состояние.
 * @returns {boolean} Игра достигла конца.
 */
export function isGameFinished(state) {}

/**
 * Точка формулы содержания рабов с modf_slaveUpkeep; жильё и долг не ограничивают число рабов.
 * @param {GameStateData} state Состояние.
 * @param {Object} turn_scope Контекст месяца.
 * @returns {number} Расход в центах, округлённый вниз.
 */
export function calculateSlaveUpkeep(state, turn_scope) {}

/**
 * Собирает денежный эффект содержания рабов и getBuildingUpkeepEffects в общий список,
 * затем применяет его через applyEffects; содержание зданий может менять разные показатели, деньги могут стать отрицательными.
 * @param {GameStateData} state Состояние.
 * @param {Object} turn_scope Источники расчётного месяца.
 * @returns {void}
 */
export function payMonthlyUpkeep(state, turn_scope) {}
