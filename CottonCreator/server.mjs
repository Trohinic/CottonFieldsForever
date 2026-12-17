import { createServer } from 'node:http'
import { readFile, writeFile, rename, unlink, realpath, readdir } from 'node:fs/promises'
import { createHash, randomUUID } from 'node:crypto'
import { resolve, relative, extname, sep, isAbsolute } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { readPackage, assemblePackages, kindSections } from '../src/core/content_packages.js'
import { installContent } from '../src/core/content.js'
import { applyAction, rewriteReferences } from './model.js'

const projectRoot = resolve(fileURLToPath(new URL('..', import.meta.url)))
const loopback = host => ['localhost', '127.0.0.1', '[::1]'].includes(host)
const inside = (parent, path) => { const rel = relative(parent, path); return rel === '' || (!isAbsolute(rel) && !rel.startsWith(`..${sep}`) && rel !== '..') }

export async function loadContent(contentDir, inherited = []) {
    const hash = createHash('sha256')
    const readJSON = async url => {
        const path = fileURLToPath(url)
        const directory = [contentDir, ...inherited.map(pack => pack.directory)].find(dir => inside(resolve(dir), path))
        if (!directory || !inside(await realpath(directory), await realpath(path))) throw new Error('Файл контента находится вне пакета')
        const source = await readFile(path, 'utf8')
        hash.update(url.href).update(source)
        return JSON.parse(source)
    }
    const packs = []
    for (const pack of inherited) packs.push({ ...await readPackage(pathToFileURL(resolve(pack.directory, 'manifest.json')), readJSON), ...(pack.folder ? { folder: pack.folder } : {}) })
    const pack = await readPackage(pathToFileURL(resolve(contentDir, 'manifest.json')), readJSON)
    packs.push(pack)
    const runtime = assemblePackages(packs)
    installContent(runtime)
    const catalogs = Object.fromEntries(Object.entries(kindSections).map(([kind, section]) => [kind, runtime.catalogs[section]]))
    const supplements = { starting_setup: runtime.catalogs.starting_setup, concepts: runtime.catalogs.concepts, examples: runtime.catalogs.examples }
    return { catalogs, pack, supplements, runtime, revision: hash.digest('hex') }
}

async function writeChanges(previous, catalogs, input) {
    const documents = previous.pack.files.map(file => ({ path: fileURLToPath(file.url), source: JSON.stringify(file.data), data: structuredClone(file.data) }))
    const localEntry = (section, id) => documents.find(file => file.data[section]?.some?.(entry => entry.id === id))
    const section = kindSections[input.kind]
    if ((input.action === 'delete' || (input.action === 'save' && input.originalId && input.originalId !== input.entity.id)) && !localEntry(section, input.id ?? input.originalId)) throw new Error('Нельзя удалить или переименовать определение из другого пакета. Для изменения создайте переопределение с тем же ID.')
    if (input.action === 'save' && input.originalId && input.originalId !== input.entity.id) {
        for (const file of documents) file.data = rewriteReferences(file.data, input.originalId, input.entity.id)
    }
    for (const [kind, section] of Object.entries(kindSections)) {
        for (const id of Object.keys(previous.catalogs[kind])) {
            if (Object.hasOwn(catalogs[kind], id)) continue
            const file = localEntry(section, id)
            if (file) file.data[section] = file.data[section].filter(entry => entry.id !== id)
        }
        for (const [id, entry] of Object.entries(catalogs[kind])) {
            const explicitlySaved = ['save', 'restore'].includes(input.action) && input.kind === kind && input.entity?.id === id
            if (!explicitlySaved && JSON.stringify(previous.catalogs[kind][id]) === JSON.stringify(entry)) continue
            let file = localEntry(section, id) ?? documents.find(file => Array.isArray(file.data[section])) ?? documents[0]
            if (!file) {
                const path = fileURLToPath(new URL('content.json', previous.pack.manifestURL))
                try { await readFile(path); throw new Error('content.json уже существует вне manifest.files; добавьте его в manifest') }
                catch (error) { if (error.code !== 'ENOENT') throw error }
                file = { path, source: null, data: {} }
                documents.push(file)
                const manifestPath = fileURLToPath(previous.pack.manifestURL)
                documents.push({ path: manifestPath, source: JSON.stringify(previous.pack.manifest), data: { ...previous.pack.manifest, files: ['content.json'] } })
            }
            file.data[section] ??= []
            const index = file.data[section].findIndex(value => value.id === id)
            if (index < 0) file.data[section].push(entry)
            else file.data[section][index] = entry
        }
    }
    const pending = [], committed = []
    try {
        for (const file of documents) {
            if (JSON.stringify(file.data) === file.source) continue
            const original = file.source === null ? null : await readFile(file.path, 'utf8')
            const temporary = `${file.path}.${randomUUID()}.tmp`
            pending.push({ ...file, original, temporary })
            await writeFile(temporary, JSON.stringify(file.data, null, 2) + '\n', { encoding: 'utf8', flag: 'wx' })
        }
        try {
            for (const file of pending) { await rename(file.temporary, file.path); committed.push(file) }
        } catch (error) {
            for (const file of committed) {
                if (file.original === null) await unlink(file.path)
                else await writeFile(file.path, file.original, 'utf8')
            }
            throw error
        }
    } finally { for (const file of pending) await unlink(file.temporary).catch(() => {}) }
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
    async function packageOptions() {
        const options = [{ id: 'creator', name: 'Копия редактора', directory: contentDir, inherited: [] }, { id: 'game', name: 'Контент игры', directory: resolve(root, 'content'), inherited: [] }]
        const directories = await readdir(resolve(root, 'mods'), { withFileTypes: true }).catch(error => { if (error.code === 'ENOENT') return []; throw error })
        const order = JSON.parse(await readFile(resolve(root, 'mods/load_order.json'), 'utf8'))
        if (!Array.isArray(order)) throw new Error('mods/load_order.json: ожидался массив')
        for (const dir of directories) {
            if (!dir.isDirectory() || !/^[a-zA-Z0-9_-]+$/.test(dir.name)) continue
            const directory = resolve(root, 'mods', dir.name)
            if (!inside(await realpath(root), await realpath(directory))) throw new Error('Папка мода находится вне проекта')
            try { await readFile(resolve(directory, 'manifest.json')) }
            catch (error) { if (error.code === 'ENOENT') continue; throw error }
            const index = order.indexOf(dir.name)
            const earlier = index < 0 ? order : order.slice(0, index)
            if (earlier.some(folder => typeof folder !== 'string' || !/^[a-zA-Z0-9_-]+$/.test(folder))) throw new Error('Недопустимое имя папки в load_order.json')
            options.push({ id: `mod:${dir.name}`, name: `Мод: ${dir.name}`, directory, inherited: [{ directory: resolve(root, 'content') }, ...earlier.map(folder => ({ directory: resolve(root, 'mods', folder), folder }))] })
        }
        return options
    }
    function responseData(data) {
        const runtime = structuredClone(data.runtime)
        for (const [id, url] of Object.entries(runtime.catalogs.icons)) {
            const path = fileURLToPath(url)
            if (!inside(root, path)) throw new Error(`Иконка ${id} находится вне проекта`)
            runtime.catalogs.icons[id] = '/' + relative(root, path).split(sep).map(encodeURIComponent).join('/')
        }
        return { catalogs: data.catalogs, supplements: data.supplements, runtime, revision: data.revision }
    }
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
            if (url.pathname === '/api/packages' && request.method === 'GET') return json(200, (await packageOptions()).map(({ id, name }) => ({ id, name })))
            const selected = url.pathname.startsWith('/api/') ? (await packageOptions()).find(pack => pack.id === (url.searchParams.get('package') ?? 'creator')) : null
            if (url.pathname.startsWith('/api/') && !selected) return json(404, { error: 'Пакет не найден' })
            if (url.pathname === '/api/catalogs' && request.method === 'GET') {
                const data = await exclusive(() => loadContent(selected.directory, selected.inherited))
                return json(200, responseData(data))
            }
            if (url.pathname === '/api/action' && request.method === 'POST') {
                const input = await body(request)
                const result = await exclusive(async () => {
                    const current = await loadContent(selected.directory, selected.inherited)
                    if (input.revision !== current.revision) { const error = new Error('Файлы изменились. Нажмите «Перечитать», затем повторите изменение.'); error.status = 409; throw error }
                    const source = structuredClone(current.catalogs)
                    // После удаления переопределения снова видна версия из предыдущего пакета.
                    if (input.action === 'restore' && input.entity && Object.hasOwn(kindSections, input.kind) && !Object.hasOwn(current.pack.catalogs[kindSections[input.kind]], input.entity.id)) delete source[input.kind][input.entity.id]
                    const catalogs = applyAction(source, input)
                    await writeChanges(current, catalogs, input)
                    const updated = await loadContent(selected.directory, selected.inherited)
                    return responseData(updated)
                })
                return json(200, result)
            }
            if (request.method !== 'GET' && request.method !== 'HEAD') return json(405, { error: 'Метод не поддерживается' })
            let pathname = decodeURIComponent(url.pathname)
            if (pathname === '/') pathname = '/CottonCreator/index.html'
            if (pathname.endsWith('/')) pathname += 'index.html'
            if (pathname !== '/index.html' && !['/CottonCreator/', '/src/', '/public/', '/content/', '/mods/'].some(prefix => pathname.startsWith(prefix)) || pathname.split(/[\\/]/).some(part => part.startsWith('.'))) return json(404, { error: 'Файл не найден' })
            const path = resolve(root, `.${pathname}`)
            if (!inside(root, path) || !inside(await realpath(root), await realpath(path))) return json(403, { error: 'Недопустимый путь' })
            if (!['.html', '.js', '.css', '.png', '.svg', '.ico', '.json', '.webp', '.jpg', '.jpeg'].includes(extname(path))) return json(404, { error: 'Файл не найден' })
            const data = await readFile(path)
            response.writeHead(200, { 'Content-Type': ({ '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml', '.json': 'application/json; charset=utf-8', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg' })[extname(path)] ?? 'image/x-icon', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' })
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
