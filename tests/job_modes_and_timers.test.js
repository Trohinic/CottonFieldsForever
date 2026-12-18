import "./setup.js"
/** Проверки режимов работ и таймеров сущностей. */

import { buildingId, jobId } from "./fixtures.js"
import test from "node:test"
import assert from "node:assert/strict"
import { ScenarioState as GameState } from "./fixtures.js"
import { Registry, resolveEntity, hasTag } from "../src/core/entities/registry.js"
import { addJob, addJobProduction, cancelTemporaryJob, assignSlaves, getScaledEffects, removeMatchingJobs } from "../src/systems/jobs.js"
import * as Buildings from "../src/systems/buildings.js"
import { applyEffect, validateAndApplyEffects } from "../src/systems/effects/effects.js"
import { prepareTurn, processJobEffects, processJobProduction, completeJobs } from "../src/core/turn_manager.js"
import { calculateModifiedValue } from "../src/systems/modifiers/modifiers.js"
import { isMet } from "../src/systems/conditions.js"
import { validateEffect } from "../src/validation/effects.js"
import { validateModifier } from "../src/validation/modifiers.js"
import { scaleEffect } from "../src/systems/effects/scaling.js"

function state() {
	return { ...structuredClone(GameState), jobs: [], buildings: [], id_counter: 0, stress: 30, money: 0 }
}
function money(amount) { return { type: "effct_changeMoney", mode: "add", amount } }
function definition(id, fields = {}) {
	return { id, name: id, description: "Test", tags: ["construction", "field"], mode: "temporary", ...fields }
}
function register(t, kind, value) {
	const previous = Registry[kind][value.id]
	Registry[kind][value.id] = value
	t.after(() => previous === undefined ? delete Registry[kind][value.id] : Registry[kind][value.id] = previous)
}
function permanent(t, fields = {}) {
	const s = state()
	register(t, "job", definition("job_cycle", { mode: "permanent", ...fields }))
	register(t, "building", { ...Registry.building.bld_cotton_field, id: "bld_cycle", job_ids: ["job_cycle"], modifiers: [] })
	Buildings.addCompletedBuildings(s, "bld_cycle", 1)
	return s
}

test("постоянная работа повторяет эффекты завершения, сохраняет остаток производства и месячные эффекты", (t) => {
	const s = permanent(t, { production_required: 100, on_complete_effects: [money(10)], per_slave_effects: [money(2)] })
	assignSlaves(s, jobId(s, "job_cycle"), 2)
	assert.deepEqual(getScaledEffects(s, s.jobs[0]), [money(4)])
	addJobProduction(s, jobId(s, "job_cycle"), 250)
	assert.equal(s.money, 20)
	assert.equal(s.jobs[0].production_gained, 50)
	assert.equal(s.jobs[0].assigned_slaves, 2)
	addJobProduction(s, jobId(s, "job_cycle"), 50)
	assert.equal(s.money, 30)
	assert.equal(s.jobs[0].production_gained, 0)
	assert.equal(Registry.job.job_cycle.production_gained, undefined)
})

test("все четыре типа работ выполняют месячные эффекты, производство накапливают только работы с целью", (t) => {
	const s = permanent(t, { per_slave_effects: [money(1)] })
	register(t, "job", definition("job_cycle_producer", { mode: "permanent", production_required: 5, per_slave_effects: [money(2)], on_complete_effects: [money(10)] }))
	register(t, "building", { ...Registry.building.bld_cotton_field, id: "bld_cycle_producer", job_ids: ["job_cycle_producer"], modifiers: [] })
	Buildings.addCompletedBuildings(s, "bld_cycle_producer", 1)
	addJob(s, definition("temporary_idle", { per_slave_effects: [money(3)] }))
	addJob(s, definition("temporary_producer", { production_required: 5, per_slave_effects: [money(4)], on_complete_effects: [money(100)] }))
	for (const job of s.jobs) assignSlaves(s, job.id, 1)
	const frame = prepareTurn(s)
	processJobEffects(s, frame)
	assert.equal(s.money, 10)
	processJobProduction(s, frame)
	assert.equal(s.jobs.length, 4)
	completeJobs(s, frame)
	assert.equal(s.jobs.length, 3)
	// BASE_PRODUCTION_PER_SLAVE = 10: two cycles for the permanent producer.
	assert.equal(s.money, 130)
	assert.equal(s.jobs.find((job) => job.definition_id === "job_cycle_producer").production_gained, 0)
	assert.equal(s.jobs.find((job) => job.definition_id === "temporary_idle").production_gained, undefined)
})

test("временная работа завершается один раз и теряет избыток производства", () => {
	const s = state()
	addJob(s, definition("temporary", { production_required: 100, on_complete_effects: [money(10)] }))
	addJobProduction(s, jobId(s, "temporary"), 250)
	assert.equal(s.money, 10)
	assert.equal(s.jobs.length, 0)
})

test("ID временных defined-работ содержит ход и растущий счётчик созданий, сохраняемый после отмены и загрузки", (t) => {
	const s = state()
	s.turn = 12
	register(t, "job", definition("job_defined", { production_required: 100, per_slave_effects: [money(2)] }))
	applyEffect(s, { type: "effct_addJob", definition_id: "job_defined" })
	applyEffect(s, { type: "effct_addJob", definition_id: "job_defined" })
	assert.deepEqual(s.jobs.map((job) => job.id), ["job_defined_1801_01_1", "job_defined_1801_01_2"])
	assert.equal(s.id_counter, 2)
	assert.equal(s.jobs[0].definition_id, "job_defined")
	assert.equal(s.jobs[0].tags, undefined)
	assert.equal(resolveEntity("job", s.jobs[0]), Registry.job.job_defined)
	cancelTemporaryJob(s, s.jobs[0].id)
	const restored = JSON.parse(JSON.stringify(s))
	addJob(restored, { definition_id: "job_defined" })
	assert.equal(restored.jobs[1].id, "job_defined_1801_01_3")
	assert.equal(restored.id_counter, 3)
	assignSlaves(restored, restored.jobs[0].id, 1)
	assert.deepEqual(getScaledEffects(restored, restored.jobs[0]), [money(2)])
})

test("прогресс меняется по точному runtime ID или по defined ID всех экземпляров", (t) => {
	const s = state()
	register(t, "job", definition("job_defined", { production_required: 100 }))
	addJob(s, { definition_id: "job_defined" }); addJob(s, { definition_id: "job_defined" })
	applyEffect(s, { type: "effct_changeJobProgress", id: s.jobs[0].id, mode: "add", amount: 25 })
	assert.deepEqual(s.jobs.map((job) => job.production_gained), [25, 0])
	applyEffect(s, { type: "effct_changeJobProgress", definition_id: "job_defined", mode: "multiply", amount: 2 })
	assert.deepEqual(s.jobs.map((job) => job.production_gained), [50, 0])
	applyEffect(s, { type: "effct_changeJobProgress", definition_id: "job_defined", mode: "add", amount: 100 })
	assert.equal(s.jobs.length, 0)
})

test("прогресс постоянной работы меняется по ID и сохраняется до сноса последнего здания-источника", (t) => {
	const s = permanent(t, { production_required: 100 })
	Buildings.addCompletedBuildings(s, "bld_cycle", 1)
	applyEffect(s, { type: "effct_changeJobProgress", definition_id: "job_cycle", mode: "add", amount: 42 })
	Buildings.demolish(s, buildingId(s, "bld_cycle"))
	assert.equal(s.jobs[0].production_gained, 42)
	Buildings.demolish(s, buildingId(s, "bld_cycle"))
	assert.equal(s.jobs.length, 0)
	Buildings.addCompletedBuildings(s, "bld_cycle", 1)
	assert.equal(s.jobs[0].production_gained, 0)
	assert.equal(s.id_counter, 4)
})

test("постоянная работа требует здания, её нельзя отменить или удалить", (t) => {
	const s = state()
	const before = structuredClone(s)
	assert.throws(() => addJob(s, { definition_id: "job_cotton_field" }), /источник/)
	assert.deepEqual(s, before)
	const built = permanent(t)
	assert.throws(() => cancelTemporaryJob(built, "job_cycle"))
	assert.throws(() => removeMatchingJobs(built, "all"))
})

test("модификаторы временной defined-работы исключают только собственный runtime-экземпляр", (t) => {
	const s = state()
	register(t, "job", definition("job_defined", { per_slave_modifiers: [{ type: "modf_jobEfficiency", tag: "field", mode: "add_procent", amount: 10 }] }))
	addJob(s, { definition_id: "job_defined" }); addJob(s, { definition_id: "job_defined" })
	assignSlaves(s, s.jobs[0].id, 2); assignSlaves(s, s.jobs[1].id, 3)
	assert.equal(calculateModifiedValue(s, "modf_jobEfficiency", s.jobs[0]), 1.3)
	assert.equal(calculateModifiedValue(s, "modf_jobEfficiency", s.jobs[1]), 1.2)
})

test("пересечение тегов применяется к работам, назначениям, условиям, модификаторам, истории и удалению зданий", (t) => {
	const s = state()
	addJob(s, definition("both", { production_required: 100 }))
	addJob(s, definition("one", { tags: ["field"], production_required: 100 }))
	applyEffect(s, { type: "effct_assignFreeSlaves", tag: ["construction", "field"], amount: 2 })
	assert.deepEqual(s.jobs.map((job) => job.assigned_slaves), [2, 0])
	applyEffect(s, { type: "effct_changeJobProgress", tag: ["construction", "field"], mode: "add", amount: 20 })
	assert.deepEqual(s.jobs.map((job) => job.production_gained), [20, 0])
	assert.equal(isMet(s, { type: "cond_hasJob", tag: ["field", "missing"] }), false)
	assert.equal(isMet(s, { type: "cond_hasJob", tag: ["construction", "field"] }), true)
	s.active_statuses.push({ id: "bonus", tags: [], turns_left: -1, modifiers: [{ type: "modf_jobEfficiency", tag: ["construction", "field"], mode: "add_procent", amount: 50 }] })
	assert.equal(calculateModifiedValue(s, "modf_jobEfficiency", s.jobs[0]), 1.5)
	assert.equal(calculateModifiedValue(s, "modf_jobEfficiency", s.jobs[1]), 1)
	s.event_history.push({ definition_id: "evt", tags: ["field", "construction"], turn: 0, option_id: "ok" })
	assert.equal(isMet(s, { type: "cond_eventOccurred", tag: ["construction", "field"] }), true)
	assert.equal(isMet(s, { type: "cond_eventOccurred", tag: ["missing", "field"] }), false)
	s.buildings.push({ id: "bld_cotton_field", definition_id: "bld_cotton_field", amount: 1 })
	Buildings.removeMatchingBuildings(s, ["field", "missing"])
	assert.equal(s.buildings.length, 1)
	Buildings.removeMatchingBuildings(s, ["field", "cotton"])
	assert.equal(s.buildings.length, 0)
	removeMatchingJobs(s, ["construction", "field"])
	assert.deepEqual(s.jobs.map((job) => job.definition_id), ["one"])
	assert.equal(hasTag({ tags: ["field"] }, ["all", "field"]), true)
})

test("изменение срока пропускает бессрочные статусы и обрабатывает истечение до следующего эффекта", (t) => {
	const s = state()
	register(t, "active_status", { id: "sts_defined", tags: ["weather", "field"], on_expire_effects: [money(5)] })
	s.active_statuses.push({ id: "sts_defined", definition_id: "sts_defined", turns_left: 2 }, { id: "endless", tags: ["weather", "field"], turns_left: -1 })
	validateAndApplyEffects(s, [
		{ type: "effct_changeStatusDuration", tag: ["weather", "field"], mode: "add", amount: -2 },
		{ type: "effct_changeMoney", mode: "multiply", amount: 3 },
	])
	assert.equal(s.money, 15)
	assert.deepEqual(s.active_statuses.map((status) => status.id), ["endless"])
	assert.equal(s.active_statuses[0].turns_left, -1)
})

test("умножение срока округляется вниз, повторный вход в истечение защищён, снимок чтения не меняется", () => {
	const s = state()
	s.active_statuses.push({ id: "sts", definition_id: "sts", tags: ["weather"], turns_left: 3, on_expire_effects: [money(7), { type: "effct_changeStatusDuration", tag: "weather", mode: "add", amount: -1 }] })
	const read_state = structuredClone(s)
	applyEffect(s, { type: "effct_changeStatusDuration", definition_id: "sts", mode: "multiply", amount: 0.5 }, { read_state })
	assert.equal(s.active_statuses[0].turns_left, 1)
	applyEffect(s, { type: "effct_changeStatusDuration", definition_id: "sts", mode: "add", amount: -10 }, { read_state })
	assert.equal(s.money, 7)
	assert.equal(s.active_statuses.length, 0)
	assert.equal(read_state.active_statuses[0].turns_left, 3)
})

test("таймеры решений выбирают определения каталога, ограничивают кулдаун и сохраняют остальные счётчики", (t) => {
	const s = state()
	register(t, "decision", { id: "dcsn_defined", name: "", description: "", tags: ["field", "work"], base_cooldown: 0, max_uses: -1 })
	register(t, "decision", { id: "local", name: "", description: "", tags: ["field"], base_cooldown: 0, max_uses: -1 })
	s.decisions.push({ id: "dcsn_defined", cooldown: 5, uses: 2, used_this_turn: true }, { id: "local", cooldown: 3, uses: 0, used_this_turn: false })
	applyEffect(s, { type: "effct_changeDecisionCooldown", tag: ["field", "work"], mode: "multiply", amount: 0.5 })
	assert.deepEqual(s.decisions.map((d) => d.cooldown), [2, 3])
	applyEffect(s, { type: "effct_changeDecisionCooldown", definition_id: "dcsn_defined", mode: "add", amount: -9 })
	assert.equal(s.decisions[0].cooldown, 0)
	assert.equal(s.decisions[0].uses, 2)
	assert.equal(s.decisions[0].used_this_turn, true)
})

test("новые таймеры масштабируются как числовые эффекты и отклоняют неверные эффекты до изменения состояния", () => {
	for (const type of ["effct_changeStatusDuration", "effct_changeDecisionCooldown", "effct_changeJobProgress"]) {
		assert.equal(scaleEffect({ type, id: "x", mode: "multiply", amount: 0.5 }, 2).amount, 0)
		assert.equal(scaleEffect({ type, tag: ["a", "b"], mode: "add", amount: 2 }, 3).amount, 6)
		for (const selector of [{}, { id: "x", tag: "a" }, { tag: [] }, { tag: [1] }, { tag: "" }])
			assert.throws(() => validateEffect({ type, ...selector, mode: "add", amount: 2 }))
	}
	const s = state(), before = structuredClone(s)
	assert.throws(() => validateAndApplyEffects(s, [money(10), { type: "effct_changeStatusDuration", tag: [], mode: "add", amount: 1 }]))
	assert.deepEqual(s, before)
	assert.throws(() => validateModifier({ type: "modf_jobEfficiency", tag: "all", mode: "add_" + "percent", amount: 1 }))
})


test("завершение временной defined-работы может создать новый экземпляр того же определения", (t) => {
	const s = state()
	register(t, "job", definition("job_renew", { production_required: 10, on_complete_effects: [money(1), { type: "effct_addJob", definition_id: "job_renew" }] }))
	addJob(s, { definition_id: "job_renew" })
	const old_id = s.jobs[0].id
	addJobProduction(s, old_id, 100)
	assert.equal(s.money, 1)
	assert.equal(s.jobs.length, 1)
	assert.notEqual(s.jobs[0].id, old_id)
	assert.equal(s.jobs[0].production_gained, 0)
	assert.equal(s.id_counter, 2)
})

test("завершение постоянной работы останавливается после удаления здания и защищено от рекурсивного изменения прогресса", (t) => {
	const s = permanent(t, { production_required: 10, on_complete_effects: [money(1), { type: "effct_changeJobProgress", definition_id: "job_cycle", mode: "add", amount: 10 }] })
	addJobProduction(s, jobId(s, "job_cycle"), 20)
	assert.equal(s.money, 2)
	assert.equal(s.jobs[0].production_gained, 20)
	Registry.job.job_cycle.on_complete_effects = [money(1), { type: "effct_removeBuilding", tag: "cotton" }]
	addJobProduction(s, jobId(s, "job_cycle"), 0)
	assert.equal(s.money, 3)
	assert.equal(s.jobs.length, 0)
})

test("синхронизация зданий отклоняет временные работы в качестве общих работ до изменения состояния", (t) => {
	const s = state()
	register(t, "job", definition("job_temp"))
	register(t, "building", { id: "bld_invalid", tags: [], job_ids: ["job_temp"] })
	s.buildings.push({ id: "bld_invalid", definition_id: "bld_invalid", amount: 1 })
	const before = structuredClone(s)
	assert.throws(() => Buildings.syncLinkedJobs(s), /permanent/)
	assert.deepEqual(s, before)
})

test("переполнение счётчика не создаёт работы и не списывает оплату строительства", () => {
	const s = state()
	s.money = 100000
	s.id_counter = Number.MAX_SAFE_INTEGER
	const before = structuredClone(s)
	assert.throws(() => addJob(s, definition("overflow")), /id_counter/)
	assert.deepEqual(s, before)
	assert.throws(() => Buildings.startConstruction(s, "bld_cotton_field"), /id_counter/)
	assert.deepEqual(s, before)
})

test("истечение статуса удаляет бонусы вместимости и сразу восстанавливает допустимые назначения", (t) => {
	const s = permanent(t, { base_capacity: 1 })
	s.active_statuses.push({ id: "capacity", definition_id: "capacity", tags: [], turns_left: 1, modifiers: [{ type: "modf_jobCapacity", tag: "all", mode: "add", amount: 4 }], on_expire_effects: [money(3)] })
	assignSlaves(s, jobId(s, "job_cycle"), 5)
	applyEffect(s, { type: "effct_changeStatusDuration", definition_id: "capacity", mode: "multiply", amount: 0 })
	assert.equal(s.jobs[0].assigned_slaves, 1)
	assert.equal(s.money, 3)
	assert.equal(s.active_statuses.length, 0)
})
