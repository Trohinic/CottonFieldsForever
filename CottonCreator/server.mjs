import { createServer } from 'node:http'
import { readFile, writeFile, rename, unlink, realpath } from 'node:fs/promises'
import { createHash, randomUUID } from 'node:crypto'
import { resolve, relative, extname, sep, isAbsolute } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { kinds } from './schema.js'
import { readCatalog, printLiteral, parseLiteral } from './literals.js'
import { applyAction, rewriteReferences } from './model.js'

const projectRoot = resolve(fileURLToPath(new URL('..', import.meta.url)))
const loopback = host => ['localhost', '127.0.0.1', '[::1]'].includes(host)
const inside = (parent, path) => { const rel = relative(parent, path); return rel === '' || (!isAbsolute(rel) && !rel.startsWith(`..${sep}`) && rel !== '..') }

export async function loadContent(contentDir) {
    const catalogs = {}, files = {}, supplements = {}, hash = createHash('sha256')
    const specs = { ...kinds, starting_setup: { file: 'starting_setup.js', exportName: 'StartingSetup' }, concepts: { file: 'concepts.js', exportName: 'Concepts' } }
    for (const [kind, spec] of Object.entries(specs)) {
        const path = resolve(contentDir, spec.file)
        if (!inside(await realpath(contentDir), await realpath(path))) throw new Error('Файл контента находится вне content')
        const source = await readFile(path, 'utf8')
        const parsed = readCatalog(source, spec.exportName)
        if (!parsed.value || typeof parsed.value !== 'object' || Array.isArray(parsed.value)) throw new Error(`${spec.file}: ожидался каталог`)
        if (Object.hasOwn(kinds, kind)) catalogs[kind] = parsed.value
        files[kind] = { path, source, start: parsed.start, end: parsed.end, value: parsed.value }
        for (const match of source.matchAll(/export\s+const\s+(\w+)\s*=\s*/g)) {
            if (Object.hasOwn(kinds, kind) && match[1] === spec.exportName) continue
            const start = match.index + match[0].length
            if (source[start] === '{' || source[start] === '[') supplements[`${spec.file}:${match[1]}`] = parseLiteral(source, start, true).value
            else {
                const ref = /^structuredClone\(\w+\.([\w]+)\)/.exec(source.slice(start))
                if (ref) supplements[`${spec.file}:${match[1]}`] = { definition_id: ref[1] }
            }
        }
        hash.update(source)
    }
    return { catalogs, files, supplements, revision: hash.digest('hex') }
}

function rewriteModule(source, oldId, newId) {
    const replacements = []
    for (const match of source.matchAll(/export\s+const\s+\w+\s*=\s*/g)) {
        const start = match.index + match[0].length
        if (source[start] !== '{' && source[start] !== '[') continue
        const parsed = parseLiteral(source, start, true)
        const rewritten = rewriteReferences(parsed.value, oldId, newId)
        if (JSON.stringify(parsed.value) !== JSON.stringify(rewritten)) replacements.push({ start, end: parsed.end, value: printLiteral(rewritten) })
    }
    for (const entry of replacements.reverse()) source = source.slice(0, entry.start) + entry.value + source.slice(entry.end)
    return source.replace(new RegExp(`\\b(Jobs|Buildings|Events|Decisions|Statuses)\\.${oldId}\\b`, 'g'), `$1.${newId}`)
}

async function writeChanges(previous, catalogs, input) {
    const pending = []
    try {
        for (const [kind, file] of Object.entries(previous.files)) {
            let source = file.source
            if (Object.hasOwn(kinds, kind) && JSON.stringify(previous.catalogs[kind]) !== JSON.stringify(catalogs[kind])) source = source.slice(0, file.start) + printLiteral(catalogs[kind]) + source.slice(file.end)
            if (input.action === 'save' && input.originalId && input.originalId !== input.entity.id) source = rewriteModule(source, input.originalId, input.entity.id)
            if (source === file.source) continue
            const temporary = `${file.path}.${randomUUID()}.tmp`
            pending.push({ ...file, temporary })
            await writeFile(temporary, source, { encoding: 'utf8', flag: 'wx' })
        }
        const committed = []
        try {
            for (const file of pending) { await rename(file.temporary, file.path); committed.push(file) }
        } catch (error) {
            for (const file of committed) await writeFile(file.path, file.source, 'utf8')
            throw error
        }
    } finally {
        for (const file of pending) await unlink(file.temporary).catch(() => {})
    }
}

async function body(request) {
    if (!request.headers['content-type']?.startsWith('application/json')) throw new Error('Ожидался application/json')
    const chunks = []
    let length = 0
    for await (const chunk of request) {
        length += chunk.length
        if (length > 4 * 1024 * 1024) throw new Error('Слишком большой запрос')
        chunks.push(chunk)
    }
    return JSON.parse(Buffer.concat(chunks).toString('utf8'))
}

export function createCreatorServer({ root = projectRoot, contentDir = resolve(root, 'CottonCreator/content') } = {}) {
    let queue = Promise.resolve()
    const exclusive = task => { const operation = queue.then(task); queue = operation.catch(() => {}); return operation }
    return createServer(async (request, response) => {
        const json = (status, data) => { response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); response.end(JSON.stringify(data)) }
        try {
            const url = new URL(request.url, `http://${request.headers.host}`)
            if (!loopback(url.hostname)) return json(403, { error: 'Разрешён только локальный доступ' })
            const origin = request.headers.origin
            if (origin) {
                const parsed = new URL(origin)
                if (!loopback(parsed.hostname) || !['http:', 'https:'].includes(parsed.protocol)) return json(403, { error: 'Недопустимый источник запроса' })
                response.setHeader('Access-Control-Allow-Origin', origin)
                response.setHeader('Vary', 'Origin')
            }
            if (request.method === 'OPTIONS') {
                response.writeHead(204, { 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type' }); return response.end()
            }
            if (url.pathname === '/api/catalogs' && request.method === 'GET') {
                const data = await exclusive(() => loadContent(contentDir))
                return json(200, { catalogs: data.catalogs, supplements: data.supplements, revision: data.revision })
            }
            if (url.pathname === '/api/action' && request.method === 'POST') {
                const input = await body(request)
                const result = await exclusive(async () => {
                    const current = await loadContent(contentDir)
                    if (input.revision !== current.revision) { const error = new Error('Файлы изменились. Нажмите «Перечитать», затем повторите изменение.'); error.status = 409; throw error }
                    const catalogs = applyAction(current.catalogs, input)
                    await writeChanges(current, catalogs, input)
                    const updated = await loadContent(contentDir)
                    return { catalogs: updated.catalogs, supplements: updated.supplements, revision: updated.revision }
                })
                return json(200, result)
            }
            if (request.method !== 'GET' && request.method !== 'HEAD') return json(405, { error: 'Метод не поддерживается' })
            let pathname = decodeURIComponent(url.pathname)
            if (pathname === '/') pathname = '/CottonCreator/index.html'
            if (pathname.endsWith('/')) pathname += 'index.html'
            if (!['/CottonCreator/', '/src/', '/public/'].some(prefix => pathname.startsWith(prefix)) || pathname.split(/[\\/]/).some(part => part.startsWith('.'))) return json(404, { error: 'Файл не найден' })
            const path = resolve(root, `.${pathname}`)
            if (!inside(root, path) || !inside(await realpath(root), await realpath(path))) return json(403, { error: 'Недопустимый путь' })
            if (!['.html', '.js', '.css', '.png', '.svg', '.ico'].includes(extname(path))) return json(404, { error: 'Файл не найден' })
            const data = await readFile(path)
            response.writeHead(200, { 'Content-Type': ({ '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml' })[extname(path)] ?? 'image/x-icon', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' })
            response.end(request.method === 'HEAD' ? undefined : data)
        } catch (error) {
            json(error.status ?? (error.code === 'ENOENT' ? 404 : 400), { error: error.message })
        }
    })
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
    const port = Number(process.env.COTTON_CREATOR_PORT || 4317)
    const server = createCreatorServer()
    server.on('error', error => { console.error(`CottonCreator: ${error.message}`); process.exitCode = 1 })
    server.listen(port, '127.0.0.1', () => console.log(`CottonCreator: http://127.0.0.1:${port}/CottonCreator/\nКонтент: CottonCreator/content\nДля остановки нажмите Ctrl+C.`))
}
