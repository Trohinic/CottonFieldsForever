/** Версионированный JSON, именованные слоты localStorage и данные для файлового обмена. */
import { GameRules } from "../core/constants.js"
import { validateGameState } from "../validation/game_state.js"
import { getCalendarDate } from "./other.js"
import { getContentPackages } from "../core/content.js"

const SLOT_PREFIX = `${GameRules.SAVE_KEY}:`

export function serializeGame(state, metadata = {}) {
	validateGameState(state)
	return JSON.stringify({
		...metadata,
		version: GameRules.SAVE_VERSION,
		content_packages: getContentPackages(),
		state,
	})
}

export function parseSave(serialized_save) {
	if (typeof serialized_save !== "string")
		throw new Error("Сохранение должно быть строкой JSON")
	const save = JSON.parse(serialized_save)
	if (!save || save.version !== GameRules.SAVE_VERSION)
		throw new Error("Неизвестная версия сохранения")
	validateGameState(save.state)
	if (save.content_packages !== undefined && (!Array.isArray(save.content_packages) || save.content_packages.some(pack => !pack || typeof pack.id !== 'string' || typeof pack.version !== 'string' || (pack.folder !== undefined && typeof pack.folder !== 'string'))))
		throw new Error('Неверный список пакетов контента в сохранении')
	if (
		Object.hasOwn(save, "saved_at") &&
		(typeof save.saved_at !== "string" ||
			!Number.isFinite(Date.parse(save.saved_at)))
	)
		throw new Error("Неверная дата сохранения")
	if (
		Object.hasOwn(save, "name") &&
		(typeof save.name !== "string" || !save.name.trim())
	)
		throw new Error("Неверное имя сохранения")
	return save
}

/** Сначала полная проверка; затем замена полей с сохранением ссылки на объект. */
export function restoreGame(state, serialized_save) {
	const save = parseSave(serialized_save)
	const restored = save.state
	for (const key of Object.keys(state)) delete state[key]
	Object.defineProperties(state, Object.getOwnPropertyDescriptors(restored))
	return getSaveContentWarning(save)
}

export function getSaveContentWarning(save) {
	const current = getContentPackages()
	const identity = packs => packs.map(({ id, version, folder }) => ({ id, version, ...(folder ? { folder } : {}) }))
	if (save.content_packages === undefined || JSON.stringify(identity(save.content_packages)) !== JSON.stringify(identity(current))) return {
		code: 'CONTENT_CHANGED',
		message: save.content_packages === undefined
			? 'В сохранении нет сведений о пакетах контента. Совместимость проверена, загрузка разрешена.'
			: 'Состав, версии или порядок пакетов контента изменились. Совместимость проверена, загрузка разрешена.',
	}
	return null
}

export function createSaveName(state, now = new Date()) {
	const date = getCalendarDate(state.turn)
	return `${date.year}-${String(date.month).padStart(2, "0")} — ${now.toISOString()}`
}

function validateSlotKey(key) {
	if (typeof key !== "string" || !key.trim())
		throw new Error("Укажите непустое имя слота")
}

export function saveToStorage(
	state,
	slot_key,
	storage = globalThis.localStorage,
) {
	validateSlotKey(slot_key)
	const key =
		slot_key === GameRules.AUTOSAVE_KEY ? slot_key : SLOT_PREFIX + slot_key
	storage.setItem(
		key,
		serializeGame(state, {
			name: slot_key,
			saved_at: new Date().toISOString(),
		}),
	)
}

export function loadFromStorage(
	state,
	slot_key,
	storage = globalThis.localStorage,
) {
	validateSlotKey(slot_key)
	const key =
		slot_key === GameRules.AUTOSAVE_KEY ? slot_key : SLOT_PREFIX + slot_key
	const serialized = storage.getItem(key)
	if (serialized === null) throw new Error("Сохранение не найдено")
	return restoreGame(state, serialized)
}

/** Удаляет только игровой слот; чтение/проверка содержимого не нужны даже для повреждённого JSON. */
export function removeStorageSave(slot_name, storage = globalThis.localStorage) {
	validateSlotKey(slot_name)
	storage.removeItem(slot_name === GameRules.AUTOSAVE_KEY ? slot_name : SLOT_PREFIX + slot_name)
}

/** Повреждённые слоты остаются на месте и помечаются is_valid: false. */
export function listStorageSaves(storage = globalThis.localStorage) {
	const slots = []
	for (let index = 0; index < storage.length; index++) {
		const key = storage.key(index)
		if (key !== GameRules.AUTOSAVE_KEY && !key?.startsWith(SLOT_PREFIX))
			continue
		const name =
			key === GameRules.AUTOSAVE_KEY ? key : key.slice(SLOT_PREFIX.length)
		try {
			const save = parseSave(storage.getItem(key))
			slots.push({
				name,
				is_autosave: key === GameRules.AUTOSAVE_KEY,
				saved_at: save.saved_at ?? null,
				turn: save.state.turn,
				date: getCalendarDate(save.state.turn),
				is_valid: true,
				content_warning: getSaveContentWarning(save),
			})
		} catch (error) {
			slots.push({
				name,
				is_autosave: key === GameRules.AUTOSAVE_KEY,
				is_valid: false,
				error: error.message,
			})
		}
	}
	return slots
}

/** API вызывает только после завершения перехода месяца, включая цепочку событий. */
export function shouldAutosave(state) {
	return (
		state.phase === "player" &&
		state.turn > 0 &&
		getCalendarDate(state.turn).month === 1
	)
}
