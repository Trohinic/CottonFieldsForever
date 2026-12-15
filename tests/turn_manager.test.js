/** Проверки организации месячных фаз jobs в turn_manager. */

import { jobId } from "./fixtures.js"

import test from "node:test"
import assert from "node:assert/strict"
import { GameState } from "../src/core/game_state.js"
import { Registry } from "../src/core/registry.js"
import { Jobs } from "../src/content/jobs.js"
import { initializeRandom } from "../src/utils/random.js"
import { applyEffect, applyEffects } from "../src/systems/effects.js"
import { calculateModifiedValue } from "../src/systems/modifiers.js"
import { validateEffect } from "../src/validation/effects.js"
import { validateJobDefinition, validateJobAddition } from "../src/validation/jobs.js"
import {
	addJob, removeJobs, assignSlaves, assignFreeSlaves, getFreeSlaves, reconcileAssignments,
	calculateJobCapacity, calculateStressEfficiency, calculateJobEfficiency, calculateJobProduction,
	scaleJobEffect, getJobEffects, addJobProduction, changeJobProgress,
	completeJobs, cancelTemporaryJob,
} from "../src/systems/jobs.js"

/** Создаёт независимое состояние при полной базовой эффективности. @returns {Object} Состояние. */
function createState() {
	const state = structuredClone(GameState)
	state.jobs = []
	state.buildings = []
	state.stress = 30
	initializeRandom(state.random_state, 1)
	return state
}

/**
 * Создаёт определение временной работы; саму запись добавляет система.
 * @param {string} id ID.
 * @param {Object} [fields] Переопределения.
 * @returns {Object} Определение.
 */
function temporary(id, fields = {}) {
	return { id, name: "Временная работа", description: "Описание", tags: ["test"], mode: "temporary", production_required: 100, ...fields }
}

/**
 * Добавляет временную работу и назначает рабочих.
 * @param {Object} state Состояние.
 * @param {string} id ID.
 * @param {Object} [fields] Поля определения.
 * @param {number} [assigned=1] Назначение.
 * @returns {Object} Созданный объект.
 */
function addTemporary(state, id, fields = {}, assigned = 1) {
	addJob(state, temporary(id, fields))
	const job = state.jobs.at(-1)
	assignSlaves(state, job.id, assigned)
	return job
}

/** Создаёт денежную прибавку. @param {number} amount Центы. @returns {Object} Эффект. */
function money(amount) {
	return { type: "effct_changeMoney", mode: "add", amount }
}

/**
 * Регистрирует определение на время теста.
 * @param {Object} context Контекст теста.
 * @param {string} kind Вид сущности.
 * @param {Object} definition Определение.
 * @returns {void}
 */
function register(context, kind, definition) {
	const previous = Registry[kind][definition.id]
	Registry[kind][definition.id] = definition
	context.after(() => {
		if (previous === undefined) delete Registry[kind][definition.id]
		else Registry[kind][definition.id] = previous
	})
}

/**
 * Добавляет минимальную dynamic-запись для проверки формул отдельно от системы статусов.
 * @param {Object} state Состояние.
 * @param {Object[]} modifiers Модификаторы.
 * @returns {void}
 */
function addModifiers(state, modifiers) {
	state.active_statuses.push({ id: "sts_test", tags: [], turns_left: -1, modifiers })
}

import { prepareTurn, processJobEffects, processJobProduction, completeJobs as completeTurnJobs } from "../src/core/turn_manager.js"

test("нулевые назначения и эффективность пропускают даже случайные ветви и операции сущностей", () => {
	const state = createState()
	addTemporary(state, "job", { per_slave_effects: [{ type: "effct_randomChance", chance: 0, success: [], failure: [money(100)] }] }, 0)
	const frame = prepareTurn(state)
	const previous = structuredClone(state)
	processJobEffects(state, frame)
	assert.deepEqual(state, previous)
	assignSlaves(state, jobId(state, "job"), 1)
	state.stress = 0
	const next = structuredClone(state)
	processJobEffects(state, prepareTurn(state))
	processJobProduction(state, prepareTurn(state))
	assert.deepEqual(state, next)
})

test("обе фазы используют один снимок: стресс и назначения меняются только для следующего месяца", () => {
	const state = createState()
	const job = addTemporary(state, "job", { per_slave_effects: [
		{ type: "effct_changeStress", mode: "add", amount: -15 }, money(100),
		{ type: "effct_assignFreeSlaves", definition_id: "job", amount: -1 },
	] })
	const month = prepareTurn(state)
	const snapshot = structuredClone(month)
	processJobEffects(state, month)
	processJobProduction(state, month)
	assert.equal(state.stress, 15)
	assert.equal(state.money, GameState.money + 100)
	assert.equal(job.assigned_slaves, 10)
	assert.equal(job.production_gained, 10)
	assert.deepEqual(month, snapshot)
	assert.throws(() => processJobEffects(state), /снимок/)
	assert.throws(() => processJobProduction(state), /снимок/)
})

test("новая работа и её бонусы не влияют ни на одну фазу уже начатого месяца", () => {
	const state = createState()
	const buff = temporary("buff", { per_slave_modifiers: [
		{ type: "modf_jobEfficiency", tag: "all", mode: "add_procent", amount: 100 },
		{ type: "modf_stressGain", mode: "add_procent", amount: 100 },
	], per_slave_effects: [money(999)] })
	addTemporary(state, "source", { per_slave_effects: [
		{ type: "effct_addJob", job: buff }, { type: "effct_assignFreeSlaves", definition_id: "buff", amount: 1 },
	] })
	const worker = addTemporary(state, "worker", { per_slave_effects: [money(100), { type: "effct_changeStress", mode: "add", amount: 1 }] })
	const month = prepareTurn(state)
	processJobEffects(state, month)
	processJobProduction(state, month)
	assert.equal(state.money, GameState.money + 100)
	assert.equal(state.stress, 31)
	assert.equal(worker.production_gained, 10)
	assert.equal(state.jobs.find((job) => job.definition_id === "buff").production_gained, 0)
})

test("здания и статусы после создания снимка не меняют расчёт текущего месяца", (context) => {
	const state = createState()
	const job = addTemporary(state, "job", { per_slave_effects: [money(100)] })
	register(context, "building", { id: "bld_test", tags: [], modifiers: [{ type: "modf_jobEfficiency", tag: "all", mode: "add_procent", amount: 100 }] })
	const month = prepareTurn(state)
	state.buildings.push({ id: "bld_test", definition_id: "bld_test", amount: 1 })
	addModifiers(state, [{ type: "modf_jobEfficiency", tag: "all", mode: "add_procent", amount: 100 }])
	processJobEffects(state, month)
	processJobProduction(state, month)
	assert.equal(state.money, GameState.money + 100)
	assert.equal(job.production_gained, 10)
	assert.equal(calculateJobEfficiency(state, job), 3)
})

test("удаление источника останавливает его список, включая вложенные случайные ветви", () => {
	const state = createState()
	addTemporary(state, "source", { per_slave_effects: [
		{ type: "effct_randomChance", chance: 100, success: [
			{ type: "effct_removeJob", tag: "test" }, money(999),
		], failure: [] }, money(999),
	] })
	const month = prepareTurn(state)
	processJobEffects(state, month)
	processJobProduction(state, month)
	assert.equal(state.money, GameState.money)
	assert.deepEqual(state.jobs, [])
})

test("завершение в compute отложено до начисления производства всем", () => {
	const state = createState()
	const job = addTemporary(state, "job", { per_slave_effects: [
		{ type: "effct_changeJobProgress", tag: "test", mode: "add", amount: 100 }, money(999),
	], on_complete_effects: [money(10)] })
	const month = prepareTurn(state)
	processJobEffects(state, month)
	processJobProduction(state, month)
	assert.equal(job.production_gained, 110)
	assert.equal(state.money, GameState.money + 999)
	assert.ok(state.jobs.includes(job))
	completeTurnJobs(state, month)
	assert.equal(state.money, GameState.money + 1009)
	assert.deepEqual(state.jobs, [])
})

test("новая работа того же определения не подменяет исходный runtime ID", () => {
	const state = createState()
	addTemporary(state, "job", { per_slave_effects: [money(10)] })
	const month = prepareTurn(state)
	removeJobs(state, "test")
	addTemporary(state, "job", { per_slave_effects: [money(999)] })
	processJobEffects(state, month)
	processJobProduction(state, month)
	assert.equal(state.jobs[0].production_gained, 0)
	assert.equal(state.money, GameState.money)
})

test("обычное производство завершает работу, прогресс округляется и ограничивается только снизу", () => {
	const state = createState()
	const job = addTemporary(state, "job", { production_required: 11, on_complete_effects: [money(10)] })
	changeJobProgress(state, "test", "add", 3.9)
	assert.equal(job.production_gained, 3)
	changeJobProgress(state, "test", "multiply", 0.5)
	assert.equal(job.production_gained, 1)
	changeJobProgress(state, "test", "add", -100)
	assert.equal(job.production_gained, 0)
	const month = prepareTurn(state)
	processJobProduction(state, month)
	assert.equal(job.production_gained, 10)
	processJobProduction(state, prepareTurn(state))
	assert.equal(job.production_gained, 20)
	assert.ok(state.jobs.includes(job))
	completeTurnJobs(state, month)
	assert.deepEqual(state.jobs, [])
	assert.equal(state.money, GameState.money + 10)
})

test("восемь работ каталога дают согласованный доход, стресс и процентные бонусы", (context) => {
	const state = createState()
	register(context, "building", { id: "bld_test", tags: [], job_ids: Object.keys(Jobs), modifiers: [
		{ type: "modf_jobCapacity", tag: "all", mode: "add", amount: 10 },
	] })
	state.buildings.push({ id: "bld_test", definition_id: "bld_test", amount: 1 })
	for (const id of Object.keys(Jobs)) {
		addJob(state, { definition_id: id })
		assignSlaves(state, jobId(state, id), 1)
	}
	const previous_catalog = structuredClone(Jobs)
	assert.equal(calculateModifiedValue(state, "modf_constructionSpeed"), 1.01)
	assert.equal(calculateModifiedValue(state, "modf_slaveUpkeep"), 0.99)
	processJobEffects(state, prepareTurn(state))
	assert.equal(state.money, GameState.money + 280)
	assert.equal(state.stress, 31)
	assert.deepEqual(Jobs, previous_catalog)
})

test("удалённый источник бонуса остаётся в расчёте исходных работ до следующего месяца", () => {
	const state = createState()
	const source = addTemporary(state, "source", { tags: ["source"], per_slave_modifiers: [
		{ type: "modf_jobEfficiency", tag: "all", mode: "add_procent", amount: 100 },
	] })
	const worker = addTemporary(state, "worker", { per_slave_effects: [money(10)] })
	const month = prepareTurn(state)
	removeJobs(state, "source")
	assert.ok(!state.jobs.includes(source))
	processJobEffects(state, month)
	processJobProduction(state, month)
	assert.equal(state.money, GameState.money + 20)
	assert.equal(worker.production_gained, 20)
	assert.equal(calculateJobEfficiency(state, worker), 1)
})

test("случайные награды исполняются один раз и расходуют основной генератор, не снимок", () => {
	const state = createState()
	addTemporary(state, "job", { per_slave_effects: [
		{ type: "effct_randomChance", chance: 100, success: [money(7)], failure: [] },
		{ type: "effct_randomList", options: [{ weight: 1, effects: [money(3)] }] },
	] }, 3)
	const month = prepareTurn(state)
	const previous_random = structuredClone(state.random_state)
	processJobEffects(state, month)
	assert.equal(state.money, GameState.money + 10)
	assert.notDeepEqual(state.random_state, previous_random)
	assert.deepEqual(month.random_state, previous_random)
})

