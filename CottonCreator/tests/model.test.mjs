import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { parseLiteral, printLiteral, readCatalog } from '../literals.js'
import { kinds, templates, newEntity, newOption } from '../schema.js'
import { loadContent } from '../server.mjs'
import { applyAction, referencesTo, validateEntity } from '../model.js'

test('data parser accepts nested JS data, preserves strings, refuses executable input', () => {
    const value = { test: [{ type: 'effct_if', condition: { type: 'cond_moneyAtLeast', amount: 10 }, then: [], else: [] }], text: 'Привет\n"текст" \\ путь', number: 1.2e-6 }
    assert.deepEqual(parseLiteral(printLiteral(value)).value, value)
    assert.deepEqual(parseLiteral("/* data */ { key: 'текст', list: [true, null, -2,], // x\n }").value, { key: 'текст', list: [true, null, -2] })
    for (const source of ['(() => 1)()', '{x: process.exit()}', '{ x: 1, x: 2 }', '[1,,2]', '[NaN]', '{x: 2 + 3}', '[] garbage', '/* unfinished', "'unfinished"]) assert.throws(() => parseLiteral(source), SyntaxError)
    assert.equal(parseLiteral('{"__proto__": {"test": 1}}').value.test, undefined)
})

test('literal formatting adds trailing commas to nested arrays and objects, leaving empty lists and strings intact', () => {
    const data = { lists: [[1], [{ type: 'effct_if', then: [{ type: 'effct_changeMoney', amount: 10 }], else: [] }]], empty: [], text: '], }\\n' }
    const printed = printLiteral(data)
    assert.deepEqual(parseLiteral(printed).value, data)
    assert.ok(printed.includes('1,\n'))
    assert.ok(printed.includes('amount: 10,\n'))
    assert.ok(printed.includes('},\n'))
    assert.ok(printed.includes('],\n'))
    assert.equal(printLiteral([]), '[]')
    assert.equal(printLiteral({}), '{}')
    assert.equal(printLiteral('], }'), '"], }"')
})

test('snippets cover all game primitive types and new definitions have usable defaults', async () => {
    for (const [file, name, prefix] of [['effects.js', 'EffectFields', 'effct_'], ['conditions.js', 'ConditionFields', 'cond_']]) {
        const source = await readFile(new URL(`../../src/validation/${file}`, import.meta.url), 'utf8')
        const start = new RegExp(`const ${name} =\\s*`).exec(source)
        const types = Object.keys(parseLiteral(source, start.index + start[0].length, true).value)
        assert.deepEqual(Object.keys(templates).filter(type => type.startsWith(prefix)).sort(), types.sort())
    }
    const { catalogs } = await loadContent(new URL('../content', import.meta.url).pathname.replace(/^\/([A-Z]:)/i, '$1'))
    for (const kind of Object.keys(kinds)) {
        const entity = { ...newEntity(kind), id: kinds[kind].prefix + 'test' }
        validateEntity({ ...catalogs, [kind]: { ...catalogs[kind], [entity.id]: entity } }, kind, entity)
    }
    assert.equal(newOption().id, 'opt_1')
})

test('rename preserves order and rewrites references and rich text without changing ordinary text', async () => {
    const { catalogs } = await loadContent('CottonCreator/content')
    const id = 'job_cotton_field'
    const eventId = Object.keys(catalogs.event)[0]
    catalogs.event[eventId].description = `[${id}] [${id};поля] [${id}_other]`
    catalogs.event[eventId].name = id
    const renamed = applyAction(catalogs, { action: 'save', kind: 'job', originalId: id, entity: { ...catalogs.job[id], id: 'job_new' } })
    assert.equal(Object.keys(renamed.job)[0], 'job_new')
    assert.deepEqual(renamed.building.bld_cotton_field.job_ids, ['job_new'])
    assert.equal(renamed.event[eventId].description, '[job_new] [job_new;поля] [job_cotton_field_other]')
    assert.equal(renamed.event[eventId].name, id)
    assert.equal(catalogs.job[id].id, id)
    assert.ok(referencesTo(renamed, 'job_new').some(ref => ref.includes('job_ids')))
    const deleted = applyAction(renamed, { action: 'delete', kind: 'job', id: 'job_new' })
    assert.ok(!Object.hasOwn(deleted.job, 'job_new'))
    assert.deepEqual(deleted.building.bld_cotton_field.job_ids, ['job_new'])
    const restored = applyAction(deleted, { action: 'restore', kind: 'job', entity: renamed.job.job_new, index: 0 })
    assert.equal(Object.keys(restored.job)[0], 'job_new')
    assert.throws(() => applyAction(restored, { action: 'save', kind: 'job', entity: restored.job.job_new }), /уже существует/)
})
