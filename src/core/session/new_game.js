// Создание независимого прохождения; импорт модуля не запускает игру.
import { createEmptyState } from "./game_state.js"
import { StartingSetup } from "../content/catalogs.js"
import * as RandomGenerator from "../../utils/random.js"
import * as Buildings from "../../systems/buildings.js"
import * as Statuses from "../../systems/statuses.js"
import * as Events from "../../systems/events.js"

// Создаёт прохождение из стартового набора и инициализирует генератор.
export function createNewGameState(seed = Date.now())
{
	const state = createEmptyState()
	RandomGenerator.initializeRandom(state.random_state, seed)
	Object.assign(state, StartingSetup.resources)
	for (const building of StartingSetup.buildings)
	{
		Buildings.addCompletedBuildings(state, building.definition_id, building.amount)
	}
	for (const status of StartingSetup.statuses)
	{
		Statuses.addStatus(state, status)
	}
	for (const event of StartingSetup.events)
	{
		Events.enqueueEvent(state, event)
	}
	if (state.event_queue.length)
	{
		state.phase = "events"
	}
	return state
}
