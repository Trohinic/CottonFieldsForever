/** Рендер готовой модели из core/game без изменения GameState и без случайности. Статусы внизу, событие поверх панелей, сохранения в меню. */

/**
 * Обновляет показатели, работы, здания, решения, статусы, окно события и состояние завершения игры.
 * Недоступные решения сохраняет в списке и показывает тёмными по is_dimmed; нажатие запрещено.
 * @param {HTMLElement} root_element Корень приложения.
 * @param {Object} view Модель getGameView().
 * @returns {void}
 */
export function renderGame(root_element, view) {}

/**
 * Показывает первое событие как блокирующее окно либо скрывает окно при пустой очереди.
 * Для события и каждого видимого ответа выводит массив icon перед name, затем description; отсутствие icon означает [].
 * @param {HTMLElement} root_element Корень приложения.
 * @param {Object|null} event_view Событие с видимыми ответами и их доступностью.
 * @returns {void}
 */
export function renderEvent(root_element, event_view) {}

/**
 * Показывает меню с ручным слотом и январским автосохранением.
 * @param {HTMLElement} root_element Корень приложения.
 * @param {boolean} is_open Видимость меню.
 * @returns {void}
 */
export function renderMenu(root_element, is_open) {}

/**
 * Выводит понятную ошибку действия или данных без изменения игры.
 * @param {HTMLElement} root_element Корень приложения.
 * @param {string} message Сообщение ошибки.
 * @returns {void}
 */
export function renderError(root_element, message) {}
