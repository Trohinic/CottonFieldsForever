import "./setup.js"
/** Проверки бонусов, источников, тегов и ошибок. Запуск: node --test tests/modifiers.test.js. */

import test from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { Registry } from "../src/core/entities/registry.js"
import { Balance, GameRules } from "../src/core/constants.js"
import { ModifierDefinitions, collectModifiers, calculateModifiedValue, scaleModifier } from "../src/systems/modifiers/modifiers.js"
import {
	validateModifier,
	validateModifierList,
	validateModifierType,
	validateSourceCount,
} from "../src/validation/modifiers.js"

/** Создаёт независимое состояние. @returns {Object} Факты для расчётов. */
function createState() {
	return {
		buildings: [],
		active_statuses: [],
		jobs: [],
		stress: 0,
		random_state: { seed: 1, value: 1 },
	}
}

/**
 * Создаёт dynamic-статус с произвольными бонусами.
 * @param {Object[]} modifiers Бонусы.
 * @returns {Object} Активный статус.
 */
function createStatus(modifiers) {
	return {
		id: "sts_test",
		tags: [],
		turns_left: -1,
		is_visible: false,
		modifiers,
	}
}

/**
 * Регистрирует тестовое определение с восстановлением каталога после теста.
 * @param {Object} context Контекст теста.
 * @param {string} kind Вид сущности.
 * @param {Object} definition Определение.
 * @returns {void}
 */
function registerDefinition(context, kind, definition) {
	const previous = Registry[kind][definition.id]
	Registry[kind][definition.id] = definition
	context.after(() => {
		if (previous === undefined) delete Registry[kind][definition.id]
		else Registry[kind][definition.id] = previous
	})
}

/**
 * Временно меняет базу бонуса без влияния на последующие тесты.
 * @param {Object} context Контекст теста.
 * @param {string} type Тип бонуса.
 * @param {number} base База.
 * @returns {void}
 */
function setBase(context, type, base) {
	const previous = ModifierDefinitions[type].default_base
	ModifierDefinitions[type].default_base = base
	context.after(() => {
		ModifierDefinitions[type].default_base = previous
	})
}

test("каталог покрывает все типы концепта; множители имеют нейтральную базу 1", () => {
	const document = readFileSync(
		new URL("../concepts/content/Modifiers.md", import.meta.url),
		"utf8",
	)
	const types = [...document.matchAll(/^\| `(modf_\w+)`/gm)].map(
		(match) => match[1],
	)
	assert.equal(types.length, 16)
	assert.deepEqual(Object.keys(ModifierDefinitions).sort(), types.sort())
	for (const type of types) {
		const expected = ["modf_jobEfficiency", "modf_constructionSpeed", "modf_slaveUpkeep", "modf_stressGain", "modf_stressReduction", "modf_eventWeight", "modf_buildingUpkeep", "modf_graceDecline"].includes(type) ? 1 : 0
		assert.equal(ModifierDefinitions[type].default_base, expected)
		assert.equal(calculateModifiedValue(createState(), type), expected)
	}
})

test("редактируемая база независима от правил и баланса", (context) => {
	const previous_balance = structuredClone(Balance)
	setBase(context, "modf_maxBuildings", 3)
	assert.equal(calculateModifiedValue(createState(), "modf_maxBuildings"), 3)
	assert.equal(GameRules.BASE_MAX_BUILDINGS, 5)
	assert.deepEqual(Balance, previous_balance)
})

test("агрегация add, multiply и процентных пунктов не зависит от порядка записей", (context) => {
	setBase(context, "modf_slaveUpkeep", 100)
	const modifiers = [
		{ type: "modf_slaveUpkeep", mode: "add", amount: 20 },
		{ type: "modf_slaveUpkeep", mode: "multiply", amount: 1.5 },
		{ type: "modf_slaveUpkeep", mode: "add_procent", amount: 10 },
		{ type: "modf_slaveUpkeep", mode: "add_procent", amount: 20 },
	]
	const state = createState()
	state.active_statuses.push(createStatus(modifiers))
	assert.equal(calculateModifiedValue(state, "modf_slaveUpkeep"), 234)
	modifiers.reverse()
	assert.equal(calculateModifiedValue(state, "modf_slaveUpkeep"), 234)
})

test("при нулевой базе множители и проценты сами по себе не создают прибавку", (context) => {
	setBase(context, "modf_slaveUpkeep", 0)
	const state = createState()
	state.active_statuses.push(
		createStatus([
			{ type: "modf_slaveUpkeep", mode: "multiply", amount: 1.5 },
			{ type: "modf_slaveUpkeep", mode: "add_procent", amount: 10 },
		]),
	)
	assert.equal(calculateModifiedValue(state, "modf_slaveUpkeep"), 0)
})

test("здания, defined-статусы и defined/dynamic работы имеют отдельные масштабы", (context) => {
	registerDefinition(context, "building", {
		id: "bld_test",
		tags: [],
		modifiers: [{ type: "modf_maxSlaves", mode: "add", amount: 5 }],
	})
	registerDefinition(context, "active_status", {
		id: "sts_defined",
		tags: [],
		modifiers: [{ type: "modf_maxSlaves", mode: "add", amount: 7 }],
	})
	registerDefinition(context, "job", {
		id: "job_defined",
		definition_id: "job_defined",
		mode: "permanent",
		tags: [],
		per_slave_modifiers: [
			{ type: "modf_maxSlaves", mode: "add", amount: 4 },
		],
	})
	const state = createState()
	state.buildings.push({ id: "bld_test", definition_id: "bld_test", amount: 2 })
	state.active_statuses.push({ id: "sts_defined", definition_id: "sts_defined", turns_left: 2 })
	state.jobs.push({
		id: "job_defined",
		definition_id: "job_defined",
		mode: "permanent",
		assigned_slaves: 3,
	})
	state.jobs.push({
		id: "job_temporary",
		mode: "temporary",
		tags: [],
		assigned_slaves: 2,
		per_slave_modifiers: [
			{ type: "modf_maxSlaves", mode: "add", amount: 0.5 },
		],
	})
	assert.equal(calculateModifiedValue(state, "modf_maxSlaves"), 30)
	assert.deepEqual(
		collectModifiers(state, "modf_maxSlaves").map((source) => [
			source.source_kind,
			source.source_count,
			source.amount,
		]),
		[
			["building", 2, 10],
			["active_status", 1, 7],
			["job", 3, 12],
			["job", 2, 1],
		],
	)
	state.stress = 100
	assert.equal(calculateModifiedValue(state, "modf_maxSlaves"), 30)
})

test("all входит в каждую цель; несколько совпадающих тегов не дублируют бонус", (context) => {
	setBase(context, "modf_jobEfficiency", 0)
	registerDefinition(context, "job", {
		id: "job_target",
		tags: ["cotton", "field"],
		mode: "permanent",
		per_slave_modifiers: [],
	})
	const state = createState()
	state.active_statuses.push(
		createStatus([
			{ type: "modf_jobEfficiency", tag: "all", mode: "add", amount: 1 },
			{
				type: "modf_jobEfficiency",
				tag: "cotton",
				mode: "add",
				amount: 2,
			},
			{
				type: "modf_jobEfficiency",
				tag: "field",
				mode: "add",
				amount: 3,
			},
			{
				type: "modf_jobEfficiency",
				tag: "coffee",
				mode: "add",
				amount: 100,
			},
		]),
	)
	assert.equal(
		calculateModifiedValue(state, "modf_jobEfficiency", {
			id: "job_target",
			definition_id: "job_target",
			mode: "permanent",
		}),
		6,
	)
	assert.equal(
		calculateModifiedValue(state, "modf_jobEfficiency", {
			tags: ["cotton", "cotton"],
		}),
		3,
	)
	assert.equal(calculateModifiedValue(state, "modf_jobEfficiency"), 1)
})

test("групповой бонус зданий включает all; runtime-цель разрешается через registry", (context) => {
	registerDefinition(context, "building", {
		id: "bld_target",
		tags: ["field"],
		modifiers: [],
	})
	const state = createState()
	state.active_statuses.push(
		createStatus([
			{ type: "modf_maxBuildings", tag: "all", mode: "add", amount: 2 },
			{ type: "modf_maxBuildings", tag: "field", mode: "add", amount: 3 },
		]),
	)
	assert.equal(
		calculateModifiedValue(state, "modf_maxBuildings", {
			id: "bld_target",
			definition_id: "bld_target",
			amount: 1,
		}),
		5,
	)
	assert.equal(
		calculateModifiedValue(state, "modf_maxBuildings", { tags: ["field"] }),
		5,
	)
	assert.equal(calculateModifiedValue(state, "modf_maxBuildings"), 2)
})

test("цели событий поддерживают defined и dynamic формат очереди", (context) => {
	setBase(context, "modf_eventWeight", 0)
	registerDefinition(context, "event", {
		id: "evnt_target",
		tags: ["negative"],
	})
	const state = createState()
	state.active_statuses.push(
		createStatus([
			{ type: "modf_eventWeight", tag: "all", mode: "add", amount: 2 },
			{
				type: "modf_eventWeight",
				tag: "negative",
				mode: "add",
				amount: 5,
			},
		]),
	)
	assert.equal(
		calculateModifiedValue(state, "modf_eventWeight", {
			definition_id: "evnt_target",
		}),
		7,
	)
	assert.equal(
		calculateModifiedValue(state, "modf_eventWeight", {
			definition_id: "evnt_dynamic", event: { id: "evnt_dynamic", tags: ["negative"] },
		}),
		7,
	)
	assert.throws(
		() =>
			calculateModifiedValue(state, "modf_eventWeight", {
				definition_id: "missing",
			}),
		/ID/,
	)
})

test("работа не получает свой бонус, но общий показатель all включает всех источников", (context) => {
	setBase(context, "modf_jobEfficiency", 0)
	const state = createState()
	for (const id of ["job_first", "job_second"]) {
		state.jobs.push({
			id,
			mode: "temporary",
			tags: [],
			assigned_slaves: 2,
			per_slave_modifiers: [
				{
					type: "modf_jobEfficiency",
					tag: "all",
					mode: "add",
					amount: 3,
				},
			],
		})
	}
	assert.equal(
		calculateModifiedValue(state, "modf_jobEfficiency", state.jobs[0]),
		6,
	)
	assert.equal(calculateModifiedValue(state, "modf_jobEfficiency"), 12)
})

test("истёкшие статусы и нулевые назначения не дают бонусов; скрытые и бессрочные дают", () => {
	const state = createState()
	const modifier = { type: "modf_maxSlaves", mode: "add", amount: 5 }
	state.active_statuses.push({ ...createStatus([modifier]), turns_left: 0 })
	state.active_statuses.push({
		...createStatus([modifier]),
		id: "sts_hidden",
		turns_left: 2,
	})
	state.active_statuses.push({
		...createStatus([modifier]),
		id: "sts_permanent",
	})
	state.jobs.push({
		id: "job_empty",
		mode: "temporary",
		tags: [],
		assigned_slaves: 0,
		per_slave_modifiers: [modifier],
	})
	assert.equal(calculateModifiedValue(state, "modf_maxSlaves"), 10)
	assert.equal(collectModifiers(state, "modf_maxSlaves").length, 2)
})

test("каждый запрос видит изменения назначений, добавление, удаление и замену источников", (context) => {
	setBase(context, "modf_constructionSpeed", 0)
	const state = createState()
	const modifier = { type: "modf_constructionSpeed", mode: "add", amount: 2 }
	state.jobs.push({
		id: "job_current",
		mode: "temporary",
		tags: [],
		assigned_slaves: 1,
		per_slave_modifiers: [modifier],
	})
	assert.equal(calculateModifiedValue(state, modifier.type), 2)
	state.jobs[0].assigned_slaves = 3
	assert.equal(calculateModifiedValue(state, modifier.type), 6)
	state.active_statuses.push(createStatus([modifier]))
	assert.equal(calculateModifiedValue(state, modifier.type), 8)
	state.active_statuses[0] = createStatus([{ ...modifier, amount: 10 }])
	assert.equal(calculateModifiedValue(state, modifier.type), 16)
	state.jobs = []
	assert.equal(calculateModifiedValue(state, modifier.type), 10)
})

test("масштабирование сохраняет дроби и отрицательные множители без ограничений", (context) => {
	setBase(context, "modf_stressGain", 0)
	const modifier = { type: "modf_stressGain", mode: "multiply", amount: 0.4 }
	assert.ok(Math.abs(scaleModifier(modifier, 2).amount + 0.2) < 1e-12)
	assert.equal(scaleModifier(modifier, 0).amount, 1)
	assert.equal(
		scaleModifier({ ...modifier, mode: "add_procent", amount: 10 }, 0.25)
			.amount,
		2.5,
	)
	const state = createState()
	state.active_statuses.push(
		createStatus([
			{ type: modifier.type, mode: "add", amount: 1.25 },
			{ type: modifier.type, mode: "multiply", amount: -2 },
			{ type: modifier.type, mode: "add_procent", amount: 200 },
		]),
	)
	assert.equal(calculateModifiedValue(state, modifier.type), -7.5)
})

test("сбор и расчёт не меняют состояние, определения, случайность и исходные бонусы", (context) => {
	const modifier = Object.freeze({
		type: "modf_maxSlaves",
		mode: "add",
		amount: 5,
	})
	const definition = Object.freeze({
		id: "bld_frozen",
		tags: Object.freeze([]),
		modifiers: Object.freeze([modifier]),
	})
	registerDefinition(context, "building", definition)
	const state = createState()
	state.buildings.push(Object.freeze({ id: definition.id, definition_id: definition.id, amount: 3 }))
	const previous = structuredClone(state)
	const sources = collectModifiers(state, modifier.type)
	assert.deepEqual(sources[0], {
		...modifier,
		amount: 15,
		modifier: { ...modifier },
		source_kind: "building",
		source_id: definition.id,
		source_count: 3,
	})
	sources[0].modifier.amount = 999
	sources[0].amount = 999
	assert.equal(calculateModifiedValue(state, modifier.type), 15)
	assert.equal(modifier.amount, 5)
	assert.deepEqual(state, previous)
})

test("валидация отклоняет неверные типы, поля и числовые значения", (context) => {
	const modifier = {
		type: "modf_jobEfficiency",
		mode: "add",
		amount: 1,
		tag: "all",
	}
	for (const value of [
		null,
		[],
		1,
		{},
		{ ...modifier, type: "unknown" },
		{ ...modifier, type: "__proto__" },
		{ ...modifier, mode: "percent" },
		{ ...modifier, amount: "1" },
		{ ...modifier, amount: NaN },
		{ ...modifier, amount: Infinity },
		{ ...modifier, tag: undefined },
		{ ...modifier, tag: 1 },
	]) {
		assert.throws(() => validateModifier(value))
	}
	assert.throws(() => validateModifierList({}))
	assert.throws(() => validateModifierList([modifier, null]))
	assert.throws(() => validateModifierType("constructor"))
	assert.throws(() => calculateModifiedValue(createState(), "unknown"))
	for (const count of [-1, NaN, Infinity, "2"]) {
		assert.throws(() => validateSourceCount(count))
		assert.throws(() => scaleModifier(modifier, count))
	}
	setBase(context, modifier.type, NaN)
	assert.throws(
		() => calculateModifiedValue(createState(), modifier.type),
		/default_base/,
	)
})

test("строковая цель выбирает свой тег и all без разрешения ID сущности", (context) => {
	setBase(context, "modf_jobEfficiency", 0)
	const state = createState()
	state.jobs.push({
		id: "job_cotton", mode: "temporary", tags: ["cotton"], assigned_slaves: 2,
		per_slave_modifiers: [
			{ type: "modf_jobEfficiency", tag: "all", mode: "add", amount: 3 },
		],
	})
	state.active_statuses.push(createStatus([
		{ type: "modf_jobEfficiency", tag: "cotton", mode: "add", amount: 4 },
		{ type: "modf_jobEfficiency", tag: "coffee", mode: "add", amount: 100 },
	]))
	assert.equal(calculateModifiedValue(state, "modf_jobEfficiency", "cotton"), 10)
	assert.deepEqual(
		collectModifiers(state, "modf_jobEfficiency", "cotton"),
		collectModifiers(state, "modf_jobEfficiency", { tags: ["cotton"] }),
	)
	assert.equal(calculateModifiedValue(state, "modf_jobEfficiency", "all"), 6)
	assert.equal(calculateModifiedValue(state, "modf_jobEfficiency", "unknown"), 6)
	assert.equal(calculateModifiedValue(state, "modf_jobEfficiency", state.jobs[0]), 4)
	assert.equal(calculateModifiedValue(state, "modf_maxSlaves", "cotton"), 0)
})

test("ошибка содержит источник; неверный бонус не скрывается фильтром типа или тега", () => {
	const state = createState()
	state.active_statuses.push(
		createStatus([{ type: "modf_jobEfficiency", mode: "add", amount: 1 }]),
	)
	assert.throws(
		() => calculateModifiedValue(state, "modf_maxSlaves"),
		/active_status sts_test.*tag/,
	)
	state.active_statuses[0].modifiers = [
		{ type: "modf_jobEfficiency", tag: "unused", mode: "bad", amount: 1 },
	]
	assert.throws(
		() => calculateModifiedValue(state, "modf_jobEfficiency"),
		/sts_test.*mode/,
	)
})
