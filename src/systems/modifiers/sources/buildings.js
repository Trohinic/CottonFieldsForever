// Правила исходящих бонусов зданий: количество готовых экземпляров.

import { resolveEntity } from "../../../core/entities/registry.js"
import * as ModifierSources from "./common.js"

/**
 * Подготавливает готовые здания как источники бонусов; стройки не учитываются.
 * @param {import("../../../core/session/game_state.js").GameStateData} state Текущее состояние.
 * @returns {Object[]} Бонусы с масштабом amount.
 */
export function getBuildingModifierSources(state)
{
	return state.buildings.flatMap(
		// Учитывает число экземпляров вида.
		(building) =>
		{
			const definition = resolveEntity("building", building)
			return ModifierSources.createModifierSources(
				definition.modifiers,
				"building",
				building.id,
				building.amount,
			)
		},
	)
}
