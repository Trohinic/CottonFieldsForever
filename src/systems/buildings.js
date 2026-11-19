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
 * Списывает цену и создаёт работу с уникальным job_id, building_id и paid_money; ID выдаёт next_job_number.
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
 * Увеличивает amount одного экземпляра здания, синхронизирует общие работы и применяет on_build_effects.
 * @param {GameStateData} state Состояние.
 * @param {string} building_id ID определения.
 * @param {number} amount Положительное целое количество.
 * @returns {void}
 */
export function addBuilding(state, building_id, amount) {}

/**
 * Удаляет все здания по тегу, синхронизирует работы и освобождает лишние назначения; жильё не ограничивает slaves.
 * @param {GameStateData} state Состояние.
 * @param {string} tag Один тег либо all.
 * @returns {void}
 */
export function removeBuildings(state, tag) {}

/**
 * Обеспечивает по одной постоянной работе на ID, пока есть её здания-источники.
 * @param {GameStateData} state Состояние после изменения зданий.
 * @returns {void}
 */
export function syncBuildingJobs(state) {}

/**
 * Применяет on_turn_effects исходных зданий с учётом их количества, без тика новых зданий.
 * @param {GameStateData} state Состояние.
 * @param {Object} turn_scope Снимок источников месяца.
 * @returns {void}
 */
export function processBuildings(state, turn_scope) {}

/**
 * Точка формулы содержания: базовая цена × количество и modf_buildingUpkeep.
 * @param {GameStateData} state Состояние.
 * @param {EntityContext} [context] Контекст месяца.
 * @returns {number} Расход в центах, округлённый вниз.
 */
export function calculateBuildingUpkeep(state, context) {}
