/** Правила исходящих бонусов работ: только текущие назначения, без стресса и эффективности. */

import { resolveEntity } from "../../core/registry.js"
import { createModifierSources } from "./common.js"

/**
 * Подготавливает defined/dynamic работы как источники бонусов.
 * @param {import("../../core/game_state.js").GameStateData} state Текущее состояние.
 * @returns {Object[]} Бонусы с масштабом assigned_slaves.
 */
export function getJobModifierSources(state) {
	return state.jobs.flatMap((job) => {
		const definition = resolveEntity("job", job)
		return createModifierSources(definition.per_slave_modifiers ?? [], "job", job.id, job.assigned_slaves)
	})
}
