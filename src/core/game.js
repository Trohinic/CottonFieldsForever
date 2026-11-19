/**
 * Публичный API единственного прохождения. Связывает системы и обработчики эффектов,
 * проверяет фазу перед командами UI и приводит назначения в допустимое состояние после мутаций.
 * Не содержит DOM. Подключение зависимостей выполняется внутри будущей initializeGame, без кода запуска в модуле.
 */

/**
 * Подготавливает GameState, сид и обработчики эффектов; стартовые здания/работы задаются автором позднее.
 * @param {number} seed Начальный сид.
 * @returns {void}
 */
export function initializeGame(seed) {}

/**
 * Возвращает данные панелей и доступности команд без мутаций и случайных бросков.
 * @returns {Object} Модель интерфейса, включая прогнозы, статусы и текущее событие.
 */
export function getGameView() {}

/**
 * Выполняет разрешённую команду через системы; события блокируют обычные действия.
 * @param {string} command Имя: nextMonth, assignSlaves, startConstruction, cancelConstruction, takeDecision, chooseEventOption.
 * @param {Object} payload Аргументы выбранной команды.
 * @returns {void}
 */
export function executeCommand(command, payload) {}

/**
 * Восстанавливает тот же объект GameState из выбранного слота и проверяет его структуру.
 * @param {string} slot_key Ключ localStorage.
 * @returns {void}
 */
export function loadGame(slot_key) {}

/**
 * Сохраняет прохождение в выбранный слот между законченными действиями, включая фазу events.
 * @param {string} slot_key Ключ localStorage.
 * @returns {void}
 */
export function saveGame(slot_key) {}
