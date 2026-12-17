import { test } from "node:test"
import assert from "node:assert/strict"
import { withBrowser } from "./browser.mjs"

test("ресурсы навбара: пороги предупреждений и выравнивание", { timeout: 45000 }, async () => withBrowser(async ({ navigate, evaluate, screenshot, command, hover, key }) => {
    await navigate("index.html")
    const render = summary => evaluate(`(async () => {
        const { getGameView } = await import('/src/core/game.js');
        const { renderGame } = await import('/src/ui/render.js');
        const view = getGameView();
        Object.assign(view.summary, ${JSON.stringify(summary)});
        renderGame(document.querySelector('#App'), view);
    })()`)
    const state = selector => evaluate(`(() => {
        const node = document.querySelector(${JSON.stringify(selector)});
        return { low: !!node.querySelector('.is-low'), high: !!node.querySelector('.is-high'),
            warnings: node.querySelectorAll('.stat-warning:not(.is-inactive)').length };
    })()`)
    for (const [stress, low, high] of [[0, true, false], [29, true, false], [30, false, false], [70, false, false], [71, false, true], [100, false, true]]) {
        await render({ stress })
        assert.deepEqual(await state('#slave-stress'), { low, high, warnings: Number(low || high) })
    }
    for (const [summary, warning] of [
        [{ money: -1, slaves: 11, max_slaves: 10, power: 0.9 }, true],
        [{ money: 0, slaves: 10, max_slaves: 10, power: 1 }, false],
        [{ money: 100, slaves: 9, max_slaves: 10, power: 1.1 }, false],
    ]) {
        await render(summary)
        for (const selector of ['#money-stat', '#slaves-stat', '#slave-power']) {
            assert.deepEqual(await state(selector), { low: false, high: warning, warnings: Number(warning) })
        }
    }
    for (const [selector, summary, title, concept] of [
        ['#money-stat', { money: -1 }, 'Вы в долгах', 'forecast'],
        ['#slaves-stat', { slaves: 11, max_slaves: 10 }, 'Перенаселение', 'housing'],
        ['#slave-power', { power: 0.9 }, 'Низкая сила рабов', 'efficiency'],
        ['#slave-stress', { stress: 29 }, 'Низкий стресс', null],
        ['#slave-stress', { stress: 71 }, 'Высокий стресс', null],
    ]) {
        await render(summary)
        const warning = `${selector} .stat-warning`
        await hover(warning)
        assert.equal(await evaluate(`document.querySelector('.game-tooltip .tooltip-heading')?.textContent.trim()`), title)
        if (concept) assert.equal(await evaluate(`!!document.querySelector('.game-tooltip [data-tooltip="concept:${concept}"]')`), true, selector)
        await key('Escape')
        await evaluate(`document.querySelector(${JSON.stringify(warning)}).focus()`)
        assert.equal(await evaluate(`document.querySelector('.game-tooltip.is-pinned .tooltip-heading')?.textContent.trim()`), title)
        assert.equal(await evaluate(`document.querySelector(${JSON.stringify(warning)}).getAttribute('aria-describedby') === document.querySelector('.game-tooltip').id`), true)
        await key('Escape')
    }
    await render({ money: 0, slaves: 10, max_slaves: 10, power: 1, stress: 50 })
    assert.equal(await evaluate(`document.querySelectorAll('.stat-warning[data-tooltip], .stat-warning[tabindex]').length`), 0)
    assert.equal(await evaluate(`document.querySelectorAll('.stat-text small, .stat-text .sub-value img').length`), 0)
    assert.equal(await evaluate(`document.querySelector('header').textContent.includes('/ месяц')`), false)
    assert.equal(await evaluate(`document.querySelector('#money-stat > img').getAttribute('src').endsWith('/money.png')`), true)
    assert.equal(await evaluate(`(() => {
        const main = document.querySelector('#slave-stress .stat-number');
        const maximum = document.querySelector('#slave-stress .stat-maximum');
        return Math.abs(parseFloat(getComputedStyle(main).fontSize) / parseFloat(getComputedStyle(maximum).fontSize) - 1.5) < 0.01;
    })()`), true)
    const positions = () => evaluate(`Array.from(document.querySelectorAll('.plantation-stat, .slave-stat'), node => {
        const box = node.getBoundingClientRect();
        return { x: box.x, width: box.width };
    })`)
    const stableLayout = async () => {
        await render({ money: 0, slaves: 1, max_slaves: 10, power: 1, stress: 50 })
        const initial = await positions()
        for (const summary of [
            { money: -12345678900 },
            { slaves: 10000, max_slaves: 9999 },
            { power: 0, stress: 100 },
        ]) {
            await render(summary)
            assert.deepEqual(await positions(), initial)
        }
    }
    await stableLayout()
    const contentPositions = () => evaluate(`Array.from(document.querySelectorAll('.plantation-stat > *, .slave-stat > *'), node => {
        const box = node.getBoundingClientRect();
        return { x: box.x, width: box.width };
    })`)
    const stableContent = async () => {
        await render({ money: 0, slaves: 1, max_slaves: 100, power: 1, stress: 50 })
        const initial = await contentPositions()
        for (const summary of [
            { money: -99900, slaves: 99, power: 0.9, stress: 29 },
            { money: 99900, slaves: 101, power: 0, stress: 100 },
        ]) {
            await render(summary)
            assert.deepEqual(await contentPositions(), initial)
        }
    }
    await stableContent()
    for (const stress of [50, 20, 80]) {
        await render({ stress, money: -100, slaves: 11, max_slaves: 10, power: 0.9 })
        assert.equal(await evaluate(`document.querySelectorAll('.stat-value .stat-warning').length`), 0)
        assert.equal(await evaluate(`document.querySelectorAll('.plantation-stat > .stat-warning').length`), 2)
        assert.equal(await evaluate(`Array.from(document.querySelectorAll('.plantation-stat, .slave-stat')).every(node => {
            const parts = Array.from(node.children, child => child.getBoundingClientRect());
            return parts.slice(1).every((part, i) => {
                const gap = part.left - parts[i].right;
                return gap >= 0 && gap <= 8;
            });
        })`), true)
        assert.equal(await evaluate(`(() => {
            const icons = Array.from(document.querySelectorAll('#current-date > img, .plantation-stat > img, .slave-stat > img'));
            const centers = icons.map(icon => { const r = icon.getBoundingClientRect(); return r.y + r.height / 2; });
            return Math.max(...centers) - Math.min(...centers) < 1;
        })()`), true)
    }
    console.log('Navbar screenshot:', await screenshot('cotton-navbar.png'))
    await command('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: false })
    await stableLayout()
    await stableContent()
    assert.equal(await evaluate(`(() => {
        const header = document.querySelector('header').getBoundingClientRect();
        return Array.from(document.querySelectorAll('.plantation-stat, .slave-stat')).every(node => {
            const box = node.getBoundingClientRect();
            return box.left >= header.left && box.right <= header.right;
        });
    })()`), true)
}))
