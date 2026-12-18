// Управление сеансом: доступ к командам, ошибки, завершение действий и автосохранение.
import * as Calendar from "../../utils/calendar.js"
import { GameState } from "./game_state.js"
import { GameRules } from "../constants.js"
import * as TurnManager from "../turn_manager.js"
import * as GameView from "../view/game_view.js"
import * as GameStateValidation from "../../validation/game_state.js"
import * as SaveStorage from "../saves/storage.js"

// Техническое состояние сеанса; не входит в GameState и не экспортируется.
const runtime = {
	initialized: false,
	debug: false,
	error: null,
	notice: null,
	annual_transition: false,
}

/**
 * Выбрасывает ожидаемый отказ без технической блокировки игры.
 * @param {string} code Стабильный код отказа.
 * @param {string} message Сообщение для игрока.
 * @param {{code: string, message: string}[]} [reasons] Причины для отображения в UI.
 * @returns {never}
 * @throws {Error} GameActionError с code, reasons и is_action_rejected.
 */
export function rejectAction(code, message, reasons = [GameView.createReason(code, message)])
{
	const error = new Error(message)
	Object.assign(error, {
		name: "GameActionError",
		code,
		reasons,
		is_action_rejected: true,
	})
	throw error
}

/**
 * Проверяет, что новая игра создана или сохранение успешно загружено.
 * @returns {void}
 * @throws {Error} Ожидаемый отказ NOT_INITIALIZED до запуска прохождения.
 */
export function requireInitialized()
{
	if (!runtime.initialized)
	{
		rejectAction("NOT_INITIALIZED", "Сначала начните новую игру или загрузите сохранение")
	}
}

/**
 * Проверяет инициализацию, отсутствие технического сбоя и разрешение команды.
 * @param {string} name Ключ разрешения из buildCommandPermissions.
 * @returns {void}
 * @throws {Error} Ожидаемый отказ с причинами недоступности команды.
 */
export function requirePermission(name)
{
	requireInitialized()
	if (runtime.error)
	{
		rejectAction("GAME_ERROR", "Загрузите сохранение или начните новую игру")
	}
	const permission = GameView.buildCommandPermissions(GameState, runtime)[name]
	if (!permission.is_available)
	{
		rejectAction(
			permission.reasons[0].code,
			permission.reasons
				.map(
					// Извлекает текст причины отказа.
					(item) => item.message,
				)
				.join("; "),
			permission.reasons,
		)
	}
}

/**
 * Запоминает технический сбой вне GameState и отменяет ожидающее автосохранение.
 * @param {string} action Название операции, в которой произошёл сбой.
 * @param {Error} error Исходная ошибка.
 * @returns {void}
 */
export function recordSessionFailure(action, error)
{
	runtime.error = {
		code: "TECHNICAL_ERROR",
		action,
		message: error.message,
		stack: error.stack ?? null,
	}
	runtime.annual_transition = false
}

/**
 * Обновляет фазу по очереди событий и проверяет состояние после игрового действия.
 * Завершённый переход в январь запускает автосохранение; ошибка записи становится уведомлением.
 * @returns {void}
 * @throws {Error} Техническая ошибка перехода фаз или проверки состояния.
 */
function finalizeGameAction()
{
	TurnManager.updatePhaseFromQueue(GameState)
	GameStateValidation.validateGameState(GameState)
	if (runtime.annual_transition && GameState.phase === "player")
	{
		runtime.annual_transition = false
		if (shouldAutosave(GameState))
		{
			try
			{
				SaveStorage.saveToStorage(GameState, GameRules.AUTOSAVE_KEY)
			}
			catch (error)
			{
				runtime.notice = {
					code: "AUTOSAVE_FAILED",
					message: `Не удалось выполнить автосохранение: ${error.message}`,
				}
			}
		}
	}
}

/**
 * Выполняет игровую команду и завершает обработку её результата.
 * Технический сбой блокирует команды без отката; ожидаемый отказ только передаётся UI.
 * @param {string} action Название команды для диагностики.
 * @param {function(): void} operation Операция изменения состояния.
 * @param {string|null} [permission="gameplay"] Разрешение; null оставляет только проверку инициализации.
 * @returns {void}
 * @throws {Error} Ожидаемый отказ или технический сбой операции.
 */
export function runGameAction(action, operation, permission = "gameplay")
{
	if (permission)
	{
		requirePermission(permission)
	}
	else
	{
		requireInitialized()
	}
	try
	{
		operation()
		finalizeGameAction()
	}
	catch (error)
	{
		if (!error.is_action_rejected)
		{
			recordSessionFailure(action, error)
		}
		throw error
	}
}

/**
 * Выполняет операцию хранилища/импорта, превращая ошибку в уведомление и ожидаемый отказ.
 * Не создаёт техническую блокировку и не снимает существующую; успех очищает уведомление.
 * @param {function(): void} operation Операция чтения, записи или восстановления данных.
 * @returns {void}
 * @throws {Error} Ожидаемый отказ SAVE_FAILED при ошибке операции.
 */
export function runStorageOperation(operation)
{
	try
	{
		const result = operation()
		runtime.notice = null
		return result
	}
	catch (error)
	{
		runtime.notice = { code: "SAVE_FAILED", message: error.message }
		rejectAction("SAVE_FAILED", error.message)
	}
}

/**
 * Проверяет текущее состояние перед сохранением или экспортом.
 * Некорректное состояние фиксируется как технический сбой, в отличие от ошибки записи.
 * @param {string} action Название операции для диагностики.
 * @returns {void}
 * @throws {Error} Ошибка проверки состояния.
 */
export function validateForSave(action)
{
	try
	{
		GameStateValidation.validateGameState(GameState)
	}
	catch (error)
	{
		recordSessionFailure(action, error)
		throw error
	}
}

/**
 * Проверяет доступность загрузки через обычное меню.
 * До инициализации и после технического сбоя разрешает восстановление без чтения повреждённого состояния.
 * @returns {void}
 * @throws {Error} Ожидаемый отказ при недоступности обычного меню.
 */
export function requireLoadPermission()
{
	// Повреждённое состояние может не позволять вычислить даже календарь и permissions.
	if (runtime.initialized && !runtime.error)
	{
		requirePermission("load")
	}
}

/**
 * Завершает успешную загрузку: отмечает запуск и очищает ошибку, уведомление и ожидание автосохранения.
 * Сохраняет настройку debug текущего сеанса; загрузка января не запускает повторную запись.
 * @returns {void}
 */
export function completeLoad(notice = null)
{
	Object.assign(runtime, {
		initialized: true,
		error: null,
		notice,
		annual_transition: false,
	})
}

/**
 * Возвращает независимые сведения сеанса для модели UI и публичных методов чтения.
 * Внутренние флаги инициализации и ожидания автосохранения остаются закрытыми.
 * @returns {{debug: boolean, error: Object|null, notice: Object|null}} Копия настроек и сообщений.
 */
export function getSessionSnapshot()
{
	return structuredClone({
		debug: runtime.debug,
		error: runtime.error,
		notice: runtime.notice,
	})
}

/**
 * Сбрасывает техническое состояние после успешной инициализации новой игры.
 * @param {boolean} debug Разрешить инструменты отладки в новом сеансе.
 * @returns {void}
 */
export function startSession(debug)
{
	completeLoad()
	runtime.debug = debug
}

/**
 * Отмечает завершение хода; январское автосохранение будет ждать конца очереди.
 * Вызывается после успешного advanceTurn, до общей обработки результата команды.
 * @returns {void}
 */
export function markTurnTransition()
{
	runtime.annual_transition = GameState.turn % 12 === 0
}

// API вызывает только после завершения перехода месяца, включая цепочку событий.
function shouldAutosave(state)
{
	return (
		state.phase === "player" && state.turn > 0 && Calendar.getCalendarDate(state.turn).month === 1
	)
}
