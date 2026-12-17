/** Загруженные данные. Ссылки на каталоги сохраняются при смене пакетов. */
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
export const ContentInfo = { packages: [], sources: {}, overrides: [] }

export function installContent(data) {
	for (const [section, target] of Object.entries(Content)) {
		for (const key of Object.keys(target)) delete target[key]
		Object.defineProperties(
			target,
			Object.getOwnPropertyDescriptors(data.catalogs[section] ?? {}),
		)
	}
	Object.assign(ContentInfo, {
		packages: data.packages ?? [],
		sources: data.sources ?? {},
		overrides: data.overrides ?? [],
	})
}

export function getContentPackages() {
	return structuredClone(ContentInfo.packages)
}
