/** Правила исходящих бонусов зданий: количество готовых экземпляров. */

import { resolveEntity } from "../../core/registry.js"
import { createModifierSources } from "./common.js"

/**
 * Подготавливает готовые здания как источники бонусов; стройки не учитываются.
 * @param {import("../../core/game_state.js").GameStateData} state Текущее состояние.
 * @returns {Object[]} Бонусы с масштабом amount.
 */
export function getBuildingModifierSources(state) {
	return state.buildings.flatMap((building) => {
		const definition = resolveEntity("building", building)
		return createModifierSources(definition.modifiers, "building", building.id, building.amount)
	})
}
