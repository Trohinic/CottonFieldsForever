// Правила исходящих бонусов статусов: один действующий статус даёт один набор бонусов.

import { resolveEntity } from "../../../core/entities/registry.js"
import * as ModifierSources from "./common.js"

/**
 * Подготавливает defined/dynamic статусы; нулевой срок выключает источник, видимость не влияет.
 * @param {import("../../../core/session/game_state.js").GameStateData} state Текущее состояние.
 * @returns {Object[]} Бонусы с единичным масштабом.
 */
export function getStatusModifierSources(state)
{
	return state.active_statuses.flatMap(
		// Исключает истёкшие статусы и извлекает бонусы.
		(status) =>
		{
			if (status.turns_left === 0)
			{
				return []
			}
			const definition = resolveEntity("active_status", status)
			return ModifierSources.createModifierSources(
				definition.modifiers === undefined ? [] : definition.modifiers,
				"active_status",
				status.id,
				1,
			)
		},
	)
}
