import test from 'node:test'
import assert from 'node:assert/strict'
import { withBrowser } from './browser.mjs'

test('подсказки показывают скрытые примитивы только с debug и настройкой скрытого контента', { timeout: 45000 }, () => withBrowser(async ({ navigate, evaluate, click, key }) => {
    const install = () => evaluate(`(async () => {
        const { Registry } = await import('/src/core/entities/registry.js');
        const { refreshGame } = await import('/src/ui/actions.js');
        Registry.building.bld_cotton_field.on_turn_effects = [{ type: 'effct_setFlag', flag: 'SECRET_TOOLTIP', value: true }];
        refreshGame(document.querySelector('#App'));
    })()`)
    const tooltip = () => evaluate(`(async () => {
        const root = document.querySelector('#App');
        const { resetTooltips } = await import('/src/ui/render.js');
        resetTooltips(root);
        root.querySelector('[data-action="build"][data-id="bld_cotton_field"]').dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
        return document.querySelector('.game-tooltip').textContent;
    })()`)
    await navigate('index.html?debug=1')
    await install()
    assert.ok(!(await tooltip()).includes('SECRET_TOOLTIP'))
    await key('~', 'Backquote')
    await click('[data-preference="hidden_content"]')
    const shown = await tooltip()
    assert.ok(shown.includes('SECRET_TOOLTIP'), shown)
    await navigate('index.html')
    await install()
    assert.ok(!(await tooltip()).includes('SECRET_TOOLTIP'))
}))
