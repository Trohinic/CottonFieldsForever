import "./setup.js"
import test from "node:test"
import assert from "node:assert/strict"
import * as game from "../src/core/game.js"
import { GameState } from "../src/core/session/game_state.js"
import { Registry } from "../src/core/entities/registry.js"
import { eventDefinition } from "./fixtures.js"

test("сила рабов: бонус all минус штраф стресса", () => {
    game.initializeGame(42, { debug: true })
    game.changeDebugStress(-200)
    const powerPercent = () => Math.round((game.getGameView().summary.power - 1) * 100)
    assert.equal(powerPercent(), -100)
    game.changeDebugStress(40)
    assert.equal(powerPercent(), 0)
    game.executeDebugEffects({ type: "effct_addStatus", status: {
        id: "sts_power_test", name: "Сила", description: "", tags: [],
        modifiers: [
            { type: "modf_jobEfficiency", tag: "all", mode: "add_procent", amount: 100 },
            { type: "modf_jobEfficiency", tag: "construction", mode: "add_procent", amount: 200 },
        ],
    } })
    game.changeDebugStress(-25)
    assert.equal(powerPercent(), 50)
})

test("диагностический снимок доступен без debug, независим и сохраняет частичный результат ошибки", () => {
    game.initializeGame(42)
    assert.throws(() => game.getDebugState(), { code: "DEBUG_DISABLED" })
    const report = game.getDiagnosticReport()
    report.state.money = 0
    assert.equal(game.getGameView().summary.money, 1200)
    game.initializeGame(42, { debug: true })
    assert.throws(() => game.executeDebugEffects([
        { type: "effct_changeMoney", mode: "add", amount: 100 },
        { type: "effct_changeMoney", mode: "multiply", amount: 1e308 },
    ]))
    const failed = game.getDiagnosticReport()
    assert.equal(failed.state.money, 1300)
    assert.equal(failed.session.error.action, "executeDebugEffects")
    assert.ok(failed.session.error.stack.includes("Error"))
    game.initializeGame(42)
    assert.equal(failed.state.money, 1300)
})

test("debug меняет стресс точно, в том числе при событии; обычные команды остаются закрыты", () => {
    game.initializeGame(42, { debug: true })
    game.executeDebugEffects([
        { type: "effct_addStatus", status: { id: "sts_factor", name: "Фактор", description: "", tags: [], modifiers: [{ type: "modf_stressGain", mode: "multiply", amount: 0.5 }] } },
        { type: "effct_addEventToQueue", event: eventDefinition() },
    ])
    const event_id = GameState.event_queue[0].id
    const random = structuredClone(GameState.random_state)
    assert.equal(game.getGameView().permissions.debug_effects.is_available, true)
    game.changeDebugStress(20)
    assert.equal(GameState.stress, 40)
    game.executeDebugEffects({ type: "effct_changeStress", mode: "add", amount: 20 })
    assert.equal(GameState.stress, 50)
    game.changeDebugStress(-20)
    assert.equal(GameState.stress, 30)
    game.changeDebugStress(100)
    assert.equal(GameState.stress, 100)
    game.changeDebugStress(-200)
    assert.equal(GameState.stress, 0)
    game.executeDebugEffects({ type: "effct_changeMoney", mode: "add", amount: 100000 })
    assert.equal(GameState.money, 101200)
    assert.equal(GameState.event_queue[0].id, event_id)
    assert.deepEqual(GameState.random_state, random)
    for (const action of [game.nextTurn, game.saveGame, game.exportSave, () => game.importSave("{}")]) assert.throws(action, { code: "WRONG_PHASE" })
    game.chooseEventOption(event_id, "accept")
    assert.equal(GameState.phase, "player")
    game.initializeGame(42)
    assert.throws(() => game.changeDebugStress(20), { code: "DEBUG_DISABLED" })
    assert.throws(() => game.executeDebugEffects({ type: "effct_changeMoney", mode: "add", amount: 1 }), { code: "DEBUG_DISABLED" })
})

test("модель подсказок содержит определения dynamic, проверки вложенных условий и не меняет факты", t => {
    const decision = { id: "dcsn_tooltip", name: "Проверка", description: "[sts_local]", tags: ["test"], max_uses: -1, base_cooldown: 3,
        take_conditions: [{ type: "cond_all", conditions: [{ type: "cond_moneyAtLeast", amount: 1000 }, { type: "cond_moneyAtLeast", amount: 2000 }] }],
        take_effects: [{ type: "effct_addStatus", status: { id: "sts_embedded", name: "Вложенный", description: "", tags: [] } }] }
    Registry.decision[decision.id] = decision
    t.after(() => delete Registry.decision[decision.id])
    game.initializeGame(42, { debug: true })
    game.executeDebugEffects({ type: "effct_addStatus", status: { id: "sts_local", name: "Локальный", description: "[dcsn_tooltip]", tags: ["local"], is_visible: false, modifiers: [{ type: "modf_maxSlaves", mode: "add", amount: 5 }] } })
    const state = structuredClone(GameState)
    const catalog = structuredClone(Registry)
    const view = game.getGameView()
    assert.deepEqual(GameState, state)
    assert.deepEqual(Registry, catalog)
    assert.equal(view.entities.sts_local.id, "sts_local")
    assert.equal(view.entities[GameState.active_statuses[0].id], undefined)
    assert.equal(Object.hasOwn(view.entities.sts_local, "turns_left"), false)
    assert.equal(view.entities.sts_embedded.name, "Вложенный")
    const check = view.entities.dcsn_tooltip.sections.find(item => item.title === "Условия принятия").items[0]
    assert.equal(check.fulfilled, false)
    assert.deepEqual(check.children.map(item => item.fulfilled), [true, false])
    assert.deepEqual(view.hidden_statuses.map(item => item.definition_id), ["sts_local", "sts_starting_housing"])
    assert.deepEqual(view.statuses, [])
    view.entities.sts_local.tags.push("fake")
    assert.deepEqual(GameState, state)
    const exported = JSON.parse(game.exportSave().content)
    assert.equal(Object.hasOwn(exported.state, "entities"), false)
    assert.equal(Object.hasOwn(exported.state, "debug_summary"), false)
    game.initializeGame(42)
    assert.equal(game.getGameView().debug_summary, null)
    assert.deepEqual(game.getGameView().hidden_statuses, [])
})
