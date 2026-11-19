/**
 * Мгновенные изменения GameState и случайные обёртки. Для каждого числового показателя
 * в списке сначала суммируются add, затем применяются multiply; порядок этих записей не влияет на результат.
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
 * Группирует числовые эффекты по конкретным показателям после разрешения тегов:
 * (исходное значение + сумма add) × произведение multiply. Округляет и ограничивает только итог.
 * Затем выполняет операции без mode в исходном порядке; вложенные списки образуют отдельные группы.
 * После завершённой числовой группы и операций над сущностями восстанавливает допустимые назначения.
 * @param {GameStateData} state Изменяемое состояние.
 * @param {Object[]} effects Список эффектов.
 * @param {EntityContext} [context] Источник и снимок месяца.
 * @returns {void}
 */
export function applyEffects(state, effects, context) {}

/**
 * Выполняет один эффект; числовой передаёт в applyEffects как список из одного элемента.
 * Случайная обёртка выбирает ветвь через state.random_state и передаёт выбранный список в applyEffects.
 * Неизвестный type — ошибка.
 * @param {GameStateData} state Изменяемое состояние.
 * @param {Object} effect Эффект с полем type.
 * @param {EntityContext} [context] Контекст применения.
 * @returns {void}
 */
export function applyEffect(state, effect, context) {}

/**
 * Вычисляет (current_value + сумма add) × произведение multiply по одной группе показателя.
 * Округляет только конечный результат вниз; границы задаёт обработчик показателя после расчёта.
 * @param {number} current_value Исходное значение.
 * @param {Object[]} effects Числовые эффекты add/multiply, относящиеся к одному конкретному показателю.
 * @returns {number} Целый результат.
 */
export function calculateChangedValue(current_value, effects) {}
