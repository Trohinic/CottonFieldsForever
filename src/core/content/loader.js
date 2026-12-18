import { Content, ContentInfo, replaceCatalogContents } from "./catalogs.js"
import * as ContentPackages from "./packages.js"
import * as ContentValidation from "../../validation/content.js"

// Загружает базовый пакет и моды по порядку, затем проверяет и подключает весь набор.
export async function loadGameContent({
	baseManifest: base_manifest = new URL("../../content/manifest.json", import.meta.url),
	loadOrder: load_order = new URL("../../../mods/load_order.json", import.meta.url),
	readJSON: readJson = ContentPackages.fetchJson,
} = {}) {
	const packs = [await ContentPackages.readPackage(base_manifest, readJson)]
	const order = await ContentPackages.readJsonWithContext(new URL(load_order), readJson)
	if (
		!Array.isArray(order) ||
		order.some(
			// Выявляет недопустимое имя каталога мода.
			(folder) => typeof folder !== "string" || !/^[a-zA-Z0-9_-]+$/.test(folder),
		) ||
		new Set(order).size !== order.length
	) {
		throw new Error(
			`${load_order}: ожидался список уникальных имён папок модов (буквы, цифры, _ и -)`,
		)
	}
	for (const folder of order) {
		const pack = await ContentPackages.readPackage(
			new URL(`${folder}/manifest.json`, load_order),
			readJson,
		)
		packs.push({ ...pack, folder })
	}
	const result = ContentPackages.assemblePackages(packs)
	validateAndActivateContent(result)
	return result
}

// Подключает новые каталоги и возвращает прежние при ошибке проверки.
export function validateAndActivateContent(result) {
	const previous = structuredClone({ catalogs: Content, ...ContentInfo })
	replaceCatalogContents(result)
	try {
		ContentValidation.validateLoadedContent()
	} catch (error) {
		replaceCatalogContents(previous)
		throw error
	}
}
