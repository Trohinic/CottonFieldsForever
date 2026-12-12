/**
 * Жизненный цикл defined/dynamic статусов. Повторный ID заменяет статус и его срок.
 * Модификаторы действуют сразу; месячные эффекты и сроки используют текущее состояние своей фазы.
 */

import { matchesEntitySelector, resolveEntity } from "../core/registry.js"
import { validateEntitySelector } from "../validation/selectors.js"
import { changeTimer } from "./timers.js"
import { applyEffects } from "./effects.js"
import { reconcileAssignments } from "./jobs.js"

const ExpiringStatuses = new WeakSet()

/** @typedef {import("../core/game_state.js").GameStateData} GameStateData */

/**
 * Применяет on_turn_effects текущих действующих статусов до уменьшения срока.
 * @param {GameStateData} state Состояние.
 * @returns {void}
 */
export function processStatuses(state) {}

/**
 * После месячных эффектов уменьшает положительные turns_left текущих статусов; -1 не меняет.
 * Затем для всех статусов с turns_left = 0 выполняет on_expire_effects и удаление.
 * @param {GameStateData} state Состояние.
 * @returns {void}
 */
export function expireStatuses(state) {}

/**
 * Добавляет или заменяет статус; переданный срок переопределяет срок определения.
 * @param {import("../core/game_state.js").GameStateData} state Изменяемое состояние.
 * @param {Object} status Ссылка {id} либо полное определение.
 * @param {number|undefined} turns Переопределённый срок, -1 — бессрочно.
 * @param {import("../core/registry.js").EntityContext} [context] Источник операции.
 * @returns {void}
 */
export function addStatus(state, status, turns, context) {
	throw new Error("addStatus: операция ещё не реализована")
}

/**
 * Удаляет статусы по тегу без эффектов истечения и восстанавливает назначения.
 * @param {import("../core/game_state.js").GameStateData} state Изменяемое состояние.
 * @param {string} tag Тег либо all.
 * @param {import("../core/registry.js").EntityContext} [context] Источник операции.
 * @returns {void}
 */
export function removeStatuses(state, tag, context) {
	throw new Error("removeStatuses: операция ещё не реализована")
}

/**
 * Устанавливает срок статусов по тегу и восстанавливает назначения.
 * @param {import("../core/game_state.js").GameStateData} state Изменяемое состояние.
 * @param {string} tag Тег либо all.
 * @param {number} turns_left Срок, -1 — бессрочно.
 * @param {import("../core/registry.js").EntityContext} [context] Источник операции.
 * @returns {void}
 */
export function setStatusDuration(state, tag, turns_left, context) {
	throw new Error("setStatusDuration: операция ещё не реализована")
}

/** Меняет оставшийся срок выбранных статусов; бессрочные пропускает, нулевые сразу истекают. */
export function changeStatusDuration(state, selector, mode, amount, context) {
	validateEntitySelector(selector)
	changeTimer(0, mode, amount)
	const statuses = state.active_statuses.filter((status) =>
		matchesEntitySelector("active_status", status, selector),
	)
	for (const status of statuses) {
		if (
			!state.active_statuses.includes(status) ||
			status.turns_left === -1 ||
			ExpiringStatuses.has(status)
		)
			continue
		status.turns_left = changeTimer(status.turns_left, mode, amount)
		if (status.turns_left !== 0) continue
		ExpiringStatuses.add(status)
		try {
			applyEffects(
				state,
				resolveEntity("active_status", status).on_expire_effects ?? [],
				{
					...context,
					source: status,
					status,
					stop_on_job_removal: false,
				},
			)
			state.active_statuses = state.active_statuses.filter(
				(entry) => entry !== status,
			)
			reconcileAssignments(state)
		} finally {
			ExpiringStatuses.delete(status)
		}
	}
}
