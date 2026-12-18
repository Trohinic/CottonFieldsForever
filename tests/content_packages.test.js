import test, { afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { readPackage, assemblePackages } from "../src/core/content/packages.js"
import { loadGameContent } from "../src/core/content/loader.js"
import { Content, ContentInfo, replaceCatalogContents, Buildings, Jobs, StartingSetup } from "../src/core/content/catalogs.js"
import { createNewGameState } from "../src/core/session/new_game.js"
import { serializeGame, restoreGame } from "../src/core/saves/serialization.js"
import * as game from '../src/core/game.js'

const base = await readPackage(new URL('../src/content/manifest.json', import.meta.url), async url => JSON.parse(await readFile(url, 'utf8')))
const initial = assemblePackages([base])
replaceCatalogContents(initial)
afterEach(() => replaceCatalogContents(initial))

function fixture(mods = {}, order = Object.keys(mods)) {
    const root = 'https://cff.test/'
    const files = new Map([[root + 'src/content/manifest.json', base.manifest], [root + 'mods/load_order.json', order]])
    for (const file of base.files) files.set(root + 'src/content/' + file.name, file.data)
    for (const [folder, data] of Object.entries(mods)) {
        files.set(root + `mods/${folder}/manifest.json`, { format_version: 1, id: folder, name: folder, version: '1.0', files: Object.keys(data) })
        for (const [name, value] of Object.entries(data)) files.set(root + `mods/${folder}/${name}`, value)
    }
    const readJSON = async url => {
        if (!files.has(url.href)) throw new Error('Файл не найден')
        return structuredClone(files.get(url.href))
    }
    return { files, readJSON, load: () => loadGameContent({ baseManifest: new URL(root + 'src/content/manifest.json'), loadOrder: new URL(root + 'mods/load_order.json'), readJSON }) }
}

test('manifest order, full replacement, forward references, source diagnostics and package-relative icons', async () => {
    const building = structuredClone(base.catalogs.buildings.bld_cotton_field)
    const job = structuredClone(base.catalogs.jobs.job_cotton_field)
    const source = fixture({
        first: { 'buildings.json': { buildings: [{ ...building, name: 'First', extra: true }] } },
        second: { 'theme.json': { buildings: [{ ...building, name: 'Second', job_ids: ['job_new'], icon: ['mod_icon'] }] }, 'jobs.json': { jobs: [{ ...job, id: 'job_new' }], icons: [{ id: 'mod_icon', path: 'public/icons/test.png' }] } },
        disabled: { 'invalid.json': { unknown: [] } },
    }, ['first', 'second'])
    const reference = Buildings
    await source.load()
    assert.equal(Buildings, reference)
    assert.equal(Buildings.bld_cotton_field.name, 'Second')
    assert.equal(Buildings.bld_cotton_field.extra, undefined)
    assert.equal(Jobs.job_new.id, 'job_new')
    assert.equal(Content.icons.mod_icon, 'https://cff.test/mods/second/public/icons/test.png')
    assert.equal(ContentInfo.sources['buildings.bld_cotton_field'], 'second / theme.json')
    assert.equal(ContentInfo.overrides.filter(entry => entry.key === 'buildings.bld_cotton_field').length, 2)
    assert.deepEqual(ContentInfo.packages.map(pack => pack.id), ['cff', 'first', 'second'])
    assert.equal(createNewGameState(123).buildings[0].definition_id, building.id)
})

test('duplicate IDs within a file and across files of one package are fatal', async () => {
    const job = base.catalogs.jobs.job_cotton_field
    for (const data of [{ 'one.json': { jobs: [job, job] } }, { 'one.json': { jobs: [job] }, 'two.json': { jobs: [job] } }]) {
        const source = fixture({ bad: data })
        await assert.rejects(source.load(), /bad.*повтор ID jobs.job_cotton_field/s)
    }
})

test('unused invalid definitions, missing references and invalid starting setup stop loading and restore catalogs', async () => {
    for (const [data, pattern] of [
        [{ jobs: [{ ...base.catalogs.jobs.job_cotton_field, id: 'job_broken', icon: ['missing'] }] }, /bad.*one.json.*job_broken.*icon/s],
        [{ buildings: [{ ...base.catalogs.buildings.bld_cotton_field, job_ids: ['missing'] }] }, /bad.*one.json.*missing/s],
        [{ concepts: [{ id: 'broken', name: 'Broken', description: '<missing>' }] }, /bad.*one.json.*missing/s],
        [{ starting_setup: { ...base.catalogs.starting_setup, events: [{ definition_id: 'missing' }] } }, /bad.*one.json.*starting_setup.*missing/s],
        [{ events: [{ ...base.catalogs.events.evnt_tutorial, id: 'evnt_broken', conditions: [{ type: 'cond_eventOptionIs', definition_id: 'evnt_tutorial', option_id: 'missing' }] }] }, /bad.*one.json.*missing/s],
    ]) {
        const before = structuredClone(Content)
        await assert.rejects(fixture({ bad: { 'one.json': data } }).load(), pattern)
        assert.deepEqual(Content, before)
    }
})

test('missing files, invalid JSON, manifest versions, paths and load order report the source', async () => {
    const source = fixture({ bad: { 'one.json': {} } })
    source.files.delete('https://cff.test/mods/bad/one.json')
    await assert.rejects(source.load(), /bad\/one.json.*Файл не найден/)
    source.files.set('https://cff.test/mods/bad/manifest.json', { ...source.files.get('https://cff.test/mods/bad/manifest.json'), files: ['../outside.json'] })
    await assert.rejects(source.load(), /Недопустимый путь/)
    source.files.get('https://cff.test/mods/bad/manifest.json').format_version = 2
    await assert.rejects(source.load(), /format_version/)
    source.files.set('https://cff.test/mods/load_order.json', ['bad', 'bad'])
    await assert.rejects(source.load(), /load_order.json.*уникальных/)
    source.files.set('https://cff.test/mods/load_order.json', ['../outside'])
    await assert.rejects(source.load(), /load_order.json/)
    const invalidJSON = async url => { if (url.href.endsWith('one.json')) return JSON.parse('{broken'); return fixture({ bad: { 'one.json': {} } }).readJSON(url) }
    await assert.rejects(loadGameContent({ baseManifest: new URL('https://cff.test/src/content/manifest.json'), loadOrder: new URL('https://cff.test/mods/load_order.json'), readJSON: invalidJSON }), /bad\/one.json/)
})

test('saves record packages and warn on version/order changes; missing definitions still reject restoration', async () => {
    await fixture({ a: { 'one.json': {} }, b: { 'one.json': {} } }).load()
    const state = createNewGameState(7), serialized = serializeGame(state)
    assert.deepEqual(JSON.parse(serialized).content_packages.map(pack => pack.id), ['cff', 'a', 'b'])
    assert.equal(restoreGame(state, serialized), null)
    ContentInfo.packages.reverse()
    assert.equal(restoreGame(state, serialized).code, 'CONTENT_CHANGED')
    ContentInfo.packages.reverse()
    ContentInfo.packages[1].version = '2.0'
    assert.equal(restoreGame(state, serialized).code, 'CONTENT_CHANGED')
    const legacy = JSON.parse(serialized)
    delete legacy.content_packages
    assert.equal(restoreGame(state, JSON.stringify(legacy)).code, 'CONTENT_CHANGED')
    game.importSave(serialized)
    assert.equal(game.getGameView().notice.code, 'CONTENT_CHANGED')
    const before = structuredClone(state)
    delete Buildings.bld_cotton_field
    assert.throws(() => restoreGame(state, serialized), /bld_cotton_field/)
    assert.deepEqual(state, before)
})
