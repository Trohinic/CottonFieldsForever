/** Чистые проверки условий: не изменяют состояние, не используют случайность и безопасны для UI. Отдельные обработчики типов появятся позже. */

/** @typedef {import("../core/game_state.js").GameStateData} GameStateData */
/** @typedef {import("../core/registry.js").EntityContext} EntityContext */

/**
 * Проверяет список как implicit all; пустой список истинен.
 * @param {GameStateData} state Состояние для чтения.
 * @param {Object[]} conditions Условия.
 * @param {EntityContext} [context] Источник и текущие сущности.
 * @returns {boolean} Все условия выполнены.
 */
export function checkConditions(state, conditions, context) {}

/**
 * Проверяет один тип, включая all/any/not; неизвестный type — ошибка.
 * @param {GameStateData} state Состояние для чтения.
 * @param {Object} condition Условие с полем type.
 * @param {EntityContext} [context] Контекст проверки.
 * @returns {boolean} Результат.
 */
export function checkCondition(state, condition, context) {}

/**
 * Находит самое недавнее завершённое событие для условий истории; не зависит от системы генерации событий.
 * @param {GameStateData} state Состояние для чтения.
 * @param {{event_id?: string, tag?: string}} selector Ровно один критерий; all — любой тег.
 * @returns {Object|null} Последняя запись или null.
 */
export function findLatestEvent(state, selector) {}
