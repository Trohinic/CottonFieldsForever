/**
 * Версионированное JSON-сохранение в localStorage. Сохраняет сид и позицию генератора,
 * ограничения сущностей, очередь и фазу. Загрузка восстанавливает поля единственного GameState.
 * Автосохранение — при входе в фазу player каждого нового января, после всех событий.
 */

/** @typedef {import("../core/game_state.js").GameStateData} GameStateData */

/**
 * Сериализует {version, state}; не включает определения defined-контента, DOM и вычисляемые коэффициенты.
 * @param {GameStateData} state Состояние между законченными действиями; resolving сохранять нельзя.
 * @returns {string} JSON сохранения.
 */
export function serializeGame(state) {}

/**
 * Проверяет JSON и версию, затем обновляет существующий объект без смены его ссылки; неизвестная версия — ошибка.
 * @param {GameStateData} state Единственное состояние для восстановления.
 * @param {string} serialized_save JSON сохранения.
 * @returns {void}
 */
export function restoreGame(state, serialized_save) {}

/**
 * Записывает сохранение; ошибки доступа и нехватки места передаются вызывающему коду.
 * @param {GameStateData} state Состояние.
 * @param {string} slot_key Ключ localStorage.
 * @returns {void}
 */
export function saveToStorage(state, slot_key) {}

/**
 * Читает и восстанавливает выбранный слот; отсутствие сохранения — ошибка.
 * @param {GameStateData} state Единственное состояние.
 * @param {string} slot_key Ключ localStorage.
 * @returns {void}
 */
export function loadFromStorage(state, slot_key) {}

/**
 * Проверяет январь и фазу player; вызывается один раз при завершении месячного перехода, не после каждого действия и не после загрузки.
 * @param {GameStateData} state Состояние.
 * @returns {boolean} Следует обновить автосохранение.
 */
export function shouldAutosave(state) {}
