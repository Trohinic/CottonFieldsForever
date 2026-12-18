// Именованные слоты и автосохранение в хранилище браузера.
import { GameRules } from "../constants.js"
import * as Calendar from "../../utils/calendar.js"
import * as SaveSerialization from "./serialization.js"
const SLOT_PREFIX = `${GameRules.SAVE_KEY}:`
// Составляет имя слота из игровой даты и времени записи.
export function createSaveName(state, now = new Date())
{
	const date = Calendar.getCalendarDate(state.turn)
	return `${date.year}-${String(date.month).padStart(2, "0")} — ${now.toISOString()}`
}

// Проверяет непустой ключ слота.
function validateSlotKey(key)
{
	if (typeof key !== "string" || !key.trim())
	{
		throw new Error("Укажите непустое имя слота")
	}
}

// Записывает проверенное сохранение в хранилище.
export function saveToStorage(state, slot_key, storage = globalThis.localStorage)
{
	validateSlotKey(slot_key)
	const key = slot_key === GameRules.AUTOSAVE_KEY ? slot_key : SLOT_PREFIX + slot_key
	storage.setItem(
		key,
		SaveSerialization.serializeGame(state, {
			name: slot_key,
			saved_at: new Date().toISOString(),
		}),
	)
}

// Восстанавливает состояние из слота.
export function loadFromStorage(state, slot_key, storage = globalThis.localStorage)
{
	validateSlotKey(slot_key)
	const key = slot_key === GameRules.AUTOSAVE_KEY ? slot_key : SLOT_PREFIX + slot_key
	const serialized = storage.getItem(key)
	if (serialized === null)
	{
		throw new Error("Сохранение не найдено")
	}
	return SaveSerialization.restoreGame(state, serialized)
}

// Удаляет только игровой слот; чтение/проверка содержимого не нужны даже для повреждённого JSON.
export function deleteStorageSlot(slot_name, storage = globalThis.localStorage)
{
	validateSlotKey(slot_name)
	storage.removeItem(slot_name === GameRules.AUTOSAVE_KEY ? slot_name : SLOT_PREFIX + slot_name)
}

// Повреждённые слоты остаются на месте и помечаются is_valid: false.
export function listStorageSaves(storage = globalThis.localStorage)
{
	const slots = []
	for (let index = 0; index < storage.length; index++)
	{
		const key = storage.key(index)
		if (key !== GameRules.AUTOSAVE_KEY && !key?.startsWith(SLOT_PREFIX))
		{
			continue
		}
		const name = key === GameRules.AUTOSAVE_KEY ? key : key.slice(SLOT_PREFIX.length)
		try
		{
			const save = SaveSerialization.parseSave(storage.getItem(key))
			slots.push({
				name,
				is_autosave: key === GameRules.AUTOSAVE_KEY,
				saved_at: save.saved_at ?? null,
				turn: save.state.turn,
				date: Calendar.getCalendarDate(save.state.turn),
				is_valid: true,
				content_warning: SaveSerialization.getSaveContentWarning(save),
			})
		}
		catch (error)
		{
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
