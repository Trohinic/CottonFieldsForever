/** Синхронный публичный API одного прохождения. Нет DOM, подписок и запуска при импорте. */
import {
	reject,
	requireInitialized,
	requirePermission,
	recordFailure,
	runGameAction,
	storageOperation,
	validateForSave,
	requireLoad,
	completeLoad,
	getSessionSnapshot,
	startSession,
	markMonthTransition,
} from "./game_session.js"
import { GameState } from "./game_state.js"
import { createNewGameState } from "./new_game.js"
import { GameRules } from "./constants.js"
import { resolveEntity } from "./registry.js"
import { advanceTurn } from "./turn_manager.js"
import * as jobs from "../systems/jobs.js"
import * as buildings from "../systems/buildings.js"
import * as decisions from "../systems/decisions.js"
import * as events from "../systems/events.js"
import { applyEffects } from "../systems/effects.js"
import { validateEffectList } from "../validation/effects.js"
import { validateGameState } from "../validation/game_state.js"
import { buildGameView, reason } from "./game_view.js"
import {
	saveToStorage,
	loadFromStorage,
	restoreGame,
	serializeGame,
	createSaveName,
	listStorageSaves,
	removeStorageSave,
} from "../utils/save_load.js"

/**
 * Создаёт новую игру из стартового набора, сохраняя ссылку на GameState.
 * Сбрасывает блокировку, уведомления и ожидание автосохранения после успешной проверки старта.
 * @param {number} [seed=Date.now()] Безопасный целый сид; по умолчанию зависит от времени запуска.
 * @param {Object} [options] Настройки текущего сеанса.
 * @param {boolean} [options.debug=false] Разрешить выполнение эффектов и чтение отладочного снимка.
 * @returns {void}
 * @throws {Error} Неверные аргументы или ошибка стартового набора.
 */
export function initializeGame(seed = Date.now(), { debug = false } = {}) {
	if (typeof debug !== "boolean")
		reject("INVALID_ARGUMENT", "debug должен быть boolean")
	if (!Number.isSafeInteger(seed))
		reject("INVALID_ARGUMENT", "seed должен быть безопасным целым числом")
	const state = createNewGameState(seed)
	validateGameState(state)
	for (const key of Object.keys(GameState)) delete GameState[key]
	Object.assign(GameState, state)
	startSession(debug)
}

/**
 * Строит независимую модель UI без изменения игровых фактов и генератора случайности.
 * Сбой построения блокирует команды; UI сохраняет последний успешный экран.
 * @returns {Object} Панели, показатели, прогнозы, разрешения, событие и сообщения сеанса.
 * @throws {Error} Игра не инициализирована или модель не может быть построена.
 */
export function getGameView() {
	requireInitialized()
	try {
		return buildGameView(GameState, getSessionSnapshot())
	} catch (error) {
		recordFailure("getGameView", error)
		throw error
	}
}

/**
 * Возвращает копию технической ошибки, даже до запуска или при сбое построения модели.
 * @returns {{code: string, action: string, message: string}|null} Ошибка либо null при отсутствии блокировки.
 */
export function getGameError() {
	return getSessionSnapshot().error
}

/** Независимые диагностические данные доступны без debug и проверки корректности состояния. */
export function getDiagnosticReport() {
	return structuredClone({ state: GameState, session: getSessionSnapshot() })
}

/**
 * Рассчитывает текущий месяц и продвигает дату через turn_manager.
 * Доступно в player до конца игры; январское автосохранение ждёт завершения всей очереди.
 * @returns {void}
 * @throws {Error} Команда недоступна или месячный расчёт завершился техническим сбоем.
 */
export function nextMonth() {
	runGameAction("nextMonth", () => {
		advanceTurn(GameState)
		markMonthTransition()
	})
}

/**
 * Устанавливает назначение работников в фазе player.
 * Превышение вместимости или доступной численности отклоняется целиком, без ограничения запроса.
 * @param {string} job_id Runtime ID активной работы.
 * @param {number} amount Новое неотрицательное целое назначение, а не прибавка к текущему.
 * @returns {void}
 * @throws {Error} Команда недоступна, работа отсутствует или назначение недопустимо.
 */
export function assignSlaves(job_id, amount) {
	runGameAction("assignSlaves", () => {
		const job = GameState.jobs.find((entry) => entry.id === job_id)
		if (!job) reject("JOB_NOT_FOUND", "Работа больше не существует")
		if (!Number.isSafeInteger(amount) || amount < 0)
			reject(
				"INVALID_ASSIGNMENT",
				"Назначение должно быть неотрицательным целым",
			)
		const capacity = jobs.calculateJobCapacity(GameState, job)
		if (
			amount > jobs.getFreeSlaves(GameState) + job.assigned_slaves ||
			(capacity !== -1 && amount > capacity)
		)
			reject(
				"ASSIGNMENT_LIMIT",
				"Недостаточно свободных работников или мест на работе",
			)
		jobs.assignSlaves(GameState, job_id, amount)
	})
}

/**
 * Запускает стройку в player после проверки условий, денег и строительных лимитов.
 * @param {string} building_id ID определения здания в каталоге.
 * @returns {void}
 * @throws {Error} Строительство недоступно или определение/операция содержит техническую ошибку.
 */
export function startConstruction(building_id) {
	runGameAction("startConstruction", () => {
		const check = buildings.checkConstruction(GameState, building_id)
		if (!check.allowed)
			reject(
				"CONSTRUCTION_UNAVAILABLE",
				check.reasons.join("; "),
				check.reasons.map((message) =>
					reason("CONSTRUCTION_UNAVAILABLE", message),
				),
			)
		buildings.startConstruction(GameState, building_id)
	})
}

/**
 * Проверяет наличие временной работы, которую можно отменить.
 * @param {string} job_id Runtime ID работы.
 * @param {boolean} [construction=false] Дополнительно требовать тег construction.
 * @returns {void}
 * @throws {Error} Ожидаемый отказ JOB_NOT_CANCELLABLE при отсутствии подходящей работы.
 */
function requireTemporaryJob(job_id, construction = false) {
	const job = GameState.jobs.find((entry) => entry.id === job_id)
	if (
		!job ||
		job.mode !== "temporary" ||
		(construction &&
			!resolveEntity("job", job).tags.includes("construction"))
	)
		reject("JOB_NOT_CANCELLABLE", "Нет подходящей временной работы")
}
/**
 * Отменяет временную работу в player, освобождая работников и возвращая половину оплаты.
 * Эффекты завершения отменённой работы не выполняются.
 * @param {string} job_id Runtime ID временной работы.
 * @returns {void}
 * @throws {Error} Команда/отмена недоступна или операция завершилась техническим сбоем.
 */
export function cancelTemporaryJob(job_id) {
	runGameAction("cancelTemporaryJob", () => {
		requireTemporaryJob(job_id)
		jobs.cancelTemporaryJob(GameState, job_id)
	})
}
/**
 * Отменяет временную стройку в player с освобождением работников и возвратом половины оплаты.
 * @param {string} job_id Runtime ID строительной работы, а не ID здания.
 * @returns {void}
 * @throws {Error} Команда недоступна, работа не является стройкой или произошёл технический сбой.
 */
export function cancelConstruction(job_id) {
	runGameAction("cancelConstruction", () => {
		requireTemporaryJob(job_id, true)
		buildings.cancelConstruction(GameState, job_id)
	})
}
/**
 * Сносит один готовый экземпляр здания в player и возвращает половину его цены.
 * Система зданий обновляет связанные работы и допустимые назначения.
 * @param {string} building_id Runtime ID записи готового здания, а не ID определения.
 * @returns {void}
 * @throws {Error} Команда недоступна, здание отсутствует или снос завершился техническим сбоем.
 */
export function demolishBuilding(building_id) {
	runGameAction("demolishBuilding", () => {
		if (
			!GameState.buildings.some((building) => building.id === building_id)
		)
			reject("BUILDING_NOT_FOUND", "Нет готового здания")
		buildings.demolishBuilding(GameState, building_id)
	})
}
/**
 * Выполняет доступное решение в player с повторной проверкой его условий и ограничений.
 * События, добавленные эффектами решения, переводят игру в events после завершения действия.
 * @param {string} decision_id ID определения решения в каталоге.
 * @returns {void}
 * @throws {Error} Команда/решение недоступно или его выполнение завершилось техническим сбоем.
 */
export function takeDecision(decision_id) {
	runGameAction("takeDecision", () => {
		if (!decisions.takeDecision(GameState, decision_id).success)
			reject("DECISION_UNAVAILABLE", "Решение сейчас недоступно")
	})
}

/**
 * Выбирает ответ текущего события в events, затем продолжает обработку очереди.
 * Проверка runtime ID защищает от запоздалых кликов по предыдущему событию.
 * @param {string} event_id Runtime ID первого события очереди.
 * @param {string} option_id ID видимого доступного ответа этого события.
 * @returns {void}
 * @throws {Error} Неверная фаза, устаревшее событие, недоступный ответ или технический сбой эффектов.
 */
export function chooseEventOption(event_id, option_id) {
	requireInitialized()
	if (getSessionSnapshot().error)
		reject("GAME_ERROR", "Загрузите сохранение или начните новую игру")
	if (GameState.phase !== "events")
		reject("WRONG_PHASE", "Сейчас нет открытого события")
	runGameAction(
		"chooseEventOption",
		() => {
			if (GameState.event_queue[0]?.id !== event_id)
				reject("STALE_EVENT", "Это событие уже не является текущим")
			if (!events.chooseEventOption(GameState, option_id).success)
				reject("OPTION_UNAVAILABLE", "Ответ сейчас недоступен")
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
export function saveGame(slot_name) {
	requirePermission("save")
	if (slot_name === GameRules.AUTOSAVE_KEY)
		reject(
			"RESERVED_SLOT",
			"Автослот обновляется только при завершении года",
		)
	validateForSave("saveGame")
	storageOperation(() =>
		saveToStorage(GameState, slot_name ?? createSaveName(GameState)),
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
export function loadGame(slot_name, { debug } = {}) {
	if (debug !== undefined && typeof debug !== "boolean")
		reject("INVALID_ARGUMENT", "debug должен быть boolean")
	requireLoad()
	const warning = storageOperation(() =>
		loadFromStorage(GameState, slot_name),
	)
	if (debug !== undefined) startSession(debug)
	completeLoad(warning)
}
/**
 * Читает сведения о ручных слотах и автослоте, включая отметки повреждённых сохранений.
 * Доступно до инициализации и при технической блокировке; посторонние ключи хранилища пропускаются.
 * @returns {Object[]} Имена, даты, типы слотов, признаки корректности и ошибки повреждённых записей.
 * @throws {Error} Ожидаемый отказ SAVE_FAILED при недоступности хранилища.
 */
export function getSaveSlots() {
	let slots
	storageOperation(() => {
		slots = listStorageSaves()
	})
	return slots
}

/** Удаляет ручной слот или автослот, включая повреждённый. Разрешено в меню и при восстановлении. */
export function deleteSave(slot_name) {
	requireLoad()
	storageOperation(() => removeStorageSave(slot_name))
}

/**
 * Готовит проверенное сохранение для обмена файлом; доступно в player.
 * UI создаёт Blob и скачивание из content; этот метод не использует DOM и не записывает слот.
 * @returns {{filename: string, mime_type: string, content: string}} Имя JSON-файла, MIME-тип и содержимое.
 * @throws {Error} Экспорт недоступен или состояние не прошло проверку.
 */
export function exportSave() {
	requirePermission("export")
	validateForSave("exportSave")
	const name = createSaveName(GameState)
	return {
		filename: `cotton-fields-${name.replace(/[^0-9A-Za-z-]/g, "_")}.json`,
		mime_type: "application/json",
		content: serializeGame(GameState, {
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
export function importSave(serialized_save) {
	requireLoad()
	const warning = storageOperation(() =>
		restoreGame(GameState, serialized_save),
	)
	completeLoad(warning)
}

/**
 * Выполняет эффекты в player/events при включённом debug; произвольный JavaScript не исполняется.
 * Весь список проверяется до выполнения. Ошибка схемы безопасна, сбой исполнения блокирует игру без отката.
 * @param {Object|Object[]|string} input Один эффект, массив эффектов или их JSON-текст.
 * @returns {void}
 * @throws {Error} Отладка/команда недоступна, ввод некорректен или выполнение завершилось техническим сбоем.
 */
export function executeDebugEffects(input) {
	requirePermission("debug_effects")
	let effects
	try {
		const parsed =
			typeof input === "string"
				? JSON.parse(input)
				: structuredClone(input)
		effects = Array.isArray(parsed) ? parsed : [parsed]
		validateEffectList(effects)
	} catch (error) {
		reject("INVALID_EFFECT", error.message)
	}
	runGameAction(
		"executeDebugEffects",
		() => applyEffects(GameState, effects),
		"debug_effects",
	)
}
/**
 * Возвращает независимый полный снимок GameState при включённой отладке.
 * Доступен и после технического сбоя для диагностики частичного результата.
 * @returns {import("./game_state.js").GameStateData} Копия текущих игровых фактов.
 * @throws {Error} Игра не инициализирована или режим debug выключен.
 */
export function getDebugState() {
	requireInitialized()
	if (!getSessionSnapshot().debug)
		reject("DEBUG_DISABLED", "Режим отладки выключен")
	return structuredClone(GameState)
}

/** Изменяет стресс точно на delta, без игровых модификаторов, в пределах 0–100. Только debug. */
export function changeDebugStress(delta) {
	requirePermission("debug_effects")
	if (!Number.isSafeInteger(delta))
		reject("INVALID_ARGUMENT", "Изменение стресса должно быть целым")
	runGameAction(
		"changeDebugStress",
		() => {
			GameState.stress = Math.min(
				GameRules.MAX_STRESS,
				Math.max(GameRules.MIN_STRESS, GameState.stress + delta),
			)
		},
		"debug_effects",
	)
}
