// Проверка определений и аргументов операций работ без изменения данных.

import * as DefinitionValidation from "./definition.js"
import * as SelectorValidation from "./selectors.js"
import { getDefinition } from "../core/entities/registry.js"
import * as Json from "../utils/json.js"
import * as EffectValidation from "./effects.js"
import * as ModifierValidation from "./modifiers.js"
import * as IconValidation from "./icons.js"

// Определения в стеке проверки: ссылки эффектов на собственную работу допустимы.
const ValidatingJobs = new WeakSet()

/**
 * Проверяет безопасное целое с заданной нижней границей.
 * @param {number} value Число.
 * @param {string} field Имя поля для ошибки.
 * @param {number} [minimum=0] Нижняя граница.
 * @returns {void}
 */
export function validateJobInteger(value, field, minimum = 0)
{
	if (!Number.isSafeInteger(value) || value < minimum)
	{
		throw new Error(`${field}: ожидалось безопасное целое не меньше ${minimum}`)
	}
}

/**
 * Проверяет полное определение; пропущенные списки и начальные поля допускают значения по умолчанию.
 * @param {Object} job Определение.
 * @param {string} expected_mode permanent либо temporary.
 * @returns {void}
 */
export function validateJobDefinition(job, expected_mode)
{
	if (job && ValidatingJobs.has(job))
	{
		if (job.mode !== expected_mode)
		{
			throw new Error(`mode: ожидалось ${expected_mode}`)
		}
		return
	}
	try
	{
		if (!job || typeof job !== "object" || Array.isArray(job) || !Json.isJsonValue(job))
		{
			throw new Error("Ожидалось JSON-определение работы")
		}
		DefinitionValidation.validateIdentity(job)
		IconValidation.validateEntityIcons(job)
		DefinitionValidation.validateTags(job.tags)
		if (!["permanent", "temporary"].includes(expected_mode) || job.mode !== expected_mode)
		{
			throw new Error(`mode: ожидалось ${expected_mode}`)
		}
		ValidatingJobs.add(job)
		validateJobInteger(
			Object.hasOwn(job, "base_capacity") ? job.base_capacity : -1,
			"base_capacity",
			-1,
		)
		EffectValidation.validateEffectList(
			Object.hasOwn(job, "per_slave_effects") ? job.per_slave_effects : [],
		)
		ModifierValidation.validateModifierList(
			Object.hasOwn(job, "per_slave_modifiers") ? job.per_slave_modifiers : [],
		)
		if (Object.hasOwn(job, "production_required"))
		{
			validateJobInteger(job.production_required, "production_required", 1)
		}
		for (const field of ["production_gained", "paid_money", "assigned_slaves"])
		{
			if (Object.hasOwn(job, field))
			{
				validateJobInteger(job[field], field)
			}
		}
		EffectValidation.validateEffectList(
			Object.hasOwn(job, "on_complete_effects") ? job.on_complete_effects : [],
		)
		if (Object.hasOwn(job, "building_id"))
		{
			getDefinition("building", job.building_id)
		}
	}
	catch (error)
	{
		throw new Error(`Работа ${job?.id ?? "?"}: ${error.message}`, { cause: error })
	}
	finally
	{
		ValidatingJobs.delete(job)
	}
}

/**
 * Проверяет добавление и отклоняет уже завершённую временную работу.
 * @param {Object} job Defined-ссылка {definition_id} либо dynamic-определение.
 * @returns {void}
 */
export function validateJobAddition(job)
{
	if (job && Object.hasOwn(job, "definition_id") && Object.keys(job).length !== 1)
	{
		throw new Error(
			"Добавление принимает {definition_id} либо новое определение с исходным id, а не runtime-объект",
		)
	}
	if (!job || typeof job !== "object" || Array.isArray(job))
	{
		throw new Error("Ожидалась работа")
	}
	if (Object.keys(job).length === 1 && Object.hasOwn(job, "definition_id"))
	{
		const definition = getDefinition("job", job.definition_id)
		validateJobDefinition(definition, definition.mode)
		if ((definition.production_gained ?? 0) >= definition.production_required)
		{
			throw new Error("Начальный прогресс уже достиг цели")
		}
		return
	}
	validateJobDefinition(job, "temporary")
	if ((job.production_gained ?? 0) >= job.production_required)
	{
		throw new Error(`Работа ${job.id}: начальный прогресс уже достиг цели`)
	}
}

/**
 * Проверяет выбор по ID либо тегу и бюджет назначения; -1 означает всех свободных.
 * @param {Object} selector Объект с одним из id/definition_id/tag.
 * @param {number} amount Бюджет.
 * @returns {void}
 */
export function validateJobAssignment(selector, amount)
{
	SelectorValidation.validateEntitySelector(selector)
	validateJobInteger(amount, "amount", -1)
}
