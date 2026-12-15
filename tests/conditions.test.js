/** Проверки условий и их зависимостей. Запуск: node --test tests/conditions.test.js. */
import test from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { ConditionHandlers, checkCondition, checkConditions, findLatestEvent } from "../src/systems/conditions.js"
import { Registry, getDefinition, resolveEntity, hasTag } from "../src/core/registry.js"
import { getCalendarDate } from "../src/utils/other.js"

/** Создаёт независимые факты. @returns {Object} Тестовое состояние. */
function createState() {
	return { turn: 15, money: 100, slaves: 10, stress: 20, grace: -5,
		buildings: [], jobs: [], active_statuses: [], flags: [], data: {}, event_history: [] }
}

test("все типы из документа имеют обработчик", () => {
	const document = readFileSync(new URL("../concepts/content/Conditions.md", import.meta.url), "utf8")
	const types = [...document.matchAll(/^\| `(cond_\w+)`/gm)].map(match => match[1])
	assert.deepEqual(Object.keys(ConditionHandlers).sort(), types.sort())
})

test("композиция и короткое замыкание", () => {
	const state = createState()
	const yes = { type: "cond_moneyAtLeast", amount: 100 }
	const no = { type: "cond_moneyBelow", amount: 100 }
	assert.equal(checkConditions(state, []), true)
	assert.equal(checkCondition(state, { type: "cond_all", conditions: [] }), true)
	assert.equal(checkCondition(state, { type: "cond_any", conditions: [] }), false)
	assert.equal(checkConditions(state, [no, { type: "unknown" }]), false)
	assert.equal(checkCondition(state, { type: "cond_any", conditions: [yes, null] }), true)
	assert.equal(checkCondition(state, { type: "cond_not", condition: no }), true)
	for (const field of ["money", "slaves", "stress", "grace"]) {
		assert.equal(checkCondition(state, { type: `cond_${field}AtLeast`, amount: state[field] }), true)
		assert.equal(checkCondition(state, { type: `cond_${field}Below`, amount: state[field] }), false)
	}
})

test("календарь и сезоны", () => {
	const months = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"]
	const seasons = ["Winter", "Winter", "Spring", "Spring", "Spring", "Summer", "Summer", "Summer", "Autumn", "Autumn", "Autumn", "Winter"]
	for (let turn = 0; turn < 24; turn++) {
		assert.deepEqual(getCalendarDate(turn), { year: 1800 + Math.floor(turn / 12), month: turn % 12 + 1, month_name: months[turn % 12], season: seasons[turn % 12] })
		assert.equal(checkCondition({ turn }, { type: "cond_monthIs", month: months[turn % 12] }), true)
		assert.equal(checkCondition({ turn }, { type: "cond_seasonIs", season: seasons[turn % 12] }), true)
	}
	assert.equal(checkCondition({ turn: 12 }, { type: "cond_yearIs", year: 1801 }), true)
	assert.equal(checkCondition({ turn: 12 }, { type: "cond_yearAtLeast", year: 1801 }), true)
	assert.equal(checkCondition({ turn: 12 }, { type: "cond_yearBelow", year: 1801 }), false)
	for (const turn of [-1, 0.5, "0", NaN, Infinity]) assert.throws(() => getCalendarDate(turn))
})

test("ссылки, dynamic-определения и теги", () => {
	const definition = { id: "test", tags: ["field"] }
	for (const kind of Object.keys(Registry)) {
		Registry[kind].test = definition
		try {
			assert.equal(getDefinition(kind, "test"), definition)
			assert.equal(resolveEntity(kind, kind === "event" ? { definition_id: "test" } : { id: "test", definition_id: "test", mode: "permanent" }), definition)
			if (["active_status", "decision"].includes(kind)) assert.equal(resolveEntity(kind, definition), definition)
			if (kind === "event") assert.equal(resolveEntity(kind, { id: "event-runtime", definition_id: "test", event: definition }), definition)
			if (kind === "job") {
				const temporary = { ...definition, mode: "temporary" }
				assert.equal(resolveEntity(kind, temporary), temporary)
			}
		} finally { delete Registry[kind].test }
	}
	assert.equal(hasTag(definition, "field"), true)
	assert.equal(hasTag({ tags: [] }, "all"), true)
	assert.throws(() => getDefinition("building", "toString"))
	assert.throws(() => getDefinition("toString", "test"))
	assert.throws(() => resolveEntity("event", { event: definition }))
})

test("здания, работы и активные статусы", () => {
	const state = createState()
	Registry.building.test = { id: "test", tags: ["field"] }
	Registry.job.test = { id: "test", tags: ["field"] }
	try {
		state.buildings = [{ id: "test", definition_id: "test", amount: 3 }]
		state.jobs = [{ id: "test", definition_id: "test", mode: "permanent", assigned_slaves: 0 }, { id: "dynamic", mode: "temporary", tags: ["field"], assigned_slaves: 4 }]
		state.active_statuses = [{ id: "hidden", tags: ["weather"], turns_left: -1, is_visible: false }]
		assert.equal(checkCondition(state, { type: "cond_hasBuilding", tag: "field" }), true)
		assert.equal(checkCondition(state, { type: "cond_hasBuildingsAtLeast", tag: "all", amount: 3 }), true)
		assert.equal(checkCondition(state, { type: "cond_hasBuildingsAtLeast", tag: "missing", amount: 0 }), true)
		assert.equal(checkCondition(state, { type: "cond_hasJob", tag: "field" }), true)
		assert.equal(checkCondition(state, { type: "cond_jobHasSlavesAtLeast", tag: "field", amount: 4 }), true)
		assert.equal(checkCondition(state, { type: "cond_hasStatus", tag: "weather" }), true)
		state.active_statuses[0].turns_left = 0
		assert.equal(checkCondition(state, { type: "cond_hasStatus", tag: "weather" }), false)
	} finally { delete Registry.building.test; delete Registry.job.test }
})

test("флаги, структурное равенство JSON и числовые факты", () => {
	const state = createState()
	state.flags = ["ready"]
	state.data = { nested: { a: [1, null], b: false }, number: 3, nil: null }
	assert.equal(checkCondition(state, { type: "cond_hasFlag", flag: "ready" }), true)
	assert.equal(checkCondition(state, { type: "cond_hasFlag", flag: "missing" }), false)
	assert.equal(checkCondition(state, { type: "cond_dataIs", key: "nested", value: { b: false, a: [1, null] } }), true)
	assert.equal(checkCondition(state, { type: "cond_dataIs", key: "nested", value: { a: [null, 1], b: false } }), false)
	assert.equal(checkCondition(state, { type: "cond_dataIs", key: "nil", value: null }), true)
	assert.equal(checkCondition(state, { type: "cond_dataIs", key: "missing", value: null }), false)
	assert.equal(checkCondition(state, { type: "cond_dataAtLeast", key: "number", value: 3 }), true)
	assert.equal(checkCondition(state, { type: "cond_dataBelow", key: "number", value: 4 }), true)
	assert.equal(checkCondition(state, { type: "cond_dataAtLeast", key: "toString", value: 0 }), false)
})

test("история выбирает последнее завершение по turn в обоих форматах", () => {
	const state = createState()
	Registry.event.test = { id: "test", tags: ["field"] }
	try {
		const latest = { definition_id: "test", event: { id: "test", tags: ["field"] }, turn: 13, option_id: "new" }
		state.event_history = [latest, { definition_id: "test", turn: 2, option_id: "old" }]
		assert.equal(findLatestEvent(state, { tag: "field" }), latest)
		assert.equal(findLatestEvent(state, { definition_id: "test" }), latest)
		assert.equal(checkCondition(state, { type: "cond_eventOptionIs", definition_id: "test", option_id: "old" }), true)
		assert.equal(checkCondition(state, { type: "cond_eventOccurredAtLeastAgo", tag: "all", turns: 2 }), true)
		assert.equal(checkCondition(state, { type: "cond_eventOccurredAtLeastAgo", definition_id: "test", turns: 3 }), false)
		assert.equal(checkCondition(state, { type: "cond_eventOccurred", tag: "field" }), true)
		state.event_queue = [{ definition_id: "test" }]
		state.event_history = []
		assert.equal(checkCondition(state, { type: "cond_eventOccurred", definition_id: "test" }), false)
		assert.equal(checkCondition(state, { type: "cond_eventOccurredAtLeastAgo", tag: "all", turns: 0 }), false)
		assert.throws(() => findLatestEvent(state, { definition_id: "test", tag: "all" }))
		assert.throws(() => findLatestEvent(state, {}))
	} finally { delete Registry.event.test }
})

test("ошибки и отсутствие изменений состояния или контекста", () => {
	const state = createState()
	for (const condition of [null, [], { type: "toString" }, { type: "cond_moneyAtLeast", amount: "100" },
		{ type: "cond_moneyBelow", amount: NaN }, { type: "cond_yearIs", year: 1800.5 },
		{ type: "cond_any" }, { type: "cond_not", condition: [] }, { type: "cond_monthIs", month: "january" },
		{ type: "cond_dataIs", key: "x" }]) assert.throws(() => checkCondition(state, condition))
	const context = { source: { id: "test_source" } }
	assert.throws(() => checkCondition(state, { type: "cond_moneyAtLeast", amount: null }, context), /test_source/)
	const before = structuredClone({ state, context })
	Object.freeze(state)
	Object.freeze(context)
	assert.equal(checkCondition(state, { type: "cond_monthIs", month: "April" }, context), true)
	checkConditions(state, [{ type: "cond_hasFlag", flag: "missing" }], context)
	assert.deepEqual({ state, context }, before)
})
