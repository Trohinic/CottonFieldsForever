import assert from 'node:assert/strict'
import { mkdtemp, cp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { resolve, join, relative, isAbsolute, basename } from 'node:path'
import { createCreatorServer } from '../server.mjs'

export const root = resolve(import.meta.dirname, '../..')
export async function temporaryContent(run) {
    const directory = await mkdtemp(join(tmpdir(), 'cotton-creator-'))
    try { await cp(join(root, 'CottonCreator/content'), directory, { recursive: true }); return await run(directory) }
    finally {
        const rel = relative(tmpdir(), directory)
        assert.ok(!isAbsolute(rel) && !rel.startsWith('..') && basename(directory).startsWith('cotton-creator-'))
        await rm(directory, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 })
    }
}
export async function withServer(run) {
    return temporaryContent(async contentDir => {
        const server = createCreatorServer({ root, contentDir })
        await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
        const url = `http://127.0.0.1:${server.address().port}`
        try { return await run({ url, contentDir, server }) }
        finally { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)) }
    })
}
