/**
 * Порядок месячного расчёта, переходы фаз и общая фаза содержания.
 * Создаёт общий снимок до месячных эффектов и организует применение рассчитанных действий jobs.
 * Январь 1866 — граница: сменить дату и фазу на finished, дальнейший расчёт не выполнять.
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
 * Создаёт снимок начала месяца и рассчитывает действия работ до любых месячных изменений.
 * Общий запуск advanceTurn и остальные месячные системы подключаются отдельно.
 * @param {GameStateData} state Основное состояние; назначения сначала восстанавливаются.
 * @returns {Object} Контекст хода с read_state и рассчитанными действиями jobs по ID.
 */
export function prepareTurn(state) {
	reconcileAssignments(state)
	const read_state = structuredClone(state)
	const jobs = read_state.jobs.map((job) => ({
		id: job.id,
		source: resolveEntity("job", job),
		effects: getJobEffects(read_state, job),
		production: job.mode === "temporary"
			? calculateJobProduction(read_state, job)
			: 0,
	}))
	return { read_state, jobs }
}

/**
 * Проверяет контекст, общий для месячных фаз.
 * @param {Object} turn Контекст хода.
 * @returns {void}
 */
function validateTurn(turn) {
	if (!turn?.read_state || !Array.isArray(turn.jobs)) {
		throw new Error("Передайте общий снимок и расчёты prepareTurn до месячных эффектов")
	}
}

/**
 * Применяет рассчитанные эффекты исходных ID; отсутствующие работы пропускает.
 * @param {GameStateData} state Основное состояние для изменений.
 * @param {Object} turn Контекст prepareTurn.
 * @returns {void}
 */
export function processJobEffects(state, turn) {
	validateTurn(turn)
	for (const entry of turn.jobs) {
		const job = state.jobs.find((job) => job.id === entry.id)
		if (!job) continue
		applyEffects(state, entry.effects, {
			source: entry.source,
			job,
			read_state: turn.read_state,
			stop_on_job_removal: true,
		})
	}
}

/**
 * Передаёт jobs рассчитанное производство; новые ID не участвуют, отсутствующие пропускаются.
 * @param {GameStateData} state Основное состояние для изменений.
 * @param {Object} turn Контекст prepareTurn, общий с фазой эффектов.
 * @returns {void}
 */
export function processJobProduction(state, turn) {
	validateTurn(turn)
	for (const entry of turn.jobs) {
		const job = state.jobs.find((job) => job.id === entry.id)
		if (!job || job.mode !== "temporary") continue
		addJobProduction(state, job.id, entry.production, { read_state: turn.read_state })
	}
}

/**
 * Запускает месяц из player; восстанавливает допустимые назначения, выполняет фазы,
 * затем открывает очередь событий либо ход игрока.
 * @param {GameStateData} state Единственное состояние игры.
 * @returns {void}
 */
export function advanceTurn(state) {}

/**
 * Завершает разбор событий: возвращает управление игроку и проверяет январское автосохранение.
 * @param {GameStateData} state Состояние с пустой очередью.
 * @returns {void}
 */
export function enterPlayerPhase(state) {}

/**
 * Проверяет календарную границу января 1866 без расчёта месяца.
 * @param {GameStateData} state Текущее состояние.
 * @returns {boolean} Игра достигла конца.
 */
export function isGameFinished(state) {}

/**
 * Точка формулы содержания рабов с modf_slaveUpkeep; жильё и долг не ограничивают число рабов.
 * @param {GameStateData} state Состояние.
 * @returns {number} Расход в центах, округлённый вниз.
 */
export function calculateSlaveUpkeep(state) {}

/**
 * Собирает денежный эффект содержания рабов и getBuildingUpkeepEffects в общий список,
 * затем применяет его через applyEffects; содержание зданий может менять разные показатели, деньги могут стать отрицательными.
 * @param {GameStateData} state Состояние.
 * @returns {void}
 */
export function payMonthlyUpkeep(state) {}
