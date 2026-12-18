import test from 'node:test'
import assert from 'node:assert/strict'
import { withBrowser } from '../../tests/browser.mjs'
import { withServer } from './support.mjs'

test('предпросмотр: скрытые примитивы, вложенность и переключатель', { timeout: 60000 }, () => withServer(async ({ url }) => withBrowser(async ({ command, evaluate, ready, click }) => {
    await command('Page.navigate', { url: url + '/CottonCreator/' })
    await ready("!document.querySelector('#add').disabled")
    await click('[data-kind="building"]')
    await click('#add')
    await evaluate(`(() => {
        const values = {
            '#field-modifiers': [
                { type: 'modf_graceDecline', mode: 'add', amount: 1 },
                { type: 'modf_maxSlaves', mode: 'add', amount: 9, is_visible: false },
            ],
            '#field-construction_conditions': [{ type: 'cond_all', conditions: [
                { type: 'cond_hasFlag', flag: 'SECRET_FLAG' },
                { type: 'cond_moneyAtLeast', amount: 42 },
                { type: 'cond_not', is_visible: false, condition: { type: 'cond_dataIs', key: 'SECRET_CHILD', value: 1, is_visible: true } },
            ] }],
            '#field-on_turn_effects': [
                { type: 'effct_if', condition: { type: 'cond_hasFlag', flag: 'PARENT_FLAG' }, then: [{ type: 'effct_setData', key: 'PARENT_CHILD', value: 2, is_visible: true }] },
                { type: 'effct_if', is_visible: true, condition: { type: 'cond_hasFlag', flag: 'INLINE_SECRET' }, then: [{ type: 'effct_changeMoney', mode: 'add', amount: 3 }], else: [{ type: 'effct_setData', key: 'EMPTY_BRANCH', value: 1 }] },
                { type: 'effct_randomChance', chance: 50, success: [{ type: 'effct_setData', key: 'RANDOM_SECRET', value: 1 }], failure: [] },
            ],
        };
        for (const [selector, value] of Object.entries(values)) {
            const input = document.querySelector(selector);
            input.value = JSON.stringify(value);
            input.dispatchEvent(new Event('input', { bubbles: true }));
        }
    })()`)
    const text = () => evaluate("document.querySelector('#preview').textContent")
    const normal = await text()
    for (const secret of ['SECRET_FLAG', 'SECRET_CHILD', 'PARENT_FLAG', 'PARENT_CHILD', 'INLINE_SECRET', 'EMPTY_BRANCH', 'RANDOM_SECRET', 'Убыль благодати', 'Модификаторы', 'Иначе:', 'Нет:'])
        assert.ok(!normal.includes(secret), secret)
    assert.ok(normal.includes('42'))
    assert.ok(normal.includes('Да:'))
    assert.equal(await evaluate("document.querySelector('#preview-show-hidden').checked"), false)
    await click('#preview-show-hidden')
    const all = await text()
    for (const secret of ['SECRET_FLAG', 'SECRET_CHILD', 'PARENT_FLAG', 'PARENT_CHILD', 'INLINE_SECRET', 'EMPTY_BRANCH', 'RANDOM_SECRET', 'Убыль благодати', 'Модификаторы', '(скрыто)'])
        assert.ok(all.includes(secret), secret)
    await click('#preview-show-hidden')
    assert.equal(await text(), normal)

    // Вложенные подсказки используют ту же настройку, что и карточка.
    await evaluate(`(() => {
        const input = document.querySelector('#field-description');
        input.value = '[bld_church]'; input.dispatchEvent(new Event('input', { bubbles: true }));
    })()`)
    await evaluate(`(async () => {
        const { ModifierDefinitions } = await import('/src/core/content/catalogs.js');
        ModifierDefinitions.modf_stressGain.is_visible = false;
        document.querySelector('#preview [data-tooltip]').dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    })()`)
    assert.ok(!(await evaluate("document.querySelector('.game-tooltip').textContent")).includes('Прирост стресса'))
    await evaluate("document.dispatchEvent(new PointerEvent('pointerout', { relatedTarget: document.body }))")
    await ready("!document.querySelector('.game-tooltip')")
    await click('#preview-show-hidden')
    await evaluate("document.querySelector('#preview [data-tooltip]').dispatchEvent(new FocusEvent('focusin', { bubbles: true }))")
    assert.ok((await evaluate("document.querySelector('.game-tooltip').textContent")).includes('Прирост стресса'))
})))
