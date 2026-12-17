import assert from 'node:assert/strict'
import { mkdtemp, cp, rm, readFile, writeFile, mkdir } from 'node:fs/promises'
import { resolve, join, relative, isAbsolute, basename } from 'node:path'
import { createCreatorServer } from '../server.mjs'

export const root = resolve(import.meta.dirname, '../..')
export async function temporaryContent(run) {
    const temporaryRoot = join(root, '.tmp')
    await mkdir(temporaryRoot, { recursive: true })
    const directory = await mkdtemp(join(temporaryRoot, 'cotton-creator-'))
    try {
        await cp(join(root, 'CottonCreator/content'), directory, { recursive: true })
        const path = join(directory, 'icons.json')
        const data = JSON.parse(await readFile(path, 'utf8'))
        for (const icon of data.icons) icon.path = relative(directory, join(root, 'public/icons', icon.path.split('/').at(-1))).replaceAll('\\', '/')
        await writeFile(path, JSON.stringify(data))
        return await run(directory)
    }
    finally {
        const rel = relative(temporaryRoot, directory)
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
