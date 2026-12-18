// Проверка определений и количеств зданий без изменения состояния.

import * as DefinitionValidation from "./definition.js"
import { getDefinition } from "../core/entities/registry.js"
import * as Json from "../utils/json.js"
import * as IconValidation from "./icons.js"
import * as ConditionValidation from "./conditions.js"
import * as EffectValidation from "./effects.js"
import * as ModifierValidation from "./modifiers.js"
import * as JobValidation from "./jobs.js"

// Определения в текущем стеке проверки; допускает ссылки эффектов на собственное здание.
const ValidatingBuildings = new WeakSet()

/**
 * Проверяет безопасное целое с нижней границей.
 * @param {number} value Проверяемое число.
 * @param {string} field Поле для сообщения ошибки.
 * @param {number} [minimum=0] Нижняя граница.
 * @returns {void}
 */
export function validateBuildingInteger(value, field, minimum = 0)
{
	if (!Number.isSafeInteger(value) || value < minimum)
	{
		throw new Error(`${field}: ожидалось безопасное целое не меньше ${minimum}`)
	}
}

/**
 * Проверяет все условия, включая невыполняемые вложенные ветви.
 * @param {Object[]} conditions Список условий.
 * @returns {void}
 */
function validateBuildingConditions(conditions)
{
	ConditionValidation.validateConditionList(conditions)
	for (const condition of conditions)
	{
		ConditionValidation.validateCondition(condition)
		if (condition.type === "cond_any" || condition.type === "cond_all")
		{
			validateBuildingConditions(condition.conditions)
		}
		if (condition.type === "cond_not")
		{
			validateBuildingConditions([condition.condition])
		}
	}
}

/**
 * Проверяет полное defined-определение, его примитивы и связанные постоянные работы.
 * Пропущенные списки означают []; прежнее поле max_amount отклоняется.
 * @param {Object} building Определение здания.
 * @returns {void}
 */
export function validateBuildingDefinition(building)
{
	if (!building || typeof building !== "object" || Array.isArray(building))
	{
		throw new Error("Ожидалось определение здания")
	}
	if (ValidatingBuildings.has(building))
	{
		return
	}
	ValidatingBuildings.add(building)
	try
	{
		if (!Json.isJsonValue(building))
		{
			throw new Error("Здание должно быть JSON-совместимым")
		}
		DefinitionValidation.validateIdentity(building)
		if (Object.hasOwn(building, "max_amount"))
		{
			throw new Error("Используйте base_max_amount вместо max_amount")
		}
		IconValidation.validateEntityIcons(building)
		DefinitionValidation.validateTags(building.tags)
		validateBuildingInteger(building.cost_money, "cost_money")
		validateBuildingInteger(building.cost_production, "cost_production", 1)
		validateBuildingInteger(building.base_max_amount, "base_max_amount", -1)
		for (const field of ["is_visible_conditions", "construction_conditions"])
		{
			validateBuildingConditions(building[field] === undefined ? [] : building[field])
		}
		for (const field of ["upkeep_effects", "on_turn_effects", "on_construction_finished_effects"])
		{
			EffectValidation.validateEffectList(building[field] === undefined ? [] : building[field])
		}
		ModifierValidation.validateModifierList(
			building.modifiers === undefined ? [] : building.modifiers,
		)
		validateLinkedJobs(building.job_ids)
	}
	catch (error)
	{
		throw new Error(`Здание ${building.id ?? "?"}: ${error.message}`, { cause: error })
	}
	finally
	{
		ValidatingBuildings.delete(building)
	}
}

// Каждая постоянная работа здания должна существовать и встречаться только один раз.
function validateLinkedJobs(job_ids = [])
{
	if (
		!Array.isArray(job_ids) ||
		!job_ids.every(
			// Проверяет строковый ID связанной работы.
			(id) => typeof id === "string",
		) ||
		new Set(job_ids).size !== job_ids.length
	)
	{
		throw new Error("job_ids: ожидался массив уникальных ID работ")
	}
	for (const id of job_ids)
	{
		JobValidation.validateJobDefinition(getDefinition("job", id), "permanent")
	}
}
