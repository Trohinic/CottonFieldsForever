/**
 * Чистый сбор модификаторов зданий, статусов и работ: (base + сумма add) × произведение multiply.
 * Здания учитываются по amount; работы — только по assigned_slaves без усиления исходящих бонусов.
 * Модификатор работы не действует на работу-источник. Промежуточные коэффициенты не округляются.
 */

/** @typedef {import("../core/game_state.js").GameStateData} GameStateData */
/** @typedef {import("../core/registry.js").EntityContext} EntityContext */

/**
 * Собирает подходящие модификаторы с источниками, учитывая тег цели и исключение самой работы.
 * @param {GameStateData} state Состояние для чтения.
 * @param {string} modifier_type Тип modf_.
 * @param {Object} [target] Целевая сущность; отсутствует для общих показателей.
 * @param {EntityContext} [context] Снимок месяца при месячном расчёте.
 * @returns {Object[]} Нормализованные модификаторы.
 */
export function collectModifiers(state, modifier_type, target, context) {}

/**
 * Применяет отобранные модификаторы к базе без мутаций; конечное округление делает потребитель.
 * @param {GameStateData} state Состояние для чтения.
 * @param {string} modifier_type Тип показателя.
 * @param {number} base_value База формулы.
 * @param {Object} [target] Целевая сущность.
 * @param {EntityContext} [context] Контекст расчёта.
 * @returns {number} Значение с модификаторами.
 */
export function calculateModifiedValue(state, modifier_type, base_value, target, context) {}

/**
 * Масштабирует копию бонуса: add → amount × count, multiply → 1 + (amount − 1) × count.
 * @param {Object} modifier Исходный бонус.
 * @param {number} source_count Количество зданий либо назначенных рабов.
 * @returns {Object} Масштабированный бонус.
 */
export function scaleModifier(modifier, source_count) {}
