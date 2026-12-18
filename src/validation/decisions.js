// Проверка авторских определений решений; проверка сохранений здесь не выполняется.

import * as DefinitionValidation from "./definition.js"
import * as Json from "../utils/json.js"
import * as IconValidation from "./icons.js"
import * as ConditionValidation from "./conditions.js"
import * as EffectValidation from "./effects.js"

// Проверяет срок ожидания решения.
export function validateDecisionCooldown(cooldown)
{
	if (!Number.isSafeInteger(cooldown) || cooldown < 0)
	{
		throw new Error("cooldown: ожидалось неотрицательное безопасное целое")
	}
}

// Общие поля, обязательные ограничения и необязательные списки условий/эффектов.
export function validateDecisionDefinition(definition)
{
	try
	{
		if (
			!definition ||
			typeof definition !== "object" ||
			Array.isArray(definition) ||
			!Json.isJsonValue(definition)
		)
		{
			throw new Error("Ожидалось JSON-определение решения")
		}
		DefinitionValidation.validateIdentity(definition)
		DefinitionValidation.validateTags(definition.tags)
		IconValidation.validateEntityIcons(definition)
		validateDecisionCooldown(definition.base_cooldown)
		if (!Number.isSafeInteger(definition.max_uses) || definition.max_uses < -1)
		{
			throw new Error("max_uses: ожидалось -1 или неотрицательное безопасное целое")
		}
		for (const field of ["is_visible_conditions", "take_conditions"])
		{
			const conditions = Object.hasOwn(definition, field) ? definition[field] : []
			if (!Array.isArray(conditions))
			{
				throw new Error(`${field}: ожидался массив условий`)
			}
			for (const condition of conditions)
			{
				ConditionValidation.validateConditionTree(condition)
			}
		}
		EffectValidation.validateEffectList(
			Object.hasOwn(definition, "take_effects") ? definition.take_effects : [],
		)
	}
	catch (error)
	{
		throw new Error(`Решение ${definition?.id ?? "?"}: ${error.message}`, { cause: error })
	}
}
