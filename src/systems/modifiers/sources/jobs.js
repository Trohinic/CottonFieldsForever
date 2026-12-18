// Правила исходящих бонусов работ: только текущие назначения, без стресса и эффективности.

import { resolveEntity } from "../../../core/entities/registry.js"
import * as ModifierSources from "./common.js"

/**
 * Подготавливает defined/dynamic работы как источники бонусов.
 * @param {import("../../../core/session/game_state.js").GameStateData} state Текущее состояние.
 * @returns {Object[]} Бонусы с масштабом assigned_slaves.
 */
export function getJobModifierSources(state)
{
	return state.jobs.flatMap(
		// Разрешает определение и готовит источники работы.
		(job) =>
		{
			const definition = resolveEntity("job", job)
			return ModifierSources.createModifierSources(
				definition.per_slave_modifiers ?? [],
				"job",
				job.id,
				job.assigned_slaves,
			)
		},
	)
}
