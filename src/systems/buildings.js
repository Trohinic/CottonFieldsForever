/**
 * Каталог доступного строительства, количество зданий и динамические строительные работы.
 * Глобальный лимит включает завершённые здания и стройки. Первая постройка открывает общую работу,
 * следующие увеличивают её вместимость модификаторами; потеря последнего источника закрывает работу.
 */

/** @typedef {import("../core/game_state.js").GameStateData} GameStateData */
/** @typedef {import("../core/registry.js").EntityContext} EntityContext */

/**
 * Возвращает видимые здания с доступностью и причинами запрета строительства.
 * @param {GameStateData} state Состояние для чтения.
 * @returns {Object[]} Модели кнопок зданий.
 */
export function getBuildingOptions(state) {}

/**
 * Проверяет деньги, build_conditions, слоты, общий и индивидуальный лимиты с учётом строек.
 * @param {GameStateData} state Состояние.
 * @param {string} building_id ID определения.
 * @returns {{allowed: boolean, reasons: string[]}} Результат проверки.
 */
export function checkConstruction(state, building_id) {}

/**
 * Списывает цену и создаёт работу с job_id, building_id и paid_money.
 * ID содержит вид здания и номер от amount + 1; занятые активными работами номера пропускаются.
 * @param {GameStateData} state Состояние.
 * @param {string} building_id ID здания.
 * @returns {void}
 */
export function startConstruction(state, building_id) {}

/**
 * Удаляет стройку, освобождает рабов и возвращает floor(paid_money × 0.5), независимо от прогресса.
 * @param {GameStateData} state Состояние.
 * @param {string} job_id ID строительной работы.
 * @returns {void}
 */
export function cancelConstruction(state, job_id) {}

/**
 * Обеспечивает по одной постоянной работе на ID, пока есть её здания-источники.
 * @param {GameStateData} state Состояние после изменения зданий.
 * @returns {void}
 */
export function syncBuildingJobs(state) {}

/**
 * Применяет on_turn_effects текущих зданий с учётом их количества.
 * @param {GameStateData} state Состояние.
 * @returns {void}
 */
export function processBuildings(state) {}

/**
 * Готовит upkeep_effects текущих зданий с учётом amount и modf_buildingUpkeep, не меняя определения.
 * Для add масштабирует amount, для multiply — отклонение от единицы, для randomChance — только шанс.
 * @param {GameStateData} state Состояние.
 * @param {EntityContext} [context] Контекст месяца.
 * @returns {Object[]} Общий список подготовленных эффектов содержания, без применения и раннего округления.
 */
export function getBuildingUpkeepEffects(state, context) {}

/**
 * Добавляет готовые здания, синхронизирует работы и восстанавливает назначения.
 * @param {import("../core/game_state.js").GameStateData} state Изменяемое состояние.
 * @param {string} building_id ID defined-здания.
 * @param {number} amount Количество экземпляров.
 * @param {import("../core/registry.js").EntityContext} [context] Источник операции.
 * @returns {void}
 */
export function addBuilding(state, building_id, amount, context) {
	throw new Error("addBuilding: операция ещё не реализована")
}

/**
 * Удаляет здания по тегу без возврата денег, синхронизирует работы и назначения.
 * @param {import("../core/game_state.js").GameStateData} state Изменяемое состояние.
 * @param {string} tag Тег либо all.
 * @param {import("../core/registry.js").EntityContext} [context] Источник операции.
 * @returns {void}
 */
export function removeBuildings(state, tag, context) {
	throw new Error("removeBuildings: операция ещё не реализована")
}
