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
 * Обрабатывает месячные эффекты и производство текущих работ; нулевые и удалённые работы пропускает.
 * @param {GameStateData} state Состояние.
 * @returns {void}
 */
export function processJobs(state) {}

/**
 * Применяет on_complete_effects достигших цели работ и удаляет их, освобождая рабов.
 * @param {GameStateData} state Состояние.
 * @returns {void}
 */
export function completeJobs(state) {}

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

/**
 * Добавляет defined-ссылку либо dynamic-работу; повторный активный ID — ошибка.
 * @param {import("../core/game_state.js").GameStateData} state Изменяемое состояние.
 * @param {Object} job Ссылка {id} либо полное определение.
 * @param {import("../core/registry.js").EntityContext} [context] Источник операции.
 * @returns {void}
 */
export function addJob(state, job, context) {
	throw new Error("addJob: операция ещё не реализована")
}

/**
 * Удаляет работы по тегу и освобождает назначения без возврата денег.
 * @param {import("../core/game_state.js").GameStateData} state Изменяемое состояние.
 * @param {string} tag Тег либо all.
 * @param {import("../core/registry.js").EntityContext} [context] Источник операции.
 * @returns {void}
 */
export function removeJobs(state, tag, context) {
	throw new Error("removeJobs: операция ещё не реализована")
}

/**
 * Меняет прогресс временных работ по порядку jobs, округляет и ограничивает; немедленно завершает достигшие цели работы с их эффектами.
 * @param {import("../core/game_state.js").GameStateData} state Изменяемое состояние.
 * @param {string} tag Тег либо all.
 * @param {string} mode add либо multiply.
 * @param {number} amount Прибавка либо множитель.
 * @param {import("../core/registry.js").EntityContext} [context] Источник операции.
 * @returns {void}
 */
export function changeJobProgress(state, tag, mode, amount, context) {
	throw new Error("changeJobProgress: операция ещё не реализована")
}

/**
 * Восстанавливает вместимость работ и снимает общий недостаток рабочих с конца jobs.
 * @param {import("../core/game_state.js").GameStateData} state Изменяемое состояние.
 * @param {import("../core/registry.js").EntityContext} [context] Источник операции.
 * @returns {void}
 */
export function reconcileAssignments(state, context) {
	throw new Error("reconcileAssignments: операция ещё не реализована")
}
