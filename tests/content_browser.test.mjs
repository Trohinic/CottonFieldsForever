import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { withBrowser } from './browser.mjs'

const building = JSON.parse(await readFile(new URL('../src/content/buildings.json', import.meta.url))).buildings[0]

test('browser loads ordered JSON mods, preserves startup content, and displays save compatibility warning', { timeout: 30000 }, () => withBrowser(async ({ command, navigate, evaluate, ready }) => {
    await command('Page.enable')
    const overrides = {
        '/mods/load_order.json': ['browser_mod'],
        '/mods/browser_mod/manifest.json': { format_version: 1, id: 'browser_mod', name: 'Browser mod', version: '1.0', files: ['theme.json'] },
        '/mods/browser_mod/theme.json': { buildings: [{ ...building, name: 'JSON workshop' }] },
    }
    await command('Page.addScriptToEvaluateOnNewDocument', { source: `{
        const overrides = ${JSON.stringify(overrides)}, original = window.fetch;
        window.fetch = (url, options) => {
            const path = new URL(url, location.href).pathname;
            return Object.hasOwn(overrides, path) ? Promise.resolve(new Response(JSON.stringify(overrides[path]), {headers:{'Content-Type':'application/json'}})) : original(url, options);
        };
    }` })
    await navigate('index.html?debug=1')
    assert.equal(await evaluate(`(async () => { const { Buildings } = await import('/src/core/content/catalogs.js'); return Buildings.bld_cotton_field.name })()`), 'JSON workshop')
    assert.equal(await evaluate(`(async () => { const game = await import('/src/core/game.js'); return game.getDebugState().phase })()`), 'events')
    await evaluate(`(async () => {
        const { StartingSetup } = await import('/src/core/content/catalogs.js');
        const game = await import('/src/core/game.js');
        StartingSetup.events = []; game.initializeGame(7, {debug:true});
        const save = JSON.parse(game.exportSave().content);
        save.content_packages[1].version = '0.5';
        game.importSave(JSON.stringify(save));
        (await import('/src/ui/actions.js')).refreshGame(document.querySelector('#App'));
    })()`)
    await ready(`!document.querySelector('#Content-Notice').hidden`)
    assert.match(await evaluate(`document.querySelector('#Content-Notice').textContent`), /пакетов контента изменились/)
    assert.equal(await evaluate(`document.querySelector('#Error-Overlay').hidden`), true)
}))

test('browser stops before game startup on invalid mod and shows its file and cause', { timeout: 30000 }, () => withBrowser(async ({ command, evaluate, navigate }) => {
    await command('Page.enable')
    await command('Page.addScriptToEvaluateOnNewDocument', { source: `{
        const original = window.fetch;
        window.fetch = (url, options) => {
            const path = new URL(url, location.href).pathname;
            if (path === '/mods/load_order.json') return Promise.resolve(new Response('["broken"]'));
            if (path === '/mods/broken/manifest.json') return Promise.resolve(new Response('{bad json'));
            return original(url, options);
        };
    }` })
    await navigate('index.html', { readyWhen: `document.querySelector('#App h1')?.textContent === 'Не удалось загрузить контент'` })
    assert.match(await evaluate(`document.querySelector('#App pre').textContent`), /mods\/broken\/manifest.json/)
    assert.equal(await evaluate(`document.querySelector('#Menu-Overlay')`), null)
    assert.equal(await evaluate(`(async () => { const game = await import('/src/core/game.js'); try { game.getGameView(); return false } catch(error) { return error.code === 'NOT_INITIALIZED' } })()`), true)
}))
