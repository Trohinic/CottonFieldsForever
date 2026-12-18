// Общий счётчик runtime-сущностей; определения контента не изменяются.

import * as Calendar from "../../utils/calendar.js"

/**
 * Выдаёт уникальный ID и исходный definition_id. Удаление сущностей не возвращает номера.
 * @param {Object} state Основное состояние с turn и id_counter.
 * @param {string} definition_id Исходный ID определения.
 * @returns {{id: string, definition_id: string}} Идентификаторы нового экземпляра.
 */
export function createEntityIdentity(state, definition_id)
{
	if (typeof definition_id !== "string" || !definition_id || definition_id === "self")
	{
		throw new Error("definition_id: ожидалась непустая строка, отличная от self")
	}
	if (
		!Number.isSafeInteger(state.id_counter) ||
		state.id_counter < 0 ||
		!Number.isSafeInteger(state.id_counter + 1)
	)
	{
		throw new Error("id_counter: переполнение или некорректный счётчик")
	}
	const date = Calendar.getCalendarDate(state.turn)
	const number = state.id_counter + 1
	const month = String(date.month).padStart(2, "0")
	const id = `${definition_id}_${date.year}_${month}_${number}`
	const collections = ["jobs", "buildings", "active_statuses", "event_queue", "event_history"]
	if (
		collections.some(
			// Проверяет занятость ID в коллекции состояния.
			(key) =>
				state[key]?.some(
					// Сравнивает ID экземпляра с кандидатом.
					(entity) => entity.id === id,
				),
		)
	)
	{
		throw new Error(`Повторный runtime ID: ${id}; проверьте id_counter`)
	}
	state.id_counter = number
	return { id, definition_id }
}

/**
 * Проверяет глобальную уникальность runtime ID и согласованность общего счётчика после JSON.
 * Не заменяет полную проверку контента и сохранений.
 * @param {Object} state Состояние с массивами runtime-сущностей.
 * @returns {void}
 */
export function validateEntityIdentities(state)
{
	if (!Number.isSafeInteger(state.id_counter) || state.id_counter < 0)
	{
		throw new Error("id_counter: ожидалось неотрицательное целое")
	}
	const ids = new Set()
	const numbers = new Set()
	for (const key of ["jobs", "buildings", "active_statuses", "event_queue", "event_history"])
	{
		if (!Array.isArray(state[key]))
		{
			throw new Error(`${key}: ожидался массив`)
		}
		for (const entity of state[key])
		{
			if (
				!entity ||
				typeof entity.id !== "string" ||
				typeof entity.definition_id !== "string" ||
				!entity.definition_id ||
				entity.definition_id === "self" ||
				!entity.id.startsWith(entity.definition_id + "_")
			)
			{
				throw new Error("Ожидались runtime id и исходный definition_id")
			}
			const suffix = entity.id.slice(entity.definition_id.length + 1)
			const match = /^(\d+)_(0[1-9]|1[0-2])_([1-9]\d*)$/.exec(suffix)
			const number = match ? Number(match[3]) : NaN
			if (!Number.isSafeInteger(number) || number > state.id_counter)
			{
				throw new Error("ID не соответствует формату или id_counter")
			}
			if (ids.has(entity.id) || numbers.has(number))
			{
				throw new Error("Повторный runtime ID или номер общего счётчика")
			}
			ids.add(entity.id)
			numbers.add(number)
		}
	}
}
