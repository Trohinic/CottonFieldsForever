import "./setup.js"
/** Проверки работ и их связей с эффектами, бонусами и подготовкой месячных эффектов. Запуск: node --test tests/jobs.test.js. */

import { jobId } from "./fixtures.js"

import test from "node:test"
import assert from "node:assert/strict"
import { ScenarioState as GameState } from "./fixtures.js"
import { Registry } from "../src/core/entities/registry.js"
import * as Buildings from "../src/systems/buildings.js"
import { Jobs } from "../src/core/content/catalogs.js"
import { initializeRandom } from "../src/utils/random.js"
import { applyEffect, validateAndApplyEffects } from "../src/systems/effects/effects.js"
import { calculateModifiedValue } from "../src/systems/modifiers/modifiers.js"
import { validateEffect } from "../src/validation/effects.js"
import { validateJobDefinition, validateJobAddition } from "../src/validation/jobs.js"
import { addJob, removeMatchingJobs, assignSlaves, assignFreeSlaves, getFreeSlaves, reconcileAssignments, calculateJobCapacity, calculateStressEfficiency, calculateJobEfficiency, calculateJobProduction, scaleJobEffect, getScaledEffects, addJobProduction, changeJobProgress, completeJobs, cancelTemporaryJob } from "../src/systems/jobs.js"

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

test("подготовка эффектов чистая, применение производства работает с данным состоянием", () => {
	const state = createState()
	const job = addTemporary(state, "job", { per_slave_effects: [money(10)], production_required: 10, on_complete_effects: [money(50)] }, 2)
	const previous = structuredClone(state)
	const effects = getScaledEffects(state, job)
	assert.deepEqual(effects, [money(20)])
	assert.deepEqual(state, previous)
	effects[0].amount = 999
	assert.equal(job.per_slave_effects[0].amount, 10)
	state.stress = 15
	assert.deepEqual(getScaledEffects(state, job), [money(10)])
	addJobProduction(state, job.id, 12)
	assert.equal(job.production_gained, 12)
	assert.equal(state.money, GameState.money + 50)
	assert.deepEqual(state.jobs, [])
})

test("применение производства проверяет ID, режим и числовой аргумент", () => {
	const state = createState()
	state.buildings.push({ id: "bld_cotton_field", definition_id: "bld_cotton_field", amount: 1 })
	addJob(state, { definition_id: "job_cotton_field" })
	assert.throws(() => addJobProduction(state, jobId(state, "missing"), 0), /активной/)
	assert.throws(() => addJobProduction(state, jobId(state, "job_cotton_field"), 1), /production_required/)
	const job = addTemporary(state, "job")
	for (const amount of [-1, 0.1, NaN, Infinity]) assert.throws(() => addJobProduction(state, job.id, amount))
	assert.equal(job.production_gained, 0)
})

test("каталог содержит восемь валидных работ, места дают здания, старт без назначений", () => {
	assert.deepEqual(Object.keys(Jobs), ["job_cotton_field", "job_corn_field", "job_coffee_field", "job_tobacco_field", "job_watermelon_field", "job_stables", "job_forge", "job_overseer"])
	for (const job of Object.values(Jobs)) {
		validateJobDefinition(job, "permanent")
		assert.equal(job.base_capacity, 0)
	}
	assert.deepEqual(GameState.jobs, [{ id: "job_cotton_field_1800_01_1", definition_id: "job_cotton_field", mode: "permanent", assigned_slaves: 0 }])
})

test("defined-ссылка, dynamic-копия, начальные поля и уникальность ID", () => {
	const state = createState()
	state.buildings.push({ id: "bld_cotton_field", definition_id: "bld_cotton_field", amount: 1 })
	addJob(state, { definition_id: "job_cotton_field" })
	assert.deepEqual(state.jobs[0], { id: "job_cotton_field_1800_01_4", definition_id: "job_cotton_field", mode: "permanent", assigned_slaves: 0 })
	const definition = temporary("job_temp", { assigned_slaves: 5, paid_money: 123, per_slave_effects: [money(10)] })
	const previous_money = state.money
	addJob(state, definition)
	const job = state.jobs[1]
	assert.equal(job.assigned_slaves, 0)
	assert.equal(job.base_capacity, -1)
	assert.equal(job.production_gained, 0)
	assert.deepEqual(job.on_complete_effects, [])
	assert.equal(state.money, previous_money)
	job.per_slave_effects[0].amount = 999
	assert.equal(definition.per_slave_effects[0].amount, 10)
	addJob(state, definition)
	assert.notEqual(state.jobs[1].id, state.jobs[2].id)
	assert.throws(() => addJob(state, { definition_id: "job_cotton_field" }), /уже существует/)
	removeMatchingJobs(state, "test")
	addJob(state, definition)
})

test("полная валидация схемы, ссылок, списков и начального прогресса не меняет состояние", () => {
	const state = createState()
	for (const invalid of [
		{ id: "missing" }, temporary("x", { name: 1 }), temporary("x", { tags: [1] }),
		temporary("x", { base_capacity: -2 }), temporary("x", { base_capacity: null }),
		temporary("x", { production_required: 0 }), temporary("x", { production_required: 1.5 }),
		temporary("x", { production_gained: 100 }), temporary("x", { paid_money: -1 }),
		temporary("x", { assigned_slaves: "1" }), temporary("x", { per_slave_effects: null }),
		temporary("x", { on_complete_effects: [{ type: "unknown" }] }),
		temporary("x", { per_slave_modifiers: [{ type: "unknown", mode: "add", amount: 1 }] }),
		temporary("x", { building_id: "missing" }), temporary("x", { mode: "permanent" }),
		temporary("x", { extra: () => 1 }),
	]) {
		const previous = structuredClone(state)
		assert.throws(() => addJob(state, invalid))
		assert.deepEqual(state, previous)
	}
	assert.throws(() => validateAndApplyEffects(state, [money(99), { type: "effct_randomChance", chance: 0, success: [
		{ type: "effct_addJob", job: temporary("x", { production_required: 0 }) },
	], failure: [] }]))
	assert.equal(state.money, GameState.money)
})

test("назначения ограничиваются свободными рабочими и вместимостью без изменения других работ", () => {
	const state = createState()
	const first = addTemporary(state, "first", { base_capacity: 3 }, 9)
	const second = addTemporary(state, "second", {}, 99)
	assert.equal(first.assigned_slaves, 3)
	assert.equal(second.assigned_slaves, 7)
	assignSlaves(state, first.id, 100)
	assert.equal(first.assigned_slaves, 3)
	assignSlaves(state, second.id, 2)
	assert.equal(getFreeSlaves(state), 5)
	assert.throws(() => assignSlaves(state, jobId(state, "missing"), 0), /активной/)
	for (const amount of [-1, 0.1, NaN, "1"]) assert.throws(() => assignSlaves(state, first.id, amount))
})

test("эффект назначения расходует общий бюджет по тегу; -1 заполняет доступные места", () => {
	const state = createState()
	const first = addTemporary(state, "first", { base_capacity: 3 }, 1)
	const second = addTemporary(state, "second", { base_capacity: 4 }, 0)
	addTemporary(state, "other", { tags: ["other"] }, 0)
	applyEffect(state, { type: "effct_assignFreeSlaves", tag: "test", amount: 5 })
	assert.deepEqual([first.assigned_slaves, second.assigned_slaves], [3, 3])
	applyEffect(state, { type: "effct_assignFreeSlaves", tag: "test", amount: -1 })
	assert.deepEqual([first.assigned_slaves, second.assigned_slaves], [3, 4])
	applyEffect(state, { type: "effct_assignFreeSlaves", definition_id: "other", amount: -1 })
	assert.equal(getFreeSlaves(state), 0)
	assignFreeSlaves(state, { tag: "missing" }, -1)
	assert.throws(() => assignFreeSlaves(state, { id: "missing" }, 0), /активной/)
	for (const fields of [{}, { id: "first", tag: "test" }, { id: 1 }, { tag: "test", amount: -2 }, { tag: "test", amount: 0.5 }]) {
		assert.throws(() => validateEffect({ type: "effct_assignFreeSlaves", amount: 1, ...fields }))
	}
})

test("вместимость округляется и ограничивается нулём, -1 игнорирует все бонусы", () => {
	const state = createState()
	const limited = addTemporary(state, "limited", { base_capacity: 4 })
	const unlimited = addTemporary(state, "unlimited")
	addModifiers(state, [{ type: "modf_jobCapacity", tag: "all", mode: "add", amount: 1.9 }])
	assert.equal(calculateJobCapacity(state, limited), 5)
	assert.equal(calculateJobCapacity(state, unlimited), -1)
	state.active_statuses[0].modifiers[0].amount = -100
	assert.equal(calculateJobCapacity(state, limited), 0)
	assert.equal(calculateJobCapacity(state, unlimited), -1)
})

test("восстановление сначала ограничивает вместимость, затем снимает недостаток с конца jobs", () => {
	const state = createState()
	const first = addTemporary(state, "first", { base_capacity: 5 }, 5)
	const second = addTemporary(state, "second", {}, 3)
	const third = addTemporary(state, "third", {}, 2)
	first.base_capacity = 3
	state.slaves = 4
	reconcileAssignments(state)
	assert.deepEqual(state.jobs.map((job) => job.assigned_slaves), [3, 1, 0])
	applyEffect(state, { type: "effct_changeSlaves", mode: "add", amount: -100 })
	assert.deepEqual([first.assigned_slaves, second.assigned_slaves, third.assigned_slaves], [0, 0, 0])
})

test("эффективность: стресс, отсутствие верхнего предела, нижний ноль и construction по тегу", () => {
	const state = createState()
	const job = addTemporary(state, "job")
	for (const [stress, expected] of [[0, 0], [15, 0.5], [30, 1], [100, 1]]) {
		state.stress = stress
		assert.equal(calculateStressEfficiency(state), expected)
		assert.equal(calculateJobEfficiency(state, job), expected)
	}
	addModifiers(state, [
		{ type: "modf_jobEfficiency", tag: "all", mode: "add_procent", amount: 200 },
		{ type: "modf_constructionSpeed", mode: "add_procent", amount: 100 },
	])
	assert.equal(calculateJobEfficiency(state, job), 3)
	job.tags.push("construction")
	assert.equal(calculateJobEfficiency(state, job), 6)
	state.active_statuses[0].modifiers[0].amount = -200
	assert.equal(calculateJobEfficiency(state, job), 0)
})

test("собственный бонус исключается, исходящие бонусы работают даже при нулевом стрессе", () => {
	const state = createState()
	const source = addTemporary(state, "source", { per_slave_modifiers: [{ type: "modf_jobEfficiency", tag: "all", mode: "add_procent", amount: 10 }] }, 2)
	const target = addTemporary(state, "target")
	assert.equal(calculateJobEfficiency(state, source), 1)
	assert.equal(calculateJobEfficiency(state, target), 1.2)
	state.stress = 0
	assert.equal(calculateModifiedValue(state, "modf_jobEfficiency", target), 1.2)
	assert.equal(calculateJobEfficiency(state, target), 0)
})

test("производство округляется только после умножения всех коэффициентов", () => {
	const state = createState()
	const job = addTemporary(state, "job", {}, 3)
	state.stress = 7
	assert.equal(calculateJobProduction(state, job), 7)
	assert.throws(() => calculateJobProduction(state, { ...job, assigned_slaves: -1 }))
})

test("масштабирование add/multiply/chance, глубокие копии и отсутствие повторного масштаба наград", () => {
	const state = createState()
	const job = addTemporary(state, "job", {}, 3)
	state.stress = 15
	assert.equal(scaleJobEffect(state, job, money(10)).amount, 15)
	assert.equal(scaleJobEffect(state, job, { ...money(2), mode: "multiply" }).amount, 2.5)
	const chance = { type: "effct_randomChance", chance: 80, success: [money(7)], failure: [money(-1)] }
	const scaled = scaleJobEffect(state, job, chance)
	assert.equal(scaled.chance, 100)
	assert.equal(scaled.success[0].amount, 7)
	scaled.success[0].amount = 100
	assert.equal(chance.success[0].amount, 7)
	const list = { type: "effct_randomList", options: [{ weight: 2, effects: [money(7)] }] }
	assert.deepEqual(scaleJobEffect(state, job, list), list)
	const assignment = { type: "effct_assignFreeSlaves", tag: "all", amount: -1 }
	assert.deepEqual(scaleJobEffect(state, job, assignment), assignment)
})

test("завершение немедленное, вложенные эффекты предшествуют продолжению внешнего списка", () => {
	const state = createState()
	const job = addTemporary(state, "job", { paid_money: 100, on_complete_effects: [money(50)] }, 2)
	state.money = 100
	validateAndApplyEffects(state, [
		{ type: "effct_changeJobProgress", tag: "test", mode: "add", amount: 150 },
		{ type: "effct_changeMoney", mode: "multiply", amount: 2 },
	])
	assert.equal(state.money, 300)
	assert.equal(job.production_gained, 150)
	assert.equal(getFreeSlaves(state), 10)
	completeJobs(state)
	assert.equal(state.money, 300)
})

test("повторный вход в завершение защищён, бонусы сохраняются до конца его эффектов", () => {
	const state = createState()
	addTemporary(state, "job", { per_slave_modifiers: [{ type: "modf_stressGain", mode: "add_procent", amount: 100 }], on_complete_effects: [
		{ type: "effct_changeJobProgress", tag: "test", mode: "add", amount: 1 },
		{ type: "effct_changeStress", mode: "add", amount: 1 }, money(10),
	] })
	changeJobProgress(state, "test", "add", 100)
	assert.equal(state.stress, 32)
	assert.equal(state.money, GameState.money + 10)
	assert.deepEqual(state.jobs, [])
})

test("ошибка завершения не откатывает исполненное, защита снимается после исключения", () => {
	const state = createState()
	const job = addTemporary(state, "job", { on_complete_effects: [money(10), { type: "effct_removeDecision", tag: "all" }, money(999)] })
	assert.throws(() => changeJobProgress(state, "test", "add", 100), /job.*removeDecisions/)
	assert.equal(state.money, GameState.money + 10)
	assert.equal(job.production_gained, 100)
	job.on_complete_effects = []
	completeJobs(state)
	assert.deepEqual(state.jobs, [])
})

test("изменение прогресса не захватывает добавленные работы и пропускает удалённые цели", () => {
	const state = createState()
	addTemporary(state, "first", { on_complete_effects: [
		{ type: "effct_removeJob", tag: "second" }, { type: "effct_addJob", job: temporary("new") },
	] })
	const second = addTemporary(state, "second", { tags: ["test", "second"], on_complete_effects: [money(999)] })
	changeJobProgress(state, "test", "add", 100)
	assert.equal(second.production_gained, 0)
	assert.equal(state.jobs[0].definition_id, "new")
	assert.equal(state.jobs[0].production_gained, 0)
	assert.equal(state.money, GameState.money)
})

test("удаление защищённой работы зданий выдаёт ошибку до удаления любых целей", (context) => {
	const state = createState()
	addTemporary(state, "temp")
	state.buildings.push({ id: "bld_cotton_field", definition_id: "bld_cotton_field", amount: 1 })
	addJob(state, { definition_id: "job_cotton_field" })
	register(context, "building", { id: "bld_test", tags: [], job_ids: ["job_cotton_field"], modifiers: [] })
	state.buildings.push({ id: "bld_test", definition_id: "bld_test", amount: 1 })
	const previous = structuredClone(state)
	assert.throws(() => removeMatchingJobs(state, "all"), /job_cotton_field.*зданию/)
	assert.deepEqual(state, previous)
	assert.throws(() => applyEffect(state, { type: "effct_removeJob", tag: "cotton" }), /зданию/)
	state.buildings = []
	assert.throws(() => removeMatchingJobs(state, "all"), /зданию/)
	Buildings.syncLinkedJobs(state)
	removeMatchingJobs(state, "all")
	assert.deepEqual(state.jobs, [])
})

test("отмена возвращает половину оплаты, удаление эффектом ничего не возвращает", () => {
	const state = createState()
	addTemporary(state, "job", { paid_money: 101, production_gained: 99, on_complete_effects: [money(999)] }, 5)
	cancelTemporaryJob(state, jobId(state, "job"))
	assert.equal(state.money, GameState.money + 50)
	assert.equal(getFreeSlaves(state), 10)
	addTemporary(state, "job", { paid_money: 101 })
	removeMatchingJobs(state, "test")
	assert.equal(state.money, GameState.money + 50)
	state.buildings.push({ id: "bld_cotton_field", definition_id: "bld_cotton_field", amount: 1 })
	addJob(state, { definition_id: "job_cotton_field" })
	assert.throws(() => cancelTemporaryJob(state, jobId(state, "job_cotton_field")), /временную/)
})

test("модификаторы стресса умножают amount для add и multiply, коэффициент не ниже 0.01", () => {
	const state = createState()
	addModifiers(state, [
		{ type: "modf_stressGain", mode: "add_procent", amount: -50 },
		{ type: "modf_stressReduction", mode: "add_procent", amount: 100 },
	])
	applyEffect(state, { type: "effct_changeStress", mode: "add", amount: 10 })
	assert.equal(state.stress, 35)
	applyEffect(state, { type: "effct_changeStress", mode: "add", amount: -5 })
	assert.equal(state.stress, 25)
	applyEffect(state, { type: "effct_changeStress", mode: "multiply", amount: 2 })
	assert.equal(state.stress, 25)
	applyEffect(state, { type: "effct_changeStress", mode: "multiply", amount: 0.5 })
	assert.equal(state.stress, 25)
	state.active_statuses[0].modifiers[0].amount = -200
	applyEffect(state, { type: "effct_changeStress", mode: "add", amount: 100 })
	assert.equal(state.stress, 26)
})

test("проверка переполнений и некорректного прогресса", () => {
	const state = createState()
	const job = addTemporary(state, "job")
	for (const [mode, amount] of [["wrong", 1], ["add", Infinity], ["multiply", NaN]]) {
		assert.throws(() => changeJobProgress(state, "test", mode, amount))
	}
	assert.throws(() => changeJobProgress(state, "test", "add", Number.MAX_VALUE))
	assert.equal(job.production_gained, 0)
	job.production_gained = 2
	assert.throws(() => changeJobProgress(state, "test", "multiply", -Number.MAX_VALUE), /Переполнение/)
	assert.equal(job.production_gained, 2)
	assert.throws(() => validateJobAddition(temporary("job", { production_required: Number.MAX_VALUE })))
})

test("нейтральные изменения стресса остаются нейтральными при бонусах", () => {
	const state = createState()
	addModifiers(state, [{ type: "modf_stressReduction", mode: "add_procent", amount: 100 }])
	validateAndApplyEffects(state, [
		{ type: "effct_changeStress", mode: "add", amount: 0 },
		{ type: "effct_changeStress", mode: "multiply", amount: 1 },
	])
	assert.equal(state.stress, 30)
})
