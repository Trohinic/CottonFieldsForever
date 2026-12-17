import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile, writeFile, mkdir, cp } from 'node:fs/promises'
import { join } from 'node:path'
import { withServer, temporaryContent, root } from './support.mjs'
import { newEntity } from '../schema.js'
import { createCreatorServer } from '../server.mjs'

test('HTTP save validates data, writes isolated files, detects conflicts, preserves examples and supports undo', () => withServer(async ({ url, contentDir }) => {
    const gameSource = await readFile(join(root, 'src/content/events.json'), 'utf8')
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
    assert.equal(saved.response.status, 200, JSON.stringify(saved.result))
    const source = await readFile(join(contentDir, 'events.json'), 'utf8')
    assert.ok(JSON.parse(await readFile(join(contentDir, 'examples.json'), 'utf8')).examples.some(entry => entry.id === 'EventExample'))
    assert.ok(source.includes('Проверка'))
    assert.equal(await readFile(join(root, 'src/content/events.json'), 'utf8'), gameSource)
    const conflict = await send({ action: 'delete', kind: 'event', id: entity.id, revision: initial.revision })
    assert.equal(conflict.response.status, 409)
    const renamed = await send({ action: 'save', kind: 'job', originalId: 'job_cotton_field', entity: { ...initial.catalogs.job.job_cotton_field, id: 'job_renamed' } })
    assert.equal(renamed.result.catalogs.event.evnt_test.description, '[job_renamed]')
    assert.deepEqual(renamed.result.catalogs.building.bld_cotton_field.job_ids, ['job_renamed'])
    assert.equal((await send({ action: 'delete', kind: 'event', id: entity.id })).response.status, 200)
    assert.equal((await send({ action: 'restore', kind: 'event', entity: renamed.result.catalogs.event.evnt_test, index: 1 })).response.status, 200)
    const buildingRename = await send({ action: 'save', kind: 'building', originalId: 'bld_cotton_field', entity: { ...initial.catalogs.building.bld_cotton_field, job_ids: ['job_renamed'], id: 'bld_renamed' } })
    assert.equal(buildingRename.response.status, 200)
    assert.ok((await readFile(join(contentDir, 'starting_setup.json'), 'utf8')).includes('bld_renamed'))
    const examples = JSON.parse(await readFile(join(contentDir, 'examples.json'), 'utf8')).examples
    assert.equal(examples.find(entry => entry.id === 'BuildingExample').definition.id, 'bld_renamed')
    assert.equal(buildingRename.result.supplements.starting_setup.buildings[0].definition_id, 'bld_renamed')
    const external = await fetch(url + '/api/action', { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: 'https://example.com' }, body: '{}' })
    assert.equal(external.status, 403)
    assert.equal((await fetch(url + '/.git/config')).status, 404)
    assert.equal((await fetch(url + '/CottonCreator/')).status, 200)
}))

test('editor writes only the selected mod, preserves file ownership, supports inherited definitions and empty manifests', () => temporaryContent(async directory => {
    await cp(join(root, 'src/content'), join(directory, 'src/content'), { recursive: true })
    await cp(join(root, 'public/icons'), join(directory, 'public/icons'), { recursive: true })
    for (const folder of ['earlier', 'selected', 'empty']) await mkdir(join(directory, 'mods', folder, 'content'), { recursive: true })
    const write = (file, value) => writeFile(join(directory, file), JSON.stringify(value, null, 2))
    const manifest = (id, files) => ({ format_version: 1, id, name: id, version: '1.0', files })
    const building = JSON.parse(await readFile(join(directory, 'src/content/buildings.json'), 'utf8')).buildings[0]
    await write('mods/load_order.json', ['earlier', 'selected'])
    await write('mods/earlier/manifest.json', manifest('earlier', ['content.json']))
    await write('mods/earlier/content.json', { buildings: [{ ...building, name: 'Earlier mod' }] })
    await write('mods/selected/manifest.json', manifest('selected', ['content/jobs.json', 'content/theme.json']))
    await write('mods/selected/content/jobs.json', { jobs: [] })
    await write('mods/selected/content/theme.json', { concepts: [{ id: 'local_concept', name: 'Local', description: '' }] })
    await write('mods/empty/manifest.json', manifest('empty', []))
    const originalBase = await readFile(join(directory, 'src/content/buildings.json'), 'utf8')
    const originalTheme = await readFile(join(directory, 'mods/selected/content/theme.json'), 'utf8')
    const server = createCreatorServer({ root: directory, contentDir: join(directory, 'src/content') })
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
    const url = `http://127.0.0.1:${server.address().port}`
    try {
        const packages = await (await fetch(url + '/api/packages')).json()
        assert.ok(packages.some(pack => pack.id === 'mod:selected'))
        let current = await (await fetch(url + '/api/catalogs?package=mod:selected')).json()
        assert.equal(current.catalogs.building[building.id].name, 'Earlier mod')
        const send = async input => {
            const response = await fetch(url + '/api/action?package=mod:selected', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ revision: current.revision, ...input }) })
            const result = await response.json()
            if (response.ok) current = result
            return { status: response.status, result }
        }
        assert.equal((await send({ action: 'save', kind: 'building', originalId: building.id, entity: { ...building, name: 'Selected mod' } })).status, 200)
        const job = { ...newEntity('job'), id: 'job_local', name: 'Local' }
        assert.equal((await send({ action: 'save', kind: 'job', entity: job })).status, 200)
        assert.equal((await send({ action: 'save', kind: 'building', originalId: building.id, entity: { ...building, job_ids: [job.id] } })).status, 200)
        assert.equal((await send({ action: 'save', kind: 'job', originalId: job.id, entity: { ...job, id: 'job_renamed' } })).status, 200)
        const saved = JSON.parse(await readFile(join(directory, 'mods/selected/content/jobs.json'), 'utf8'))
        assert.equal(saved.jobs[0].id, 'job_renamed')
        assert.deepEqual(saved.buildings[0].job_ids, ['job_renamed'])
        assert.equal(await readFile(join(directory, 'src/content/buildings.json'), 'utf8'), originalBase)
        assert.equal(await readFile(join(directory, 'mods/selected/content/theme.json'), 'utf8'), originalTheme)
        const ownBuilding = current.catalogs.building[building.id]
        assert.equal((await send({ action: 'delete', kind: 'building', id: building.id })).status, 200)
        assert.equal(current.catalogs.building[building.id].name, 'Earlier mod')
        assert.equal((await send({ action: 'restore', kind: 'building', entity: ownBuilding, index: 0 })).status, 200)
        assert.deepEqual(current.catalogs.building[building.id].job_ids, ['job_renamed'])
        assert.equal((await send({ action: 'delete', kind: 'job', id: 'job_cotton_field' })).status, 400)
        await write('mods/selected/content/theme.json', { concepts: [] })
        assert.equal((await send({ action: 'save', kind: 'job', entity: { ...job, id: 'job_external' } })).status, 409)
        const empty = await (await fetch(url + '/api/catalogs?package=mod:empty')).json()
        const response = await fetch(url + '/api/action?package=mod:empty', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ revision: empty.revision, action: 'save', kind: 'job', entity: job }) })
        assert.equal(response.status, 200, JSON.stringify(await response.json()))
        assert.deepEqual(JSON.parse(await readFile(join(directory, 'mods/empty/manifest.json'), 'utf8')).files, ['content.json'])
        assert.equal(JSON.parse(await readFile(join(directory, 'mods/empty/content.json'), 'utf8')).jobs[0].id, job.id)
    } finally { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)) }
}))
