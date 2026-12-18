import "./setup.js"
/** Сквозные контракты публичного API без DOM. */
import test from "node:test"
import assert from "node:assert/strict"
import * as game from "../src/core/game.js"
import { GameState, createEmptyState } from "../src/core/session/game_state.js"
import { StartingSetup } from "../src/core/content/catalogs.js"
import { Registry } from "../src/core/entities/registry.js"
import { GameRules } from "../src/core/constants.js"
import { eventDefinition } from "./fixtures.js"
import { getGameEndTurn } from "../src/utils/calendar.js"

function storage() {
	const values = new Map()
	return {
		writes: 0,
		get length() { return values.size },
		key(index) { return [...values.keys()][index] ?? null },
		getItem(key) { return values.get(key) ?? null },
		setItem(key, value) { this.writes++; values.set(key, value) },
	}
}
function prepare(t, debug = true) {
	const descriptor = Object.getOwnPropertyDescriptor(globalThis, "localStorage")
	Object.defineProperty(globalThis, "localStorage", { configurable: true, value: storage() })
	t.after(() => descriptor ? Object.defineProperty(globalThis, "localStorage", descriptor) : delete globalThis.localStorage)
	game.initializeGame(7, { debug })
	return globalThis.localStorage
}
const money = (amount) => ({ type: "effct_changeMoney", mode: "add", amount })
function effectJob(fields = {}) {
	return { type: "effct_addJob", job: { id: "job_test", name: "Задание", description: "", tags: [], mode: "temporary", ...fields } }
}
function register(t, kind, value) {
	Registry[kind][value.id] = value
	t.after(() => delete Registry[kind][value.id])
}

test("до инициализации отказ безопасен, новая игра сбрасывает нулевое состояние и сохраняет ссылку", () => {
	const reference = GameState
	assert.deepEqual(GameState, createEmptyState())
	assert.throws(() => game.nextTurn(), { code: "NOT_INITIALIZED" })
	assert.throws(() => game.getGameView(), { code: "NOT_INITIALIZED" })
	assert.equal(game.getGameError(), null)
	assert.equal(game.initializeGame(123), undefined)
	assert.equal(GameState, reference)
	assert.equal(GameState.random_state.seed, 123)
	assert.equal(GameState.id_counter, 4)
	const view = game.getGameView()
	assert.equal(view.summary.money, 1200)
	assert.equal(view.summary.slaves, 10)
	assert.equal(view.summary.max_slaves, 30) // 20 от статуса, 10 от хижины.
	assert.deepEqual(view.statuses, [])
	assert.equal(view.jobs[0].assigned_slaves, 0)
})

test("сид по времени, явный сид и режим отладки", (t) => {
	t.mock.method(Date, "now", () => 1800000000000)
	game.initializeGame()
	assert.equal(GameState.random_state.seed, 1800000000000)
	assert.throws(() => game.executeDebugEffects(money(1)), { code: "DEBUG_DISABLED" })
	game.initializeGame(-7, { debug: true })
	assert.equal(GameState.random_state.seed, -7)
	assert.equal(game.executeDebugEffects(JSON.stringify(money(2))), undefined)
	assert.equal(GameState.money, 1202)
	assert.throws(() => game.executeDebugEffects("{broken"), { code: "INVALID_EFFECT" })
	assert.equal(game.getGameError(), null)
})

test("модель не меняет игру и RNG; её вложенные поля независимы", (t) => {
	prepare(t)
	const before = structuredClone(GameState)
	const definitions = structuredClone(Registry)
	const view = game.getGameView()
	assert.deepEqual(game.getGameView(), view)
	view.jobs[0].icon.push("anything")
	view.permissions.gameplay.reasons.push({ code: "fake", message: "fake" })
	view.buildings[0].name = "fake"
	assert.deepEqual(GameState, before)
	assert.deepEqual(Registry, definitions)
	assert.notEqual(game.getGameView().buildings[0].name, "fake")
})

test("назначение отклоняется целиком; прогноз и настоящий месяц согласованы", (t) => {
	prepare(t)
	const job = GameState.jobs[0].id
	const before = structuredClone(GameState)
	assert.throws(() => game.assignSlaves(job, 11), { code: "ASSIGNMENT_LIMIT" })
	assert.deepEqual(GameState, before)
	assert.equal(game.getGameError(), null)
	assert.equal(game.assignSlaves(job, 3), undefined)
	const view = game.getGameView()
	const expected = GameState.money + view.summary.forecast.money
	assert.equal(game.nextTurn(), undefined)
	assert.equal(GameState.money, expected)
	assert.equal(GameState.turn, 1)
})

test("все причины строительства, возвраты отмены и сноса, авторский порядок", (t) => {
	prepare(t)
	assert.throws(() => game.startConstruction("bld_coffee_field"), { code: "CONSTRUCTION_UNAVAILABLE" })
	assert.equal(game.getGameError(), null)
	game.executeDebugEffects(money(20000))
	game.startConstruction("bld_coffee_field")
	const construction = GameState.jobs.at(-1)
	assert.equal(construction.paid_money, 10000)
	game.assignSlaves(construction.id, 2)
	const before = GameState.money
	game.cancelConstruction(construction.id)
	assert.equal(GameState.money, before + 5000)
	assert.equal(game.getGameView().summary.free_slaves, 10)
	game.demolishBuilding(GameState.buildings[0].id)
	assert.equal(GameState.jobs.length, 0)
	const view = game.getGameView()
	assert.deepEqual(view.buildings.map((item) => item.id), Object.keys(Registry.building).filter((id) => id !== "bld_corn_field"))
})

test("решение открывает очередь без нового месяца, ID события защищает ответ, история и цепочка сохраняются", (t) => {
	prepare(t)
	const chained = eventDefinition("evnt_second")
	const first = eventDefinition("evnt_first", { options: [{ id: "accept", name: "Да", description: "", effects: [{ type: "effct_addEventToQueue", event: chained }] }] })
	register(t, "decision", { id: "dcsn_test", name: "Решение", description: "", tags: [], max_uses: 1, base_cooldown: 0, take_effects: [{ type: "effct_addEventToQueue", event: first }] })
	game.takeDecision("dcsn_test")
	assert.equal(GameState.turn, 0)
	assert.equal(game.getGameView().phase, "events")
	assert.equal(game.getGameView().permissions.save.is_available, false)
	assert.throws(() => game.nextTurn(), { code: "WRONG_PHASE" })
	assert.throws(() => game.chooseEventOption("old", "accept"), { code: "STALE_EVENT" })
	const first_id = GameState.event_queue[0].id
	game.chooseEventOption(first_id, "accept")
	assert.equal(GameState.event_history[0].id, first_id)
	assert.equal(GameState.phase, "events")
	assert.throws(() => game.chooseEventOption(first_id, "accept"), { code: "STALE_EVENT" })
	game.chooseEventOption(GameState.event_queue[0].id, "accept")
	assert.equal(GameState.phase, "player")
	assert.equal(GameState.event_history.length, 2)
	assert.equal(game.getGameView().decisions.length, 0)
})

test("стартовые события ставятся в очередь в порядке массива", (t) => {
	prepare(t)
	const intro = eventDefinition("evnt_intro")
	const second = eventDefinition("evnt_intro_second")
	register(t, "event", intro)
	register(t, "event", second)
	const previous = StartingSetup.events
	t.after(() => { StartingSetup.events = previous })
	StartingSetup.events = [{ definition_id: intro.id }, { definition_id: second.id }]
	game.initializeGame(5)
	assert.deepEqual(GameState.event_queue.map(event => event.definition_id), [intro.id, second.id])
	assert.equal(game.getGameView().current_event.definition_id, intro.id)
	game.chooseEventOption(GameState.event_queue[0].id, "accept")
	assert.equal(GameState.phase, "events")
	assert.equal(game.getGameView().current_event.definition_id, second.id)
	game.chooseEventOption(GameState.event_queue[0].id, "accept")
	assert.equal(GameState.phase, "player")
})

test("ручные слоты и файл восстанавливают состояние, RNG и ссылку; ошибочная загрузка ничего не портит", (t) => {
	const store = prepare(t)
	game.assignSlaves(GameState.jobs[0].id, 4)
	game.saveGame("Другу")
	game.saveGame()
	const saved = structuredClone(GameState)
	const reference = GameState
	const file = game.exportSave()
	assert.match(file.filename, /\.json$/)
	assert.equal(file.mime_type, "application/json")
	game.nextTurn()
	const future = structuredClone(GameState)
	game.loadGame("Другу")
	assert.equal(GameState, reference)
	assert.deepEqual(GameState, saved)
	game.nextTurn()
	assert.deepEqual(GameState, future)
	game.importSave(file.content)
	assert.deepEqual(GameState, saved)
	assert.throws(() => game.importSave('{"version":999,"state":{}}'), { code: "SAVE_FAILED" })
	assert.deepEqual(GameState, saved)
	assert.equal(game.getGameError(), null)
	assert.equal(game.getSaveSlots().length, 2)
	store.setItem("unrelated", "keep")
	assert.equal(game.getSaveSlots().length, 2)
	assert.equal(store.getItem("unrelated"), "keep")
})

test("автосохранение ждёт всю январскую очередь, не повторяется от действий и загрузки", (t) => {
	const store = prepare(t)
	GameState.turn = 11
	game.executeDebugEffects(effectJob({ per_slave_effects: [{ type: "effct_addEventToQueue", event: eventDefinition() }] }))
	game.assignSlaves(GameState.jobs.at(-1).id, 1)
	game.nextTurn()
	assert.equal(GameState.turn, 12)
	assert.equal(store.writes, 0)
	game.chooseEventOption(GameState.event_queue[0].id, "accept")
	assert.equal(store.writes, 1)
	assert.equal(JSON.parse(store.getItem(GameRules.AUTOSAVE_KEY)).state.phase, "player")
	game.assignSlaves(GameState.jobs[0].id, 1)
	game.loadGame(GameRules.AUTOSAVE_KEY)
	assert.equal(store.writes, 1)
})

test("ошибки записи ручного и автосохранения не блокируют игру", (t) => {
	const store = prepare(t)
	store.setItem = () => { throw new Error("quota") }
	assert.throws(() => game.saveGame("slot"), { code: "SAVE_FAILED" })
	assert.equal(game.getGameError(), null)
	GameState.turn = 11
	game.nextTurn()
	assert.equal(game.getGameView().notice.code, "AUTOSAVE_FAILED")
	assert.equal(game.getGameView().permissions.next_month.is_available, true)
})

test("частичный технический сбой блокирует команды и сохранение до корректной загрузки", (t) => {
	prepare(t)
	game.saveGame("safe")
	const safe = structuredClone(GameState)
	assert.throws(() => game.executeDebugEffects([money(10), { type: "effct_addDecision", definition_id: "missing" }]), { code: "INVALID_EFFECT" })
	assert.equal(game.getGameError(), null)
	game.executeDebugEffects(effectJob({ per_slave_effects: [money(10)] }))
	game.assignSlaves(GameState.jobs.at(-1).id, 1)
	// Неподдерживаемая пока операция имеет допустимую схему; сбой происходит при исполнении.
	register(t, "decision", { id: "dcsn_fail", name: "", description: "", tags: [], base_cooldown: 0, max_uses: -1 })
	assert.throws(() => game.executeDebugEffects([money(10), { type: "effct_addDecision", definition_id: "dcsn_fail" }]), /ещё не реализована/)
	assert.equal(GameState.money, safe.money + 10)
	assert.equal(game.getGameError().action, "executeDebugEffects")
	assert.throws(() => game.nextTurn(), { code: "GAME_ERROR" })
	assert.throws(() => game.saveGame("broken"), { code: "GAME_ERROR" })
	assert.throws(() => game.importSave("bad"), { code: "SAVE_FAILED" })
	assert.notEqual(game.getGameError(), null)
	game.loadGame("safe")
	assert.deepEqual(GameState, safe)
	assert.equal(game.getGameError(), null)
})

test("сбой чтения модели оставляет доступным отдельный статус ошибки и восстановление", (t) => {
	prepare(t)
	game.saveGame("safe")
	GameState.jobs[0].definition_id = "broken"
	assert.throws(() => game.getGameView(), /Неизвестный ID/)
	assert.equal(game.getGameError().action, "getGameView")
	game.loadGame("safe")
	assert.equal(game.getGameView().error, null)
	GameState.turn = -1
	assert.throws(() => game.getGameView(), /turn/)
	game.loadGame("safe")
	assert.equal(game.getGameView().summary.turn, 0)
})

test("календарный конец разрешает обязательные ответы, просмотр, итоговое сохранение и меню", (t) => {
	const store = prepare(t)
	GameState.turn = getGameEndTurn() - 1
	game.executeDebugEffects(effectJob({ per_slave_effects: [{ type: "effct_addEventToQueue", event: eventDefinition() }] }))
	game.assignSlaves(GameState.jobs.at(-1).id, 1)
	game.nextTurn()
	assert.equal(game.getGameView().is_finished, true)
	game.chooseEventOption(GameState.event_queue[0].id, "accept")
	assert.equal(GameState.phase, "player")
	assert.equal(store.writes, 1)
	assert.throws(() => game.nextTurn(), { code: "GAME_FINISHED" })
	game.saveGame("final")
	game.loadGame("final")
	assert.equal(game.getGameView().permissions.save.is_available, true)
	assert.equal(game.getGameView().summary.forecast, null)
})
