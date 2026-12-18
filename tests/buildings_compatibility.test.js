import "./setup.js"
import test from "node:test"
import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import * as Game from "../src/core/game.js"
import { createNewGameState } from "../src/core/session/new_game.js"
import { advanceTurn } from "../src/core/turn_manager.js"
import * as Buildings from "../src/systems/buildings.js"
import * as Conditions from "../src/systems/conditions.js"
import * as Effects from "../src/systems/effects/effects.js"
import { calculateTurnForecast } from "../src/systems/forecast.js"
import { restoreGame, serializeGame } from "../src/core/saves/serialization.js"

// Сохранено до переименований в 336be59, без стартовых событий.
const original = await readFile(new URL("./fixtures/construction_v1.json", import.meta.url), "utf8")
const saved = JSON.parse(original)

test("стройка из версии 1 загружается с метаданными пакетов и без них", () => {
	const legacy = structuredClone(saved)
	delete legacy.content_packages
	const restored = {}
	assert.equal(restoreGame(restored, JSON.stringify(legacy)).code, "CONTENT_CHANGED")
	assert.deepEqual(restored, saved.state)
	assert.equal(restoreGame(restored, original), null)
	assert.deepEqual(JSON.parse(serializeGame(restored)), saved)

	// Строковый ключ с исходным написанием должен работать в старых пакетах.
	const fresh = createNewGameState(7)
	Effects.applyEffect(fresh, {
		type: "effct_startConctruction",
		id: "bld_cotton_field",
		production_cost: 500,
	})
	assert.deepEqual(fresh, restored)
	advanceTurn(restored)
	advanceTurn(fresh)
	assert.deepEqual(fresh, restored)
	assert.deepEqual(
		[
			restored.phase,
			restored.turn,
			restored.money,
			restored.random_state.value,
			restored.id_counter,
			restored.event_queue.length,
		],
		["events", 1, 4800, 3663131633, 6, 1],
	)
})

test("условия по тегам учитывают количество готовых зданий и пропускают стройки", () => {
	const state = structuredClone(saved.state)
	Buildings.addCompletedBuildings(state, "bld_cotton_field", 2)
	const before = structuredClone(state)
	assert.equal(Buildings.countBuildingsByTag(state, ["field", "cotton"]), 3)
	assert.equal(Buildings.countBuildingsByTag(state, "all"), 4)
	assert.equal(
		Conditions.isMet(state, {
			type: "cond_hasBuildingsAtLeast",
			tag: "field",
			amount: 4,
		}),
		false,
	)
	for (let i = 0; i < 2; i++) {
		const field = Buildings.getConstructionOptions(state).find(
			(item) => item.id === "bld_cotton_field",
		)
		assert.equal(field.amount, 3)
		assert.equal(field.construction_amount, 1)
		calculateTurnForecast(state, { include_sources: true })
	}
	assert.deepEqual(state, before)
})

test("команда стройки принимает ID определения, снос и отмена требуют ID экземпляра", () => {
	Game.initializeGame(7, { debug: true })
	const before = Game.getDebugState()
	const { id: instance_id, definition_id } = before.buildings[0]
	assert.notEqual(instance_id, definition_id)
	assert.throws(() => Game.demolishBuilding(definition_id), { code: "BUILDING_NOT_FOUND" })
	assert.deepEqual(Game.getDebugState(), before)
	Game.executeDebugEffects({ type: "effct_changeMoney", mode: "add", amount: 15000 })
	Game.startConstruction(definition_id)
	const started = Game.getDebugState()
	const job = started.jobs.find((entry) => entry.building_id === definition_id)
	assert.equal(started.money, before.money + 15000 - job.paid_money)
	assert.throws(() => Game.cancelConstruction(job.definition_id), { code: "JOB_NOT_CANCELLABLE" })
	Game.getGameView()
	Game.getGameView()
	assert.deepEqual(Game.getDebugState(), started)
	Game.cancelConstruction(job.id)
	Game.demolishBuilding(instance_id)
	assert.equal(
		Game.getDebugState().buildings.some((entry) => entry.id === instance_id),
		false,
	)
})
