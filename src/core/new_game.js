/** Создание независимого прохождения; импорт модуля не запускает игру. */
import { createInitialState } from "./game_state.js"
import { StartingSetup } from "../content/starting_setup.js"
import { initializeRandom } from "../utils/random.js"
import { addBuilding } from "../systems/buildings.js"
import { addStatus } from "../systems/statuses.js"
import { enqueueEvent } from "../systems/events.js"

export function createNewGameState(seed = Date.now()) {
	const state = createInitialState()
	initializeRandom(state.random_state, seed)
	Object.assign(state, StartingSetup.resources)
	for (const building of StartingSetup.buildings)
		addBuilding(state, building.definition_id, building.amount)
	for (const status of StartingSetup.statuses) addStatus(state, status)
	if (StartingSetup.intro_event_id !== null)
		enqueueEvent(state, { definition_id: StartingSetup.intro_event_id })
	if (state.event_queue.length) state.phase = "events"
	return state
}
