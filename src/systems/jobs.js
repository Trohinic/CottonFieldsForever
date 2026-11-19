/**
 * Общие постоянные работы, временное производство и назначения рабов.
 * Здесь находятся точки будущих формул и масштабирование per_slave_*.
 * При сокращении рабочей силы назначения снимаются с конца jobs; при потере вместимости — с затронутой работы.
 */

/** @typedef {import("../core/game_state.js").GameStateData} GameStateData */
/** @typedef {import("../core/registry.js").EntityContext} EntityContext */

/**
 * Назначает целое число рабов с проверкой свободных рабов и вместимости; чужие назначения не меняет.
 * @param {GameStateData} state Состояние.
 * @param {string} job_id Уникальный ID работы.
 * @param {number} amount Новое назначение.
 * @returns {void}
 */
export function assignSlaves(state, job_id, amount) {}

/**
 * Освобождает превышение вместимости, затем снимает избыток суммарных назначений с конца списка.
 * @param {GameStateData} state Состояние после изменения рабов, зданий или модификаторов.
 * @returns {void}
 */
export function reconcileAssignments(state) {}

/**
 * Добавляет defined-ссылку или dynamic-работу с ID автора; постоянная работа с тем же ID повторно не создаётся.
 * Совпадение ID новой временной работы с активной работой — ошибка.
 * @param {GameStateData} state Состояние.
 * @param {Object} job Ссылка {id} или полное определение.
 * @returns {void}
 */
export function addJob(state, job) {}

/**
 * Удаляет все подходящие работы и освобождает назначения; отмена стройки с возвратом денег — отдельная операция buildings.
 * @param {GameStateData} state Состояние.
 * @param {string} tag Один тег либо all.
 * @returns {void}
 */
export function removeJobs(state, tag) {}

/**
 * Обрабатывает месячные эффекты и производство исходных работ; нулевые и удалённые работы пропускает.
 * @param {GameStateData} state Состояние.
 * @param {Object} turn_scope Снимок начала месяца.
 * @returns {void}
 */
export function processJobs(state, turn_scope) {}

/**
 * Применяет on_complete_effects достигших цели работ и удаляет их, освобождая рабов.
 * @param {GameStateData} state Состояние.
 * @param {Object} turn_scope Работы этого месячного расчёта.
 * @returns {void}
 */
export function completeJobs(state, turn_scope) {}

/**
 * Вычисляет вместимость; общая работа получает места от всех зданий через modf_jobCapacity.
 * @param {GameStateData} state Состояние.
 * @param {Object} job Работа.
 * @param {EntityContext} [context] Контекст формулы.
 * @returns {number} Вместимость, округлённая вниз.
 */
export function calculateJobCapacity(state, job, context) {}

/**
 * Точка формулы: общая BASE_PRODUCTION_PER_SLAVE × назначенные рабы × эффективность;
 * для стройки также modf_constructionSpeed. Собственного base_production у работы нет.
 * @param {GameStateData} state Состояние.
 * @param {Object} job Временная работа.
 * @param {EntityContext} [context] Контекст месяца.
 * @returns {number} Производство за месяц, округлённое вниз.
 */
export function calculateJobProduction(state, job, context) {}

/**
 * Готовит копию эффекта с учётом рабов и формулы эффективности. Для randomChance меняет только chance, ограничивая 0–100; награды ветвей не масштабирует. randomList сохраняет веса и награды.
 * @param {GameStateData} state Состояние для формулы.
 * @param {Object} job Работа-источник.
 * @param {Object} effect Исходный per_slave-эффект.
 * @param {EntityContext} [context] Контекст месяца.
 * @returns {Object} Подготовленный эффект без изменения определения.
 */
export function scaleJobEffect(state, job, effect, context) {}
