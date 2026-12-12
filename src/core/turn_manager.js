/**
 * Шаги месячного расчёта и переходы player / compute / events по concepts/OneTurn.md.
 * Целевой frame — полная копия GameState; расчёты читают снимок, эффекты меняют GameState.
 * Новые шаги представлены заготовками. Работающие prepareTurn и функции jobs сохраняют
 * прежний контракт { read_state, jobs }; места перехода отмечены «ПОМЕНЯТЬ ПОЗЖЕ».
 * Конец игры определяется по дате без отдельной фазы finished.
 */

/** @typedef {import("./game_state.js").GameStateData} GameStateData */

import { resolveEntity } from "./registry.js"
import {
	reconcileAssignments,
	getJobEffects,
	calculateJobProduction,
	addJobProduction,
} from "../systems/jobs.js"
import { applyEffects } from "../systems/effects.js"

/**
 * Шаг 0. Обрабатывает кнопку «Следующий месяц» через публичную команду игры.
 * Проверяет player и календарную границу, затем запускает advanceTurn.
 * Заготовка; подключение команды и интерфейса выполняется отдельно.
 * @returns {void}
 */
export function handleNextMonthClick() {}

/**
 * Шаг 1. Восстанавливает назначения и подготавливает данные месяца.
 * Целевой контракт: перейти в compute и вернуть frame — полную независимую копию GameState.
 * ПОМЕНЯТЬ ПОЗЖЕ: пока сохранены прежние расчёты и результат { read_state, jobs };
 * переход фазы ещё не подключён. Не пересоздавать снимок между шагами.
 * @param {GameStateData} gameState Основное состояние для применения изменений.
 * @returns {Object} Подготовленные данные месяца по прежнему контракту.
 */
export function prepareTurn(gameState) {
	reconcileAssignments(gameState)
	const read_state = structuredClone(gameState)
	const jobs = read_state.jobs.map((job) => ({
		id: job.id,
		source: resolveEntity("job", job),
		effects: getJobEffects(read_state, job),
		production:
			job.mode === "temporary"
				? calculateJobProduction(read_state, job)
				: 0,
	}))
	return { read_state, jobs }
}

/**
 * Шаг 2. Уменьшает сроки только исходных статусов в GameState и обрабатывает истечение.
 * frame остаётся прежним: статус со сроком 1 полностью работает в этом месяце.
 * Истечение старой версии не удаляет её замену; новые статусы сразу не теряют срок.
 * Заготовка согласованного шага.
 * @param {GameStateData} gameState Основное состояние для применения изменений.
 * @param {GameStateData} frame Полная копия состояния начала месяца для чтения.
 * @returns {void}
 */
export function tickStatuses(gameState, frame) {}

/**
 * Шаг 3. Уменьшает положительные кулдауны решений из frame и сбрасывает used_this_turn.
 * Меняет GameState; новые решения и кулдауны, установленные позже, не уменьшаются.
 * Заготовка согласованного шага.
 * @param {GameStateData} gameState Основное состояние для применения изменений.
 * @param {GameStateData} frame Полная копия состояния начала месяца для чтения.
 * @returns {void}
 */
export function resetDecisions(gameState, frame) {}

/**
 * Шаг 4. Выполняет on_turn_effects исходных зданий с количеством и данными из frame.
 * Эффекты меняют GameState; отсутствующие здания пропускаются.
 * Заготовка согласованного шага.
 * @param {GameStateData} gameState Основное состояние для применения изменений.
 * @param {GameStateData} frame Полная копия состояния начала месяца для чтения.
 * @returns {void}
 */
export function processBuildingTurnEffects(gameState, frame) {}

/**
 * Шаг 5. Выполняет on_turn_effects исходных активных статусов из frame.
 * Включает истёкшие на шаге 2 статусы; эффекты меняют GameState.
 * Заготовка согласованного шага.
 * @param {GameStateData} gameState Основное состояние для применения изменений.
 * @param {GameStateData} frame Полная копия состояния начала месяца для чтения.
 * @returns {void}
 */
export function processStatusTurnEffects(gameState, frame) {}

/**
 * Шаг 6. Применяет per_slave_effects исходных работ к GameState.
 * Целевой контракт: вся информация для расчёта читается из полного frame.
 * ПОМЕНЯТЬ ПОЗЖЕ: пока frame — прежний контекст { read_state, jobs } с готовыми действиями.
 * Удалённые ID пропускаются; удаление источника останавливает его список.
 * @param {GameStateData} gameState Основное состояние для применения изменений.
 * @param {Object} frame Прежний контекст prepareTurn; позднее — полный снимок.
 * @returns {void}
 */
export function processJobEffects(gameState, frame) {
	validateTurn(frame)
	for (const entry of frame.jobs) {
		const job = gameState.jobs.find((job) => job.id === entry.id)
		if (!job) continue
		applyEffects(gameState, entry.effects, {
			source: entry.source,
			job,
			read_state: frame.read_state,
			stop_on_job_removal: true,
		})
	}
}

/**
 * Шаг 7. Начисляет производство исходным работам отдельно от завершения.
 * ПОМЕНЯТЬ ПОЗЖЕ: пока frame — прежний контекст { read_state, jobs },
 * а addJobProduction ещё немедленно завершает работу. При переходе на новый
 * контракт этот шаг только начисляет производство; завершение выполняет шаг 8.
 * @param {GameStateData} gameState Основное состояние для применения изменений.
 * @param {Object} frame Прежний контекст prepareTurn; позднее — полный снимок.
 * @returns {void}
 */
export function processJobProduction(gameState, frame) {
	validateTurn(frame)
	for (const entry of frame.jobs) {
		const job = gameState.jobs.find((job) => job.id === entry.id)
		if (!job || job.mode !== "temporary") continue
		addJobProduction(gameState, job.id, entry.production, {
			read_state: frame.read_state,
		})
	}
}

/**
 * Шаг 8. Проверяет актуальный прогресс исходных временных работ после начисления всем.
 * Выполняет on_complete_effects с чтением frame, затем удаляет каждую завершённую работу
 * и освобождает назначения. Отдельный общий проход удаления не нужен.
 * В player и events завершение по-прежнему немедленное в системе jobs.
 * Заготовка согласованного шага.
 * @param {GameStateData} gameState Основное состояние для применения изменений.
 * @param {GameStateData} frame Полная копия состояния начала месяца для чтения.
 * @returns {void}
 */
export function completeJobs(gameState, frame) {}

/**
 * Шаг 9. Применяет upkeep_effects исходных зданий к GameState.
 * Количество зданий и данные расчёта берёт из frame; новые здания пока не оплачиваются.
 * Заготовка согласованного шага.
 * @param {GameStateData} gameState Основное состояние для применения изменений.
 * @param {GameStateData} frame Полная копия состояния начала месяца для чтения.
 * @returns {void}
 */
export function processBuildingUpkeep(gameState, frame) {}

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
 * Шаг 11. Увеличивает turn на 1 в GameState и frame.
 * Кулдауны событий вычисляются из истории относительно turn и отдельно не уменьшаются.
 * Заготовка согласованного шага.
 * @param {GameStateData} gameState Основное состояние для применения изменений.
 * @param {GameStateData} frame Полная копия состояния начала месяца для чтения.
 * @returns {void}
 */
export function incrementTurn(gameState, frame) {}

/**
 * Шаг 12. После удаления frame выбирает не более одного случайного события.
 * Читает актуальный GameState и добавляет событие в конец очереди.
 * На календарной границе января 1866 случайное событие не создаётся.
 * Заготовка согласованного шага.
 * @param {GameStateData} gameState Основное состояние для применения изменений.
 * @returns {void}
 */
export function enqueueRandomEvent(gameState) {}

/**
 * Шаг 13. Обновляет интерфейс по итоговому GameState перед открытием событий.
 * Точка подключения готовой модели и рендера; frame больше не используется.
 * Заготовка согласованного шага.
 * @param {GameStateData} gameState Основное состояние для применения изменений.
 * @returns {void}
 */
export function updateInterface(gameState) {}

/**
 * Шаг 14. При непустой очереди переводит игру в events.
 * Остаётся в events, пока есть события, включая добавленные ответами.
 * Ответы читают и меняют актуальный GameState; до выбора обработка ждёт игрока.
 * При опустошении очереди вызывает enterPlayerPhase; пустая очередь не требует events.
 * Заготовка согласованного шага.
 * @param {GameStateData} gameState Основное состояние для применения изменений.
 * @returns {void}
 */
export function processEventQueue(gameState) {}

/**
 * Проверяет прежний контекст месячных функций jobs.
 * ПОМЕНЯТЬ ПОЗЖЕ: при переходе на полный frame убрать прежнюю оболочку.
 * @param {Object} frame Подготовленные данные месяца.
 * @returns {void}
 */
function validateTurn(frame) {
	if (!frame?.read_state || !Array.isArray(frame.jobs)) {
		throw new Error(
			"Передайте общий снимок и расчёты prepareTurn до месячных эффектов",
		)
	}
}

/**
 * Организует шаги 1–14 из player после проверки календарной границы.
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
 * Заготовка: достижение границы запрещает запуск следующего месяца и игровые команды.
 * @param {GameStateData} gameState Основное состояние для применения изменений.
 * @returns {boolean} Результат расчёта.
 */
export function isGameFinished(gameState) {}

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
