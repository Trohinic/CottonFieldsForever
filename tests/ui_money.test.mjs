import { test } from "node:test"
import assert from "node:assert/strict"
import { withBrowser } from "./browser.mjs"

test("тултип денег: источники прогноза, вложенные подсказки и обновление назначений", { timeout: 45000 }, async () => withBrowser(async ({ navigate, evaluate, hover, key, ready }) => {
    await navigate("index.html?debug=1")
    const render = (expression = '') => evaluate(`(async () => {
        const game = await import('/src/core/game.js');
        const { GameState } = await import('/src/core/session/game_state.js');
        const { renderGame } = await import('/src/ui/render.js');
        const { getUiState } = await import('/src/ui/state.js');
        // Изолируем экономику от вступительного события.
        GameState.event_queue = [];
        GameState.phase = 'player';
        ${expression}
        getUiState(document.querySelector('#App')).menu = false;
        renderGame(document.querySelector('#App'), game.getGameView());
    })()`)
    await render(`
        game.changeDebugStress(10);
        game.assignSlaves(GameState.jobs.find(job => job.definition_id === 'job_cotton_field').id, 3);
        game.executeDebugEffects({ type: 'effct_addStatus', status: {
            id: 'sts_money_tooltip', name: 'Проверочный доход', description: '', tags: [],
            on_turn_effects: [
                { type: 'effct_changeMoney', mode: 'add', amount: 50 },
                { type: 'effct_changeMoney', mode: 'add', amount: -20 }
            ]
        } });
    `)
    await hover('#money-stat .stat-number')
    const section = title => evaluate(`Array.from(document.querySelectorAll('.game-tooltip .tooltip-section')).find(node => node.querySelector('strong').textContent === ${JSON.stringify(title)})?.textContent`)
    assert.match(await section('Доходы'), /Работа Хлопковые поля/)
    assert.match(await section('Доходы'), /Статус Проверочный доход: \+0,5/)
    assert.match(await section('Расходы'), /Статус Проверочный доход: -0,2/)
    assert.match(await section('Расходы'), /Содержание рабов: -1/)
    assert.match(await section('Расходы'), /Содержание Хлопковые поля/)
    assert.match(await section('Расходы'), /Содержание Хижина раба/)
    const expected = await evaluate(`(async () => {
        const game = await import('/src/core/game.js');
        const { signed, formatMoney } = await import('/src/utils/formatting.js');
        return signed(game.getGameView().summary.forecast.money, value => formatMoney(value, { icon: false }));
    })()`)
    assert.equal(await section('Итого за месяц'), `Итого за месяц${expected}`)
    await ready(`!!document.querySelector('.game-tooltip.is-pinned')`)
    await hover('.game-tooltip [data-tooltip="entity:job_cotton_field"]')
    assert.equal(await evaluate(`document.querySelectorAll('.game-tooltip').length`), 2)
    await key('Escape')
    await render(`
        game.assignSlaves(GameState.jobs.find(job => job.definition_id === 'job_cotton_field').id, 0);
    `)
    await evaluate(`document.activeElement.blur(); document.querySelector('#money-stat').focus()`)
    assert.doesNotMatch(await section('Доходы'), /Работа Хлопковые поля/)
    assert.match(await section('Доходы'), /Проверочный доход/)
    await key('Escape')
    await render(`
        game.executeDebugEffects({ type: 'effct_removeStatus', definition_id: 'sts_money_tooltip' });
    `)
    await evaluate(`document.activeElement.blur(); document.querySelector('#money-stat').focus()`)
    assert.equal(await section('Доходы'), 'ДоходыНет')
    await key('Escape')
    await evaluate(`(async () => {
        const game = await import('/src/core/game.js');
        const { renderGame } = await import('/src/ui/render.js');
        const { getUiState } = await import('/src/ui/state.js');
        getUiState(document.querySelector('#App')).menu = false;
        const view = game.getGameView();
        view.summary.forecast = null;
        renderGame(document.querySelector('#App'), view);
        document.activeElement.blur();
        document.querySelector('#money-stat').focus();
    })()`)
    assert.equal(await evaluate(`document.querySelectorAll('.game-tooltip .tooltip-section').length`), 0)
}))
