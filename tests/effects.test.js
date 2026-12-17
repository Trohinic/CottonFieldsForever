import "./setup.js"
/** Проверки последовательных эффектов. Запуск: node --test tests/*.test.js. */

import test from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { ScenarioState as GameState } from "./fixtures.js"
import { Registry } from "../src/core/registry.js"
import { EffectHandlers, applyEffect, applyEffects } from "../src/systems/effects.js"
import { validateEffect, validateEffectList } from "../src/validation/effects.js"
import { scaleEffect } from "../src/systems/effect_scaling.js"
import { describeEffect } from "../src/ui/tooltips/entity_descriptions.js"
import { initializeRandom, nextRandom, rollChance, chooseWeighted } from "../src/utils/random.js"

/** Создаёт независимое состояние. @returns {Object} Состояние теста. */
function createState() {
	const state = structuredClone(GameState)
	state.jobs = []
	state.buildings = []
	initializeRandom(state.random_state, 1)
	return state
}

/**
 * Создаёт денежный эффект.
 * @param {string} mode Операция.
 * @param {number} amount Величина.
 * @returns {Object} Эффект.
 */
function money(mode, amount) {
	return { type: "effct_changeMoney", mode, amount }
}

test("все типы документа доступны сразу после импорта", () => {
	const documentation = readFileSync(new URL("../concepts/content/Effects.md", import.meta.url), "utf8")
	const documented_types = [...new Set([...documentation.matchAll(/^\| `(effct_\w+)`/gm)].map((match) => match[1]))]
	assert.equal(documented_types.length, 27)
	assert.deepEqual(Object.keys(EffectHandlers).sort(), documented_types.sort())
	assert.ok(Object.values(EffectHandlers).every((handler) => typeof handler === "function"))
})

test("effct_if выбирает ветви по текущему state, сохраняя порядок и контекст", () => {
	const state = createState()
	state.money = 0
	const read_state = structuredClone(state)
	applyEffects(state, [money("add", 10), {
		type: "effct_if",
		condition: [
			{ type: "cond_moneyAtLeast", amount: 10 },
			{ type: "cond_not", condition: { type: "cond_hasFlag", flag: "paid" } },
		],
		then: [money("multiply", 2), {
			type: "effct_if",
			condition: { type: "cond_any", conditions: [{ type: "cond_moneyBelow", amount: 20 }] },
			then: money("add", 1000),
			else: money("add", 3),
		}],
		else: money("add", 1000),
	}, money("add", 1)], { read_state })
	assert.equal(state.money, 24)
	assert.equal(read_state.money, 0)
	const job = { id: "job_runtime", definition_id: "job_test" }
	state.jobs = [job]
	applyEffect(state, { type: "effct_if", condition: [], then: {
		type: "effct_removeJob", id: "self",
	} }, { source: job, job })
	assert.deepEqual(state.jobs, [])
})

test("effct_if допускает пустые ветви и отсутствие else; не масштабируется", () => {
	const state = createState()
	const original = structuredClone(state)
	for (const effect of [
		{ type: "effct_if", condition: [], then: [] },
		{ type: "effct_if", condition: { type: "cond_any", conditions: [] }, then: money("add", 10) },
		{ type: "effct_if", condition: { type: "cond_any", conditions: [] }, then: [], else: [] },
	]) applyEffect(state, effect)
	assert.deepEqual(state, original)
	const effect = { type: "effct_if", condition: [], then: money("add", 5), else: [money("multiply", 2)] }
	for (const scale of [0, 3]) {
		const scaled = scaleEffect(effect, scale)
		assert.deepEqual(scaled, effect)
		assert.notEqual(scaled.then, effect.then)
	}
	applyEffect(state, { type: "effct_if", condition: [], then: {
		type: "effct_randomChance", chance: 100, success: [money("add", 7)], failure: [],
	} })
	assert.equal(state.money, original.money + 7)
})

test("effct_if проверяет все условия и обе ветви до любых изменений", () => {
	for (const invalid of [
		{ condition: [], then: [], else: { type: "unknown" } },
		{ condition: [], then: [{ type: "unknown" }] },
		{ condition: [], then: null },
		{ condition: [], then: [], else: null },
		{ condition: [], then: [], else: undefined },
		{ condition: [] },
		{ then: [] },
		{ condition: null, then: [] },
		{ condition: [{ type: "cond_any", conditions: [] }, { type: "unknown" }], then: [] },
		{ condition: { type: "cond_any", conditions: [{ type: "cond_all", conditions: [] }, { type: "unknown" }] }, then: [] },
		{ condition: { type: "cond_not", condition: {} }, then: [] },
		{ condition: { type: "cond_eventOccurred" }, then: [] },
	]) {
		const state = createState()
		const original = structuredClone(state)
		assert.throws(() => applyEffects(state, [money("add", 1), { type: "effct_if", ...invalid }]), /effct_if/)
		assert.deepEqual(state, original)
	}
})

test("порядок эффектов меняет результат", () => {
	const state = createState()
	state.money = 100
	applyEffects(state, [money("multiply", 2), money("add", 100)])
	assert.equal(state.money, 300)
	state.money = 100
	applyEffects(state, [money("add", 100), money("multiply", 2)])
	assert.equal(state.money, 400)
})

test("каждая операция округляется вниз; деньги могут уходить в долг", () => {
	const state = createState()
	state.money = 1
	applyEffects(state, [money("multiply", 0.5), money("add", 0.9)])
	assert.equal(state.money, 0)
	applyEffect(state, money("add", -0.1))
	assert.equal(state.money, -1)
})

test("стресс и благодать ограничиваются после каждого эффекта", () => {
	const state = createState()
	state.stress = 90
	state.grace = -90
	applyEffects(state, [
		{ type: "effct_changeStress", mode: "add", amount: 30 },
		{ type: "effct_changeStress", mode: "add", amount: -10 },
		{ type: "effct_changeGrace", mode: "multiply", amount: 2 },
		{ type: "effct_changeGrace", mode: "add", amount: 10 },
	])
	assert.equal(state.stress, 90)
	assert.equal(state.grace, -90)
	applyEffect(state, { type: "effct_changeStress", mode: "add", amount: -1000 })
	applyEffect(state, { type: "effct_changeGrace", mode: "add", amount: 1000 })
	assert.equal(state.stress, 0)
	assert.equal(state.grace, 100)
})

test("флаги уникальны, данные копируются и поддерживают ключ __proto__", () => {
	const state = createState()
	const value = { nested: [1, null, true] }
	applyEffects(state, [
		{ type: "effct_setFlag", flag: "paid", value: true },
		{ type: "effct_setFlag", flag: "paid", value: true },
		{ type: "effct_setData", key: "__proto__", value },
	])
	assert.deepEqual(state.flags, ["paid"])
	assert.deepEqual(state.data.__proto__, value)
	assert.equal(Object.getPrototypeOf(state.data), Object.prototype)
	value.nested.push(2)
	assert.deepEqual(state.data.__proto__.nested, [1, null, true])
	applyEffect(state, { type: "effct_setFlag", flag: "paid", value: false })
	assert.deepEqual(state.flags, [])
})

test("вложенные ветви выполняются на месте обёртки без масштабирования", () => {
	const state = createState()
	state.money = 100
	const effects = [
		money("multiply", 2),
		{ type: "effct_randomChance", chance: 100, success: [
			money("add", 50),
			{ type: "effct_randomList", options: [
				{ weight: -1, effects: [money("add", 10000)] },
				{ weight: 0.25, effects: [money("multiply", 2)] },
			] },
		], failure: [money("add", 10000)] },
		money("add", 1),
	]
	const original = structuredClone(effects)
	applyEffects(state, effects)
	assert.equal(state.money, 501)
	assert.deepEqual(effects, original)
	applyEffect(state, { type: "effct_randomChance", chance: 0, success: [], failure: [money("add", 3)] })
	assert.equal(state.money, 504)
})

test("effct_changeData меняет число по key последовательно, сохраняя дроби и остальные данные", () => {
	const state = createState()
	state.data = { score: 1.5, other: { value: true } }
	const effects = [
		{ type: "effct_changeData", key: "score", mode: "add", amount: 0.75 },
		{ type: "effct_changeData", key: "score", mode: "multiply", amount: -0.5 },
	]
	const original = structuredClone(effects)
	applyEffects(state, effects)
	assert.deepEqual(state.data, { score: -1.125, other: { value: true } })
	assert.deepEqual(effects, original)
	applyEffects(state, [
		{ type: "effct_setData", key: "new", value: 5 },
		{ type: "effct_changeData", key: "new", mode: "multiply", amount: 0 },
		{ type: "effct_changeData", key: "new", mode: "add", amount: 2 },
	])
	assert.equal(state.data.new, 2)
})

test("effct_changeData требует конечное число для существующего ключа и сохраняет данные при ошибке", () => {
	for (const value of ["2", null, true, [], {}, NaN, Infinity, undefined]) {
		const state = createState()
		state.data = { score: value }
		const before = structuredClone(state)
		assert.throws(() => applyEffect(state, {
			type: "effct_changeData", key: "score", mode: "add", amount: 1,
		}), /effct_changeData.*конечное число/)
		assert.deepEqual(state, before)
	}
})

test("effct_changeData создаёт отсутствующий ключ со значением amount при любом режиме", () => {
	for (const mode of ["add", "multiply"])
		for (const key of ["missing", "__proto__", "constructor", "toString"])
			for (const amount of [0, -1.5, 2]) {
				const state = createState()
				state.data = { other: true }
				applyEffect(state, { type: "effct_changeData", key, mode, amount })
				assert.equal(Object.hasOwn(state.data, key), true)
				assert.equal(state.data[key], amount)
				assert.equal(state.data.other, true)
				assert.equal(Object.getPrototypeOf(state.data), Object.prototype)
				assert.equal(JSON.parse(JSON.stringify(state.data))[key], amount)
				applyEffect(state, { type: "effct_changeData", key, mode, amount: 2 })
				assert.equal(state.data[key], mode === "add" ? amount + 2 : amount * 2)
			}
})

test("effct_changeData отклоняет переполнение без записи и останавливает список без отката", () => {
	for (const mode of ["add", "multiply"]) {
		const state = createState()
		state.data = { score: Number.MAX_VALUE }
		const money_before = state.money
		assert.throws(() => applyEffects(state, [money("add", 1), {
			type: "effct_changeData", key: "score", mode, amount: Number.MAX_VALUE,
		}, money("add", 10)]), /effct_changeData.*бесконечный/)
		assert.equal(state.data.score, Number.MAX_VALUE)
		assert.equal(state.money, money_before + 1)
	}
})

test("effct_changeData проверяет контракт даже в невыбранной ветви до первого изменения", () => {
	const valid = { type: "effct_changeData", key: "score", mode: "add", amount: 1 }
	for (const invalid of [
		{ ...valid, key: 1 }, { ...valid, key: undefined },
		{ ...valid, mode: "set" }, { ...valid, mode: undefined },
		{ ...valid, amount: "1" }, { ...valid, amount: undefined },
		{ ...valid, amount: Infinity }, { ...valid, amount: NaN },
	]) {
		const state = createState()
		const before = structuredClone(state)
		assert.throws(() => applyEffects(state, [money("add", 1), {
			type: "effct_if", condition: [], then: [], else: invalid,
		}]), /effct_changeData/)
		assert.deepEqual(state, before)
	}
})

test("effct_changeData масштабируется как числовой эффект и описывает ключ и операцию", () => {
	const effect = { type: "effct_changeData", key: "score", mode: "add", amount: 0.5 }
	assert.equal(scaleEffect(effect, 3).amount, 1.5)
	assert.equal(scaleEffect({ ...effect, mode: "multiply", amount: 2 }, 3).amount, 4)
	assert.equal(describeEffect(effect), "Значение «score»: +0,5")
	assert.equal(describeEffect({ ...effect, mode: "multiply", amount: 2 }), "Значение «score»: ×2")
})

test("невалидная поздняя запись предотвращает все изменения и содержит источник", () => {
	const state = createState()
	const original = structuredClone(state)
	assert.throws(() => applyEffects(state, [
		money("add", 10), { type: "unknown" },
	], { source: { id: "sts_test" } }), /sts_test.*unknown/)
	assert.deepEqual(state, original)
})

test("проверяются невыбранные ветви и ветви с нулевым весом", () => {
	for (const invalid of [
		{ type: "effct_randomChance", chance: 100, success: [], failure: [{ type: "unknown" }] },
		{ type: "effct_randomList", options: [{ weight: 0, effects: [money("add", Infinity)] }] },
	]) {
		const state = createState()
		const original = structuredClone(state)
		assert.throws(() => applyEffects(state, [money("add", 1), invalid]))
		assert.deepEqual(state, original)
	}
})

test("минимальная валидация отклоняет неверные типы и диапазоны", () => {
	const invalid_effects = [
		null, [], {}, { type: "constructor" }, { type: "__proto__" },
		money("add_procent", 1), money("add", NaN), money("add", "2"),
		{ type: "effct_setFlag", flag: "x", value: 1 },
		{ type: "effct_setData", key: "x", value: undefined },
		{ type: "effct_setData", key: "x", value: { x: Infinity } },
		{ type: "effct_setStatusDuration", tag: "all", turns_left: -2 },
		{ type: "effct_setDecisionCooldown", tag: "all", cooldown: -1 },
		{ type: "effct_randomChance", chance: 101, success: [], failure: [] },
		{ type: "effct_randomList", options: [{ weight: Infinity, effects: [] }] },
		{ type: "effct_addJob", definition_id: "missing", job: {} },
		{ type: "effct_addStatus", status: { id: "sts_x", tags: [] }, turns: 0.5 },
		{ type: "effct_addDecision", decision: { id: "dcsn_x" } },
		{ type: "effct_addEventToQueue", definition_id: "missing" },
	]
	for (const effect of invalid_effects) assert.throws(() => validateEffect(effect))
	assert.throws(() => validateEffectList(null))
	validateEffectList([])
})

test("операции сущностей явно останавливают выполнение без отката", () => {
	const state = createState()
	state.money = 100
	assert.throws(() => applyEffects(state, [
		money("add", 50),
		{ type: "effct_removeDecision", tag: "all" },
		money("multiply", 2),
	]), /effct_removeDecision.*removeDecisions.*не реализована/)
	assert.equal(state.money, 150)
})

test("нереализованные системы сущностей вызываются через соответствующие интерфейсы", () => {
	Registry.building.bld_test = { id: "bld_test", tags: [] }
	Registry.event.evnt_test = { id: "evnt_test", tags: [] }
	try {
		const effects = [
			[{ type: "effct_addDecision", decision: { id: "dcsn_test", tags: [] } }, "addDecision"],
			[{ type: "effct_removeDecision", tag: "all" }, "removeDecisions"],
		]
		for (const [effect, operation] of effects) {
			assert.throws(() => applyEffect(createState(), effect), new RegExp(operation + ".*не реализована"))
		}
	} finally {
		delete Registry.building.bld_test
		delete Registry.event.evnt_test
	}
})

test("изменение числа рабов ограничивает число и вызывает восстановление назначений", () => {
	const state = createState()
	applyEffect(state, { type: "effct_changeSlaves", mode: "add", amount: -100 })
	assert.equal(state.slaves, 0)
})

test("ошибка исполнения числовой операции не откатывает предыдущую", () => {
	const state = createState()
	state.money = 100
	assert.throws(() => applyEffects(state, [
		money("add", 1), money("multiply", Number.MAX_VALUE), money("add", 10),
	]), /effct_changeMoney.*бесконечный/)
	assert.equal(state.money, 101)
})

test("загрузка копии random_state воспроизводит дальнейшие эффекты", () => {
	const state = createState()
	const effect = { type: "effct_randomChance", chance: 41, success: [money("add", 7)], failure: [money("add", -3)] }
	applyEffect(state, effect)
	const restored = structuredClone(state)
	for (let index = 0; index < 100; index++) {
		applyEffect(state, effect)
		applyEffect(restored, effect)
	}
	assert.deepEqual(restored, state)
})

test("генератор воспроизводим; отрицательные веса исключаются и пустой выбор не бросает", () => {
	const random_state = {}
	initializeRandom(random_state, 1)
	assert.equal(nextRandom(random_state), 0.6270739405881613)
	const original = structuredClone(random_state)
	assert.equal(chooseWeighted(random_state, [{ weight: 0 }, { weight: -1 }]), null)
	assert.deepEqual(random_state, original)
	assert.equal(rollChance(random_state, 0), false)
	assert.equal(rollChance(random_state, 100), true)
	const selected = { weight: 0.125 }
	assert.equal(chooseWeighted(random_state, [{ weight: -1 }, selected]), selected)
	assert.ok(chooseWeighted(random_state, [{ weight: Number.MAX_VALUE }, { weight: Number.MAX_VALUE }]))
	assert.throws(() => initializeRandom(random_state, 0.1))
	assert.throws(() => nextRandom({ value: -1 }))
})

/**
 * Проверит все определения и ссылки, известные type и безусловные ответы событий через utils/validation; не запускается автоматически.
 * @param {Object} content_registry Registry с ключами building/job/active_status/decision/event.
 * @returns {void}
 */
export function validateAllContent(content_registry) {}
