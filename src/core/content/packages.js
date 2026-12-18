// Чтение пакетов без исполнения кода. readJson можно заменить файловым адаптером.
// Порядок обхода разделов при сборке пакетов.
export const CONTENT_SECTIONS = [
	"buildings",
	"jobs",
	"statuses",
	"decisions",
	"events",
	"concepts",
	"icons",
	"modifiers",
	"examples",
	"starting_setup",
]

// Связывает вид сущности в селекторе с именем каталога.
export const KIND_SECTIONS = {
	building: "buildings",
	job: "jobs",
	active_status: "statuses",
	decision: "decisions",
	event: "events",
}
// Отличает объект от массива и null.
export const isObject = (value) =>
	value !== null && typeof value === "object" && !Array.isArray(value)

// Запрашивает JSON без кэша и проверяет HTTP-статус.
export async function fetchJson(url)
{
	const response = await fetch(url, { cache: "no-store" })
	if (!response.ok)
	{
		throw new Error(`HTTP ${response.status}`)
	}
	return JSON.parse(await response.text())
}

// Добавляет URL к ошибке чтения JSON.
export async function readJsonWithContext(url, readJson)
{
	try
	{
		return await readJson(url)
	}
	catch (error)
	{
		throw new Error(`${url}: ${error.message}`, { cause: error })
	}
}

// Проверяет путь JSON и строит URL относительно манифеста.
export function resolvePackageFileUrl(path, manifest_url)
{
	if (
		typeof path !== "string" ||
		!path ||
		path.includes("\\") ||
		path.split("/").some(
			// Ищет сегменты . и .. в пути.
			(part) => part === ".." || part === ".",
		) ||
		/[:?#%\u0000-\u001f]/.test(path) ||
		path.startsWith("/") ||
		!path.endsWith(".json")
	)
	{
		throw new Error(`Недопустимый путь JSON-файла: ${path}`)
	}
	return new URL(path, manifest_url)
}

// Проверяет формат манифеста и список файлов.
function validateManifest(manifest)
{
	if (!isObject(manifest) || manifest.format_version !== 1)
	{
		throw new Error("Ожидался manifest с format_version: 1")
	}
	for (const key of ["id", "name", "version"])
	{
		if (typeof manifest[key] !== "string" || !manifest[key].trim())
		{
			throw new Error(`manifest.${key}: ожидалась непустая строка`)
		}
	}
	if (!Array.isArray(manifest.files) || new Set(manifest.files).size !== manifest.files.length)
	{
		throw new Error("manifest.files: ожидался список уникальных путей")
	}
}

// Добавляет разделы одного файла и отклоняет повторные ID внутри пакета.
function addFileSections(data, source, catalogs, sources)
{
	if (!isObject(data))
	{
		throw new Error(`${source}: ожидался объект разделов`)
	}
	for (const [section, entries] of Object.entries(data))
	{
		if (!CONTENT_SECTIONS.includes(section))
		{
			throw new Error(`${source}: неизвестный раздел ${section}`)
		}
		if (section === "starting_setup")
		{
			if (Object.hasOwn(sources, "starting_setup") || !isObject(entries))
			{
				throw new Error(`${source}: starting_setup должен быть единственным объектом в пакете`)
			}

			catalogs.starting_setup = entries
			sources.starting_setup = source
			continue
		}
		if (!Array.isArray(entries))
		{
			throw new Error(`${source}: ${section} должен быть массивом`)
		}
		for (const entry of entries)
		{
			if (
				!isObject(entry) ||
				typeof entry.id !== "string" ||
				!entry.id.trim() ||
				entry.id === "self"
			)
			{
				throw new Error(`${source}: ${section}: ожидался объект с непустым id, отличным от self`)
			}
			if (Object.hasOwn(catalogs[section], entry.id))
			{
				throw new Error(`${source}: повтор ID ${section}.${entry.id} внутри пакета`)
			}
			catalogs[section][entry.id] = entry
			sources[`${section}.${entry.id}`] = source
		}
	}
}

// Читает манифест и указанные в нём файлы.
export async function readPackage(manifest_url, readJson = fetchJson)
{
	manifest_url = new URL(manifest_url)
	const manifest = await readJsonWithContext(manifest_url, readJson)
	try
	{
		validateManifest(manifest)
		const catalogs = Object.fromEntries(
			CONTENT_SECTIONS.map(
				// Создаёт пустой раздел одного пакета.
				(section) => [section, Object.create(null)],
			),
		)
		const sources = {},
			files = []
		for (const name of manifest.files)
		{
			const url = resolvePackageFileUrl(name, manifest_url)
			const data = await readJsonWithContext(url, readJson)
			const source = `${manifest.id} / ${name}`
			addFileSections(data, source, catalogs, sources)
			files.push({ name, url: url.href, data })
		}
		return {
			manifest,
			manifestURL: manifest_url.href,
			catalogs,
			sources,
			files,
		}
	}
	catch (error)
	{
		throw new Error(`${manifest_url}: ${error.message}`, { cause: error })
	}
}

// Разрешает путь иконки в пределах источника манифеста.
function resolveIconUrl(value, manifest_url, source, key)
{
	if (
		typeof value.path !== "string" ||
		!value.path ||
		/^(?:[a-z][a-z0-9+.-]*:|\/|\\)/i.test(value.path) ||
		value.path.includes("\\")
	)
	{
		throw new Error(`${source}: ${key}.path: ожидался относительный путь изображения`)
	}
	const url = new URL(value.path, manifest_url),
		base = new URL(manifest_url)
	if (url.protocol !== base.protocol || url.host !== base.host)
	{
		throw new Error(`${source}: ${key}.path: ожидался относительный путь изображения`)
	}
	return url.href
}

// Объединяет пакеты по порядку и учитывает замены определений.
export function assemblePackages(packs)
{
	const catalogs = Object.fromEntries(
		CONTENT_SECTIONS.map(
			// Создаёт пустой раздел объединённого каталога.
			(section) => [section, Object.create(null)],
		),
	)
	const sources = {},
		overrides = [],
		packages = [],
		ids = new Set()
	for (const pack of packs)
	{
		const { manifest } = pack
		if (ids.has(manifest.id))
		{
			throw new Error(`${pack.manifestURL}: повтор ID пакета ${manifest.id}`)
		}
		ids.add(manifest.id)
		packages.push({
			id: manifest.id,
			version: manifest.version,
			...(pack.folder ? { folder: pack.folder } : {}),
		})
		for (const section of CONTENT_SECTIONS)
		{
			if (section === "starting_setup")
			{
				if (pack.sources.starting_setup)
				{
					if (sources.starting_setup)
					{
						overrides.push({
							key: section,
							previous: sources[section],
							source: pack.sources[section],
						})
					}
					catalogs[section] = structuredClone(pack.catalogs[section])
					sources[section] = pack.sources[section]
				}
				continue
			}
			for (const [id, entry] of Object.entries(pack.catalogs[section]))
			{
				const key = `${section}.${id}`,
					source = pack.sources[key]
				if (sources[key])
				{
					overrides.push({ key, previous: sources[key], source })
				}
				const value = structuredClone(entry)
				catalogs[section][id] =
					section === "icons" ? resolveIconUrl(value, pack.manifestURL, source, key) : value
				sources[key] = source
			}
		}
	}
	return { catalogs, sources, packages, overrides }
}
