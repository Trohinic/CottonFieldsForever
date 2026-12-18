// Синхронный публичный API одного прохождения. Нет DOM, подписок и запуска при импорте.
import * as GameSession from "./session/game_session.js"
import { GameState } from "./session/game_state.js"
import { createNewGameState } from "./session/new_game.js"
import { GameRules } from "./constants.js"
import { resolveEntity } from "./entities/registry.js"
import * as TurnManager from "./turn_manager.js"
import * as Jobs from "../systems/jobs.js"
import * as Buildings from "../systems/buildings.js"
import * as Decisions from "../systems/decisions.js"
import * as Events from "../systems/events.js"
import * as Effects from "../systems/effects/effects.js"
import * as EffectValidation from "../validation/effects.js"
import * as GameStateValidation from "../validation/game_state.js"
import * as GameView from "./view/game_view.js"
import * as SaveStorage from "./saves/storage.js"
import * as SaveSerialization from "./saves/serialization.js"

/**
 * Создаёт новую игру из стартового набора, сохраняя ссылку на GameState.
 * Сбрасывает блокировку, уведомления и ожидание автосохранения после успешной проверки старта.
 * @param {number} [seed=Date.now()] Безопасный целый сид; по умолчанию зависит от времени запуска.
 * @param {Object} [options] Настройки текущего сеанса.
 * @param {boolean} [options.debug=false] Разрешить выполнение эффектов и чтение отладочного снимка.
 * @returns {void}
 * @throws {Error} Неверные аргументы или ошибка стартового набора.
 */
export function initializeGame(seed = Date.now(), { debug = false } = {})
{
	if (typeof debug !== "boolean")
	{
		GameSession.rejectAction("INVALID_ARGUMENT", "debug должен быть boolean")
	}
	if (!Number.isSafeInteger(seed))
	{
		GameSession.rejectAction("INVALID_ARGUMENT", "seed должен быть безопасным целым числом")
	}
	const state = createNewGameState(seed)
	GameStateValidation.validateGameState(state)
	for (const key of Object.keys(GameState))
	{
		delete GameState[key]
	}
	Object.assign(GameState, state)
	GameSession.startSession(debug)
}

/**
 * Строит независимую модель UI без изменения игровых фактов и генератора случайности.
 * Сбой построения блокирует команды; UI сохраняет последний успешный экран.
 * @returns {Object} Панели, показатели, прогнозы, разрешения, событие и сообщения сеанса.
 * @throws {Error} Игра не инициализирована или модель не может быть построена.
 */
export function getGameView()
{
	GameSession.requireInitialized()
	try
	{
		return GameView.buildGameView(GameState, GameSession.getSessionSnapshot())
	}
	catch (error)
	{
		GameSession.recordSessionFailure("getGameView", error)
		throw error
	}
}

/**
 * Возвращает копию технической ошибки, даже до запуска или при сбое построения модели.
 * @returns {{code: string, action: string, message: string}|null} Ошибка либо null при отсутствии блокировки.
 */
export function getGameError()
{
	return GameSession.getSessionSnapshot().error
}

// Независимые диагностические данные доступны без debug и проверки корректности состояния.
export function getDiagnosticReport()
{
	return structuredClone({ state: GameState, session: GameSession.getSessionSnapshot() })
}

/**
 * Завершает текущий ход и продвигает календарь.
 * Доступно в player до конца игры; январское автосохранение ждёт завершения всей очереди.
 * @returns {void}
 * @throws {Error} Команда недоступна или расчёт хода завершился техническим сбоем.
 */
export function nextTurn()
{
	GameSession.runGameAction(
		"nextTurn",
		// Выполняет ход и отмечает переход для автосохранения.
		() =>
		{
			TurnManager.advanceTurn(GameState)
			GameSession.markTurnTransition()
		},
	)
}

/**
 * Устанавливает назначение работников в фазе player.
 * Превышение вместимости или доступной численности отклоняется целиком, без ограничения запроса.
 * @param {string} instance_id Runtime ID активной работы.
 * @param {number} amount Новое неотрицательное целое назначение, а не прибавка к текущему.
 * @returns {void}
 * @throws {Error} Команда недоступна, работа отсутствует или назначение недопустимо.
 */
export function assignSlaves(instance_id, amount)
{
	GameSession.runGameAction(
		"assignSlaves",
		// Проверяет работу и передаёт назначение системе.
		() =>
		{
			const job = GameState.jobs.find(
				// Ищет назначаемую работу по ID экземпляра.
				(entry) => entry.id === instance_id,
			)
			if (!job)
			{
				GameSession.rejectAction("JOB_NOT_FOUND", "Работа больше не существует")
			}
			if (!Number.isSafeInteger(amount) || amount < 0)
			{
				GameSession.rejectAction(
					"INVALID_ASSIGNMENT",
					"Назначение должно быть неотрицательным целым",
				)
			}
			const capacity = Jobs.calculateJobCapacity(GameState, job)
			if (
				amount > Jobs.getFreeSlaves(GameState) + job.assigned_slaves ||
				(capacity !== -1 && amount > capacity)
			)
			{
				GameSession.rejectAction(
					"ASSIGNMENT_LIMIT",
					"Недостаточно свободных работников или мест на работе",
				)
			}
			Jobs.assignSlaves(GameState, instance_id, amount)
		},
	)
}

/**
 * Запускает стройку в player после проверки условий, денег и строительных лимитов.
 * @param {string} definition_id ID определения здания в каталоге.
 * @returns {void}
 * @throws {Error} Строительство недоступно или определение/операция содержит техническую ошибку.
 */
export function startConstruction(definition_id)
{
	GameSession.runGameAction(
		"startConstruction",
		// Проверяет возможность стройки и запускает её.
		() =>
		{
			const check = Buildings.checkConstructionAvailability(GameState, definition_id)
			if (!check.allowed)
			{
				GameSession.rejectAction(
					"CONSTRUCTION_UNAVAILABLE",
					check.reasons.join("; "),
					check.reasons.map(
						// Присваивает причине отказа код CONSTRUCTION_UNAVAILABLE.
						(message) => GameView.createReason("CONSTRUCTION_UNAVAILABLE", message),
					),
				)
			}
			Buildings.startConstruction(GameState, definition_id)
		},
	)
}

/**
 * Проверяет наличие временной работы, которую можно отменить.
 * @param {string} instance_id Runtime ID работы.
 * @param {boolean} [construction=false] Дополнительно требовать тег construction.
 * @returns {void}
 * @throws {Error} Ожидаемый отказ JOB_NOT_CANCELLABLE при отсутствии подходящей работы.
 */
function requireTemporaryJob(instance_id, construction = false)
{
	const job = GameState.jobs.find(
		// Ищет отменяемую работу.
		(entry) => entry.id === instance_id,
	)
	if (
		!job ||
		job.mode !== "temporary" ||
		(construction && !resolveEntity("job", job).tags.includes("construction"))
	)
	{
		GameSession.rejectAction("JOB_NOT_CANCELLABLE", "Нет подходящей временной работы")
	}
}
/**
 * Отменяет временную работу в player, освобождая работников и возвращая половину оплаты.
 * Эффекты завершения отменённой работы не выполняются.
 * @param {string} instance_id Runtime ID временной работы.
 * @returns {void}
 * @throws {Error} Команда/отмена недоступна или операция завершилась техническим сбоем.
 */
export function cancelTemporaryJob(instance_id)
{
	GameSession.runGameAction(
		"cancelTemporaryJob",
		// Проверяет тип работы перед отменой.
		() =>
		{
			requireTemporaryJob(instance_id)
			Jobs.cancelTemporaryJob(GameState, instance_id)
		},
	)
}
/**
 * Отменяет временную стройку в player с освобождением работников и возвратом половины оплаты.
 * @param {string} instance_id Runtime ID строительной работы, а не ID здания.
 * @returns {void}
 * @throws {Error} Команда недоступна, работа не является стройкой или произошёл технический сбой.
 */
export function cancelConstruction(instance_id)
{
	GameSession.runGameAction(
		"cancelConstruction",
		// Проверяет строительную работу перед отменой.
		() =>
		{
			requireTemporaryJob(instance_id, true)
			Buildings.cancelConstruction(GameState, instance_id)
		},
	)
}
/**
 * Сносит один готовый экземпляр здания в player и возвращает половину его цены.
 * Система зданий обновляет связанные работы и допустимые назначения.
 * @param {string} instance_id Runtime ID записи готового здания, а не ID определения.
 * @returns {void}
 * @throws {Error} Команда недоступна, здание отсутствует или снос завершился техническим сбоем.
 */
export function demolishBuilding(instance_id)
{
	GameSession.runGameAction(
		"demolishBuilding",
		// Проверяет существование здания и запускает снос.
		() =>
		{
			if (
				!GameState.buildings.some(
					// Проверяет ID сносимой записи.
					(building) => building.id === instance_id,
				)
			)
			{
				GameSession.rejectAction("BUILDING_NOT_FOUND", "Нет готового здания")
			}
			Buildings.demolish(GameState, instance_id)
		},
	)
}
/**
 * Выполняет доступное решение в player с повторной проверкой его условий и ограничений.
 * События, добавленные эффектами решения, переводят игру в events после завершения действия.
 * @param {string} definition_id ID определения решения в каталоге.
 * @returns {void}
 * @throws {Error} Команда/решение недоступно или его выполнение завершилось техническим сбоем.
 */
export function takeDecision(definition_id)
{
	GameSession.runGameAction(
		"takeDecision",
		// Преобразует отказ системы решений в ошибку команды.
		() =>
		{
			if (!Decisions.takeDecision(GameState, definition_id).success)
			{
				GameSession.rejectAction("DECISION_UNAVAILABLE", "Решение сейчас недоступно")
			}
		},
	)
}

/**
 * Выбирает ответ текущего события в events, затем продолжает обработку очереди.
 * Проверка runtime ID защищает от запоздалых кликов по предыдущему событию.
 * @param {string} event_instance_id Runtime ID первого события очереди.
 * @param {string} option_id ID видимого доступного ответа этого события.
 * @returns {void}
 * @throws {Error} Неверная фаза, устаревшее событие, недоступный ответ или технический сбой эффектов.
 */
export function chooseEventOption(event_instance_id, option_id)
{
	GameSession.requireInitialized()
	if (GameSession.getSessionSnapshot().error)
	{
		GameSession.rejectAction("GAME_ERROR", "Загрузите сохранение или начните новую игру")
	}
	if (GameState.phase !== "events")
	{
		GameSession.rejectAction("WRONG_PHASE", "Сейчас нет открытого события")
	}
	GameSession.runGameAction(
		"chooseEventOption",
		// Проверяет актуальность события перед ответом.
		() =>
		{
			if (GameState.event_queue[0]?.id !== event_instance_id)
			{
				GameSession.rejectAction("STALE_EVENT", "Это событие уже не является текущим")
			}
			if (!Events.chooseEventOption(GameState, option_id).success)
			{
				GameSession.rejectAction("OPTION_UNAVAILABLE", "Ответ сейчас недоступен")
			}
		},
		null,
	)
}

/**
 * Сохраняет проверенное прохождение в именованный ручной слот из фазы player.
 * Имя по умолчанию содержит игровую дату и время записи; ручная перезапись автослота запрещена.
 * @param {string} [slot_name] Непустое имя ручного слота; повторное имя заменяет его содержимое.
 * @returns {void}
 * @throws {Error} Сохранение недоступно, состояние некорректно или запись не удалась.
 */
export function saveGame(slot_name)
{
	GameSession.requirePermission("save")
	if (slot_name === GameRules.AUTOSAVE_KEY)
	{
		GameSession.rejectAction("RESERVED_SLOT", "Автослот обновляется только при завершении года")
	}
	GameSession.validateForSave("saveGame")
	GameSession.runStorageOperation(
		// Записывает состояние с заданным или созданным именем.
		() => SaveStorage.saveToStorage(GameState, slot_name ?? SaveStorage.createSaveName(GameState)),
	)
}

/**
 * Загружает слот с полной проверкой, сохраняя ссылку на GameState.
 * Разрешено до запуска, в player и при восстановлении после сбоя из любой фазы.
 * @param {string} slot_name Имя ручного слота либо GameRules.AUTOSAVE_KEY.
 * @param {{debug?: boolean}} [options] Необязательная настройка отладки сеанса при автозагрузке.
 * @returns {void}
 * @throws {Error} Загрузка недоступна, слот отсутствует или сохранение повреждено; текущее состояние сохраняется.
 */
export function loadGame(slot_name, { debug } = {})
{
	if (debug !== undefined && typeof debug !== "boolean")
	{
		GameSession.rejectAction("INVALID_ARGUMENT", "debug должен быть boolean")
	}
	GameSession.requireLoadPermission()
	const warning = GameSession.runStorageOperation(
		// Читает выбранный слот в GameState.
		() => SaveStorage.loadFromStorage(GameState, slot_name),
	)
	if (debug !== undefined)
	{
		GameSession.startSession(debug)
	}
	GameSession.completeLoad(warning)
}
/**
 * Читает сведения о ручных слотах и автослоте, включая отметки повреждённых сохранений.
 * Доступно до инициализации и при технической блокировке; посторонние ключи хранилища пропускаются.
 * @returns {Object[]} Имена, даты, типы слотов, признаки корректности и ошибки повреждённых записей.
 * @throws {Error} Ожидаемый отказ SAVE_FAILED при недоступности хранилища.
 */
export function getSaveSlots()
{
	let slots
	GameSession.runStorageOperation(
		// Считывает список из хранилища.
		() =>
		{
			slots = SaveStorage.listStorageSaves()
		},
	)
	return slots
}

// Удаляет ручной слот или автослот, включая повреждённый. Разрешено в меню и при восстановлении.
export function deleteSave(slot_name)
{
	GameSession.requireLoadPermission()
	GameSession.runStorageOperation(
		// Удаляет запись по ключу слота.
		() => SaveStorage.deleteStorageSlot(slot_name),
	)
}

/**
 * Готовит проверенное сохранение для обмена файлом; доступно в player.
 * UI создаёт Blob и скачивание из content; этот метод не использует DOM и не записывает слот.
 * @returns {{filename: string, mime_type: string, content: string}} Имя JSON-файла, MIME-тип и содержимое.
 * @throws {Error} Экспорт недоступен или состояние не прошло проверку.
 */
export function exportSave()
{
	GameSession.requirePermission("export")
	GameSession.validateForSave("exportSave")
	const name = SaveStorage.createSaveName(GameState)
	return {
		filename: `cotton-fields-${name.replace(/[^0-9A-Za-z-]/g, "_")}.json`,
		mime_type: "application/json",
		content: SaveSerialization.serializeGame(GameState, {
			name,
			saved_at: new Date().toISOString(),
		}),
	}
}
/**
 * Восстанавливает прохождение из текста файла по тем же правилам доступа, что loadGame.
 * До полной проверки GameState не меняется; успешный импорт снимает техническую блокировку.
 * @param {string} serialized_save JSON-текст сохранения с версией и полным состоянием.
 * @returns {void}
 * @throws {Error} Импорт недоступен или данные повреждены/несовместимы.
 */
export function importSave(serialized_save)
{
	GameSession.requireLoadPermission()
	const warning = GameSession.runStorageOperation(
		// Восстанавливает GameState из текста.
		() => SaveSerialization.restoreGame(GameState, serialized_save),
	)
	GameSession.completeLoad(warning)
}

/**
 * Выполняет эффекты в player/events при включённом debug; произвольный JavaScript не исполняется.
 * Весь список проверяется до выполнения. Ошибка схемы безопасна, сбой исполнения блокирует игру без отката.
 * @param {Object|Object[]|string} input Один эффект, массив эффектов или их JSON-текст.
 * @returns {void}
 * @throws {Error} Отладка/команда недоступна, ввод некорректен или выполнение завершилось техническим сбоем.
 */
export function executeDebugEffects(input)
{
	GameSession.requirePermission("debug_effects")
	let effects
	try
	{
		const parsed = typeof input === "string" ? JSON.parse(input) : structuredClone(input)
		effects = Array.isArray(parsed) ? parsed : [parsed]
		EffectValidation.validateEffectList(effects)
	}
	catch (error)
	{
		GameSession.rejectAction("INVALID_EFFECT", error.message)
	}
	GameSession.runGameAction(
		"executeDebugEffects",
		// Применяет проверенный список отладочных эффектов.
		() => Effects.validateAndApplyEffects(GameState, effects),
		"debug_effects",
	)
}
/**
 * Возвращает независимый полный снимок GameState при включённой отладке.
 * Доступен и после технического сбоя для диагностики частичного результата.
 * @returns {import("./session/game_state.js").GameStateData} Копия текущих игровых фактов.
 * @throws {Error} Игра не инициализирована или режим debug выключен.
 */
export function getDebugState()
{
	GameSession.requireInitialized()
	if (!GameSession.getSessionSnapshot().debug)
	{
		GameSession.rejectAction("DEBUG_DISABLED", "Режим отладки выключен")
	}
	return structuredClone(GameState)
}

// Изменяет стресс точно на delta, без игровых модификаторов, в пределах 0–100. Только debug.
export function changeDebugStress(delta)
{
	GameSession.requirePermission("debug_effects")
	if (!Number.isSafeInteger(delta))
	{
		GameSession.rejectAction("INVALID_ARGUMENT", "Изменение стресса должно быть целым")
	}
	GameSession.runGameAction(
		"changeDebugStress",
		// Ограничивает новое значение стресса границами правил.
		() =>
		{
			GameState.stress = Math.min(
				GameRules.MAX_STRESS,
				Math.max(GameRules.MIN_STRESS, GameState.stress + delta),
			)
		},
		"debug_effects",
	)
}
