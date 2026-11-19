/** Обработчики DOM-событий. Передают команды публичному API и обновляют интерфейс; игровых формул здесь нет. */

/**
 * Привязывает кнопки, слайдеры работ, окно события и меню сохранений к обработчикам.
 * @param {HTMLElement} root_element Корень приложения.
 * @returns {void}
 */
export function bindActions(root_element) {}

/**
 * Передаёт игровую команду в core/game и перерисовывает представление; ошибку показывает игроку.
 * @param {string} command Имя команды API.
 * @param {Object} payload Аргументы команды.
 * @param {HTMLElement} root_element Корень для обновления.
 * @returns {void}
 */
export function handleGameCommand(command, payload, root_element) {}

/**
 * Обрабатывает открытие меню, ручное сохранение и загрузку; журнал не предусмотрен.
 * @param {string} action open, close, save либо load.
 * @param {string} slot_key Слот localStorage для сохранения/загрузки.
 * @param {HTMLElement} root_element Корень приложения.
 * @returns {void}
 */
export function handleMenuAction(action, slot_key, root_element) {}
