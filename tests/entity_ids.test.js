import "./setup.js"
/** Контракт общего счётчика, runtime ID, definition_id и self. */

import { buildingId } from "./fixtures.js"

import test from "node:test"
import assert from "node:assert/strict"
import { createEmptyState } from "../src/core/session/game_state.js"
import { createEntityIdentity, validateEntityIdentities } from "../src/core/entities/entity_ids.js"
import { Registry, resolveEntity } from "../src/core/entities/registry.js"
import { addStatus } from "../src/systems/statuses.js"
import { addJob, assignSlaves } from "../src/systems/jobs.js"
import * as Buildings from "../src/systems/buildings.js"
import { applyEffect, validateAndApplyEffects } from "../src/systems/effects/effects.js"
import { prepareTurn, tickStatuses, processStatusTurnEffects, processJobEffects, processBuildingTurnEffects, processBuildingUpkeep } from "../src/core/turn_manager.js"
import { validateEffect } from "../src/validation/effects.js"
import { findLatestEvent, isMet } from "../src/systems/conditions.js"

/** Создаёт пустую плантацию с общим нулевым счётчиком. @returns {Object} Состояние. */
function state() {
	const result = createEmptyState()
	Object.assign(result, { jobs: [], buildings: [], id_counter: 0, slaves: 10, stress: 30, money: 100000 })
	return result
}

/** Создаёт определение статуса. @param {Object} [extra] Изменения. @returns {Object} Определение. */
function status(extra = {}) {
	return { id: "sts_test", name: "", description: "", tags: ["test"], ...extra }
}

/** Создаёт временную работу. @param {Object} [extra] Изменения. @returns {Object} Определение. */
function job(extra = {}) {
	return { id: "job_test", name: "", description: "", mode: "temporary", tags: ["test"], ...extra }
}

/** Регистрирует временное определение. @param {Object} t Тест. @param {string} kind Вид. @param {Object} value Определение. @returns {void} */
function register(t, kind, value) {
	const previous = Registry[kind][value.id]
	Registry[kind][value.id] = value
	t.after(() => previous === undefined ? delete Registry[kind][value.id] : Registry[kind][value.id] = previous)
}

test("пустое состояние не расходует runtime ID до инициализации", () => {
	const s = createEmptyState()
	assert.equal(s.id_counter, 0)
	assert.deepEqual(s.jobs, [])
	assert.deepEqual(s.buildings, [])
	assert.equal(Object.hasOwn(s, "jobs_created"), false)
	validateEntityIdentities(s)
})

test("динамические сущности и здания расходуют общий счётчик, исходные определения не меняются", () => {
	const s = state()
	const source = status()
	const copy = structuredClone(source)
	addStatus(s, source)
	addJob(s, job())
	Buildings.addCompletedBuildings(s, "bld_cotton_field", 2)
	assert.equal(s.active_statuses[0].id, "sts_test_1800_01_1")
	assert.equal(s.jobs[0].id, "job_test_1800_01_2")
	assert.equal(s.buildings[0].id, "bld_cotton_field_1800_01_3")
	assert.equal(s.jobs[1].id, "job_cotton_field_1800_01_4")
	assert.equal(s.id_counter, 4)
	assert.deepEqual(source, copy)
	assert.equal(s.buildings[0].amount, 2)
	validateEntityIdentities(s)
})

test("JSON сохраняет счётчик, одинаковые определения получают разные ID и дату создания", () => {
	const s = state()
	addStatus(s, status())
	const restored = JSON.parse(JSON.stringify(s))
	restored.turn = 13
	addStatus(restored, status())
	assert.equal(restored.active_statuses[0].id, "sts_test_1801_02_2")
	assert.equal(restored.active_statuses[1].id, "sts_test_1800_01_1")
	assert.equal(restored.active_statuses[0].definition_id, restored.active_statuses[1].definition_id)
	applyEffect(restored, { type: "effct_removeStatus", definition_id: "sts_test" })
	addStatus(restored, status())
	assert.equal(restored.active_statuses[0].id, "sts_test_1801_02_3")
	validateEntityIdentities(restored)
})

test("dynamic-сущности из эффектов получают definition_id из собственного описания, а не из источника", () => {
	const s = state()
	s.turn = 13
	const source = {
		id: "evnt_parent",
		options: [{
			id: "opt_create",
			effects: [
				{ type: "effct_addStatus", status: status({ id: "sts_local" }) },
				{ type: "effct_addJob", job: job({ id: "job_local", production_required: 100 }) },
			],
		}],
	}
	const original = structuredClone(source)
	const effects = source.options[0].effects
	validateAndApplyEffects(s, effects, { source })
	validateAndApplyEffects(s, effects, { source })
	assert.deepEqual(s.active_statuses.map(({ id, definition_id }) => ({ id, definition_id })), [
		{ id: "sts_local_1801_02_3", definition_id: "sts_local" },
		{ id: "sts_local_1801_02_1", definition_id: "sts_local" },
	])
	assert.deepEqual(s.jobs.map(({ id, definition_id }) => ({ id, definition_id })), [
		{ id: "job_local_1801_02_2", definition_id: "job_local" },
		{ id: "job_local_1801_02_4", definition_id: "job_local" },
	])
	applyEffect(s, { type: "effct_setStatusDuration", definition_id: "sts_local", turns_left: 7 })
	applyEffect(s, { type: "effct_changeJobProgress", definition_id: "job_local", mode: "add", amount: 5 })
	assert.ok(s.active_statuses.every((entry) => entry.turns_left === 7))
	assert.ok(s.jobs.every((entry) => entry.production_gained === 5))
	assert.deepEqual(source, original)
	validateEntityIdentities(s)
})

test("id выбирает один статус, definition_id выбирает группу, tag — пересечение", () => {
	const s = state()
	addStatus(s, status(), 2)
	addStatus(s, status(), 4)
	const latest = s.active_statuses[0]
	applyEffect(s, { type: "effct_setStatusDuration", id: latest.id, turns_left: 9 })
	assert.deepEqual(s.active_statuses.map((entry) => entry.turns_left), [9, 2])
	applyEffect(s, { type: "effct_changeStatusVisibility", definition_id: "sts_test", visibility: false })
	assert.ok(s.active_statuses.every((entry) => entry.is_visible === false))
	applyEffect(s, { type: "effct_removeStatus", tag: ["test", "missing"] })
	assert.equal(s.active_statuses.length, 2)
	applyEffect(s, { type: "effct_removeStatus", id: latest.id })
	assert.equal(s.active_statuses.length, 1)
})

test("self продлевает только текущий экземпляр, включая вложенные ветви", () => {
	const s = state()
	addStatus(s, status(), 2)
	const other = s.active_statuses[0]
	addStatus(s, status({ on_turn_effects: [{
		type: "effct_randomChance", chance: 100, success: [
			{ type: "effct_changeStatusDuration", id: "self", mode: "add", amount: 5 },
			{ type: "effct_changeStatusVisibility", id: "self", visibility: false },
		], failure: [],
	}] }), 2)
	const current = s.active_statuses[0]
	const frame = prepareTurn(s)
	tickStatuses(s, frame)
	processStatusTurnEffects(s, frame)
	assert.equal(other.turns_left, 1)
	assert.equal(current.turns_left, 6)
	assert.equal(other.is_visible, true)
	assert.equal(current.is_visible, false)
	assert.equal(frame.active_statuses[0].turns_left, 2)
})

test("self удаляет работу-источник и прекращает её месячный список", () => {
	const s = state()
	addJob(s, job({ per_slave_effects: [
		{ type: "effct_removeJob", id: "self" },
		{ type: "effct_changeMoney", mode: "add", amount: 100 },
	] }))
	assignSlaves(s, s.jobs[0].id, 1)
	addJob(s, job())
	const survivor = s.jobs[1].id
	processJobEffects(s, prepareTurn(s))
	assert.deepEqual(s.jobs.map((entry) => entry.id), [survivor])
	assert.equal(s.money, 100000)
})

test("self в списке завершения использует текущую работу", () => {
	const s = state()
	addJob(s, job({ production_required: 10, on_complete_effects: [
		{ type: "effct_assignFreeSlaves", id: "self", amount: 2 },
		{ type: "effct_changeMoney", mode: "add", amount: 5 },
	] }))
	const source = s.jobs[0]
	applyEffect(s, { type: "effct_changeJobProgress", id: source.id, mode: "add", amount: 10 })
	assert.equal(source.assigned_slaves, 2)
	assert.equal(s.jobs.length, 0)
	assert.equal(s.money, 100005)
})

test("self поддерживается в месячных списках, содержании и эффектах постройки здания", (t) => {
	for (const field of ["on_turn_effects", "upkeep_effects", "on_construction_finished_effects"]) {
		const s = state()
		register(t, "building", { ...Registry.building.bld_church, id: "bld_self", job_ids: [], modifiers: [],
			on_turn_effects: [], upkeep_effects: [], on_construction_finished_effects: [],
			[field]: [{ type: "effct_removeBuilding", id: "self" }],
		})
		Buildings.addCompletedBuildings(s, "bld_self", 1)
		if (field !== "on_construction_finished_effects") {
			const frame = prepareTurn(s)
			if (field === "on_turn_effects") processBuildingTurnEffects(s, frame)
			else processBuildingUpkeep(s, frame)
		}
		assert.equal(s.buildings.length, 0, field)
	}
})

test("агрегат и общая работа сохраняют ID до последнего сноса, повторное создание выдаёт новые", () => {
	const s = state()
	Buildings.addCompletedBuildings(s, "bld_cotton_field", 2)
	const building_id = s.buildings[0].id
	const job_id = s.jobs[0].id
	const counter = s.id_counter
	Buildings.demolish(s, buildingId(s, "bld_cotton_field"))
	assert.equal(s.buildings[0].id, building_id)
	assert.equal(s.jobs[0].id, job_id)
	assert.equal(s.id_counter, counter)
	Buildings.demolish(s, buildingId(s, "bld_cotton_field"))
	Buildings.addCompletedBuildings(s, "bld_cotton_field", 1)
	assert.notEqual(s.buildings[0].id, building_id)
	assert.notEqual(s.jobs[0].id, job_id)
	assert.equal(s.id_counter, counter + 2)
	validateEntityIdentities(s)
})

test("self без подходящего runtime-контекста — ошибка даже в пустом состоянии", () => {
	const s = state()
	for (const effect of [
		{ type: "effct_removeStatus", id: "self" },
		{ type: "effct_removeBuilding", id: "self" },
		{ type: "effct_removeJob", id: "self" },
		{ type: "effct_changeStatusVisibility", id: "self", visibility: false },
		{ type: "effct_changeDecisionCooldown", id: "self", mode: "add", amount: 1 },
	]) assert.throws(() => applyEffect(s, effect, { source: status() }), /self/)
})

test("неоднозначные селекторы и старые ссылки добавления отклоняются до первого эффекта", () => {
	const s = state()
	for (const effect of [
		{ type: "effct_removeStatus", id: "x", definition_id: "sts_test" },
		{ type: "effct_removeJob", tag: "all", definition_id: "job_test" },
		{ type: "effct_addStatus", id: "sts_test" },
		{ type: "effct_addJob", id: "job_test" },
		{ type: "effct_addBuilding", id: "bld_church", amount: 1 },
		{ type: "effct_addStatus", status: status({ id: "self" }) },
	]) {
		assert.throws(() => validateAndApplyEffects(s, [{ type: "effct_changeMoney", mode: "add", amount: 1 }, effect]))
		assert.equal(s.money, 100000)
	}
	assert.throws(() => validateEffect({ type: "effct_removeStatus", definition_id: "self" }))
})

test("счётчик проверяет переполнение, повреждение и повторные ID", () => {
	for (const count of [-1, 0.1, NaN, Number.MAX_SAFE_INTEGER]) {
		const s = state()
		s.id_counter = count
		assert.throws(() => createEntityIdentity(s, "test"), /id_counter/)
	}
	const s = state()
	addStatus(s, status())
	s.id_counter = 0
	assert.throws(() => addStatus(s, status()), /runtime ID/)
	s.id_counter = 1
	s.jobs.push({ ...s.active_statuses[0] })
	assert.throws(() => validateEntityIdentities(s), /Повторный/)
})

test("контракт события: перенос в историю сохраняет ID, новое происшествие получает следующий", (t) => {
	const s = state()
	register(t, "event", { id: "evnt_crop_failure", tags: ["weather"] })
	const queued = { ...createEntityIdentity(s, "evnt_crop_failure") }
	s.event_queue.push(queued)
	const original_id = queued.id
	s.event_history.push({ ...s.event_queue.shift(), turn: 1, option_id: "accept_losses" })
	assert.equal(s.id_counter, 1)
	assert.equal(s.event_history[0].id, original_id)
	s.event_queue.push({ ...createEntityIdentity(s, "evnt_crop_failure") })
	assert.notEqual(s.event_queue[0].id, original_id)
	assert.equal(findLatestEvent(s, { definition_id: "evnt_crop_failure" }).id, original_id)
	assert.equal(isMet(s, { type: "cond_eventOptionIs", definition_id: "evnt_crop_failure", option_id: "accept_losses" }), true)
	assert.equal(resolveEntity("event", s.event_queue[0]), Registry.event.evnt_crop_failure)
	validateEntityIdentities(s)
})
