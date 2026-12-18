// Проверка событий и всех вариантов ответа до выполнения эффектов.

import * as DefinitionValidation from "./definition.js"
import { getDefinition } from "../core/entities/registry.js"
import * as Json from "../utils/json.js"
import * as IconValidation from "./icons.js"
import * as ConditionValidation from "./conditions.js"
import * as EffectValidation from "./effects.js"

// Ссылки на себя и циклические цепочки каталожных событий допустимы.
const ValidatingEvents = new WeakSet()

// Проверяет условия события.
function validateConditions(conditions, field)
{
	if (!Array.isArray(conditions))
	{
		throw new Error(`${field}: ожидался массив условий`)
	}
	for (const condition of conditions)
	{
		ConditionValidation.validateConditionTree(condition)
	}
}

// Проверяет уникальность ответов и наличие варианта без условий.
function validateEventOptions(definition)
{
	if (!Array.isArray(definition.options) || definition.options.length === 0)
	{
		throw new Error("options: необходим хотя бы один безусловный ответ")
	}
	const ids = new Set()
	let unconditional = false
	ValidatingEvents.add(definition)
	for (const option of definition.options)
	{
		if (!option || typeof option !== "object" || Array.isArray(option))
		{
			throw new Error("Ожидался объект ответа")
		}
		// ID ответа локален для события. Здесь self допустим как обычный ключ.
		for (const field of ["id", "name", "description"])
		{
			if (typeof option[field] !== "string" || (field === "id" && !option.id))
			{
				throw new Error(`Ответ: ${field}: ожидалась строка`)
			}
		}
		if (ids.has(option.id))
		{
			throw new Error(`Повторный id ответа: ${option.id}`)
		}
		ids.add(option.id)
		if (Object.hasOwn(option, "no_tooltip") && typeof option.no_tooltip !== "boolean")
		{
			throw new Error("Ответ: no_tooltip: ожидалось boolean")
		}
		const conditions = Object.hasOwn(option, "conditions") ? option.conditions : []
		const visibility = Object.hasOwn(option, "is_visible_conditions")
			? option.is_visible_conditions
			: []
		validateConditions(conditions, "conditions ответа")
		validateConditions(visibility, "is_visible_conditions ответа")
		if (conditions.length === 0 && visibility.length === 0)
		{
			unconditional = true
		}
		EffectValidation.validateEffectList(option.effects)
	}
	if (!unconditional)
	{
		throw new Error("Необходим хотя бы один безусловный ответ")
	}
}

// Проверяет структуру события, ответы и доступность.
export function validateEventDefinition(definition)
{
	if (definition && ValidatingEvents.has(definition))
	{
		return
	}
	try
	{
		if (
			!definition ||
			typeof definition !== "object" ||
			Array.isArray(definition) ||
			!Json.isJsonValue(definition)
		)
		{
			throw new Error("Ожидалось JSON-определение события")
		}
		DefinitionValidation.validateIdentity(definition)
		DefinitionValidation.validateTags(definition.tags)
		IconValidation.validateEntityIcons(definition)
		if (typeof definition.weight !== "number" || !Number.isFinite(definition.weight))
		{
			throw new Error("weight: ожидалось конечное число")
		}
		if (!Number.isSafeInteger(definition.base_cooldown) || definition.base_cooldown < 0)
		{
			throw new Error("base_cooldown: ожидалось неотрицательное безопасное целое")
		}
		if (!Number.isSafeInteger(definition.max_uses) || definition.max_uses < -1)
		{
			throw new Error("max_uses: ожидалось -1 или неотрицательное безопасное целое")
		}
		if (
			Object.hasOwn(definition, "grace_change") &&
			!Number.isSafeInteger(definition.grace_change)
		)
		{
			throw new Error("grace_change: ожидалось безопасное целое")
		}
		validateConditions(definition.conditions, "conditions")
		validateEventOptions(definition)
	}
	catch (error)
	{
		throw new Error(`Событие ${definition?.id ?? "?"}: ${error.message}`, {
			cause: error,
		})
	}
	finally
	{
		ValidatingEvents.delete(definition)
	}
}

// Разрешает ровно одну defined-ссылку либо полное dynamic-определение.
export function validateEventAddition(reference)
{
	if (
		!reference ||
		typeof reference !== "object" ||
		Array.isArray(reference) ||
		Object.keys(reference).length !== 1 ||
		Object.hasOwn(reference, "definition_id") === Object.hasOwn(reference, "event")
	)
	{
		throw new Error("Событие: ожидается ровно одно из definition_id и event")
	}
	const definition = Object.hasOwn(reference, "event")
		? reference.event
		: getDefinition("event", reference.definition_id)
	validateEventDefinition(definition)
	if (Object.hasOwn(reference, "definition_id") && definition.id !== reference.definition_id)
	{
		throw new Error(`Событие ${reference.definition_id}: id не совпадает с ключом каталога`)
	}
	return definition
}
