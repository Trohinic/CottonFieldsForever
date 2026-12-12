/** Проверка определений и аргументов операций работ без изменения данных. */

import { getDefinition } from "../core/registry.js"
import { isJsonValue } from "../utils/json.js"
import { validateEffectList } from "./effects.js"
import { validateModifierList } from "./modifiers.js"
import { validateEntityIcons } from "./icons.js"

/**
 * Проверяет безопасное целое с заданной нижней границей.
 * @param {number} value Число.
 * @param {string} field Имя поля для ошибки.
 * @param {number} [minimum=0] Нижняя граница.
 * @returns {void}
 */
export function validateJobInteger(value, field, minimum = 0) {
	if (!Number.isSafeInteger(value) || value < minimum) {
		throw new Error(`${field}: ожидалось безопасное целое не меньше ${minimum}`)
	}
}

/**
 * Проверяет полное определение; пропущенные списки и начальные поля допускают значения по умолчанию.
 * @param {Object} job Определение.
 * @param {string} expected_mode permanent либо temporary.
 * @returns {void}
 */
export function validateJobDefinition(job, expected_mode) {
	try {
		if (!job || typeof job !== "object" || Array.isArray(job) || !isJsonValue(job)) {
			throw new Error("Ожидалось JSON-определение работы")
		}
		for (const field of ["id", "name", "description"]) {
			if (typeof job[field] !== "string" || (field === "id" && !job[field])) throw new Error(`${field}: ожидалась строка`)
		}
		validateEntityIcons(job)
		if (!Array.isArray(job.tags) || !job.tags.every((tag) => typeof tag === "string")) throw new Error("tags: ожидался массив строк")
		if (!["permanent", "temporary"].includes(expected_mode) || job.mode !== expected_mode) throw new Error(`mode: ожидалось ${expected_mode}`)
		validateJobInteger(Object.hasOwn(job, "base_capacity") ? job.base_capacity : -1, "base_capacity", -1)
		validateEffectList(Object.hasOwn(job, "per_slave_effects") ? job.per_slave_effects : [])
		validateModifierList(Object.hasOwn(job, "per_slave_modifiers") ? job.per_slave_modifiers : [])
		if (job.mode === "temporary") {
			validateJobInteger(job.production_required, "production_required", 1)
			for (const field of ["production_gained", "paid_money", "assigned_slaves"]) {
				if (Object.hasOwn(job, field)) validateJobInteger(job[field], field)
			}
			validateEffectList(Object.hasOwn(job, "on_complete_effects") ? job.on_complete_effects : [])
			if (Object.hasOwn(job, "building_id")) getDefinition("building", job.building_id)
		}
	} catch (error) {
		throw new Error(`Работа ${job?.id ?? "?"}: ${error.message}`, { cause: error })
	}
}

/**
 * Проверяет добавление и отклоняет уже завершённую временную работу.
 * @param {Object} job Defined-ссылка {id} либо dynamic-определение.
 * @returns {void}
 */
export function validateJobAddition(job) {
	if (!job || typeof job !== "object" || Array.isArray(job)) throw new Error("Ожидалась работа")
	if (Object.keys(job).length === 1 && Object.hasOwn(job, "id")) {
		validateJobDefinition(getDefinition("job", job.id), "permanent")
		return
	}
	validateJobDefinition(job, "temporary")
	if ((job.production_gained ?? 0) >= job.production_required) throw new Error(`Работа ${job.id}: начальный прогресс уже достиг цели`)
}

/**
 * Проверяет выбор по ID либо тегу и бюджет назначения; -1 означает всех свободных.
 * @param {Object} selector Объект с одним из id/tag.
 * @param {number} amount Бюджет.
 * @returns {void}
 */
export function validateJobAssignment(selector, amount) {
	if (!selector || typeof selector !== "object" || Array.isArray(selector)) throw new Error("Ожидался выбор работы по id либо tag")
	if (Object.hasOwn(selector, "id") === Object.hasOwn(selector, "tag")) throw new Error("Необходимо ровно одно из id и tag")
	const field = Object.hasOwn(selector, "id") ? "id" : "tag"
	if (typeof selector[field] !== "string" || !selector[field]) throw new Error(`${field}: ожидалась непустая строка`)
	validateJobInteger(amount, "amount", -1)
}
