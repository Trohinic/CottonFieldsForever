// Загруженные данные. Ссылки на каталоги сохраняются при смене пакетов.
export const Buildings = {}
export const Jobs = {}
export const Statuses = {}
export const Decisions = {}
export const Events = {}
export const Concepts = {}
export const IconPaths = {}
export const ModifierDefinitions = {}
export const StartingSetup = {}
export const Examples = {}

export const Content = {
	buildings: Buildings,
	jobs: Jobs,
	statuses: Statuses,
	decisions: Decisions,
	events: Events,
	concepts: Concepts,
	icons: IconPaths,
	modifiers: ModifierDefinitions,
	starting_setup: StartingSetup,
	examples: Examples,
}

// sources связывает ключ определения с файлом, overrides хранит порядок замен из модов.
export const ContentInfo = { packages: [], sources: {}, overrides: [] }

// Заменяет каталоги на месте и обновляет сведения о пакетах.
export function replaceCatalogContents(data)
{
	for (const [section, target] of Object.entries(Content))
	{
		for (const key of Object.keys(target))
		{
			delete target[key]
		}
		Object.defineProperties(target, Object.getOwnPropertyDescriptors(data.catalogs[section] ?? {}))
	}
	Object.assign(ContentInfo, {
		packages: data.packages ?? [],
		sources: data.sources ?? {},
		overrides: data.overrides ?? [],
	})
}

// Копирует метаданные активных пакетов.
export function getActivePackages()
{
	return structuredClone(ContentInfo.packages)
}
