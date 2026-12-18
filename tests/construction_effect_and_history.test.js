import "./setup.js"
/** Проверки принудительной стройки и истории без определений событий. */
import test from "node:test"
import assert from "node:assert/strict"
import { ScenarioState as GameState } from "./fixtures.js"
import { Registry } from "../src/core/entities/registry.js"
import { applyEffect, validateAndApplyEffects } from "../src/systems/effects/effects.js"
import * as Buildings from "../src/systems/buildings.js"
import { createEventHistoryEntry } from "../src/systems/events.js"
import { isMet } from "../src/systems/conditions.js"

/** Создаёт состояние для проверки обхода ограничений. @returns {Object} Состояние. */
function createState() {
	const state = structuredClone(GameState)
	state.phase = "events"
	state.money = -100
	state.buildings[0].amount = 5
	return state
}

test("эффект бесплатно создаёт стройки сверх лимитов, независимо от условий и фазы", (t) => {
	const state = createState()
	const original = Registry.building.bld_cotton_field
	t.after(() => { Registry.building.bld_cotton_field = original })
	Registry.building.bld_cotton_field = { ...original, base_max_amount: 0,
		is_visible_conditions: [{ type: "cond_moneyAtLeast", amount: 10000 }],
		construction_conditions: [{ type: "cond_hasFlag", flag: "permit" }] }
	applyEffect(state, { type: "effct_startConctruction", id: original.id, production_cost: 500 })
	applyEffect(state, { type: "effct_startConctruction", id: original.id })
	const jobs = state.jobs.filter(job => job.building_id === original.id)
	assert.equal(jobs.length, 2)
	assert.notEqual(jobs[0].id, jobs[1].id)
	assert.deepEqual(jobs.map(job => job.production_required), [500, original.cost_production])
	assert.ok(jobs.every(job => job.paid_money === 0 && job.assigned_slaves === 0 && job.production_gained === 0))
	assert.equal(state.money, -100)
	Buildings.cancelConstruction(state, jobs[1].id)
	assert.equal(state.money, -100)
	applyEffect(state, { type: "effct_changeJobProgress", id: jobs[0].id, mode: "add", amount: 500 })
	assert.equal(state.jobs.some(job => job.id === jobs[0].id), false)
	assert.equal(state.buildings.find(b => b.definition_id === original.id).amount, 6)
})

test("неверная стройка в любой ветви отклоняет весь список до изменений", () => {
	for (const fields of [{ id: "missing" }, ...[0, -1, 1.5, null, "100", Infinity, Number.MAX_SAFE_INTEGER + 1].map(production_cost => ({ id: "bld_cotton_field", production_cost }))]) {
		const state = createState()
		const before = structuredClone(state)
		assert.throws(() => validateAndApplyEffects(state, [
			{ type: "effct_changeMoney", mode: "add", amount: 100 },
			{ type: "effct_randomChance", chance: 0, success: [{ type: "effct_startConctruction", ...fields }], failure: [] },
		]))
		assert.deepEqual(state, before)
	}
})

test("dynamic-история хранит только факт выбора и независимую копию тегов", () => {
	const instance = { id: "evnt_local_1800_01_42", definition_id: "evnt_local", event: {
		id: "evnt_local", tags: ["field", "negative"], name: "Неурожай", options: [{ id: "accept", effects: [] }],
	} }
	const history = createEventHistoryEntry(instance, 1, "accept")
	assert.deepEqual(history, { id: instance.id, definition_id: "evnt_local", turn: 1, option_id: "accept", tags: ["field", "negative"] })
	instance.event.tags.length = 0
	const state = structuredClone(GameState)
	state.turn = 3
	state.event_history = JSON.parse(JSON.stringify([history]))
	assert.equal(isMet(state, { type: "cond_eventOccurred", tag: ["field", "negative"] }), true)
	assert.equal(isMet(state, { type: "cond_eventOccurredAtLeastAgo", definition_id: "evnt_local", turns: 2 }), true)
	assert.equal(isMet(state, { type: "cond_eventOptionIs", definition_id: "evnt_local", option_id: "accept" }), true)
	assert.deepEqual(createEventHistoryEntry({ id: "defined_1", definition_id: "defined" }, 2, "ok"), {
		id: "defined_1", definition_id: "defined", turn: 2, option_id: "ok",
	})
})
