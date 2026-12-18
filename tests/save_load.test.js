import "./setup.js"
/** Строгая загрузка JSON, целостность runtime ID и сохранение случайной последовательности. */
import test from "node:test"
import assert from "node:assert/strict"
import { createNewGameState } from "../src/core/session/new_game.js"
import { serializeGame, restoreGame, parseSave } from "../src/core/saves/serialization.js"
import { listStorageSaves, deleteStorageSlot } from "../src/core/saves/storage.js"
import { GameRules } from "../src/core/constants.js"
import { addStatus } from "../src/systems/statuses.js"
import { addJob, assignSlaves } from "../src/systems/jobs.js"
import { enqueueEvent, chooseEventOption } from "../src/systems/events.js"
import { updatePhaseFromQueue } from "../src/core/turn_manager.js"
import { nextRandom } from "../src/utils/random.js"
import { eventDefinition } from "./fixtures.js"

test("удаление повреждённого ручного слота и автослота не затрагивает остальные ключи", () => {
	const prefix = `${GameRules.SAVE_KEY}:`
	const values = new Map([[prefix + "broken", "{broken"], [prefix + "keep", "keep"], [GameRules.AUTOSAVE_KEY, "{broken"], ["cotton-fields-ui-preferences", "preferences"]])
	const storage = { removeItem: key => values.delete(key) }
	deleteStorageSlot("broken", storage)
	deleteStorageSlot(GameRules.AUTOSAVE_KEY, storage)
	assert.deepEqual([...values], [[prefix + "keep", "keep"], ["cotton-fields-ui-preferences", "preferences"]])
	assert.throws(() => deleteStorageSlot("", storage))
})

function dynamicState() {
	const state = createNewGameState(-77)
	const status = { id: "sts_dynamic", name: "Динамический", description: "", tags: [], turns_left: 3 }
	addStatus(state, status)
	addStatus(state, status)
	addJob(state, { id: "job_dynamic", name: "Задание", description: "", tags: [], mode: "temporary", production_required: 100 })
	assignSlaves(state, state.jobs.at(-1).id, 2)
	enqueueEvent(state, { event: eventDefinition("evnt_dynamic") })
	updatePhaseFromQueue(state)
	return state
}

test("полный JSON восстанавливает dynamic-контент, порядок статусов, очередь, историю и RNG без переигрывания", () => {
	const original = dynamicState()
	const restored = createNewGameState(99)
	const reference = restored
	restoreGame(restored, serializeGame(original))
	assert.equal(restored, reference)
	assert.deepEqual(restored, original)
	assert.notEqual(restored.active_statuses[0].id, restored.active_statuses[1].id)
	for (let index = 0; index < 5; index++) assert.equal(nextRandom(restored.random_state), nextRandom(original.random_state))
	chooseEventOption(restored, "accept")
	updatePhaseFromQueue(restored)
	restoreGame(original, serializeGame(restored))
	assert.deepEqual(original.event_history, restored.event_history)
	assert.equal(Object.hasOwn(original.event_history[0], "event"), false)
})

test("ошибки версии, схем, ссылок, диапазонов и инвариантов не меняют существующую игру", () => {
	const target = createNewGameState(1)
	const before = structuredClone(target)
	const corruptions = [
		(save) => { save.version++ },
		(save) => { delete save.state.slaves },
		(save) => { save.state.slaves = -1 },
		(save) => { save.state.money = 0.1 },
		(save) => { save.state.stress = 101 },
		(save) => { save.state.grace = -101 },
		(save) => { save.state.random_state.value = 4294967296 },
		(save) => { save.state.random_state.seed = "1" },
		(save) => { save.state.phase = "compute" },
		(save) => { save.state.phase = "player" },
		(save) => { save.state.jobs[0].assigned_slaves = 11 },
		(save) => { save.state.jobs[0].mode = "temporary" },
		(save) => { save.state.jobs[0].per_slave_effects = [] },
		(save) => { save.state.jobs.shift() },
		(save) => { save.state.buildings = [] },
		(save) => { save.state.buildings[0].amount = 0 },
		(save) => { save.state.buildings[0].definition_id = "missing" },
		(save) => { save.state.buildings.push({ ...save.state.buildings[0] }) },
		(save) => { save.state.id_counter = 0 },
		(save) => { save.state.active_statuses[0].id = save.state.active_statuses[1].id },
		(save) => { save.state.active_statuses[0].turns_left = 0 },
		(save) => { save.state.active_statuses[0].on_turn_effects = [{ type: "unknown" }] },
		(save) => { save.state.event_queue[0].event.options[0].effects = [{ type: "unknown" }] },
		(save) => { save.state.event_queue[0].event.id = "different" },
		(save) => { save.state.flags = ["same", "same"] },
		(save) => { save.state.turn = 9999 },
		(save) => { save.saved_at = false },
	]
	for (const corrupt of corruptions) {
		const save = JSON.parse(serializeGame(dynamicState()))
		corrupt(save)
		assert.throws(() => restoreGame(target, JSON.stringify(save)), corrupt.toString())
		assert.deepEqual(target, before)
	}
	assert.throws(() => restoreGame(target, "bad JSON"))
	assert.deepEqual(target, before)
})

test("неизвестный defined-ID в истории отклоняется, dynamic-истории достаточно тегов", () => {
	const state = dynamicState()
	chooseEventOption(state, "accept")
	updatePhaseFromQueue(state)
	const save = JSON.parse(serializeGame(state))
	delete save.state.event_history[0].tags
	assert.throws(() => parseSave(JSON.stringify(save)), /Неизвестный ID event/)
})

test("повреждённый слот виден в списке, посторонние данные не читаются как сохранения", () => {
	const map = new Map([["cotton_fields_forever_save:broken", "bad"], ["other", "private"]])
	const store = { length: 2, key: (index) => [...map.keys()][index], getItem: (key) => map.get(key) }
	const slots = listStorageSaves(store)
	assert.equal(slots.length, 1)
	assert.equal(slots[0].name, "broken")
	assert.equal(slots[0].is_valid, false)
	assert.equal(map.get("other"), "private")
})
