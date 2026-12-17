import "./setup.js"
/** Каталог решений, ленивые счётчики, кулдауны, месячный шаг и эффекты. */

import test from "node:test"
import assert from "node:assert/strict"
import { createInitialState } from "../src/core/game_state.js"
import { Registry, resolveEntity, matchesEntitySelector } from "../src/core/registry.js"
import { validateEntityIdentities } from "../src/core/entity_ids.js"
import { prepareTurn, resetDecisions } from "../src/core/turn_manager.js"
import { getDecisionOptions, takeDecision, updateDecisionTimers, setDecisionCooldown, changeDecisionCooldown } from "../src/systems/decisions.js"
import { applyEffect } from "../src/systems/effects.js"
import { enqueueEvent } from "../src/systems/events.js"
import { eventDefinition } from "./fixtures.js"
import { initializeRandom } from "../src/utils/random.js"
import { validateDecisionDefinition } from "../src/validation/decisions.js"

function state() {
	const s = createInitialState()
	Object.assign(s, { jobs: [], buildings: [], money: 0, id_counter: 0 })
	initializeRandom(s.random_state, 1)
	return s
}

function definition(id, fields = {}) {
	return { id, name: "Решение", description: "Описание", tags: ["field"], base_cooldown: 0, max_uses: -1, ...fields }
}

function register(t, value, kind = "decision") {
	const previous = Registry[kind][value.id]
	Registry[kind][value.id] = value
	t.after(() => previous === undefined ? delete Registry[kind][value.id] : Registry[kind][value.id] = previous)
	return value
}

function money(amount, mode = "add") {
	return { type: "effct_changeMoney", mode, amount }
}

test("пустой каталог не создаёт записей, неизвестный ID является технической ошибкой", () => {
	const s = state(), before = structuredClone(s)
	assert.deepEqual(getDecisionOptions(s), [])
	assert.throws(() => takeDecision(s, "missing"), /Неизвестный ID/)
	assert.deepEqual(s, before)
})

test("видимость следует условиям и порядку каталога, чтение не создаёт счётчиков", (t) => {
	const s = state()
	const first = register(t, definition("dcsn_first", { is_visible_conditions: [{ type: "cond_hasFlag", flag: "open" }] }))
	register(t, definition("dcsn_second"))
	register(t, definition("dcsn_never", { max_uses: 0 }))
	assert.deepEqual(getDecisionOptions(s).map((o) => o.decision.id), ["dcsn_second"])
	s.flags.push("open")
	const before = structuredClone(s)
	const options = getDecisionOptions(s)
	assert.deepEqual(options.map((o) => o.decision.id), ["dcsn_first", "dcsn_second"])
	assert.equal(options.every((o) => o.is_available), true)
	assert.deepEqual(Object.keys(options[0]).sort(), ["decision", "is_available"])
	assert.equal(options[0].decision.cooldown, 0)
	assert.equal(options[0].decision.uses, 0)
	assert.equal(options[0].decision.used_this_turn, false)
	options[0].decision.tags.push("changed")
	assert.deepEqual(first.tags, ["field"])
	assert.deepEqual(s, before)
})

test("недоступные решения остаются видимыми; любой отказ не меняет состояние", (t) => {
	for (const [id, fields, usage] of [
		["dcsn_conditions", { take_conditions: [{ type: "cond_moneyAtLeast", amount: 10 }] }, null],
		["dcsn_cooldown", {}, { cooldown: 2, used_this_turn: false }],
		["dcsn_used", {}, { cooldown: 0, used_this_turn: true }],
	]) {
		register(t, definition(id, { take_effects: [money(10)], ...fields }))
		const s = state()
		if (usage) s.decisions.push({ id, uses: 0, ...usage })
		const before = structuredClone(s)
		assert.equal(getDecisionOptions(s).find((o) => o.decision.id === id).is_available, false)
		assert.deepEqual(takeDecision(s, id), { success: false })
		assert.deepEqual(s, before)
	}
})

test("первое применение сохраняет только счётчики; повторный вызов проверяет актуальные условия", (t) => {
	const s = state()
	register(t, definition("dcsn_take", { base_cooldown: 2, take_effects: [money(10)] }))
	assert.deepEqual(takeDecision(s, "dcsn_take"), { success: true })
	assert.equal(s.money, 10)
	assert.deepEqual(s.decisions, [{ id: "dcsn_take", cooldown: 2, uses: 1, used_this_turn: true }])
	assert.equal(s.id_counter, 0)
	validateEntityIdentities(s)
	const before = structuredClone(s)
	assert.deepEqual(takeDecision(s, "dcsn_take"), { success: false })
	assert.deepEqual(s, before)
	register(t, definition("dcsn_stale", { take_conditions: [{ type: "cond_moneyAtLeast", amount: 10 }] }))
	assert.equal(getDecisionOptions(s).find((o) => o.decision.id === "dcsn_stale").is_available, true)
	s.money = 0
	assert.deepEqual(takeDecision(s, "dcsn_stale"), { success: false })
})

test("исчерпанное и скрытое решение нельзя принять; условия могут снова показать сохранённое решение", (t) => {
	const s = state()
	register(t, definition("dcsn_once", { max_uses: 1 }))
	register(t, definition("dcsn_flag", { is_visible_conditions: [{ type: "cond_hasFlag", flag: "open" }] }))
	assert.deepEqual(takeDecision(s, "dcsn_flag"), { success: false })
	takeDecision(s, "dcsn_once")
	assert.deepEqual(getDecisionOptions(s), [])
	assert.deepEqual(takeDecision(s, "dcsn_once"), { success: false })
	s.flags.push("open")
	takeDecision(s, "dcsn_flag")
	s.flags = []
	updateDecisionTimers(s)
	assert.deepEqual(getDecisionOptions(s), [])
	s.flags.push("open")
	assert.equal(getDecisionOptions(s)[0].decision.uses, 1)
	assert.equal(getDecisionOptions(s)[0].is_available, true)
	assert.equal(s.decisions.length, 2)
})

test("нулевой кулдаун не разрешает повтор в том же ходу; -1 допускает повторения после сброса", (t) => {
	const s = state()
	register(t, definition("dcsn_repeat"))
	for (let uses = 1; uses <= 3; uses++) {
		assert.deepEqual(takeDecision(s, "dcsn_repeat"), { success: true })
		assert.equal(s.decisions[0].uses, uses)
		assert.deepEqual(takeDecision(s, "dcsn_repeat"), { success: false })
		updateDecisionTimers(s)
	}
	assert.equal(s.decisions.length, 1)
})

test("кулдауны выбирают каталог по ID и AND-тегам, включая скрытые и неиспользованные решения", (t) => {
	const s = state()
	register(t, definition("dcsn_a", { tags: ["field", "work"], is_visible_conditions: [{ type: "cond_hasFlag", flag: "hidden" }] }))
	register(t, definition("dcsn_b"))
	setDecisionCooldown(s, { tag: ["all", "field", "work"] }, 5)
	assert.deepEqual(s.decisions, [{ id: "dcsn_a", cooldown: 5, uses: 0, used_this_turn: false }])
	changeDecisionCooldown(s, { definition_id: "dcsn_a" }, "multiply", 0.5)
	assert.equal(s.decisions[0].cooldown, 2)
	changeDecisionCooldown(s, { id: "dcsn_a" }, "add", -10)
	assert.equal(s.decisions[0].cooldown, 0)
	applyEffect(s, { type: "effct_setDecisionCooldown", tag: "all", cooldown: 3 })
	assert.deepEqual(s.decisions.map((d) => d.cooldown), [3, 3])
	assert.equal(s.id_counter, 0)
	assert.equal(getDecisionOptions(s).find((o) => o.decision.id === "dcsn_b").is_available, false)
	assert.equal(resolveEntity("decision", s.decisions[0]), Registry.decision.dcsn_a)
	assert.equal(matchesEntitySelector("decision", s.decisions[0], { definition_id: "dcsn_a" }), true)
	assert.equal(matchesEntitySelector("decision", s.decisions[0], { tag: "work" }), true)
})

test("изменение кулдауна создаёт запись до первого применения и сохраняет остальные счётчики", (t) => {
	const s = state()
	register(t, definition("dcsn_a"))
	applyEffect(s, { type: "effct_changeDecisionCooldown", id: "dcsn_a", mode: "add", amount: 2.9 })
	assert.deepEqual(s.decisions[0], { id: "dcsn_a", cooldown: 2, uses: 0, used_this_turn: false })
	updateDecisionTimers(s)
	updateDecisionTimers(s)
	takeDecision(s, "dcsn_a")
	setDecisionCooldown(s, { id: "dcsn_a" }, 0)
	assert.equal(s.decisions[0].uses, 1)
	assert.equal(s.decisions[0].used_this_turn, true)
	assert.deepEqual(takeDecision(s, "dcsn_a"), { success: false })
})

test("self использует контекст определения, включая вложенные ветви до появления записи", (t) => {
	const s = state()
	register(t, definition("dcsn_self", { base_cooldown: 4, take_effects: [
		{ type: "effct_if", condition: [], then: { type: "effct_changeDecisionCooldown", id: "self", mode: "add", amount: 8 } },
	] }))
	takeDecision(s, "dcsn_self")
	assert.deepEqual(s.decisions, [{ id: "dcsn_self", cooldown: 4, uses: 1, used_this_turn: true }])
	applyEffect(s, { type: "effct_setDecisionCooldown", id: "self", cooldown: 7 }, { decision: Registry.decision.dcsn_self })
	assert.equal(s.decisions[0].cooldown, 7)
	assert.throws(() => setDecisionCooldown(s, { id: "self" }, 0), /self/)
})

test("месячный шаг использует исходные записи, не меняет снимок и сохраняет поздние кулдауны", (t) => {
	const s = state()
	for (const id of ["dcsn_a", "dcsn_b", "dcsn_new"]) register(t, definition(id))
	setDecisionCooldown(s, { id: "dcsn_a" }, 2)
	takeDecision(s, "dcsn_b")
	const frame = prepareTurn(s), before = structuredClone(frame)
	setDecisionCooldown(s, { id: "dcsn_new" }, 5)
	resetDecisions(s, frame)
	assert.deepEqual(s.decisions.map((d) => [d.cooldown, d.used_this_turn]), [[1, false], [0, false], [5, false]])
	assert.deepEqual(frame, before)
	setDecisionCooldown(s, { id: "dcsn_a" }, 5)
	assert.equal(s.decisions[0].cooldown, 5)
	assert.throws(() => resetDecisions(s), /снимок/)
	assert.throws(() => resetDecisions(s, { ...frame, decisions: undefined }), /decisions/)
})

test("ошибка схемы предотвращает эффекты и запись использования; ошибка выполнения сохраняет частичный результат", (t) => {
	const s = state()
	register(t, definition("dcsn_invalid", { take_effects: [money(1), { type: "effct_if", condition: [], then: [], else: { type: "unknown" } }] }))
	const before = structuredClone(s)
	assert.throws(() => takeDecision(s, "dcsn_invalid"), /dcsn_invalid.*unknown/)
	assert.deepEqual(s, before)
	register(t, definition("dcsn_failure", { take_effects: [money(2), money(Number.MAX_VALUE, "multiply"), money(1)] }))
	assert.throws(() => takeDecision(s, "dcsn_failure"), /dcsn_failure.*бесконечный/)
	assert.equal(s.money, 2)
	assert.deepEqual(s.decisions, [])
})

test("определение требует ограничения, проверяет списки и не скрывает ошибки за коротким замыканием", () => {
	validateDecisionDefinition(definition("valid"))
	for (const fields of [
		{ id: "self" }, { name: 1 }, { tags: [1] }, { icon: ["missing"] },
		{ base_cooldown: undefined }, { base_cooldown: -1 }, { base_cooldown: 0.5 },
		{ max_uses: undefined }, { max_uses: -2 }, { max_uses: 1.5 },
		{ take_conditions: null }, { take_effects: null }, { is_visible_conditions: {} },
		{ take_conditions: [{ type: "cond_any", conditions: [{ type: "cond_all", conditions: [] }, { type: "unknown" }] }] },
	]) assert.throws(() => validateDecisionDefinition(definition("invalid", fields)))
})

test("неверные операции таймеров не создают записей даже при пустом выборе", () => {
	const s = state(), before = structuredClone(s)
	for (const cooldown of [-1, 0.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1])
		assert.throws(() => setDecisionCooldown(s, { tag: "all" }, cooldown))
	assert.throws(() => changeDecisionCooldown(s, { tag: "all" }, "bad", 1))
	assert.throws(() => changeDecisionCooldown(s, { tag: "all" }, "add", Infinity))
	assert.throws(() => setDecisionCooldown(s, { id: "x", tag: "all" }, 0))
	assert.throws(() => changeDecisionCooldown(s, { id: "self" }, "add", 1))
	assert.deepEqual(s, before)
})

test("решение добавляет события FIFO, не переводит фазу и не считает очередь историей", (t) => {
	const s = state()
	register(t, eventDefinition("evnt_defined"), "event")
	const dynamic = eventDefinition("evnt_dynamic", { tags: ["test"] })
	const original = structuredClone(dynamic)
	register(t, definition("dcsn_event", { take_effects: [
		{ type: "effct_addEventToQueue", definition_id: "evnt_defined" },
		{ type: "effct_addEventToQueue", event: dynamic },
		{ type: "effct_addEventToQueue", definition_id: "evnt_defined" },
	] }))
	assert.deepEqual(takeDecision(s, "dcsn_event"), { success: true })
	assert.deepEqual(s.event_queue.map((e) => e.definition_id), ["evnt_defined", "evnt_dynamic", "evnt_defined"])
	assert.equal(new Set(s.event_queue.map((e) => e.id)).size, 3)
	assert.equal(s.id_counter, 3)
	assert.equal(s.phase, "player")
	assert.deepEqual(s.event_history, [])
	assert.deepEqual(dynamic, original)
	s.event_queue[1].event.tags.push("changed")
	assert.deepEqual(dynamic.tags, ["test"])
	validateEntityIdentities(s)
	const before = structuredClone(s)
	assert.throws(() => enqueueEvent(s, { definition_id: "evnt_defined", event: dynamic }))
	assert.throws(() => enqueueEvent(s, { definition_id: "missing" }))
	assert.deepEqual(s, before)
})

test("система не проверяет фазу; эффекты читают актуальное состояние и JSON сохраняет счётчики", (t) => {
	const s = state()
	s.phase = "events"
	register(t, definition("dcsn_live", { take_effects: [money(10), {
		type: "effct_if", condition: { type: "cond_moneyAtLeast", amount: 10 }, then: money(5),
	}] }))
	assert.deepEqual(takeDecision(s, "dcsn_live"), { success: true })
	assert.equal(s.money, 15)
	const restored = JSON.parse(JSON.stringify(s))
	assert.deepEqual(getDecisionOptions(restored), getDecisionOptions(s))
	assert.deepEqual(takeDecision(restored, "dcsn_live"), { success: false })
})
