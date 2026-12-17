import { Content, ContentInfo, installContent } from "./content.js"
import {
	readPackage,
	assemblePackages,
	readJSONAt,
	fetchJSON,
} from "./content_packages.js"
import { validateLoadedContent } from "../validation/content.js"

/** Сначала собрать и проверить весь набор, затем разрешить запуск игры. */
export async function loadGameContent({
	baseManifest = new URL("../content/manifest.json", import.meta.url),
	loadOrder = new URL("../../mods/load_order.json", import.meta.url),
	readJSON = fetchJSON,
} = {}) {
	const packs = [await readPackage(baseManifest, readJSON)]
	const order = await readJSONAt(new URL(loadOrder), readJSON)
	if (
		!Array.isArray(order) ||
		order.some(
			(folder) =>
				typeof folder !== "string" || !/^[a-zA-Z0-9_-]+$/.test(folder),
		) ||
		new Set(order).size !== order.length
	)
		throw new Error(
			`${loadOrder}: ожидался список уникальных имён папок модов (буквы, цифры, _ и -)`,
		)
	for (const folder of order) {
		const pack = await readPackage(
			new URL(`${folder}/manifest.json`, loadOrder),
			readJSON,
		)
		packs.push({ ...pack, folder })
	}
	const result = assemblePackages(packs)
	activateContent(result)
	return result
}

/** Ошибка проверки не оставляет частично заменённые каталоги. */
export function activateContent(result) {
	const previous = structuredClone({ catalogs: Content, ...ContentInfo })
	installContent(result)
	try {
		validateLoadedContent()
	} catch (error) {
		installContent(previous)
		throw error
	}
}
