import "./setup.js"
/** Проверки жизненного цикла зданий, лимитов, содержания и месячного снимка. */

import { buildingId, jobId, withoutId } from "./fixtures.js"
import test from "node:test"
import assert from "node:assert/strict"
import { ScenarioState as GameState } from "./fixtures.js"
import { Balance, GameRules } from "../src/core/constants.js"
import { Registry } from "../src/core/entities/registry.js"
import { Content } from "../src/core/content/catalogs.js"
import { initializeRandom } from "../src/utils/random.js"
import { validateBuildingDefinition } from "../src/validation/buildings.js"
import { validateAndApplyEffects } from "../src/systems/effects/effects.js"
import { describeEffect } from "../src/ui/tooltips/entity_descriptions.js"
import { scaleEffect } from "../src/systems/effects/scaling.js"
import { calculateModifiedValue } from "../src/systems/modifiers/modifiers.js"
import { addJob, assignSlaves, calculateJobCapacity, changeJobProgress, getFreeSlaves } from "../src/systems/jobs.js"
import * as Buildings from "../src/systems/buildings.js"
import {
	prepareTurn, processBuildingTurnEffects, processBuildingUpkeep,
	processJobEffects, processJobProduction, completeJobs,
} from "../src/core/turn_manager.js"

/** Создаёт независимую пустую плантацию для сценария. @returns {Object} Состояние. */
function createState() {
	const state = structuredClone(GameState)
	state.jobs = []
	state.buildings = []
	state.money = 100000
	state.slaves = 40
	state.stress = 30
	initializeRandom(state.random_state, 1)
	return state
}

/**
 * Регистрирует самостоятельное тестовое здание с восстановлением каталога.
 * @param {Object} context Контекст теста.
 * @param {Object} fields Изменения определения.
 * @returns {Object} Определение.
 */
function register(context, fields = {}) {
	const building = { ...structuredClone(Content.buildings.bld_cotton_field), id: "bld_test", ...fields }
	Registry.building[building.id] = building
	context.after(() => delete Registry.building[building.id])
	return building
}

/**
 * Добавляет источник модификаторов для проверки формул.
 * @param {Object} state Состояние.
 * @param {Object[]} modifiers Список бонусов.
 * @returns {void}
 */
function addModifiers(state, modifiers) {
	state.active_statuses.push({ id: "sts_test", tags: [], turns_left: -1, modifiers })
}

/** Создаёт денежную прибавку. @param {number} amount Центы. @returns {Object} Эффект. */
function money(amount) {
	return { type: "effct_changeMoney", mode: "add", amount }
}

test("базовые здания валидны, стартовый сценарий содержит поле и жильё без назначений", () => {
	assert.equal(Object.keys(Content.buildings).length, 10)
	for (const [id, building] of Object.entries(Content.buildings)) {
		validateBuildingDefinition(building)
		assert.equal(building.id, id)
		// Цена, цель и содержание у разных видов могут отличаться.
		assert.ok(Number.isSafeInteger(building.cost_money) && building.cost_money >= 0)
		assert.ok(Number.isSafeInteger(building.cost_production) && building.cost_production > 0)
		assert.deepEqual(building.is_visible_conditions, building.id === "bld_corn_field" ? [{ type: "cond_hasFlag", flag: "corn_master" }] : [])
		assert.deepEqual(building.construction_conditions, [])
		assert.equal(Object.hasOwn(building, "max_amount"), false)
	}
	assert.equal(Object.hasOwn(Balance, "BASE_MAX_SLAVES"), false)
	assert.equal(Object.hasOwn(Balance, "MAX_SLAVES"), false)
	assert.deepEqual(GameState.buildings, [{ id: "bld_cotton_field_1800_01_2", definition_id: "bld_cotton_field", amount: 1 }, { id: "bld_slave_shack_1800_01_3", definition_id: "bld_slave_shack", amount: 1 }])
	const state = structuredClone(GameState)
	Buildings.syncLinkedJobs(state)
	assert.deepEqual(state.jobs.map(withoutId), [{ definition_id: "job_cotton_field", mode: "permanent", assigned_slaves: 0 }])
	assert.equal(calculateJobCapacity(state, state.jobs[0]), 10)
	assert.equal(calculateModifiedValue(state, "modf_maxSlaves"), 10)
})

test("все рабочие здания открывают нужное число мест, церковь уменьшает стресс и вес riot", () => {
	const state = createState()
	for (const building of Object.values(Content.buildings)) Buildings.addCompletedBuildings(state, building.id, 1)
	assert.equal(state.jobs.length, 8)
	for (const [id, capacity] of [
		["cotton_field", 10], ["corn_field", 10], ["coffee_field", 10], ["tobacco_field", 5],
		["watermelon_field", 10], ["stables", 1], ["forge", 1], ["overseer", 1],
	]) assert.equal(calculateJobCapacity(state, state.jobs.find((job) => job.definition_id === "job_" + id)), capacity)
	assert.equal(calculateModifiedValue(state, "modf_eventWeight", { tags: ["riot"] }), 0.5)
	assert.equal(calculateModifiedValue(state, "modf_eventWeight", { tags: ["other"] }), 1)
	assert.equal(calculateModifiedValue(state, "modf_stressGain"), 0.5)
})

test("общий лимит и лимит вида независимы, несколько тегов учитывают каждый бонус один раз", () => {
	const state = createState()
	addModifiers(state, [
		{ type: "modf_farmSize", mode: "add", amount: 2 },
		{ type: "modf_maxBuildings", tag: "all", mode: "add", amount: 1 },
		{ type: "modf_maxBuildings", tag: "stables", mode: "add", amount: 2 },
	])
	assert.equal(Buildings.calculateTotalBuildingLimit(state), 7)
	assert.equal(Buildings.calculateTypeLimit(state, "bld_stables"), 8)
	assert.equal(Buildings.calculateTypeLimit(state, "bld_forge"), 3)
	assert.equal(Buildings.calculateTypeLimit(state, "bld_cotton_field"), -1)
	state.active_statuses[0].modifiers.push({ type: "modf_maxBuildings", tag: "all", mode: "add_procent", amount: 50 })
	assert.equal(Buildings.calculateTypeLimit(state, "bld_stables"), 9)
	assert.equal(Buildings.calculateTotalBuildingLimit(state), 7)
})

test("проценты лимитов меняют только бонус, конечные лимиты округляются и ограничиваются нулём", () => {
	const state = createState()
	addModifiers(state, [
		{ type: "modf_farmSize", mode: "add_procent", amount: 50 },
		{ type: "modf_constructionSlots", mode: "add_procent", amount: 50 },
		{ type: "modf_maxBuildings", tag: "church", mode: "add_procent", amount: 50 },
	])
	assert.equal(Buildings.calculateTotalBuildingLimit(state), 5)
	assert.equal(Buildings.calculateConstructionSlots(state), 1)
	assert.equal(Buildings.calculateTypeLimit(state, "bld_church"), 1)
	addModifiers(state, [
		{ type: "modf_farmSize", mode: "add", amount: -100 },
		{ type: "modf_constructionSlots", mode: "add", amount: -100 },
		{ type: "modf_maxBuildings", tag: "all", mode: "add", amount: -100 },
	])
	assert.equal(Buildings.calculateTotalBuildingLimit(state), 0)
	assert.equal(Buildings.calculateConstructionSlots(state), 0)
	assert.equal(Buildings.calculateTypeLimit(state, "bld_church"), 0)
})

test("запуск оплачивается один раз, стройка имеет нужные поля и уникальный ID и учёт созданной работы", () => {
	const state = createState()
	const initial_created = state.id_counter
	addModifiers(state, [{ type: "modf_constructionSlots", mode: "add", amount: 2 }])
	Buildings.addCompletedBuildings(state, "bld_cotton_field", 1)
	Buildings.startConstruction(state, "bld_cotton_field")
	Buildings.startConstruction(state, "bld_cotton_field")
	const jobs = state.jobs.filter((job) => job.mode === "temporary")
	assert.deepEqual(jobs.map((job) => job.id), ["job_construction_cotton_field_1800_01_6", "job_construction_cotton_field_1800_01_7"])
	assert.equal(state.money, 80000)
	assert.equal(state.id_counter, initial_created + 4)
	for (const job of jobs) {
		assert.deepEqual(job.tags, ["construction"])
		assert.deepEqual(job.icon, ["construction", "cotton_field"])
		assert.equal(job.name, "Строительство: Хлопковые поля")
		assert.equal(job.assigned_slaves, 0)
		assert.equal(job.production_gained, 0)
		assert.equal(job.production_required, Content.buildings.bld_cotton_field.cost_production)
		assert.equal(job.paid_money, 10000)
		assert.equal(job.base_capacity, -1)
	}
	Buildings.cancelConstruction(state, jobs[0].id)
	Buildings.startConstruction(state, "bld_cotton_field")
	assert.notEqual(state.jobs.at(-1).id, jobs[0].id)
	assert.equal(state.id_counter, initial_created + 5)
})

test("любой construction занимает слот и общий лимит, building_id без тега не занимает", () => {
	const state = createState()
	addJob(state, { id: "generic", name: "", description: "", tags: ["construction"], mode: "temporary", production_required: 10 })
	assert.equal(Buildings.checkConstructionAvailability(state, "bld_church").allowed, false)
	assert.match(Buildings.checkConstructionAvailability(state, "bld_church").reasons.join(), /слотов/)
	state.jobs[0].tags = []
	state.jobs[0].building_id = "bld_church"
	assert.equal(Buildings.checkConstructionAvailability(state, "bld_church").allowed, true)
})

test("готовые здания и стройки учитываются в общем и индивидуальном лимитах", () => {
	const state = createState()
	addModifiers(state, [{ type: "modf_constructionSlots", mode: "add", amount: 10 }])
	Buildings.startConstruction(state, "bld_church")
	assert.match(Buildings.checkConstructionAvailability(state, "bld_church").reasons.join(), /индивидуальный/)
	Buildings.addCompletedBuildings(state, "bld_cotton_field", 4)
	assert.match(Buildings.checkConstructionAvailability(state, "bld_forge").reasons.join(), /общий/)
	const before = structuredClone(state)
	assert.throws(() => Buildings.startConstruction(state, "bld_forge"), /общий/)
	assert.deepEqual(state, before)
})

test("возвращаются все причины, неудачный запуск не меняет состояние", (context) => {
	const building = register(context, {
		base_max_amount: 0,
		is_visible_conditions: [{ type: "cond_hasFlag", flag: "visible" }],
		construction_conditions: [{ type: "cond_hasFlag", flag: "a" }, { type: "cond_hasFlag", flag: "b" }],
	})
	const state = createState()
	state.phase = "events"
	state.money = 0
	addModifiers(state, [{ type: "modf_constructionSlots", mode: "add", amount: -1 }, { type: "modf_farmSize", mode: "add", amount: -5 }])
	const before = structuredClone(state)
	const result = Buildings.checkConstructionAvailability(state, building.id)
	assert.equal(result.reasons.length, 8)
	assert.throws(() => Buildings.startConstruction(state, building.id))
	assert.deepEqual(state, before)
})

test("видимость построенного сохраняется; варианты сортируются по цене и не меняют данные", (context) => {
	const building = register(context, { cost_money: 1, is_visible_conditions: [{ type: "cond_hasFlag", flag: "visible" }] })
	const state = createState()
	assert.equal(Buildings.getConstructionOptions(state).some((entry) => entry.id === building.id), false)
	Buildings.addCompletedBuildings(state, building.id, 1)
	const before = structuredClone(state)
	const options = Buildings.getConstructionOptions(state)
	assert.equal(options[0].id, building.id)
	assert.equal(options[0].is_available, true)
	options[0].icon.push("unknown")
	assert.deepEqual(state, before)
	assert.deepEqual(building.icon, ["cotton_field"])
})

test("бесплатная стройка возможна при долге", (context) => {
	const building = register(context, { cost_money: 0 })
	const state = createState()
	state.money = -100
	Buildings.startConstruction(state, building.id)
	assert.equal(state.money, -100)
})

test("добавление обходит лимиты, не списывает деньги и не дублирует общие работы", () => {
	const state = createState()
	Buildings.addCompletedBuildings(state, "bld_stables", 10)
	assignSlaves(state, jobId(state, "job_stables"), 7)
	Buildings.addCompletedBuildings(state, "bld_stables", 1)
	assert.equal(state.money, 100000)
	assert.deepEqual(state.buildings.map(withoutId), [{ definition_id: "bld_stables", amount: 11 }])
	assert.equal(state.jobs.length, 1)
	assert.equal(state.jobs[0].assigned_slaves, 7)
	assert.equal(calculateJobCapacity(state, state.jobs[0]), 11)
})

test("on_construction_finished_effects выполняется отдельно на каждый экземпляр и целиком после удаления", (context) => {
	const building = register(context, {
		tags: ["self"],
		on_construction_finished_effects: [{ type: "effct_removeBuilding", tag: "self" }, money(7)],
	})
	const state = createState()
	Buildings.addCompletedBuildings(state, building.id, 3)
	assert.equal(state.money, 100021)
	assert.deepEqual(state.buildings, [])
	assert.deepEqual(state.jobs, [])
	const before = structuredClone(state)
	Buildings.addCompletedBuildings(state, building.id, 0)
	assert.deepEqual(state, before)
})

test("несколько видов зданий разделяют работу; исчезновение последнего источника удаляет её", (context) => {
	const building = register(context, { tags: ["other"], modifiers: [{ type: "modf_jobCapacity", tag: "cotton", mode: "add", amount: 2 }] })
	const state = createState()
	Buildings.addCompletedBuildings(state, "bld_cotton_field", 2)
	Buildings.addCompletedBuildings(state, building.id, 1)
	assignSlaves(state, jobId(state, "job_cotton_field"), 22)
	Buildings.demolish(state, buildingId(state, "bld_cotton_field"))
	assert.equal(state.jobs[0].assigned_slaves, 12)
	Buildings.removeMatchingBuildings(state, "field")
	assert.equal(state.jobs[0].assigned_slaves, 2)
	Buildings.removeMatchingBuildings(state, "other")
	assert.deepEqual(state.jobs, [])
	assert.equal(getFreeSlaves(state), 40)
})

test("effct_removeBuilding делит общий amount между видами, освобождает работников и сохраняет стройки", (context) => {
	const other = register(context, { tags: ["field"], job_ids: [], modifiers: [] })
	const state = createState()
	Buildings.startConstruction(state, "bld_forge")
	const construction = structuredClone(state.jobs[0])
	Buildings.addCompletedBuildings(state, "bld_cotton_field", 3)
	Buildings.addCompletedBuildings(state, "bld_slave_shack", 1)
	Buildings.addCompletedBuildings(state, other.id, 2)
	assignSlaves(state, jobId(state, "job_cotton_field"), 30)
	const cotton = state.buildings[0]
	const money_before = state.money
	validateAndApplyEffects(state, [{ type: "effct_removeBuilding", tag: "field", amount: 2 }])
	assert.equal(state.buildings[0], cotton)
	assert.equal(cotton.amount, 1)
	assert.equal(state.jobs.find((job) => job.definition_id === "job_cotton_field").assigned_slaves, 10)
	assert.equal(state.buildings.find((building) => building.definition_id === other.id).amount, 2)
	validateAndApplyEffects(state, [{ type: "effct_removeBuilding", tag: "field", amount: 2 }])
	assert.deepEqual(state.buildings.map((building) => [building.definition_id, building.amount]), [
		["bld_slave_shack", 1], [other.id, 1],
	])
	assert.deepEqual(state.jobs, [construction])
	assert.equal(state.money, money_before)
	assert.equal(state.slaves, 40)
})

test("effct_removeBuilding поддерживает id, definition_id, self, ноль и превышение количества", () => {
	for (const selector_type of ["id", "definition_id", "self"]) {
		const state = createState()
		Buildings.addCompletedBuildings(state, "bld_cotton_field", 3)
		const building = state.buildings[0]
		const selector = selector_type === "self" ? { id: "self" }
			: { [selector_type]: building[selector_type] }
		const effect = { type: "effct_removeBuilding", ...selector, amount: 0 }
		const before = structuredClone(state)
		validateAndApplyEffects(state, [effect], { building })
		assert.deepEqual(state, before)
		validateAndApplyEffects(state, [{ ...effect, amount: 1 }], { building })
		assert.equal(state.buildings[0].amount, 2)
		validateAndApplyEffects(state, [{ ...effect, amount: 10 }], { building })
		assert.deepEqual(state.buildings, [])
		assert.deepEqual(state.jobs, [])
		validateAndApplyEffects(state, [{ ...effect, amount: 1 }], { building })
		assert.deepEqual(state.buildings, [])
	}
	const state = createState()
	Buildings.addCompletedBuildings(state, "bld_cotton_field", 3)
	validateAndApplyEffects(state, [{ type: "effct_removeBuilding", tag: "missing", amount: 1 }])
	assert.equal(state.buildings[0].amount, 3)
	validateAndApplyEffects(state, [{ type: "effct_removeBuilding", tag: "all" }])
	assert.deepEqual(state.buildings, [])
})

test("effct_removeBuilding проверяет amount до исполнения всего списка", () => {
	for (const amount of [-1, 0.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1, "1", null, undefined]) {
		const state = createState()
		Buildings.addCompletedBuildings(state, "bld_cotton_field", 2)
		const before = structuredClone(state)
		assert.throws(() => validateAndApplyEffects(state, [money(10), {
			type: "effct_if", condition: [], then: [],
			else: { type: "effct_removeBuilding", tag: "all", amount },
		}]), /amount/)
		assert.deepEqual(state, before)
	}
})

test("effct_removeBuilding показывает количество в подсказке и не масштабирует его", () => {
	const effect = { type: "effct_removeBuilding", tag: "field", amount: 2 }
	assert.equal(describeEffect(effect), "Удалить здания: поля ×2")
	assert.equal(describeEffect({ ...effect, amount: 0 }), "Удалить здания: поля ×0")
	assert.equal(describeEffect({ type: effect.type, tag: "field" }), "Удалить здания: поля (все)")
	assert.deepEqual(scaleEffect(effect, 3), effect)
})

test("синхронизация восстанавливает работу с нулевым назначением и не трогает временные", () => {
	const state = createState()
	state.buildings = [{ id: "bld_cotton_field", definition_id: "bld_cotton_field", amount: 2 }]
	Buildings.startConstruction(state, "bld_forge")
	Buildings.syncLinkedJobs(state)
	assert.equal(state.jobs.find((job) => job.definition_id === "job_cotton_field").assigned_slaves, 0)
	assert.equal(state.jobs.length, 2)
	const before = structuredClone(state)
	Buildings.syncLinkedJobs(state)
	assert.deepEqual(state, before)
})

test("снос возвращает половину цены, эффект удаления не возвращает деньги и сохраняет стройки", () => {
	const state = createState()
	Buildings.addCompletedBuildings(state, "bld_slave_shack", 2)
	const price = Content.buildings.bld_slave_shack.cost_money
	const before = state.money
	Buildings.startConstruction(state, "bld_slave_shack")
	assert.equal(state.money, before - price)
	Buildings.demolish(state, buildingId(state, "bld_slave_shack"))
	const after = before - price + Math.floor(price * GameRules.CONSTRUCTION_REFUND_RATE)
	assert.equal(state.money, after)
	Buildings.removeMatchingBuildings(state, "all")
	assert.equal(state.money, after)
	assert.equal(state.slaves, 40)
	assert.equal(state.jobs.length, 1)
	assert.throws(() => Buildings.demolish(state, buildingId(state, "bld_slave_shack")), /готового/)
})

test("отмена стройки возвращает половину фактической оплаты и освобождает назначения", () => {
	const state = createState()
	Buildings.startConstruction(state, "bld_cotton_field")
	const job = state.jobs[0]
	job.paid_money = 101
	job.production_gained = 1999
	assignSlaves(state, job.id, 10)
	Buildings.cancelConstruction(state, job.id)
	assert.equal(state.money, 90050)
	assert.deepEqual(state.buildings, [])
	assert.deepEqual(state.jobs, [])
	assert.throws(() => Buildings.cancelConstruction(state, job.id), /стройки/)
})

test("снижение лимитов сохраняет старую стройку и не блокирует завершение", () => {
	const state = createState()
	Buildings.startConstruction(state, "bld_church")
	addModifiers(state, [
		{ type: "modf_farmSize", mode: "add", amount: -100 },
		{ type: "modf_constructionSlots", mode: "add", amount: -100 },
		{ type: "modf_maxBuildings", tag: "all", mode: "add", amount: -100 },
	])
	assert.equal(Buildings.checkConstructionAvailability(state, "bld_church").allowed, false)
	changeJobProgress(state, "construction", "add", 2000)
	assert.deepEqual(state.buildings.map(withoutId), [{ definition_id: "bld_church", amount: 1 }])
	assert.deepEqual(state.jobs, [])
})

test("содержание масштабируется количеством и всеми подходящими бонусами, копии независимы", (context) => {
	const building = register(context, { upkeep_effects: [money(-100)] })
	const state = createState()
	Buildings.addCompletedBuildings(state, building.id, 3)
	addModifiers(state, [
		{ type: "modf_buildingUpkeep", tag: "all", mode: "multiply", amount: 0.5 },
		{ type: "modf_buildingUpkeep", tag: "field", mode: "multiply", amount: 0.5 },
		{ type: "modf_buildingUpkeep", tag: "cotton", mode: "add_procent", amount: 50 },
	])
	const before = structuredClone(state)
	assert.equal(Buildings.calculateUpkeepMultiplier(state, building.id), 0.375)
	const effects = Buildings.getUpkeepEffects(state)
	assert.deepEqual(effects, [money(-112.5)])
	validateAndApplyEffects(state, effects)
	assert.equal(state.money, 99887)
	effects[0].amount = 999
	assert.deepEqual(building.upkeep_effects, [money(-100)])
	assert.deepEqual(before.random_state, state.random_state)
})

test("нулевое и отрицательное содержание отключают все эффекты и случайность", (context) => {
	const building = register(context, { upkeep_effects: [
		{ type: "effct_randomChance", chance: 100, success: [money(10)], failure: [] },
		{ type: "effct_setFlag", flag: "paid", value: true },
	] })
	const state = createState()
	Buildings.addCompletedBuildings(state, building.id, 1)
	for (const amount of [-100, -200]) {
		state.active_statuses = []
		addModifiers(state, [{ type: "modf_buildingUpkeep", tag: "all", mode: "add_procent", amount }])
		const before = structuredClone(state)
		assert.deepEqual(Buildings.getUpkeepEffects(state), [])
		validateAndApplyEffects(state, Buildings.getUpkeepEffects(state))
		assert.deepEqual(state, before)
	}
})

test("полный frame независим, исходные удалённые здания продолжают действие и содержание", (context) => {
	const building = register(context, { on_turn_effects: [money(10)], upkeep_effects: [money(-100)] })
	const state = createState()
	Buildings.addCompletedBuildings(state, building.id, 3)
	const frame = prepareTurn(state)
	assert.equal(state.phase, "compute")
	assert.deepEqual(frame, state)
	assert.notEqual(frame.buildings, state.buildings)
	assert.equal(Object.hasOwn(frame, "read_state"), false)
	const before = structuredClone(frame)
	Buildings.removeMatchingBuildings(state, "all")
	processBuildingTurnEffects(state, frame)
	processBuildingUpkeep(state, frame)
	assert.equal(state.money, 99730)
	assert.deepEqual(frame, before)
})

test("месячный список здания выполняется целиком после собственного удаления", (context) => {
	const building = register(context, { tags: ["self"], on_turn_effects: [
		{ type: "effct_removeBuilding", tag: "self" }, money(10),
	] })
	const state = createState()
	Buildings.addCompletedBuildings(state, building.id, 3)
	Buildings.applyTurnEffects(state)
	assert.equal(state.money, 100030)
	assert.deepEqual(state.buildings, [])
})

test("новое здание и работа не производят и не оплачиваются на ходу завершения стройки", (context) => {
	const building = register(context, {
		cost_money: 10000, cost_production: 2000, upkeep_effects: [money(-100)],
	})
	const state = createState()
	Buildings.startConstruction(state, building.id)
	const construction_id = state.jobs[0].id
	state.jobs[0].production_gained = 1990
	assignSlaves(state, construction_id, 1)
	const frame = prepareTurn(state)
	const before = structuredClone(frame)
	processBuildingTurnEffects(state, frame)
	processJobEffects(state, frame)
	processJobProduction(state, frame)
	assert.deepEqual(state.buildings, [])
	assert.ok(state.jobs.some((job) => job.id === construction_id))
	completeJobs(state, frame)
	assert.deepEqual(state.buildings.map(withoutId), [{ definition_id: building.id, amount: 1 }])
	assert.deepEqual(state.jobs.map(withoutId), [{ definition_id: "job_cotton_field", mode: "permanent", assigned_slaves: 0 }])
	processBuildingUpkeep(state, frame)
	assert.equal(state.money, 90000)
	processBuildingUpkeep(state, prepareTurn(state))
	assert.equal(state.money, 89900)
	assert.deepEqual(frame, before)
})

test("при отдельном завершении обрабатываются только исходные ID, все сначала получают производство", () => {
	const state = createState()
	for (const id of ["first", "second"]) {
		addJob(state, { id, name: "", description: "", tags: [id], mode: "temporary", production_required: 10 })
		assignSlaves(state, jobId(state, id), 1)
	}
	state.jobs[0].on_complete_effects = [
		{ type: "effct_changeJobProgress", tag: "second", mode: "multiply", amount: 2 },
		{ type: "effct_addJob", job: { id: "new", name: "", description: "", tags: ["new"], mode: "temporary", production_required: 1 } },
		{ type: "effct_changeJobProgress", tag: "new", mode: "add", amount: 1 },
	]
	const second = state.jobs[1]
	const frame = prepareTurn(state)
	processJobProduction(state, frame)
	assert.equal(second.production_gained, 10)
	assert.equal(state.jobs.length, 2)
	completeJobs(state, frame)
	assert.equal(second.production_gained, 20)
	assert.deepEqual(state.jobs.map((job) => job.definition_id), ["new"])
	assert.equal(state.jobs[0].production_gained, 1)
})

test("полная проверка здания и невыбранной ветви происходит до первого изменения", (context) => {
	const building = register(context)
	for (const fields of [
		{ cost_money: -1 }, { cost_production: 0 }, { base_max_amount: -2 },
		{ job_ids: ["missing"] }, { job_ids: ["job_cotton_field", "job_cotton_field"] },
		{ modifiers: [{ type: "missing" }] }, { on_construction_finished_effects: [{ type: "missing" }] },
		{ construction_conditions: [{ type: "cond_any", conditions: [{ type: "missing" }] }] },
		{ tags: [1] }, { icon: ["missing"] }, { max_amount: 5 }, { upkeep_effects: null },
	]) assert.throws(() => validateBuildingDefinition({ ...building, ...fields }))
	building.on_construction_finished_effects = [{ type: "missing" }]
	const state = createState()
	const before = structuredClone(state)
	assert.throws(() => validateAndApplyEffects(state, [
		money(100),
		{ type: "effct_randomChance", chance: 0, success: [{ type: "effct_addBuilding", definition_id: building.id, amount: 1 }], failure: [] },
	]))
	assert.deepEqual(state, before)
})

test("ошибки количества и переполнения не начинают добавление или снос", () => {
	const state = createState()
	for (const amount of [-1, 0.5, Infinity, NaN, Number.MAX_SAFE_INTEGER + 1])
		assert.throws(() => Buildings.addCompletedBuildings(state, "bld_cotton_field", amount))
	assert.deepEqual(state.buildings, [])
	Buildings.addCompletedBuildings(state, "bld_cotton_field", 1)
	state.money = Number.MAX_SAFE_INTEGER
	const before = structuredClone(state)
	assert.throws(() => Buildings.demolish(state, buildingId(state, "bld_cotton_field")), /Переполнение/)
	assert.deepEqual(state, before)
})
