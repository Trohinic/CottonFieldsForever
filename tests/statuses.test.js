import "./setup.js"
/** Проверки независимых статусов, месячных шагов, эффектов и JSON. Запуск: node --test tests/statuses.test.js. */

import { jobId, withoutId } from "./fixtures.js"

import test from "node:test"
import assert from "node:assert/strict"
import { ScenarioState as GameState } from "./fixtures.js"
import { Registry } from "../src/core/entities/registry.js"
import { prepareTurn, tickStatuses, processStatusTurnEffects, expireStatuses as expireTurnStatuses, processBuildingUpkeep } from "../src/core/turn_manager.js"
import { addStatus, removeMatchingStatuses, setStatusDuration, changeStatusDuration, changeStatusVisibility, applyTurnEffects, expireStatuses } from "../src/systems/statuses.js"
import { applyEffect, validateAndApplyEffects } from "../src/systems/effects/effects.js"
import { calculateModifiedValue } from "../src/systems/modifiers/modifiers.js"
import { addJob, assignSlaves } from "../src/systems/jobs.js"
import { isMet } from "../src/systems/conditions.js"
import { scaleEffect } from "../src/systems/effects/scaling.js"
import { initializeRandom } from "../src/utils/random.js"
import { validateEffect } from "../src/validation/effects.js"
import { validateStatusDefinition, validateStatusInstance } from "../src/validation/statuses.js"

/** Создаёт независимое состояние без зданий и работ. @returns {Object} Состояние. */
function state() {
	const result = structuredClone(GameState)
	Object.assign(result, { jobs: [], buildings: [], active_statuses: [], money: 0, stress: 0 })
	initializeRandom(result.random_state, 1)
	return result
}

/** Создаёт полное определение статуса. @param {Object} [extra] Переопределения. @returns {Object} Определение. */
function definition(extra = {}) {
	return { id: "sts_test", name: "Проверка", description: "", tags: ["weather", "field"], ...extra }
}

/** Создаёт денежный эффект. @param {number} amount Значение. @param {string} [mode="add"] Режим. @returns {Object} Эффект. */
function money(amount, mode = "add") {
	return { type: "effct_changeMoney", mode, amount }
}

/** Временно регистрирует определение. @param {Object} t Тест. @param {string} kind Вид. @param {Object} value Определение. @returns {void} */
function register(t, kind, value) {
	const previous = Registry[kind][value.id]
	Registry[kind][value.id] = value
	t.after(() => {
		if (previous === undefined) delete Registry[kind][value.id]
		else Registry[kind][value.id] = previous
	})
}

test("добавление создаёт независимые экземпляры одного определения с уникальными ID, defaults и каталог не мутируют", (t) => {
	const s = state()
	const source = definition({ modifiers: [{ type: "modf_jobEfficiency", tag: "all", mode: "add", amount: 1 }] })
	register(t, "active_status", source)
	const before = structuredClone(source)
	addStatus(s, { definition_id: source.id }, 3)
	addStatus(s, { definition_id: source.id }, 2)
	addStatus(s, source)
	assert.deepEqual(s.active_statuses.map((status) => status.turns_left), [-1, 2, 3])
	assert.deepEqual(withoutId(s.active_statuses[1]), { definition_id: source.id, turns_left: 2 })
	assert.equal(new Set(s.active_statuses.map((status) => status.id)).size, 3)
	assert.equal(s.active_statuses[0].is_visible, true)
	assert.deepEqual(s.active_statuses[0].on_turn_effects, [])
	assert.equal(calculateModifiedValue(s, "modf_jobEfficiency"), 4)
	s.active_statuses[0].modifiers[0].amount = 7
	assert.deepEqual(source, before)
	assert.notEqual(s.active_statuses[1], s.active_statuses[2])
})

test("dynamic-определение с ID каталога остаётся самостоятельным", (t) => {
	const s = state()
	register(t, "active_status", definition({ on_turn_effects: [money(2)] }))
	addStatus(s, { definition_id: "sts_test" })
	addStatus(s, definition({ on_turn_effects: [money(5)] }))
	applyTurnEffects(s)
	assert.equal(s.money, 7)
})

test("последний месяц действует по снимку, истечение происходит после содержания", (t) => {
	const s = state()
	register(t, "building", { id: "bld_test", name: "Проверка", description: "", tags: [],
		cost_money: 0, cost_production: 1, base_max_amount: -1, modifiers: [], upkeep_effects: [money(-3)] })
	s.buildings.push({ id: "bld_test", definition_id: "bld_test", amount: 1 })
	addStatus(s, definition({ turns_left: 1, on_turn_effects: [money(10)], on_expire_effects: [money(2, "multiply")] }))
	const frame = prepareTurn(s)
	const original = structuredClone(frame)
	tickStatuses(s, frame)
	assert.equal(s.active_statuses[0].turns_left, 0)
	assert.equal(s.money, 0)
	processStatusTurnEffects(s, frame)
	assert.equal(s.money, 10)
	processBuildingUpkeep(s, frame)
	assert.equal(s.money, 7)
	expireTurnStatuses(s, frame)
	assert.equal(s.money, 14)
	assert.deepEqual(s.active_statuses, [])
	assert.deepEqual(frame, original)
})

test("месячные списки и истечение выполняются от последних добавленных к первым", () => {
	const s = state()
	addStatus(s, definition({ turns_left: 1, on_turn_effects: [money(3)], on_expire_effects: [money(5)] }))
	addStatus(s, definition({ turns_left: 1, on_turn_effects: [money(2, "multiply")], on_expire_effects: [money(2, "multiply")] }))
	s.money = 10
	const frame = prepareTurn(s)
	tickStatuses(s, frame)
	processStatusTurnEffects(s, frame)
	assert.equal(s.money, 23)
	expireTurnStatuses(s, frame)
	assert.equal(s.money, 51)
})

test("сопоставление одинаковых ID выдерживает удаление и вставку, новые экземпляры не действуют", () => {
	const s = state()
	addStatus(s, definition({ turns_left: 3, on_turn_effects: [money(2)] }))
	addStatus(s, definition({ turns_left: 4, on_turn_effects: [money(7)] }))
	const survivor = s.active_statuses[1]
	const frame = prepareTurn(s)
	s.active_statuses.shift()
	addStatus(s, definition({ turns_left: 8, on_turn_effects: [money(100)] }))
	tickStatuses(s, frame)
	processStatusTurnEffects(s, frame)
	assert.equal(s.money, 2)
	assert.equal(survivor.turns_left, 2)
	assert.equal(s.active_statuses[0].turns_left, 8)
	assert.deepEqual(frame.active_statuses.map((status) => status.turns_left), [4, 3])
})

test("изменённый после снимка срок исходного экземпляра всё равно уменьшается, новый экземпляр не затрагивается", () => {
	const s = state()
	addStatus(s, definition({ turns_left: 2 }))
	const original = s.active_statuses[0]
	const frame = prepareTurn(s)
	setStatusDuration(s, { definition_id: "sts_test" }, 7)
	addStatus(s, definition({ turns_left: 7 }))
	tickStatuses(s, frame)
	assert.equal(original.turns_left, 6)
	assert.equal(s.active_statuses[0].turns_left, 7)
	assert.equal(frame.active_statuses[0].turns_left, 2)
})

test("новый экземпляр того же ID после немедленного истечения не продолжает месячный список старого", (t) => {
	const s = state()
	const source = definition({ turns_left: 2, on_turn_effects: [
		{ type: "effct_changeStatusDuration", definition_id: "sts_test", mode: "multiply", amount: 0 },
		money(100),
	], on_expire_effects: [{ type: "effct_addStatus", definition_id: "sts_test", turns: 3 }] })
	register(t, "active_status", source)
	addStatus(s, { definition_id: "sts_test" })
	const original = s.active_statuses[0]
	const frame = prepareTurn(s)
	tickStatuses(s, frame)
	processStatusTurnEffects(s, frame)
	assert.equal(s.money, 0)
	assert.deepEqual(s.active_statuses.map(withoutId), [{ definition_id: "sts_test", definition_id: "sts_test", turns_left: 3 }])
	assert.notEqual(s.active_statuses[0], original)
})

test("удаление источника останавливает вложенную ветвь и внешний список даже после добавления того же ID", () => {
	const s = state()
	const fresh = definition({ on_turn_effects: [money(1000)] })
	addStatus(s, definition({ on_turn_effects: [
		{ type: "effct_randomChance", chance: 100, success: [
			money(2),
			{ type: "effct_addStatus", status: fresh },
			{ type: "effct_removeStatus", definition_id: "sts_test" },
			money(100),
		], failure: [] },
		money(100),
	] }))
	const frame = prepareTurn(s)
	processStatusTurnEffects(s, frame)
	assert.equal(s.money, 2)
	assert.equal(s.active_statuses.length, 0)
	assert.notDeepEqual(s.random_state, frame.random_state)
})

test("удалённый другим источником статус пропускается, новые списки не запускаются", () => {
	const s = state()
	addStatus(s, definition({ id: "victim", on_turn_effects: [money(100)] }))
	addStatus(s, definition({ id: "remover", on_turn_effects: [
		{ type: "effct_removeStatus", definition_id: "victim" },
		{ type: "effct_addStatus", status: definition({ id: "victim", on_turn_effects: [money(1000)] }) },
		money(1),
	] }))
	const frame = prepareTurn(s)
	processStatusTurnEffects(s, frame)
	assert.equal(s.money, 1)
	assert.deepEqual(s.active_statuses.map((status) => status.definition_id), ["victim", "remover"])
})

test("продление обнулённого таймером статуса до шага истечения сохраняет экземпляр", () => {
	const s = state()
	addStatus(s, definition({ turns_left: 1, on_turn_effects: [
		{ type: "effct_changeStatusDuration", definition_id: "sts_test", mode: "add", amount: 3 },
	], on_expire_effects: [money(100)] }))
	const frame = prepareTurn(s)
	tickStatuses(s, frame)
	processStatusTurnEffects(s, frame)
	expireTurnStatuses(s, frame)
	assert.equal(s.active_statuses[0].turns_left, 3)
	assert.equal(s.money, 0)
})

test("ID и AND-теги выбирают все экземпляры, установка переводит бессрочные в конечные и обратно", () => {
	const s = state()
	addStatus(s, definition({ turns_left: 3 }))
	addStatus(s, definition({ turns_left: 5 }))
	addStatus(s, definition({ id: "other", tags: ["weather"] }))
	changeStatusDuration(s, { definition_id: "sts_test" }, "multiply", 0.5)
	assert.deepEqual(s.active_statuses.map((status) => status.turns_left), [-1, 2, 1])
	applyEffect(s, { type: "effct_setStatusDuration", tag: ["all", "weather", "field"], turns_left: -1 })
	assert.deepEqual(s.active_statuses.map((status) => status.turns_left), [-1, -1, -1])
	setStatusDuration(s, { definition_id: "sts_test" }, 7)
	assert.deepEqual(s.active_statuses.map((status) => status.turns_left), [-1, 7, 7])
	changeStatusDuration(s, { tag: "all" }, "add", 1)
	assert.deepEqual(s.active_statuses.map((status) => status.turns_left), [-1, 8, 8])
	removeMatchingStatuses(s, { tag: ["weather", "field"] })
	assert.deepEqual(s.active_statuses.map((status) => status.definition_id), ["other"])
})

test("массовая установка обрабатывает весь выбранный набор, даже удалённые побочным списком записи", () => {
	const s = state()
	addStatus(s, definition({ id: "older", on_expire_effects: [money(5)] }))
	addStatus(s, definition({ id: "newer", on_expire_effects: [
		{ type: "effct_removeStatus", definition_id: "older" }, money(2),
	] }))
	validateAndApplyEffects(s, [{ type: "effct_setStatusDuration", tag: "all", turns_left: 0 }, money(3, "multiply")])
	assert.equal(s.money, 21)
	assert.deepEqual(s.active_statuses, [])
})

test("естественное истечение обрабатывает все исходные нули, новые экземпляры того же ID сохраняются", (t) => {
	const s = state()
	const source = definition({ turns_left: 1, on_expire_effects: [
		money(1), { type: "effct_addStatus", definition_id: "sts_test", turns: 4 },
	] })
	register(t, "active_status", source)
	addStatus(s, { definition_id: source.id })
	addStatus(s, { definition_id: source.id })
	const frame = prepareTurn(s)
	tickStatuses(s, frame)
	expireTurnStatuses(s, frame)
	assert.equal(s.money, 2)
	assert.deepEqual(s.active_statuses.map(withoutId), [{ definition_id: source.id, turns_left: 4 }, { definition_id: source.id, turns_left: 4 }])
})

test("повторный вход в истечение защищён, ноль от эффекта истекает немедленно в любой фазе", () => {
	for (const phase of ["player", "compute", "events"]) {
		const s = state()
		s.phase = phase
		addStatus(s, definition({ turns_left: 1, on_expire_effects: [
			money(3),
			{ type: "effct_setStatusDuration", tag: "all", turns_left: 0 },
		] }))
		validateAndApplyEffects(s, [{ type: "effct_changeStatusDuration", definition_id: "sts_test", mode: "add", amount: -1 }, money(2, "multiply")])
		assert.equal(s.money, 6)
		assert.deepEqual(s.active_statuses, [])
	}
})

test("видимость меняется у всех совпадений без изменения каталога, бонусов и условий наличия", (t) => {
	const s = state()
	const source = definition({ is_visible: false, modifiers: [{ type: "modf_jobEfficiency", tag: "all", mode: "add", amount: 2 }] })
	register(t, "active_status", source)
	addStatus(s, { definition_id: source.id })
	addStatus(s, source)
	applyEffect(s, { type: "effct_changeStatusVisibility", definition_id: source.id, visibility: true })
	assert.ok(s.active_statuses.every((status) => status.is_visible))
	assert.equal(source.is_visible, false)
	changeStatusVisibility(s, { tag: ["weather", "field"] }, false)
	assert.ok(s.active_statuses.every((status) => !status.is_visible))
	assert.equal(calculateModifiedValue(s, "modf_jobEfficiency"), 5)
	assert.equal(isMet(s, { type: "cond_hasStatus", tag: "weather" }), true)
})

test("копии JSON сохраняют общий definition_id, независимые сроки и видимость и позволяют начать новый месяц", (t) => {
	const s = state()
	register(t, "active_status", definition())
	addStatus(s, { definition_id: "sts_test" }, 3)
	addStatus(s, definition({ turns_left: 1, is_visible: false, on_turn_effects: [money(2)] }))
	assert.equal(calculateModifiedValue(s, "modf_jobEfficiency"), 1)
	changeStatusVisibility(s, { definition_id: "sts_test" }, true)
	const restored = JSON.parse(JSON.stringify(s))
	for (const status of restored.active_statuses) validateStatusInstance(status)
	assert.deepEqual(restored, s)
	const frame = prepareTurn(restored)
	tickStatuses(restored, frame)
	processStatusTurnEffects(restored, frame)
	expireTurnStatuses(restored, frame)
	assert.equal(restored.money, 2)
	assert.deepEqual(restored.active_statuses.map(withoutId), [{ definition_id: "sts_test", definition_id: "sts_test", turns_left: 2, is_visible: true }])
	assert.equal(s.active_statuses[0].turns_left, 1)
})

test("изменение источника вместимости сразу восстанавливает назначения", () => {
	const s = state()
	addJob(s, { id: "job", mode: "temporary", name: "Работа", description: "", tags: ["field"], base_capacity: 5 })
	assignSlaves(s, jobId(s, "job"), 5)
	addStatus(s, definition({ modifiers: [{ type: "modf_jobCapacity", tag: "field", mode: "add", amount: -4 }] }))
	assert.equal(s.jobs[0].assigned_slaves, 1)
	removeMatchingStatuses(s, { definition_id: "sts_test" })
	assignSlaves(s, jobId(s, "job"), 5)
	addStatus(s, definition({ modifiers: [{ type: "modf_jobCapacity", tag: "field", mode: "add", amount: 4 }] }))
	assignSlaves(s, jobId(s, "job"), 9)
	applyEffect(s, { type: "effct_setStatusDuration", definition_id: "sts_test", turns_left: 0 })
	assert.equal(s.jobs[0].assigned_slaves, 5)
})

test("месячные и побочные эффекты используют модификаторы снимка и основной генератор", () => {
	const s = state()
	addStatus(s, definition({ turns_left: 1, modifiers: [
		{ type: "modf_stressGain", mode: "multiply", amount: 2 },
	], on_turn_effects: [{ type: "effct_changeStress", mode: "add", amount: 10 }],
	on_expire_effects: [{ type: "effct_changeStress", mode: "add", amount: 10 }] }))
	const frame = prepareTurn(s)
	tickStatuses(s, frame)
	processStatusTurnEffects(s, frame)
	expireTurnStatuses(s, frame)
	assert.equal(s.stress, 40)
	assert.equal(frame.stress, 0)
})

test("неверные определения и нулевой начальный срок отклоняются до первого эффекта", () => {
	const s = state()
	const before = structuredClone(s)
	for (const extra of [
		{ turns_left: 0 }, { turns_left: null }, { turns_left: -2 }, { turns_left: 1.2 },
		{ is_visible: 1 }, { icon: ["missing"] }, { modifiers: null },
		{ on_turn_effects: [{ type: "unknown" }] },
		{ on_expire_effects: [{ type: "effct_addStatus", status: definition({ turns_left: 0 }) }] },
	]) {
		assert.throws(() => addStatus(s, definition(extra)))
		assert.deepEqual(s, before)
	}
	for (const turns of [0, -2, 0.5, null, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1]) {
		assert.throws(() => validateAndApplyEffects(s, [money(5), { type: "effct_addStatus", status: definition(), turns }]))
		assert.deepEqual(s, before)
	}
	const invalid = { type: "effct_randomChance", chance: 100, success: [], failure: [
		{ type: "effct_addStatus", status: definition({ turns_left: 0 }) },
	] }
	assert.throws(() => validateAndApplyEffects(s, [money(5), invalid]))
	assert.deepEqual(s, before)
})

test("селекторы и boolean проверяются даже при пустом наборе, видимость не масштабируется", () => {
	const s = state()
	for (const selector of [{}, { id: "x", tag: "all" }, { id: "" }, { tag: [] }]) {
		for (const type of ["effct_removeStatus", "effct_setStatusDuration", "effct_changeStatusVisibility"])
			assert.throws(() => validateEffect({ type, ...selector, turns_left: 2, visibility: true }))
		assert.throws(() => removeMatchingStatuses(s, selector))
	}
	assert.throws(() => changeStatusVisibility(s, { id: "missing" }, 1))
	assert.throws(() => setStatusDuration(s, { id: "missing" }, -2))
	assert.throws(() => validateStatusInstance({ id: "missing", definition_id: "missing", turns_left: 1 }))
	const effect = { type: "effct_changeStatusVisibility", tag: "all", visibility: false }
	assert.deepEqual(scaleEffect(effect, 3), effect)
})

test("ошибка истечения не откатывает исполненное, защита снимается после исключения", () => {
	const s = state()
	addStatus(s, definition({ turns_left: 1, on_expire_effects: [money(3), { type: "effct_removeDecision", tag: "all" }] }))
	assert.throws(() => setStatusDuration(s, { definition_id: "sts_test" }, 0), /sts_test.*removeDecisions/)
	assert.equal(s.money, 3)
	assert.equal(s.active_statuses[0].turns_left, 0)
	s.active_statuses[0].on_expire_effects = [money(2)]
	expireStatuses(s)
	assert.equal(s.money, 5)
	assert.deepEqual(s.active_statuses, [])
})

test("проверка ссылок на собственный статус завершается, ошибочная поздняя ветвь не скрывается рекурсией", (t) => {
	const source = definition({ on_expire_effects: [{ type: "effct_addStatus", definition_id: "sts_test" }] })
	register(t, "active_status", source)
	validateStatusDefinition(source)
	source.on_expire_effects.push({ type: "effct_addStatus", definition_id: "missing" })
	assert.throws(() => validateStatusDefinition(source), /missing/)
})
