import "./setup.js"
/** Проверки организации месячных фаз jobs в turn_manager. */

import { jobId, eventDefinition } from "./fixtures.js"

import test from "node:test"
import assert from "node:assert/strict"
import { ScenarioState as GameState } from "./fixtures.js"
import { Registry } from "../src/core/entities/registry.js"
import { Jobs } from "../src/core/content/catalogs.js"
import { initializeRandom } from "../src/utils/random.js"
import { getGameEndTurn } from "../src/utils/calendar.js"
import { addStatus } from "../src/systems/statuses.js"
import { enqueueEvent, chooseEventOption } from "../src/systems/events.js"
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

import { prepareTurn, processJobEffects, processJobProduction, completeJobs as completeTurnJobs, advanceTurn, processSlaveUpkeep, advanceCalendar, updatePhaseFromQueue, enterPlayerPhase, isGameFinished } from "../src/core/turn_manager.js"
import { calculateSlaveUpkeep } from "../src/systems/upkeep.js"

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
	removeMatchingJobs(state, "test")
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
	removeMatchingJobs(state, "source")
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

test("полный ход выполняет месячные этапы по порядку, оплачивает содержание и меняет дату", (t) => {
	const state = createState()
	state.money = 10
	register(t, "building", {
		id: "bld_turn", name: "Здание", description: "", tags: [],
		cost_money: 0, cost_production: 1, base_max_amount: -1, modifiers: [],
		on_turn_effects: [money(10)],
		upkeep_effects: [{ ...money(2), mode: "multiply" }],
	})
	state.buildings.push({ id: "bld_turn", definition_id: "bld_turn", amount: 1 })
	addStatus(state, {
		id: "sts_turn", name: "Статус", description: "", tags: [], turns_left: 1,
		on_turn_effects: [{ ...money(3), mode: "multiply" }],
		on_expire_effects: [{ ...money(2), mode: "multiply" }],
	})
	addTemporary(state, "producer", {
		production_required: 10, per_slave_effects: [money(5)], on_complete_effects: [money(7)],
	})
	state.decisions.push({ id: "test", cooldown: 2, uses: 1, used_this_turn: true })
	const random = structuredClone(state.random_state)
	assert.equal(advanceTurn(state), undefined)
	// ((10 + 10) * 3 + 5 + 7) * 2 = 144; содержание 10 * 10; затем истечение * 2.
	assert.equal(state.money, 88)
	assert.equal(state.turn, 1)
	assert.equal(state.phase, "player")
	assert.deepEqual(state.jobs, [])
	assert.deepEqual(state.active_statuses, [])
	assert.deepEqual(state.decisions, [{ id: "test", cooldown: 1, uses: 1, used_this_turn: false }])
	assert.deepEqual(state.random_state, random)
})

test("содержание округляет общую сумму, ограничивает отрицательный коэффициент и допускает долг", () => {
	const state = createState()
	state.slaves = 3
	addModifiers(state, [{ type: "modf_slaveUpkeep", mode: "add_procent", amount: -15 }])
	assert.equal(calculateSlaveUpkeep(state), 25)
	const frame = prepareTurn(state)
	state.slaves = 100
	state.money = 2
	state.active_statuses = []
	processSlaveUpkeep(state, frame)
	assert.equal(state.money, -23)
	assert.throws(() => processSlaveUpkeep(state), /снимок/)
	addModifiers(state, [{ type: "modf_slaveUpkeep", mode: "add_procent", amount: -200 }])
	assert.equal(calculateSlaveUpkeep(state), 0)
	state.active_statuses = []
	state.slaves = 0
	assert.equal(calculateSlaveUpkeep(state), 0)
})

test("общий снимок сохраняет исходные назначения, численность и бонусы до следующего месяца", () => {
	const state = createState()
	state.money = 0
	addStatus(state, {
		id: "sts_last", name: "Последний месяц", description: "", tags: [], turns_left: 1,
		modifiers: [{ type: "modf_slaveUpkeep", mode: "multiply", amount: 0.5 }],
		on_turn_effects: [{ type: "effct_changeSlaves", mode: "add", amount: 2 }],
	})
	addTemporary(state, "producer", {
		production_required: 1000,
		per_slave_effects: [money(10), { type: "effct_changeStress", mode: "add", amount: -30 }],
	})
	state.jobs[0].assigned_slaves = 20
	advanceTurn(state)
	// prepareTurn исправляет назначение 20 до исходной численности 10.
	assert.equal(state.jobs[0].assigned_slaves, 10)
	assert.equal(state.jobs[0].production_gained, 100)
	assert.equal(state.slaves, 12)
	assert.equal(state.stress, 0)
	assert.equal(state.money, 50)
	advanceTurn(state)
	assert.equal(state.jobs[0].production_gained, 100)
	assert.equal(state.money, -70)
})

test("новые работы и статусы ждут следующего месяца", () => {
	const state = createState()
	addTemporary(state, "creator", { per_slave_effects: [
		{ type: "effct_addJob", job: temporary("new", { per_slave_effects: [money(999)] }) },
		{ type: "effct_assignFreeSlaves", definition_id: "new", amount: 1 },
		{ type: "effct_addStatus", status: {
			id: "sts_new", name: "Новый", description: "", tags: [], turns_left: 2,
			on_turn_effects: [money(999)],
		} },
	] })
	advanceTurn(state)
	assert.equal(state.jobs.find((job) => job.definition_id === "new").production_gained, 0)
	assert.equal(state.active_statuses[0].turns_left, 2)
	assert.equal(state.money, GameState.money - 100)
})

test("очередь ждёт ответа, сохраняет цепочки событий и возвращает player без нового расчёта", () => {
	const state = createState()
	const chained = eventDefinition("evnt_chained")
	const first = eventDefinition("evnt_first", { options: [{
		id: "accept", name: "Ответ", description: "", effects: [
			{ type: "effct_addEventToQueue", event: chained },
		],
	}] })
	addTemporary(state, "source", { per_slave_effects: [{ type: "effct_addEventToQueue", event: first }] })
	advanceTurn(state)
	assert.equal(state.phase, "events")
	assert.equal(state.event_queue[0].definition_id, first.id)
	assert.deepEqual(state.event_history, [])
	const waiting = structuredClone(state)
	assert.throws(() => advanceTurn(state), /player/)
	assert.throws(() => enterPlayerPhase(state), /очереди/)
	assert.deepEqual(state, waiting)
	assert.equal(chooseEventOption(state, "accept").success, true)
	updatePhaseFromQueue(state)
	assert.equal(state.phase, "events")
	assert.equal(state.event_queue[0].definition_id, chained.id)
	assert.equal(chooseEventOption(state, "accept").success, true)
	updatePhaseFromQueue(state)
	assert.equal(state.phase, "player")
	assert.equal(state.turn, 1)
	assert.equal(state.event_history.length, 2)
})

test("случайный отбор видит новую дату и результаты месяца, добавляет событие в конец очереди", (t) => {
	const state = createState()
	const queued = eventDefinition("evnt_queued")
	register(t, "event", eventDefinition("evnt_random", {
		tags: ["random"], conditions: [{ type: "cond_hasFlag", flag: "ready" }],
	}))
	addTemporary(state, "source", { per_slave_effects: [
		{ type: "effct_addEventToQueue", event: queued },
		{ type: "effct_setFlag", flag: "ready", value: true },
	] })
	initializeRandom(state.random_state, 7)
	advanceTurn(state)
	assert.equal(state.phase, "events")
	assert.deepEqual(state.event_queue.map((event) => event.definition_id), ["evnt_queued", "evnt_random"])
	assert.match(state.event_queue[0].id, /1800_01/)
	assert.match(state.event_queue[1].id, /1800_02/)
})

test("неверная фаза, незавершённая очередь и календарная граница запрещают ход без изменений", () => {
	for (const fields of [
		{ phase: "compute" }, { phase: "events" }, { turn: getGameEndTurn() }, { turn: -1 },
	]) {
		const state = Object.assign(createState(), fields)
		const before = structuredClone(state)
		assert.throws(() => advanceTurn(state))
		assert.deepEqual(state, before)
	}
	const state = createState()
	enqueueEvent(state, { event: eventDefinition() })
	const before = structuredClone(state)
	assert.throws(() => advanceTurn(state), /очередь/)
	assert.deepEqual(state, before)
	updatePhaseFromQueue(state)
	assert.equal(state.phase, "events")
})

test("декабрь 1865 рассчитывается, январь 1866 ждёт очередь и больше не запускается", (t) => {
	const state = createState()
	state.turn = getGameEndTurn() - 1
	register(t, "event", eventDefinition("evnt_random", { tags: ["random"] }))
	addTemporary(state, "source", { per_slave_effects: [
		money(7), { type: "effct_addEventToQueue", event: eventDefinition() },
	] })
	const random = structuredClone(state.random_state)
	advanceTurn(state)
	assert.equal(state.turn, getGameEndTurn())
	assert.equal(isGameFinished(state), true)
	assert.equal(state.money, GameState.money + 7 - 100)
	assert.equal(state.phase, "events")
	assert.equal(state.event_queue.length, 1)
	assert.deepEqual(state.random_state, random)
	chooseEventOption(state, "accept")
	updatePhaseFromQueue(state)
	assert.equal(state.phase, "player")
	const finished = structuredClone(state)
	assert.throws(() => advanceTurn(state), /завершена/)
	assert.deepEqual(state, finished)
})

test("ошибка останавливает ход без отката ресурсов, таймеров, очереди и генератора", () => {
	const state = createState()
	const job = addTemporary(state, "source", { per_slave_effects: [
		money(7),
		{ type: "effct_randomChance", chance: 100, success: [], failure: [] },
		{ type: "effct_addEventToQueue", event: eventDefinition() },
	] })
	addTemporary(state, "broken")
	state.jobs.at(-1).per_slave_effects = [{ type: "unknown" }]
	addStatus(state, { id: "sts_tick", name: "Таймер", description: "", tags: [], turns_left: 2 })
	const random = structuredClone(state.random_state)
	assert.throws(() => advanceTurn(state), /unknown/)
	assert.equal(state.phase, "compute")
	assert.equal(state.turn, 0)
	assert.equal(state.money, GameState.money + 7)
	assert.equal(state.active_statuses[0].turns_left, 1)
	assert.equal(job.production_gained, 0)
	assert.equal(state.event_queue.length, 1)
	assert.notDeepEqual(state.random_state, random)
	assert.throws(() => advanceTurn(state), /player/)
})

test("смена даты меняет только turn снимка, рассинхронизация не изменяет состояние", () => {
	const state = createState()
	state.turn = 11
	const frame = prepareTurn(state)
	const before = structuredClone(frame)
	advanceCalendar(state, frame)
	assert.equal(state.turn, 12)
	assert.deepEqual(frame, { ...before, turn: 12 })
	const snapshot = structuredClone(state)
	assert.throws(() => advanceCalendar(state, before), /не совпадает/)
	assert.deepEqual(state, snapshot)
})

