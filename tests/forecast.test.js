import "./setup.js"
/** Прогнозы читают снимок, не исполняют сущности и не расходуют случайность. */
import test from "node:test"
import assert from "node:assert/strict"
import { createNewGameState } from "../src/core/session/new_game.js"
import { calculateTurnForecast } from "../src/systems/forecast.js"
import { addJob, assignSlaves } from "../src/systems/jobs.js"
import { addStatus } from "../src/systems/statuses.js"
import * as Buildings from "../src/systems/buildings.js"
import { Registry } from "../src/core/entities/registry.js"
import { advanceTurn } from "../src/core/turn_manager.js"

const money = (amount, mode = "add") => ({ type: "effct_changeMoney", mode, amount })
const stress = (amount, mode = "add") => ({ type: "effct_changeStress", mode, amount })
function status(state, fields) {
	addStatus(state, { id: "sts_forecast", name: "", description: "", tags: [], ...fields })
}
function job(state, fields) {
	addJob(state, { id: "job_forecast", name: "", description: "", tags: [], mode: "temporary", ...fields })
	return state.jobs.at(-1)
}

function breakdown(state) {
	const before = structuredClone(state)
	const { money_sources, ...total } = calculateTurnForecast(state, { include_sources: true })
	assert.deepEqual(total, calculateTurnForecast(state))
	assert.equal(money_sources.reduce((sum, source) => sum + source.money, 0), total.money)
	assert.ok(money_sources.every(source => Number.isSafeInteger(source.money) && source.money !== 0))
	assert.deepEqual(state, before)
	return money_sources
}

test("денежные операции выполняются по порядку, стресс не ограничивается диапазоном, чтение чистое", () => {
	const state = createNewGameState(1)
	// Месячный расчёт проверяется после вступительного события.
	state.event_queue = []
	state.phase = "player"
	state.stress = 98
	status(state, { on_turn_effects: [money(10), money(2, "multiply"), stress(10), stress(-3)] })
	const before = structuredClone(state)
	assert.deepEqual(calculateTurnForecast(state), { money: 920, stress: 7 })
	assert.deepEqual(state, before)
	advanceTurn(state)
	assert.equal(state.money - before.money, 920)
	assert.equal(state.stress, 97) // Реальный ход ограничивает +10 до 100, затем -3.
})

test("завершение временной работы, повторные циклы постоянной и истечение статуса входят в прогноз", (t) => {
	const state = createNewGameState(2)
	state.event_queue = []
	state.phase = "player"
	state.stress = 30
	const temporary = job(state, { production_required: 10, on_complete_effects: [money(25), stress(2)] })
	assignSlaves(state, temporary.id, 1)
	Registry.job.job_cycles = { id: "job_cycles", name: "", description: "", tags: [], mode: "permanent", base_capacity: 10, production_required: 5, on_complete_effects: [money(4)] }
	Registry.building.bld_cycles = { ...Registry.building.bld_cotton_field, id: "bld_cycles", job_ids: ["job_cycles"], modifiers: [], upkeep_effects: [] }
	t.after(() => { delete Registry.job.job_cycles; delete Registry.building.bld_cycles })
	Buildings.addCompletedBuildings(state, "bld_cycles", 1)
	assignSlaves(state, state.jobs.at(-1).id, 1)
	status(state, { turns_left: 1, on_turn_effects: [money(3)], on_expire_effects: [money(7), stress(-1)] })
	const before = structuredClone(state)
	assert.deepEqual(calculateTurnForecast(state), { money: -257, stress: 1 })
	const sources = breakdown(state)
	assert.equal(sources.find(source => source.definition_id === "job_forecast" && source.stage === "completion").money, 25)
	assert.equal(sources.find(source => source.definition_id === "job_cycles" && source.stage === "completion").money, 8)
	assert.equal(sources.find(source => source.definition_id === "sts_forecast" && source.stage === "expiry").money, 7)
	advanceTurn(state)
	assert.equal(state.money - before.money, -257)
	assert.equal(state.stress - before.stress, 1)
})

test("случайные ветви и каскады сущностей исключаются, условия и коэффициенты читают исходное состояние", () => {
	const state = createNewGameState(3)
	const newStatus = { id: "sts_new", name: "", description: "", tags: [], on_turn_effects: [money(1000)] }
	status(state, { on_turn_effects: [
		money(10),
		{ type: "effct_if", condition: { type: "cond_moneyAtLeast", amount: 1205 }, then: [money(999)], else: [money(5)] },
		{ type: "effct_randomChance", chance: 100, success: [money(1000)], failure: [] },
		{ type: "effct_randomList", options: [{ weight: 1, effects: [stress(100)] }] },
		{ type: "effct_addStatus", status: newStatus },
	] })
	const before = structuredClone(state)
	assert.deepEqual(calculateTurnForecast(state), { money: -285, stress: 0 })
	assert.equal(breakdown(state).find(source => source.definition_id === "sts_forecast").money, 15)
	assert.deepEqual(state, before)
})

test("масштабирование месячных эффектов, бонусы стресса и нулевая эффективность", () => {
	const state = createNewGameState(4)
	state.stress = 30
	status(state, { modifiers: [{ type: "modf_stressGain", mode: "multiply", amount: 2 }] })
	const temporary = job(state, { per_slave_effects: [money(10), stress(2)] })
	assignSlaves(state, temporary.id, 3)
	assert.deepEqual(calculateTurnForecast(state), { money: -270, stress: 12 })
	assert.equal(breakdown(state).find(source => source.definition_id === "job_forecast").money, 30)
	state.stress = 0
	assert.deepEqual(calculateTurnForecast(state), { money: -300, stress: 0 })
	assert.equal(breakdown(state).some(source => source.kind === "job"), false)
})

test("источники разделяют доходы и расходы, учитывают последовательные умножения и округления", () => {
	const state = createNewGameState(5)
	state.money = 1201
	status(state, { on_turn_effects: [money(10), money(0.5, "multiply"), money(0)] })
	const sources = breakdown(state)
	assert.deepEqual(sources.filter(source => source.definition_id === "sts_forecast").map(source => source.money), [10, -606])
	assert.equal(sources.find(source => source.kind === "slaves").money, -100)
})

test("эффекты и содержание типа здания агрегируются с учётом количества и модификаторов", t => {
	const state = createNewGameState(6)
	Registry.building.bld_forecast = {
		...Registry.building.bld_cotton_field, id: "bld_forecast", job_ids: [],
		on_turn_effects: [money(20)], upkeep_effects: [money(-10)],
		modifiers: [],
	}
	t.after(() => delete Registry.building.bld_forecast)
	Buildings.addCompletedBuildings(state, "bld_forecast", 3)
	status(state, { modifiers: [{ type: "modf_buildingUpkeep", tag: "all", mode: "multiply", amount: 2 }] })
	assert.deepEqual(breakdown(state).filter(source => source.definition_id === "bld_forecast"), [
		{ kind: "building", definition_id: "bld_forecast", stage: "monthly", money: 60 },
		{ kind: "building", definition_id: "bld_forecast", stage: "upkeep", money: -60 },
	])
})
