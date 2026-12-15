/**
 * Шаги месячного расчёта и переходы player / compute / events по concepts/OneTurn.md.
 * Целевой frame — полная копия GameState; расчёты читают снимок, эффекты меняют GameState.
 * prepareTurn, шаги buildings, jobs и statuses используют полный frame; случайный отбор читает актуальное состояние.
 * Полный цикл, интерфейс и часть месячных шагов пока заготовки.
 * Конец игры определяется по дате без отдельной фазы finished.
 */

/** @typedef {import("./game_state.js").GameStateData} GameStateData */

import { resolveEntity } from "./registry.js"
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
 * Шаг 0. Обрабатывает кнопку «Следующий месяц» через публичную команду игры.
 * Проверяет player и календарную границу, затем запускает advanceTurn.
 * Заготовка; подключение команды и интерфейса выполняется отдельно.
 * @returns {void}
 */
export function handleNextMonthClick() {}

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
 * Заготовка согласованного шага.
 * @param {GameStateData} gameState Основное состояние для применения изменений.
 * @param {GameStateData} frame Полная копия состояния начала месяца для чтения.
 * @returns {void}
 */
export function processSlaveUpkeep(gameState, frame) {}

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
 * Заготовка согласованного шага.
 * @param {GameStateData} gameState Основное состояние для применения изменений.
 * @param {GameStateData} frame Полная копия состояния начала месяца для чтения.
 * @returns {void}
 */
export function incrementTurn(gameState, frame) {}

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
 * Заготовка согласованного шага.
 * @param {GameStateData} gameState Основное состояние для применения изменений.
 * @returns {void}
 */
export function updateInterface(gameState) {}

/**
 * Шаг 15. При непустой очереди переводит игру в events.
 * Остаётся в events, пока есть события, включая добавленные ответами.
 * Ответы читают и меняют актуальный GameState; до выбора обработка ждёт игрока.
 * При опустошении очереди вызывает enterPlayerPhase; пустая очередь не требует events.
 * Заготовка согласованного шага.
 * @param {GameStateData} gameState Основное состояние для применения изменений.
 * @returns {void}
 */
export function processEventQueue(gameState) {}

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
 * Организует шаги 1–15 из player после проверки календарной границы.
 * После смены даты освобождает frame до enqueueRandomEvent; затем обновляет UI и очередь.
 * Заготовка: полный месячный цикл ещё не подключён.
 * @param {GameStateData} gameState Основное состояние для применения изменений.
 * @returns {void}
 */
export function advanceTurn(gameState) {}

/**
 * Возвращает управление в player только при пустой очереди событий.
 * Учитывает календарное окончание и годовое автосохранение после перехода месяца.
 * После окончания игры доступны просмотр и меню; игровые команды запрещены.
 * Заготовка перехода фазы.
 * @param {GameStateData} gameState Основное состояние для применения изменений.
 * @returns {void}
 */
export function enterPlayerPhase(gameState) {}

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
 * В месячном расчёте передавать frame. Заготовка авторской формулы.
 * @param {GameStateData} gameState Состояние для расчёта.
 * @returns {number} Результат расчёта.
 */
export function calculateSlaveUpkeep(gameState) {}

/**
 * Прежняя заготовка общей оплаты содержания.
 * ПОМЕНЯТЬ ПОЗЖЕ: заменить отдельными шагами processBuildingUpkeep и processSlaveUpkeep
 * с общим frame; не объединять их с ранними месячными эффектами.
 * @param {GameStateData} gameState Основное состояние для применения изменений.
 * @returns {void}
 */
export function payMonthlyUpkeep(gameState) {}
