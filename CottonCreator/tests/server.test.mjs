import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { withServer, root } from './support.mjs'
import { newEntity } from '../schema.js'

test('HTTP save validates data, writes isolated files, detects conflicts, preserves examples and supports undo', () => withServer(async ({ url, contentDir }) => {
    const gameSource = await readFile(join(root, 'src/content/events.js'), 'utf8')
    const initial = await (await fetch(url + '/api/catalogs')).json()
    let revision = initial.revision
    const send = async input => {
        const response = await fetch(url + '/api/action', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ revision, ...input }) })
        const result = await response.json()
        if (response.ok) revision = result.revision
        return { response, result }
    }
    const entity = { ...newEntity('event'), id: 'evnt_test', name: 'Проверка', description: '[job_cotton_field]', options: [{ ...newEntity('event').options[0], name: 'Ответ', effects: [{ type: 'effct_if', condition: { type: 'cond_moneyAtLeast', amount: 0 }, then: [{ type: 'effct_changeMoney', mode: 'add', amount: 100 }], else: [] }] }] }
    const invalid = await send({ action: 'save', kind: 'event', entity: { ...entity, options: [] } })
    assert.equal(invalid.response.status, 400)
    assert.equal((await (await fetch(url + '/api/catalogs')).json()).revision, initial.revision)
    const saved = await send({ action: 'save', kind: 'event', entity })
    assert.equal(saved.response.status, 200)
    const source = await readFile(join(contentDir, 'events.js'), 'utf8')
    assert.ok(source.includes('export const EventExample'))
    assert.ok(source.includes('Проверка'))
    assert.equal(await readFile(join(root, 'src/content/events.js'), 'utf8'), gameSource)
    const conflict = await send({ action: 'delete', kind: 'event', id: entity.id, revision: initial.revision })
    assert.equal(conflict.response.status, 409)
    const renamed = await send({ action: 'save', kind: 'job', originalId: 'job_cotton_field', entity: { ...initial.catalogs.job.job_cotton_field, id: 'job_renamed' } })
    assert.equal(renamed.result.catalogs.event.evnt_test.description, '[job_renamed]')
    assert.deepEqual(renamed.result.catalogs.building.bld_cotton_field.job_ids, ['job_renamed'])
    assert.equal((await send({ action: 'delete', kind: 'event', id: entity.id })).response.status, 200)
    assert.equal((await send({ action: 'restore', kind: 'event', entity: renamed.result.catalogs.event.evnt_test, index: 1 })).response.status, 200)
    const buildingRename = await send({ action: 'save', kind: 'building', originalId: 'bld_cotton_field', entity: { ...initial.catalogs.building.bld_cotton_field, job_ids: ['job_renamed'], id: 'bld_renamed' } })
    assert.equal(buildingRename.response.status, 200)
    assert.ok((await readFile(join(contentDir, 'starting_setup.js'), 'utf8')).includes('bld_renamed'))
    assert.ok((await readFile(join(contentDir, 'buildings.js'), 'utf8')).includes('structuredClone(Buildings.bld_renamed)'))
    assert.equal(buildingRename.result.supplements['starting_setup.js:StartingSetup'].buildings[0].definition_id, 'bld_renamed')
    const external = await fetch(url + '/api/action', { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: 'https://example.com' }, body: '{}' })
    assert.equal(external.status, 403)
    assert.equal((await fetch(url + '/.git/config')).status, 404)
    assert.equal((await fetch(url + '/CottonCreator/')).status, 200)
}))
