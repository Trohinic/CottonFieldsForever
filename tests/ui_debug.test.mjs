import { test } from "node:test"
import assert from "node:assert/strict"
import { withBrowser } from "./browser.mjs"

test("отладка: скрытый контент, уменьшение ресурсов и показатели", { timeout: 45000 }, async () => withBrowser(async ({ navigate, evaluate, click, key, command }) => {
    await navigate("index.html?debug=1")
    const snapshot = () => evaluate(`(async () => {
        const { getDebugState } = await import('/src/core/game.js');
        return getDebugState();
    })()`)
    await evaluate(`(async () => {
        const { Registry } = await import('/src/core/entities/registry.js');
        const game = await import('/src/core/game.js');
        const { refreshGame } = await import('/src/ui/actions.js');
        const conditions = [{ type: 'cond_moneyAtLeast', amount: 1000000000 }];
        Registry.building.bld_debug_hidden = {
            ...structuredClone(Registry.building.bld_cotton_field),
            id: 'bld_debug_hidden', is_visible_conditions: conditions,
        };
        Registry.decision.dcsn_debug_hidden = {
            id: 'dcsn_debug_hidden', name: 'Скрытое решение', description: '', tags: [],
            max_uses: 1, base_cooldown: 0, is_visible_conditions: conditions,
        };
        game.executeDebugEffects({ type: 'effct_addStatus', status: {
            id: 'sts_debug_hidden', name: 'Скрытый статус', description: '', tags: [], is_visible: false,
        }});
        refreshGame(document.querySelector('#App'));
    })()`)
    const hiddenBuilding = '[data-action="build"][data-id="bld_debug_hidden"]'
    const hiddenDecision = '[data-action="decision"][data-id="dcsn_debug_hidden"]'
    const counts = () => evaluate(`({
        buildings: document.querySelectorAll('#building [data-action="build"]').length,
        decisions: document.querySelectorAll('#Decisions [data-action="decision"]').length,
        statuses: document.querySelectorAll('#Statuses .status').length,
    })`)
    const before = await counts()
    const hidden = await evaluate(`(async () => {
        const { getGameView } = await import('/src/core/game.js');
        const view = getGameView();
        return { buildings: view.hidden_buildings.length, decisions: view.hidden_decisions.length };
    })()`)
    const state = await snapshot()
    await key('~', 'Backquote')
    assert.equal(await evaluate(`document.querySelector('[data-preference="hidden_content"]').parentElement.textContent.trim()`), 'Показывать скрытый контент')
    await click('[data-preference="hidden_content"]')
    const after = await counts()
    assert.equal(after.buildings, before.buildings + hidden.buildings)
    assert.equal(after.decisions, before.decisions + hidden.decisions)
    assert.ok(after.statuses > before.statuses)
    for (const selector of [hiddenBuilding, hiddenDecision]) {
        assert.equal(await evaluate(`document.querySelector(${JSON.stringify(selector)})?.getAttribute('aria-disabled')`), 'true')
    }
    assert.deepEqual(await snapshot(), state)
    await click('[data-preference="hidden_content"]')
    assert.deepEqual(await counts(), before)
    await click('[data-action="debug-money-down"]')
    assert.equal((await snapshot()).money, state.money - 100000)
    await click('[data-action="debug-money"]')
    assert.equal((await snapshot()).money, state.money)
    await click('[data-action="debug-slaves-down"]')
    assert.equal((await snapshot()).slaves, Math.max(0, state.slaves - 10))
    await click('[data-preference="extra_stats"]')
    await key('Escape')
    for (const width of [1440, 1280, 1126]) {
        await command('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 1, mobile: false })
        assert.equal(await evaluate(`(() => {
            const parts = ['#current-date', '#plantation-stats', '#slave-stats', '#debug-stats'].map(selector => document.querySelector(selector).getBoundingClientRect());
            return parts.every(part => Math.abs(part.top - parts[0].top) < 1)
                && parts.slice(1).every((part, i) => part.left >= parts[i].right - 1);
        })()`), true, 'Header stays on one row at ' + width)
        assert.equal(await evaluate(`(() => {
            return ['#plantation-stats', '#slave-stats'].every(selector => {
                const group = document.querySelector(selector).getBoundingClientRect();
                const parts = Array.from(document.querySelectorAll(selector + ' .plantation-stat > *, ' + selector + ' .slave-stat > *'), node => node.getBoundingClientRect());
                return parts.every(part => part.left >= group.left && part.right <= group.right)
                    && parts.slice(1).every((part, i) => part.left >= parts[i].right - 1);
            });
        })()`), true, 'Resource contents do not overlap at ' + width)
    }
    await command('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: false })
    assert.equal(await evaluate(`(() => {
        const header = document.querySelector('header').getBoundingClientRect();
        return Array.from(document.querySelectorAll('#debug-stats > div')).every(node => {
            const box = node.getBoundingClientRect();
            return box.left >= header.left && box.right <= header.right;
        });
    })()`), true)
}))
