/** Чтение пакетов без исполнения кода. readJSON можно заменить файловым адаптером. */
export const sections = ['buildings', 'jobs', 'statuses', 'decisions', 'events', 'concepts', 'icons', 'modifiers', 'examples', 'starting_setup']
export const kindSections = { building: 'buildings', job: 'jobs', active_status: 'statuses', decision: 'decisions', event: 'events' }
export const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value)

export async function fetchJSON(url) {
    const response = await fetch(url, { cache: 'no-store' })
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    return JSON.parse(await response.text())
}

export async function readJSONAt(url, readJSON) {
    try { return await readJSON(url) }
    catch (error) { throw new Error(`${url}: ${error.message}`, { cause: error }) }
}

export function packageFileURL(path, manifestURL) {
    if (typeof path !== 'string' || !path || path.includes('\\') || path.split('/').some(part => part === '..' || part === '.') || /[:?#%\u0000-\u001f]/.test(path) || path.startsWith('/') || !path.endsWith('.json')) throw new Error(`Недопустимый путь JSON-файла: ${path}`)
    return new URL(path, manifestURL)
}

export async function readPackage(manifestURL, readJSON = fetchJSON) {
    manifestURL = new URL(manifestURL)
    const manifest = await readJSONAt(manifestURL, readJSON)
    try {
        if (!isObject(manifest) || manifest.format_version !== 1) throw new Error('Ожидался manifest с format_version: 1')
        for (const key of ['id', 'name', 'version']) if (typeof manifest[key] !== 'string' || !manifest[key].trim()) throw new Error(`manifest.${key}: ожидалась непустая строка`)
        if (!Array.isArray(manifest.files) || new Set(manifest.files).size !== manifest.files.length) throw new Error('manifest.files: ожидался список уникальных путей')
        const catalogs = Object.fromEntries(sections.map(section => [section, Object.create(null)]))
        const sources = {}, files = []
        let hasSetup = false
        for (const name of manifest.files) {
            const url = packageFileURL(name, manifestURL)
            const data = await readJSONAt(url, readJSON)
            const source = `${manifest.id} / ${name}`
            if (!isObject(data)) throw new Error(`${source}: ожидался объект разделов`)
            for (const [section, entries] of Object.entries(data)) {
                if (!sections.includes(section)) throw new Error(`${source}: неизвестный раздел ${section}`)
                if (section === 'starting_setup') {
                    if (hasSetup || !isObject(entries)) throw new Error(`${source}: starting_setup должен быть единственным объектом в пакете`)
                    hasSetup = true
                    catalogs.starting_setup = entries
                    sources.starting_setup = source
                    continue
                }
                if (!Array.isArray(entries)) throw new Error(`${source}: ${section} должен быть массивом`)
                for (const entry of entries) {
                    if (!isObject(entry) || typeof entry.id !== 'string' || !entry.id.trim() || entry.id === 'self') throw new Error(`${source}: ${section}: ожидался объект с непустым id, отличным от self`)
                    if (Object.hasOwn(catalogs[section], entry.id)) throw new Error(`${source}: повтор ID ${section}.${entry.id} внутри пакета`)
                    catalogs[section][entry.id] = entry
                    sources[`${section}.${entry.id}`] = source
                }
            }
            files.push({ name, url: url.href, data })
        }
        return { manifest, manifestURL: manifestURL.href, catalogs, sources, files }
    } catch (error) { throw new Error(`${manifestURL}: ${error.message}`, { cause: error }) }
}

export function assemblePackages(packs) {
    const catalogs = Object.fromEntries(sections.map(section => [section, Object.create(null)]))
    const sources = {}, overrides = [], packages = [], ids = new Set()
    for (const pack of packs) {
        const { manifest } = pack
        if (ids.has(manifest.id)) throw new Error(`${pack.manifestURL}: повтор ID пакета ${manifest.id}`)
        ids.add(manifest.id)
        packages.push({ id: manifest.id, version: manifest.version, ...(pack.folder ? { folder: pack.folder } : {}) })
        for (const section of sections) {
            if (section === 'starting_setup') {
                if (pack.sources.starting_setup) {
                    if (sources.starting_setup) overrides.push({ key: section, previous: sources[section], source: pack.sources[section] })
                    catalogs[section] = structuredClone(pack.catalogs[section])
                    sources[section] = pack.sources[section]
                }
                continue
            }
            for (const [id, entry] of Object.entries(pack.catalogs[section])) {
                const key = `${section}.${id}`, source = pack.sources[key]
                if (sources[key]) overrides.push({ key, previous: sources[key], source })
                const value = structuredClone(entry)
                if (section === 'icons') {
                    if (typeof value.path !== 'string' || !value.path || /^(?:[a-z][a-z0-9+.-]*:|\/|\\)/i.test(value.path) || value.path.includes('\\')) throw new Error(`${source}: ${key}.path: ожидался относительный путь изображения`)
                    const url = new URL(value.path, pack.manifestURL), base = new URL(pack.manifestURL)
                    if (url.protocol !== base.protocol || url.host !== base.host) throw new Error(`${source}: ${key}.path: ожидался относительный путь изображения`)
                    catalogs[section][id] = url.href
                } else catalogs[section][id] = value
                sources[key] = source
            }
        }
    }
    return { catalogs, sources, packages, overrides }
}
