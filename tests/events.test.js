import "./setup.js"
/** Формулы, случайный отбор, очередь, история и благодать событий. */
import test from "node:test"
import assert from "node:assert/strict"
import { eventDefinition } from "./fixtures.js"
import { createEmptyState } from "../src/core/session/game_state.js"
import { Registry } from "../src/core/entities/registry.js"
import { validateEntityIdentities } from "../src/core/entities/entity_ids.js"
import { enqueueRandomEvent, isGameFinished } from "../src/core/turn_manager.js"
import { getGameEndTurn } from "../src/utils/calendar.js"
import { initializeRandom, rollChance, chooseWeighted } from "../src/utils/random.js"
import { validateEventDefinition } from "../src/validation/events.js"
import { applyEffect, validateAndApplyEffects } from "../src/systems/effects/effects.js"
import { isMet } from "../src/systems/conditions.js"
import { calculateDifficultyFactor, calculateEventWeight, tryEnqueueRandomEvent, enqueueEvent, getCurrentEvent, chooseEventOption, getEventUsage } from "../src/systems/events.js"

function state(seed = 7) {
	const s = createEmptyState()
	Object.assign(s, { jobs: [], buildings: [], grace: 0, money: 0, id_counter: 0 })
	initializeRandom(s.random_state, seed)
	return s
}

function register(t, event) {
	const previous = Registry.event[event.id]
	Registry.event[event.id] = event
	t.after(() => previous === undefined ? delete Registry.event[event.id] : Registry.event[event.id] = previous)
	return event
}

function modifiers(s, entries) {
	s.active_statuses.push({ id: "sts_bonus", definition_id: "sts_bonus", name: "Бонус", description: "", tags: [], turns_left: -1, modifiers: entries })
}

function money(amount) {
	return { type: "effct_changeMoney", mode: "add", amount }
}

function near(actual, expected) {
	assert.ok(Math.abs(actual - expected) < 1e-10, `${actual} != ${expected}`)
}

test("сложность равна квадрату доли времени и достигает 1 в декабре 1865", () => {
	assert.equal(getGameEndTurn(), 792)
	assert.equal(calculateDifficultyFactor(0), 0)
	near(calculateDifficultyFactor(395), (395 / 791) ** 2)
	assert.equal(calculateDifficultyFactor(791), 1)
	assert.equal(calculateDifficultyFactor(792), 1)
	assert.equal(calculateDifficultyFactor(1000), 1)
	for (const turn of [-1, 0.5, NaN, Infinity, "1"]) assert.throws(() => calculateDifficultyFactor(turn))
})

test("good, negative, оба тега и нейтральные события получают согласованные поправки", () => {
	const s = state()
	const before = structuredClone(s)
	for (const grace of [-100, -50, 0, 50, 100]) {
		for (const turn of [0, 395, 791]) {
			s.grace = grace
			s.turn = turn
			const good = 1 + grace / 200
			const negative = (1 - grace / 200) * (1 + 0.2 * (turn / 791) ** 2)
			for (const [tags, factor] of [[[], 1], [["neutral"], 1], [["positive"], 1], [["good"], good], [["negative"], negative], [["negative", "good"], good * negative]])
				near(calculateEventWeight(s, eventDefinition("evt", { weight: 0.125, tags })), 0.125 * factor)
		}
	}
	assert.deepEqual(s.random_state, before.random_state)
	s.grace = 101
	assert.throws(() => calculateEventWeight(s, eventDefinition()), /grace/)
})

test("бонус открывает нулевой вес; теги AND и all применяют каждый модификатор один раз", () => {
	const s = state()
	const event = eventDefinition("evt", { weight: 0, tags: ["field", "negative"] })
	assert.equal(calculateEventWeight(s, event), 0)
	modifiers(s, [
		{ type: "modf_eventWeightBonus", tag: "field", mode: "add", amount: 5 },
		{ type: "modf_eventWeightBonus", tag: "missing", mode: "add", amount: 100 },
		{ type: "modf_eventWeight", tag: "negative", mode: "multiply", amount: 1.2 },
		{ type: "modf_eventWeight", tag: "field", mode: "multiply", amount: 0.5 },
		{ type: "modf_eventWeight", tag: ["field", "negative"], mode: "multiply", amount: 2 },
		{ type: "modf_eventWeight", tag: "all", mode: "multiply", amount: 3 },
	])
	near(calculateEventWeight(s, event), 18)
	near(calculateEventWeight(s, { ...event, weight: 10 }), 54)
	s.active_statuses[0].turns_left = 0
	assert.equal(calculateEventWeight(s, event), 0)
})

test("неположительная база или множитель исключают событие; переполнение — ошибка", () => {
	const s = state()
	modifiers(s, [{ type: "modf_eventWeightBonus", tag: "all", mode: "add", amount: -10 }])
	assert.equal(calculateEventWeight(s, eventDefinition("evt", { weight: 5 })), 0)
	s.active_statuses[0].modifiers = [{ type: "modf_eventWeight", tag: "all", mode: "add", amount: -2 }]
	assert.equal(calculateEventWeight(s, eventDefinition()), 0)
	s.active_statuses = []
	s.grace = 100
	assert.throws(() => calculateEventWeight(s, eventDefinition("evt", { weight: Number.MAX_VALUE, tags: ["good"] })), /вес/)
})

test("использования и кулдаун считаются по последнему завершению, независимо от порядка истории", () => {
	const s = state()
	s.turn = 20
	const event = eventDefinition("evt", { base_cooldown: 12 })
	assert.deepEqual(getEventUsage(s, event), { uses: 0, cooldown: 0 })
	s.event_history = [
		{ definition_id: "evt", turn: 15 },
		{ definition_id: "other", turn: 20 },
		{ definition_id: "evt", tags: [], turn: 2 },
	]
	assert.deepEqual(getEventUsage(s, event), { uses: 2, cooldown: 7 })
	s.turn = 27
	assert.deepEqual(getEventUsage(s, event), { uses: 2, cooldown: 0 })
})

test("пустой пул, отсутствие random, условия, кулдаун, лимит и нулевой вес не расходуют генератор", (t) => {
	const s = state()
	const event = register(t, eventDefinition("evt", { tags: ["random"] }))
	for (const fields of [
		{ tags: [] }, { tags: ["random"], weight: 0 },
		{ weight: 10, conditions: [{ type: "cond_hasFlag", flag: "permit" }] },
		{ conditions: [], max_uses: 0 },
		{ max_uses: -1, base_cooldown: 12 },
	]) {
		Object.assign(event, fields)
		if (fields.base_cooldown) s.event_history = [{ definition_id: "evt", turn: 0 }]
		const before = structuredClone(s)
		tryEnqueueRandomEvent(s)
		assert.deepEqual(s, before)
	}
})

test("41% и взвешенный выбор воспроизводимы; одна попытка добавляет максимум одно событие", (t) => {
	const a = register(t, eventDefinition("a", { tags: ["random"], weight: 1 }))
	const b = register(t, eventDefinition("b", { tags: ["random"], weight: 9 }))
	let successes = 0
	const counts = { a: 0, b: 0 }
	for (let seed = 0; seed < 1000; seed++) {
		const s = state(seed)
		const expected_random = structuredClone(s.random_state)
		const success = rollChance(expected_random, 41)
		const selected = success ? chooseWeighted(expected_random, [a, b]) : null
		tryEnqueueRandomEvent(s)
		assert.deepEqual(s.random_state, expected_random)
		assert.equal(s.event_queue.length, success ? 1 : 0)
		if (success) {
			assert.equal(s.event_queue[0].definition_id, selected.id)
			counts[selected.id] += 1
			successes += 1
		}
	}
	assert.ok(successes > 350 && successes < 470)
	assert.ok(counts.b > counts.a * 5)
})

test("месячный шаг использует актуальное состояние и дописывает случайное событие после обязательных", (t) => {
	const s = state()
	const event = register(t, eventDefinition("evt", { tags: ["random"], weight: 0, conditions: [{ type: "cond_moneyAtLeast", amount: 10 }] }))
	enqueueEvent(s, { definition_id: event.id })
	const first = s.event_queue[0]
	s.money = 10
	s.turn = 1
	modifiers(s, [{ type: "modf_eventWeightBonus", tag: "random", mode: "add", amount: 5 }])
	enqueueRandomEvent(s)
	assert.equal(s.event_queue.length, 2)
	assert.equal(s.event_queue[0], first)
	assert.equal(s.event_queue[1].definition_id, event.id)
	assert.notEqual(s.event_queue[1].id, first.id)
	assert.deepEqual(s.event_history, [])
})

test("принудительно завершённое событие исчерпывает случайный лимит и запускает общий кулдаун", (t) => {
	const s = state()
	const event = register(t, eventDefinition("evt", { tags: ["random"], max_uses: 1, base_cooldown: 12 }))
	enqueueEvent(s, { event })
	chooseEventOption(s, "accept")
	s.turn = 12
	const before = structuredClone(s)
	tryEnqueueRandomEvent(s)
	assert.deepEqual(s, before)
	event.max_uses = -1
	s.turn = 11
	const cooling = structuredClone(s)
	tryEnqueueRandomEvent(s)
	assert.deepEqual(s, cooling)
	s.turn = 12
	tryEnqueueRandomEvent(s)
	assert.equal(s.event_queue.length, 1)
	assert.equal(s.event_queue[0].definition_id, event.id)
})

test("календарный конец запрещает генерацию, но позволяет завершить очередь", (t) => {
	const s = state()
	register(t, eventDefinition("evt", { tags: ["random"] }))
	enqueueEvent(s, { definition_id: "evt" })
	assert.equal(isGameFinished(s), false)
	s.turn = 791
	assert.equal(isGameFinished(s), false)
	for (const turn of [792, 793]) {
		s.turn = turn
		assert.equal(isGameFinished(s), true)
		const before = structuredClone(s)
		enqueueRandomEvent(s)
		assert.deepEqual(s, before)
	}
	assert.deepEqual(chooseEventOption(s, "accept"), { success: true })
	assert.equal(s.event_queue.length, 0)
})

test("принудительное добавление обходит ограничения и сохраняет независимую dynamic-копию", () => {
	const s = state()
	const event = eventDefinition("evt", { weight: 0, max_uses: 0, base_cooldown: 20, conditions: [{ type: "cond_hasFlag", flag: "no" }] })
	enqueueEvent(s, { event })
	enqueueEvent(s, { event })
	assert.equal(s.event_queue.length, 2)
	assert.notEqual(s.event_queue[0].id, s.event_queue[1].id)
	event.tags.push("changed")
	assert.deepEqual(s.event_queue[0].event.tags, [])
	assert.deepEqual(getEventUsage(s, event), { uses: 0, cooldown: 0 })
	chooseEventOption(s, "accept")
	assert.deepEqual(getEventUsage(s, event), { uses: 1, cooldown: 20 })
	chooseEventOption(s, "accept")
	assert.deepEqual(getEventUsage(s, event), { uses: 2, cooldown: 20 })
	validateEntityIdentities(s)
})

test("модель показывает только видимые ответы, доступность обновляется, чтение не изменяет данные", () => {
	const s = state()
	assert.equal(getCurrentEvent(s), null)
	const answer = eventDefinition().options[0]
	enqueueEvent(s, { event: eventDefinition("evt", { options: [
		{ ...answer, id: "hidden", no_tooltip: true, is_visible_conditions: [{ type: "cond_hasFlag", flag: "show" }] },
		{ ...answer, id: "paid", no_tooltip: false, conditions: [{ type: "cond_moneyAtLeast", amount: 10 }] },
		answer,
	] }) })
	const before = structuredClone(s)
	const view = getCurrentEvent(s)
	assert.deepEqual(view.options.map((o) => [o.id, o.is_available]), [["paid", false], ["accept", true]])
	assert.equal(view.options[0].description, "Ответ")
	assert.deepEqual(view.options.map(o => o.no_tooltip), [false, true])
	assert.deepEqual(s, before)
	view.tags.push("modified")
	view.options[0].icon.push("modified")
	assert.deepEqual(s, before)
	s.money = 10
	s.flags.push("show")
	assert.equal(getCurrentEvent(s).options.length, 3)
	assert.equal(getCurrentEvent(s).options[0].no_tooltip, true)
	assert.equal(getCurrentEvent(s).options[1].is_available, true)
})

test("скрытый, недоступный и неизвестный ответ не расходуют случайность и не меняют очередь", () => {
	const s = state()
	assert.deepEqual(chooseEventOption(s, "accept"), { success: false })
	const answer = eventDefinition().options[0]
	enqueueEvent(s, { event: eventDefinition("evt", { grace_change: 10, options: [answer,
		{ ...answer, id: "hidden", is_visible_conditions: [{ type: "cond_hasFlag", flag: "show" }] },
		{ ...answer, id: "paid", conditions: [{ type: "cond_moneyAtLeast", amount: 10 }] },
	] }) })
	const before = structuredClone(s)
	for (const id of ["hidden", "paid", "missing"]) {
		assert.deepEqual(chooseEventOption(s, id), { success: false })
		assert.deepEqual(s, before)
	}
})

test("эффекты ответа читают живое состояние, цепочки идут в конец, история появляется после завершения", (t) => {
	const s = state()
	register(t, eventDefinition("next", { conditions: [{ type: "cond_eventOccurred", definition_id: "first" }] }))
	const first = register(t, eventDefinition("first", { grace_change: 5, options: [{
		id: "accept", name: "", description: "", effects: [money(10),
			{ type: "effct_if", condition: { type: "cond_moneyAtLeast", amount: 10 }, then: money(5) },
			{ type: "effct_if", condition: { type: "cond_eventOccurred", definition_id: "first" }, then: money(1000) },
			{ type: "effct_addEventToQueue", definition_id: "next" },
		],
	}] }))
	enqueueEvent(s, { definition_id: first.id })
	enqueueEvent(s, { definition_id: first.id })
	const id = s.event_queue[0].id
	assert.deepEqual(chooseEventOption(s, "accept"), { success: true })
	assert.equal(s.money, 15)
	assert.equal(s.grace, 5)
	assert.deepEqual(s.event_queue.map((e) => e.definition_id), ["first", "next"])
	assert.deepEqual(s.event_history, [{ id, definition_id: "first", turn: 0, option_id: "accept" }])
	assert.equal(isMet(s, { type: "cond_eventOccurred", definition_id: "first" }), true)
	assert.equal(s.phase, "player")
	validateEntityIdentities(s)
})

test("grace_change применяется один раз после ответа, ограничивается и дополняет его эффекты", () => {
	const s = state()
	s.grace = 98
	enqueueEvent(s, { event: eventDefinition("evt", { grace_change: -5, options: [{
		id: "accept", name: "", description: "", effects: [{ type: "effct_changeGrace", mode: "add", amount: 10 }],
	}] }) })
	chooseEventOption(s, "accept")
	assert.equal(s.grace, 95)
	assert.deepEqual(chooseEventOption(s, "accept"), { success: false })
	assert.equal(s.grace, 95)
	enqueueEvent(s, { event: eventDefinition("evt", { grace_change: -1000 }) })
	chooseEventOption(s, "accept")
	assert.equal(s.grace, -100)
})

test("снижение благодати учитывает modf_graceDecline для событий и эффектов, рост не меняется", () => {
	const s = state()
	modifiers(s, [{ type: "modf_graceDecline", mode: "multiply", amount: 0.5 }])
	enqueueEvent(s, { event: eventDefinition("evt", { grace_change: -10 }) })
	chooseEventOption(s, "accept")
	assert.equal(s.grace, -5)
	applyEffect(s, { type: "effct_changeGrace", mode: "add", amount: -10 })
	assert.equal(s.grace, -10)
	applyEffect(s, { type: "effct_changeGrace", mode: "multiply", amount: 2 })
	assert.equal(s.grace, -15)
	applyEffect(s, { type: "effct_changeGrace", mode: "add", amount: 10 })
	assert.equal(s.grace, -5)
	const frame = structuredClone(s)
	s.active_statuses = []
	applyEffect(s, { type: "effct_changeGrace", mode: "add", amount: -10 }, { read_state: frame })
	assert.equal(s.grace, -10)
})

test("бонус снижения читается после эффектов ответа; отрицательный множитель не превращает потерю в рост", () => {
	const s = state()
	enqueueEvent(s, { event: eventDefinition("evt", { grace_change: -10, options: [{
		id: "accept", name: "", description: "", effects: [{ type: "effct_addStatus", status: {
			id: "sts_protect", name: "", description: "", tags: [],
			modifiers: [{ type: "modf_graceDecline", mode: "multiply", amount: 0.5 }],
		} }],
	}] }) })
	chooseEventOption(s, "accept")
	assert.equal(s.grace, -5)
	s.active_statuses[0].modifiers[0].amount = -1
	applyEffect(s, { type: "effct_changeGrace", mode: "add", amount: -10 })
	assert.equal(s.grace, -5)
})

test("ошибка исполнения сохраняет ранние эффекты, но не завершает событие и не применяет grace_change", () => {
	const s = state()
	enqueueEvent(s, { event: eventDefinition("evt", { grace_change: 10, options: [{
		id: "accept", name: "", description: "", effects: [money(5), { type: "effct_removeDecision", tag: "all" }, money(100)],
	}] }) })
	assert.throws(() => chooseEventOption(s, "accept"), /Источник evt.*removeDecisions/)
	assert.equal(s.money, 5)
	assert.equal(s.grace, 0)
	assert.equal(s.event_queue.length, 1)
	assert.deepEqual(s.event_history, [])
})

test("схема проверяет ограничения, уникальные ответы и обязательный безусловный вариант", () => {
	validateEventDefinition(eventDefinition())
	for (const fields of [
		{ weight: null }, { weight: Infinity }, { base_cooldown: -1 }, { base_cooldown: 0.5 },
		{ max_uses: -2 }, { max_uses: 0.5 }, { grace_change: 0.1 }, { grace_change: null },
		{ grace_change: Number.MAX_SAFE_INTEGER + 1 }, { conditions: null }, { tags: "random" },
		{ options: [] }, { options: [eventDefinition().options[0], eventDefinition().options[0]] },
		...[null, 0, "true"].map(no_tooltip => ({ options: [{ ...eventDefinition().options[0], no_tooltip }] })),
		{ options: [{ id: "a", name: "", effects: [] }] },
		{ options: [{ id: "a", name: "", description: "", effects: [], conditions: [{ type: "cond_all", conditions: [] }] }] },
		{ options: [{ id: "a", name: "", description: "", effects: [], is_visible_conditions: null }] },
	]) assert.throws(() => validateEventDefinition(eventDefinition("bad", fields)))
})

test("ошибки во вложенных событиях и невыбранных ответах отклоняются до первого изменения", () => {
	for (const bad of [eventDefinition("bad", { options: [] }), eventDefinition("bad", { options: [
		eventDefinition().options[0], { id: "hidden", name: "", description: "", effects: [{ type: "unknown" }] },
	] })]) {
		const s = state()
		const before = structuredClone(s)
		assert.throws(() => validateAndApplyEffects(s, [money(10), {
			type: "effct_randomChance", chance: 0,
			success: [{ type: "effct_addEventToQueue", event: bad }], failure: [],
		}]))
		assert.deepEqual(s, before)
	}
})

test("циклические ссылки событий допустимы, поздняя ошибка не скрывается рекурсией", (t) => {
	const a = register(t, eventDefinition("a"))
	const b = register(t, eventDefinition("b"))
	a.options[0].effects.push({ type: "effct_addEventToQueue", definition_id: "b" })
	b.options[0].effects.push({ type: "effct_addEventToQueue", definition_id: "a" })
	validateEventDefinition(a)
	b.options[0].effects.push({ type: "unknown" })
	assert.throws(() => validateEventDefinition(a), /Неизвестный тип/)
	b.options[0].effects.pop()
	validateEventDefinition(a)
})

test("ошибочный каталог и несовпадение ID в очереди отклоняются без бросков и мутаций", (t) => {
	const s = state()
	const event = register(t, eventDefinition("evt", { tags: ["random"], weight: 0 }))
	event.grace_change = 1.5
	const before = structuredClone(s)
	assert.throws(() => tryEnqueueRandomEvent(s), /grace_change/)
	assert.deepEqual(s, before)
	delete event.grace_change
	event.id = "other"
	assert.throws(() => enqueueEvent(s, { definition_id: "evt" }), /ключом каталога/)
	assert.deepEqual(s, before)
	s.event_queue.push({ id: "runtime", definition_id: "evt", event: eventDefinition("other") })
	assert.throws(() => getCurrentEvent(s), /definition_id/)
})

test("JSON сохраняет очередь, random_state и историю dynamic без определения", () => {
	const s = state()
	enqueueEvent(s, { event: eventDefinition("evt", { tags: ["good"], grace_change: 5 }) })
	const restored = JSON.parse(JSON.stringify(s))
	assert.deepEqual(getCurrentEvent(restored), getCurrentEvent(s))
	chooseEventOption(s, "accept")
	chooseEventOption(restored, "accept")
	assert.deepEqual(restored, s)
	assert.deepEqual(Object.keys(s.event_history[0]).sort(), ["id", "definition_id", "turn", "option_id", "tags"].sort())
	assert.equal(isMet(s, { type: "cond_eventOccurred", tag: "good" }), true)
	validateEntityIdentities(restored)
})
