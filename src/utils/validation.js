/** Минимальная проверка контента и сохранений с понятными ошибками. Проверка всего каталога предусмотрена отдельной заготовкой в tests/effects.test.js. */

/**
 * Проверяет обязательные поля (включая description ответов), ссылки, типы примитивов
 * и безусловный доступный ответ события; неизвестные ID/type — ошибка.
 * @param {string} entity_kind Вид сущности.
 * @param {Object} definition Определение для проверки.
 * @param {Object} content_registry Каталоги для разрешения ссылок.
 * @returns {void}
 */
export function validateDefinition(entity_kind, definition, content_registry) {}

/**
 * Проверяет вложенные conditions/effects/modifiers, включая случайные ветви; не исполняет их.
 * @param {Object} definition Сущность с примитивами.
 * @param {Object} content_registry Каталоги известных сущностей.
 * @returns {void}
 */
export function validatePrimitives(definition, content_registry) {}

/**
 * Проверяет JSON-совместимость, границы фактов, глобальную уникальность runtime ID и общий id_counter, ссылки, очередь, фазу и состояние генератора перед загрузкой.
 * @param {Object} saved_state Прочитанное состояние.
 * @param {Object} content_registry Каталоги текущего контента.
 * @returns {void}
 */
export function validateSavedState(saved_state, content_registry) {}
