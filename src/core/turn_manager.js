/**
 * Шаги месячного расчёта и переходы player / compute / events по concepts/OneTurn.md.
 * Целевой frame — полная копия GameState; расчёты читают снимок, эффекты меняют GameState.
 * prepareTurn, шаги buildings, jobs и statuses используют полный frame; случайный отбор читает актуальное состояние.
 * Интерфейс, сохранения и публичный API игры подключаются отдельно.
 * Конец игры определяется по дате без отдельной фазы finished.
 */

/** @typedef {import("./game_state.js").GameStateData} GameStateData */

import { resolveEntity } from "./registry.js"
import { GameState } from "./game_state.js"
import { Balance } from "./constants.js"
import { calculateModifiedValue } from "../systems/modifiers.js"
import {
	reconcileAssignments,
	getJobEffects,
	calculateJobProduction,
	hasJobProduction,
	addJobProduction,
	completeJobs as completeSelectedJobs,
} from "../systems/jobs.js"
import { applyEffects } from "../systems/effects.js"
import { updateDecisionTimers } from "../systems/decisions.js"
import { generateRandomEvent } from "../systems/events.js"
import { getCalendarDate, getGameEndTurn } from "../utils/other.js"
import { tickStatusDurations, processStatuses, expireStatuses as expireSelectedStatuses } from "../systems/statuses.js"
import {
	processBuildings,
	processBuildingUpkeep as processSelectedBuildingUpkeep,
} from "../systems/buildings.js"

/**
 * Шаг 0. Запускает ход; привязка кнопки выполняется отдельно.
 * advanceTurn проверяет фазу, очередь и календарную границу до любых изменений.
 * @param {GameStateData} [gameState=GameState] Состояние прохождения.
 * @returns {void}
 */
export function handleNextMonthClick(gameState = GameState) {
	advanceTurn(gameState)
}

/**
 * Организует шаги месяца. Ошибка прерывает расчёт без отката и перехода к следующим шагам.
 * События накапливаются в compute и ждут внешнего выбора после смены даты.
 * @param {GameStateData} gameState Основное состояние.
 * @returns {void}
 */
export function advanceTurn(gameState) {
	if (gameState.phase !== "player")
		throw new Error("Следующий месяц доступен только в фазе player")
	if (gameState.event_queue.length > 0)
		throw new Error("Перед следующим месяцем завершите очередь событий")
	if (isGameFinished(gameState))
		throw new Error("Игра завершена: следующий месяц недоступен")

	let frame = prepareTurn(gameState)
	tickStatuses(gameState, frame)
	resetDecisions(gameState, frame)
	processBuildingTurnEffects(gameState, frame)
	processStatusTurnEffects(gameState, frame)
	processJobEffects(gameState, frame)
	processJobProduction(gameState, frame)
	completeJobs(gameState, frame)
	processBuildingUpkeep(gameState, frame)
	processSlaveUpkeep(gameState, frame)
	expireStatuses(gameState, frame)
	incrementTurn(gameState, frame)
	frame = null
	enqueueRandomEvent(gameState)
	updateInterface(gameState)
	processEventQueue(gameState)
}

/**
 * Шаг 1. Восстанавливает назначения, переводит игру в compute и создаёт полный frame.
 * Снимок не пересоздаётся между шагами и не содержит общих изменяемых ссылок.
 * @param {GameStateData} gameState Основное состояние.
 * @returns {GameStateData} Независимая копия начала расчёта.
 */
export function prepareTurn(gameState) {
	reconcileAssignments(gameState)
	gameState.phase = "compute"
	return structuredClone(gameState)
}

/**
 * Шаг 2. Уменьшает сроки только исходных статусов в GameState без обработки истечения.
 * frame остаётся прежним: статус со сроком 1 полностью работает в этом месяце.
 * Новые экземпляры, включая одинаковые definition_id, сразу не теряют срок.
 * @param {GameStateData} gameState Основное состояние для применения изменений.
 * @param {GameStateData} frame Полная копия состояния начала месяца для чтения.
 * @returns {void}
 */
export function tickStatuses(gameState, frame) {
	validateTurn(frame)
	tickStatusDurations(gameState, { read_state: frame })
}

/**
 * Шаг 3. Уменьшает положительные кулдауны решений из frame и сбрасывает used_this_turn.
 * Меняет GameState; новые решения и кулдауны, установленные позже, не уменьшаются.
 * @param {GameStateData} gameState Основное состояние для применения изменений.
 * @param {GameStateData} frame Полная копия состояния начала месяца для чтения.
 * @returns {void}
 */
export function resetDecisions(gameState, frame) {
	validateTurn(frame)
	if (!Array.isArray(frame.decisions)) throw new Error("Передайте decisions из полного снимка prepareTurn")
	updateDecisionTimers(gameState, { read_state: frame })
}

/**
 * Шаг 4. Выполняет on_turn_effects исходных зданий с количеством и данными из frame.
 * Исходные количества действуют даже после удаления зданий из GameState.
 * @param {GameStateData} gameState Основное состояние для применения изменений.
 * @param {GameStateData} frame Полная копия состояния начала месяца для чтения.
 * @returns {void}
 */
export function processBuildingTurnEffects(gameState, frame) {
	validateTurn(frame)
	processBuildings(gameState, { read_state: frame })
}

/**
 * Шаг 5. Выполняет on_turn_effects исходных активных статусов из frame.
 * Включает обнулённые на шаге 2 экземпляры; принудительно удалённые пропускает.
 * @param {GameStateData} gameState Основное состояние для применения изменений.
 * @param {GameStateData} frame Полная копия состояния начала месяца для чтения.
 * @returns {void}
 */
export function processStatusTurnEffects(gameState, frame) {
	validateTurn(frame)
	processStatuses(gameState, { read_state: frame })
}

/**
 * Шаг 6. Рассчитывает эффекты исходных работ по frame и применяет к GameState.
 * Отсутствующие ID пропускает; после удаления источника прекращает его список.
 * @param {GameStateData} gameState Основное состояние.
 * @param {GameStateData} frame Общий снимок месяца.
 * @returns {void}
 */
export function processJobEffects(gameState, frame) {
	validateTurn(frame)
	for (const source_job of frame.jobs) {
		const job = gameState.jobs.find((entry) => entry.id === source_job.id)
		if (!job) continue
		applyEffects(gameState, getJobEffects(frame, source_job), {
			source: resolveEntity("job", source_job),
			job,
			read_state: frame,
			stop_on_job_removal: true,
		})
	}
}

/**
 * Шаг 7. Начисляет производство исходным работам с производством по frame.
 * Завершение отложено до отдельного шага после начисления всем.
 * @param {GameStateData} gameState Основное состояние в фазе compute.
 * @param {GameStateData} frame Общий снимок месяца.
 * @returns {void}
 */
export function processJobProduction(gameState, frame) {
	validateTurn(frame)
	for (const source_job of frame.jobs) {
		const job = gameState.jobs.find((entry) => entry.id === source_job.id)
		if (!job || !hasJobProduction(job) || !hasJobProduction(source_job))
			continue
		addJobProduction(
			gameState,
			job.id,
			calculateJobProduction(frame, source_job),
			{ read_state: frame },
		)
	}
}

/**
 * Шаг 8. Проверяет актуальный прогресс исходных работ с производством после начисления всем.
 * Выполняет on_complete_effects с чтением frame. Временные удаляет с освобождением назначений;
 * постоянным сохраняет остаток и назначения. Отдельный общий проход удаления не нужен.
 * В player и events завершение по-прежнему немедленное в системе jobs.
 * @param {GameStateData} gameState Основное состояние для применения изменений.
 * @param {GameStateData} frame Полная копия состояния начала месяца для чтения.
 * @returns {void}
 */
export function completeJobs(gameState, frame) {
	validateTurn(frame)
	const job_ids = frame.jobs.filter(hasJobProduction).map((job) => job.id)
	completeSelectedJobs(gameState, { read_state: frame }, job_ids)
}

/**
 * Шаг 9. Применяет upkeep_effects исходных зданий к GameState.
 * Количество зданий и данные расчёта берёт из frame; новые здания пока не оплачиваются.
 * @param {GameStateData} gameState Основное состояние для применения изменений.
 * @param {GameStateData} frame Полная копия состояния начала месяца для чтения.
 * @returns {void}
 */
export function processBuildingUpkeep(gameState, frame) {
	validateTurn(frame)
	processSelectedBuildingUpkeep(gameState, { read_state: frame })
}

/**
 * Шаг 10. Рассчитывает содержание рабов по численности и модификаторам из frame.
 * Применяет расход к текущим деньгам GameState после содержания зданий; долг допустим.
 * @param {GameStateData} gameState Основное состояние для применения изменений.
 * @param {GameStateData} frame Полная копия состояния начала месяца для чтения.
 * @returns {void}
 */
export function processSlaveUpkeep(gameState, frame) {
	validateTurn(frame)
	const money = gameState.money - calculateSlaveUpkeep(frame)
	if (!Number.isSafeInteger(money))
		throw new Error("Переполнение денег при оплате содержания рабов")
	gameState.money = money
}

/**
 * Шаг 11. После содержания выполняет эффекты истечения нулевых статусов и удаляет их.
 * Списки читают общий frame; новые экземпляры с тем же ID сохраняются.
 * @param {GameStateData} gameState Основное состояние.
 * @param {GameStateData} frame Общий снимок месяца.
 * @returns {void}
 */
export function expireStatuses(gameState, frame) {
	validateTurn(frame)
	expireSelectedStatuses(gameState, { read_state: frame })
}

/**
 * Шаг 12. Увеличивает turn на 1 в GameState и frame.
 * Кулдауны событий вычисляются из истории относительно turn и отдельно не уменьшаются.
 * @param {GameStateData} gameState Основное состояние для применения изменений.
 * @param {GameStateData} frame Полная копия состояния начала месяца для чтения.
 * @returns {void}
 */
export function incrementTurn(gameState, frame) {
	validateTurn(frame)
	getCalendarDate(gameState.turn)
	if (frame.turn !== gameState.turn)
		throw new Error("Номер хода в снимке не совпадает с GameState")
	getCalendarDate(gameState.turn + 1)
	gameState.turn += 1
	frame.turn += 1
}

/**
 * Шаг 13. После удаления frame выбирает не более одного случайного события.
 * Читает актуальный GameState и добавляет событие в конец очереди.
 * На календарной границе января 1866 случайное событие не создаётся.
 * @param {GameStateData} gameState Основное состояние для применения изменений.
 * @returns {void}
 */
export function enqueueRandomEvent(gameState) {
	generateRandomEvent(gameState)
}

/**
 * Шаг 14. Обновляет интерфейс по итоговому GameState перед открытием событий.
 * Точка подключения готовой модели и рендера; frame больше не используется.
 * Пока интерфейс не подключён, ничего не делает.
 * @param {GameStateData} gameState Основное состояние для применения изменений.
 * @returns {void}
 */
export function updateInterface(gameState) {}

/**
 * Шаг 15. При непустой очереди переводит игру в events.
 * Остаётся в events, пока есть события, включая добавленные ответами.
 * Ответы читают и меняют актуальный GameState; до выбора обработка ждёт игрока.
 * При опустошении очереди вызывает enterPlayerPhase; пустая очередь не требует events.
 * Выбор ответа выполняет systems/events.chooseEventOption; после выбора нужно снова вызвать эту функцию.
 * @param {GameStateData} gameState Основное состояние для применения изменений.
 * @returns {void}
 */
export function processEventQueue(gameState) {
	if (gameState.event_queue.length > 0) {
		gameState.phase = "events"
		return
	}
	enterPlayerPhase(gameState)
}

/**
 * Шаг 16. Возвращает управление в player только при пустой очереди, в том числе после конца игры.
 * Сохранения и показ итогов подключаются отдельно.
 * @param {GameStateData} gameState Основное состояние.
 * @returns {void}
 */
export function enterPlayerPhase(gameState) {
	if (gameState.event_queue.length > 0)
		throw new Error("Нельзя перейти в player до завершения очереди событий")
	gameState.phase = "player"
}

/**
 * Проверяет наличие полного снимка compute перед месячными шагами.
 * @param {Object} frame Подготовленные данные месяца.
 * @returns {void}
 */
function validateTurn(frame) {
	if (
		frame?.phase !== "compute" ||
		!Array.isArray(frame.jobs) ||
		!Array.isArray(frame.buildings) ||
		!Array.isArray(frame.active_statuses)
	) {
		throw new Error(
			"Передайте полный снимок prepareTurn до месячных эффектов",
		)
	}
}

/**
 * Проверяет календарную границу января 1866 без отдельной фазы finished.
 * Достижение границы запрещает запуск следующего месяца и игровые команды.
 * @param {GameStateData} gameState Основное состояние для применения изменений.
 * @returns {boolean} Результат расчёта.
 */
export function isGameFinished(gameState) {
	getCalendarDate(gameState.turn)
	return gameState.turn >= getGameEndTurn()
}

/**
 * Точка формулы содержания рабов с modf_slaveUpkeep; жильё не ограничивает численность.
 * В месячном расчёте передавать frame. Коэффициент ограничен снизу нулём;
 * округляется вниз общая сумма после умножения на численность и базовую стоимость.
 * @param {GameStateData} gameState Состояние для расчёта.
 * @returns {number} Результат расчёта.
 */
export function calculateSlaveUpkeep(gameState) {
	const factor = Math.max(0, calculateModifiedValue(gameState, "modf_slaveUpkeep"))
	const upkeep = Math.floor(gameState.slaves * Balance.SLAVE_UPKEEP * factor)
	if (!Number.isSafeInteger(upkeep) || upkeep < 0)
		throw new Error("Некорректная сумма содержания рабов")
	return upkeep
}
