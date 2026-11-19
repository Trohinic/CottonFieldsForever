/**
 * Мгновенные изменения GameState и случайные обёртки; списки выполняются строго по порядку.
 * Не масштабирует эффекты работ повторно. Зависимости для операций над сущностями передаёт core/game,
 * поэтому этот модуль не импортирует системы, которые сами применяют эффекты.
 */

/** @typedef {import("../core/game_state.js").GameStateData} GameStateData */
/** @typedef {import("../core/registry.js").EntityContext} EntityContext */

/** Будущая таблица type → обработчик(state, effect, context); пустая до связывания в initializeGame. */
export const EffectHandlers = {}

/**
 * Подключает обработчики всех типов без циклических импортов; тела обработчиков будут добавлены позже.
 * @param {Object<string, Function>} handlers Таблица операций над ресурсами и сущностями.
 * @returns {void}
 */
export function configureEffectHandlers(handlers) {}

/**
 * Применяет эффекты последовательно; после каждой мутации восстанавливает числовые границы и назначения.
 * @param {GameStateData} state Изменяемое состояние.
 * @param {Object[]} effects Список эффектов.
 * @param {EntityContext} [context] Источник и снимок месяца.
 * @returns {void}
 */
export function applyEffects(state, effects, context) {}

/**
 * Выполняет один эффект; случайные ветви используют только state.random_state. Неизвестный type — ошибка.
 * @param {GameStateData} state Изменяемое состояние.
 * @param {Object} effect Эффект с полем type.
 * @param {EntityContext} [context] Контекст применения.
 * @returns {void}
 */
export function applyEffect(state, effect, context) {}

/**
 * Вычисляет add/multiply с округлением конечного результата вниз; границы задаёт обработчик показателя.
 * @param {number} current_value Исходное значение.
 * @param {string} mode add или multiply.
 * @param {number} amount Величина изменения.
 * @returns {number} Целый результат.
 */
export function calculateChangedValue(current_value, mode, amount) {}
