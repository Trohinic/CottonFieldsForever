// Версионированный JSON, именованные слоты localStorage и данные для файлового обмена.
import { GameRules } from "../constants.js"
import * as GameStateValidation from "../../validation/game_state.js"
import { getActivePackages } from "../content/catalogs.js"

// Проверяет состояние и формирует JSON версии сохранения.
export function serializeGame(state, metadata = {})
{
	GameStateValidation.validateGameState(state)
	return JSON.stringify({
		...metadata,
		version: GameRules.SAVE_VERSION,
		content_packages: getActivePackages(),
		state,
	})
}

// Разбирает и проверяет состояние и метаданные файла.
export function parseSave(serialized_save)
{
	if (typeof serialized_save !== "string")
	{
		throw new Error("Сохранение должно быть строкой JSON")
	}
	const save = JSON.parse(serialized_save)
	if (!save || save.version !== GameRules.SAVE_VERSION)
	{
		throw new Error("Неизвестная версия сохранения")
	}
	GameStateValidation.validateGameState(save.state)
	if (
		save.content_packages !== undefined &&
		(!Array.isArray(save.content_packages) ||
			save.content_packages.some(
				// Выявляет некорректную запись пакета.
				(pack) =>
					!pack ||
					typeof pack.id !== "string" ||
					typeof pack.version !== "string" ||
					(pack.folder !== undefined && typeof pack.folder !== "string"),
			))
	)
	{
		throw new Error("Неверный список пакетов контента в сохранении")
	}
	if (
		Object.hasOwn(save, "saved_at") &&
		(typeof save.saved_at !== "string" || !Number.isFinite(Date.parse(save.saved_at)))
	)
	{
		throw new Error("Неверная дата сохранения")
	}
	if (Object.hasOwn(save, "name") && (typeof save.name !== "string" || !save.name.trim()))
	{
		throw new Error("Неверное имя сохранения")
	}
	return save
}

// Сначала полная проверка; затем замена полей с сохранением ссылки на объект.
export function restoreGame(state, serialized_save)
{
	const save = parseSave(serialized_save)
	const restored = save.state
	for (const key of Object.keys(state))
	{
		delete state[key]
	}
	Object.defineProperties(state, Object.getOwnPropertyDescriptors(restored))
	return getSaveContentWarning(save)
}

// Формирует предупреждение о составе пакетов.
export function getSaveContentWarning(save)
{
	const current = getActivePackages()
	// Готовит последовательность полей пакетов для сравнения.
	const getPackageIdentities = (packs) =>
		packs.map(
			// Оставляет ID, версию и каталог пакета.
			({ id, version, folder }) => ({ id, version, ...(folder ? { folder } : {}) }),
		)
	if (
		save.content_packages === undefined ||
		JSON.stringify(getPackageIdentities(save.content_packages)) !==
			JSON.stringify(getPackageIdentities(current))
	)
	{
		return {
			code: "CONTENT_CHANGED",
			message:
				save.content_packages === undefined
					? "В сохранении нет сведений о пакетах контента. Совместимость проверена, загрузка разрешена."
					: "Состав, версии или порядок пакетов контента изменились. Совместимость проверена, загрузка разрешена.",
		}
	}
	return null
}
