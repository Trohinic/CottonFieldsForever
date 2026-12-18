/**
 * Расчёт хода и переходы player / compute / events по concepts/OneTurn.md.
 * Целевой frame — полная копия GameState; расчёты читают снимок, эффекты меняют GameState.
 * prepareTurn, шаги buildings, jobs и statuses используют полный frame; случайный отбор читает актуальное состояние.
 * Интерфейс, сохранения и публичный API игры подключаются отдельно.
 * Конец игры определяется по дате без отдельной фазы finished.
 */

/** @typedef {import("./session/game_state.js").GameStateData} GameStateData */

import { resolveEntity } from "./entities/registry.js"
import * as Upkeep from "../systems/upkeep.js"
import * as Jobs from "../systems/jobs.js"
import * as Effects from "../systems/effects/effects.js"
import * as Decisions from "../systems/decisions.js"
import * as Events from "../systems/events.js"
import * as Calendar from "../utils/calendar.js"
import * as Statuses from "../systems/statuses.js"
import * as Buildings from "../systems/buildings.js"

/**
 * Выполняет шаги хода. Ошибка прерывает расчёт без отката и перехода к следующим шагам.
 * События накапливаются в compute и ждут внешнего выбора после смены даты.
 * @param {GameStateData} state Основное состояние.
 * @returns {void}
 */
export function advanceTurn(state)
{
	if (state.phase !== "player")
	{
		throw new Error("Следующий месяц доступен только в фазе player")
	}
	if (state.event_queue.length > 0)
	{
		throw new Error("Перед следующим месяцем завершите очередь событий")
	}
	if (isGameFinished(state))
	{
		throw new Error("Игра завершена: следующий месяц недоступен")
	}

	let frame = prepareTurn(state)
	tickStatuses(state, frame)
	updateDecisionTimers(state, frame)
	processBuildingTurnEffects(state, frame)
	processStatusTurnEffects(state, frame)
	processJobEffects(state, frame)
	processJobProduction(state, frame)
	completeJobs(state, frame)
	processBuildingUpkeep(state, frame)
	processSlaveUpkeep(state, frame)
	expireStatuses(state, frame)
	advanceCalendar(state, frame)
	frame = null
	enqueueRandomEvent(state)
	updateInterface()
	updatePhaseFromQueue(state)
}

/**
 * Шаг 1. Восстанавливает назначения, переводит игру в compute и создаёт полный frame.
 * Снимок не пересоздаётся между шагами и не содержит общих изменяемых ссылок.
 * @param {GameStateData} state Основное состояние.
 * @returns {GameStateData} Независимая копия начала расчёта.
 */
export function prepareTurn(state)
{
	Jobs.reconcileAssignments(state)
	state.phase = "compute"
	return structuredClone(state)
}

/**
 * Шаг 2. Уменьшает сроки только исходных статусов в GameState без обработки истечения.
 * frame остаётся прежним: статус со сроком 1 полностью работает в этом месяце.
 * Новые экземпляры, включая одинаковые definition_id, сразу не теряют срок.
 * @param {GameStateData} state Основное состояние для применения изменений.
 * @param {GameStateData} frame Полная копия состояния начала месяца для чтения.
 * @returns {void}
 */
export function tickStatuses(state, frame)
{
	validateTurnSnapshot(frame)
	Statuses.tickStatusDurations(state, { read_state: frame })
}

/**
 * Шаг 3. Уменьшает положительные кулдауны решений из frame и сбрасывает used_this_turn.
 * Меняет GameState; новые решения и кулдауны, установленные позже, не уменьшаются.
 * @param {GameStateData} state Основное состояние для применения изменений.
 * @param {GameStateData} frame Полная копия состояния начала месяца для чтения.
 * @returns {void}
 */
export function updateDecisionTimers(state, frame)
{
	validateTurnSnapshot(frame)
	if (!Array.isArray(frame.decisions))
	{
		throw new Error("Передайте decisions из полного снимка prepareTurn")
	}
	Decisions.updateTimers(state, { read_state: frame })
}

/**
 * Шаг 4. Выполняет on_turn_effects исходных зданий с количеством и данными из frame.
 * Исходные количества действуют даже после удаления зданий из GameState.
 * @param {GameStateData} state Основное состояние для применения изменений.
 * @param {GameStateData} frame Полная копия состояния начала месяца для чтения.
 * @returns {void}
 */
export function processBuildingTurnEffects(state, frame)
{
	validateTurnSnapshot(frame)
	Buildings.applyTurnEffects(state, { read_state: frame })
}

/**
 * Шаг 5. Выполняет on_turn_effects исходных активных статусов из frame.
 * Включает обнулённые на шаге 2 экземпляры; принудительно удалённые пропускает.
 * @param {GameStateData} state Основное состояние для применения изменений.
 * @param {GameStateData} frame Полная копия состояния начала месяца для чтения.
 * @returns {void}
 */
export function processStatusTurnEffects(state, frame)
{
	validateTurnSnapshot(frame)
	Statuses.applyTurnEffects(state, { read_state: frame })
}

/**
 * Шаг 6. Рассчитывает эффекты исходных работ по frame и применяет к GameState.
 * Отсутствующие ID пропускает; после удаления источника прекращает его список.
 * @param {GameStateData} state Основное состояние.
 * @param {GameStateData} frame Общий снимок месяца.
 * @returns {void}
 */
export function processJobEffects(state, frame)
{
	validateTurnSnapshot(frame)
	for (const source_job of frame.jobs)
	{
		const job = state.jobs.find(
			// Ищет текущую запись исходной работы для эффектов.
			(entry) => entry.id === source_job.id,
		)
		if (!job)
		{
			continue
		}
		Effects.validateAndApplyEffects(state, Jobs.getScaledEffects(frame, source_job), {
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
 * @param {GameStateData} state Основное состояние в фазе compute.
 * @param {GameStateData} frame Общий снимок месяца.
 * @returns {void}
 */
export function processJobProduction(state, frame)
{
	validateTurnSnapshot(frame)
	for (const source_job of frame.jobs)
	{
		const job = state.jobs.find(
			// Ищет текущую запись для начисления производства.
			(entry) => entry.id === source_job.id,
		)
		if (!job || !Jobs.hasProductionTarget(job) || !Jobs.hasProductionTarget(source_job))
		{
			continue
		}
		Jobs.addJobProduction(state, job.id, Jobs.calculateJobProduction(frame, source_job), {
			read_state: frame,
		})
	}
}

/**
 * Шаг 8. Проверяет актуальный прогресс исходных работ с производством после начисления всем.
 * Выполняет on_complete_effects с чтением frame. Временные удаляет с освобождением назначений;
 * постоянным сохраняет остаток и назначения. Отдельный общий проход удаления не нужен.
 * В player и events завершение по-прежнему немедленное в системе jobs.
 * @param {GameStateData} state Основное состояние для применения изменений.
 * @param {GameStateData} frame Полная копия состояния начала месяца для чтения.
 * @returns {void}
 */
export function completeJobs(state, frame)
{
	validateTurnSnapshot(frame)
	const job_ids = frame.jobs.filter(Jobs.hasProductionTarget).map(
		// Извлекает ID исходной работы.
		(job) => job.id,
	)
	Jobs.completeJobs(state, { read_state: frame }, job_ids)
}

/**
 * Шаг 9. Применяет upkeep_effects исходных зданий к GameState.
 * Количество зданий и данные расчёта берёт из frame; новые здания пока не оплачиваются.
 * @param {GameStateData} state Основное состояние для применения изменений.
 * @param {GameStateData} frame Полная копия состояния начала месяца для чтения.
 * @returns {void}
 */
export function processBuildingUpkeep(state, frame)
{
	validateTurnSnapshot(frame)
	Buildings.applyUpkeepEffects(state, { read_state: frame })
}

/**
 * Шаг 10. Рассчитывает содержание рабов по численности и модификаторам из frame.
 * Применяет расход к текущим деньгам GameState после содержания зданий; долг допустим.
 * @param {GameStateData} state Основное состояние для применения изменений.
 * @param {GameStateData} frame Полная копия состояния начала месяца для чтения.
 * @returns {void}
 */
export function processSlaveUpkeep(state, frame)
{
	validateTurnSnapshot(frame)
	const money = state.money - Upkeep.calculateSlaveUpkeep(frame)
	if (!Number.isSafeInteger(money))
	{
		throw new Error("Переполнение денег при оплате содержания рабов")
	}
	state.money = money
}

/**
 * Шаг 11. После содержания выполняет эффекты истечения нулевых статусов и удаляет их.
 * Списки читают общий frame; новые экземпляры с тем же ID сохраняются.
 * @param {GameStateData} state Основное состояние.
 * @param {GameStateData} frame Общий снимок месяца.
 * @returns {void}
 */
export function expireStatuses(state, frame)
{
	validateTurnSnapshot(frame)
	Statuses.expireStatuses(state, { read_state: frame })
}

/**
 * Шаг 12. Увеличивает turn на 1 в GameState и frame.
 * Кулдауны событий вычисляются из истории относительно turn и отдельно не уменьшаются.
 * @param {GameStateData} state Основное состояние для применения изменений.
 * @param {GameStateData} frame Полная копия состояния начала месяца для чтения.
 * @returns {void}
 */
export function advanceCalendar(state, frame)
{
	validateTurnSnapshot(frame)
	Calendar.getCalendarDate(state.turn)
	if (frame.turn !== state.turn)
	{
		throw new Error("Номер хода в снимке не совпадает с GameState")
	}
	Calendar.getCalendarDate(state.turn + 1)
	state.turn += 1
	frame.turn += 1
}

/**
 * Шаг 13. После удаления frame выбирает не более одного случайного события.
 * Читает актуальный GameState и добавляет событие в конец очереди.
 * На календарной границе января 1866 случайное событие не создаётся.
 * @param {GameStateData} state Основное состояние для применения изменений.
 * @returns {void}
 */
export function enqueueRandomEvent(state)
{
	Events.tryEnqueueRandomEvent(state)
}

// Шаг 14 оставляет обновление экрана вызывающему коду.
export function updateInterface()
{
	// UI запрашивает модель только после смены фазы и завершения команды.
}

/**
 * Шаг 15. При непустой очереди переводит игру в events.
 * Остаётся в events, пока есть события, включая добавленные ответами.
 * Ответы читают и меняют актуальный GameState; до выбора обработка ждёт игрока.
 * При опустошении очереди вызывает enterPlayerPhase; пустая очередь не требует events.
 * Выбор ответа выполняет systems/events.chooseEventOption; после выбора нужно снова вызвать эту функцию.
 * @param {GameStateData} state Основное состояние для применения изменений.
 * @returns {void}
 */
export function updatePhaseFromQueue(state)
{
	if (state.event_queue.length > 0)
	{
		state.phase = "events"
		return
	}
	enterPlayerPhase(state)
}

/**
 * Шаг 16. Возвращает управление в player только при пустой очереди, в том числе после конца игры.
 * Сохранения и показ итогов подключаются отдельно.
 * @param {GameStateData} state Основное состояние.
 * @returns {void}
 */
export function enterPlayerPhase(state)
{
	if (state.event_queue.length > 0)
	{
		throw new Error("Нельзя перейти в player до завершения очереди событий")
	}
	state.phase = "player"
}

/**
 * Проверяет наличие полного снимка compute перед месячными шагами.
 * @param {Object} frame Подготовленные данные месяца.
 * @returns {void}
 */
function validateTurnSnapshot(frame)
{
	if (
		frame?.phase !== "compute" ||
		!Array.isArray(frame.jobs) ||
		!Array.isArray(frame.buildings) ||
		!Array.isArray(frame.active_statuses)
	)
	{
		throw new Error("Передайте полный снимок prepareTurn до месячных эффектов")
	}
}

/**
 * Проверяет календарную границу января 1866 без отдельной фазы finished.
 * Достижение границы запрещает запуск следующего месяца и игровые команды.
 * @param {GameStateData} state Основное состояние для применения изменений.
 * @returns {boolean} Результат расчёта.
 */
export function isGameFinished(state)
{
	Calendar.getCalendarDate(state.turn)
	return state.turn >= Calendar.getGameEndTurn()
}
