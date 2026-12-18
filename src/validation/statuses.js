// Проверка определений, экземпляров и аргументов добавления статусов без изменения данных.

import * as DefinitionValidation from "./definition.js"
import { getDefinition } from "../core/entities/registry.js"
import * as Json from "../utils/json.js"
import * as IconValidation from "./icons.js"
import * as EffectValidation from "./effects.js"
import * as ModifierValidation from "./modifiers.js"

// Стек проверки: ссылки на собственное определение и цепочки статусов допустимы.
const ValidatingStatuses = new WeakSet()

/**
 * Проверяет срок; ноль допустим только для уже существующего экземпляра.
 * @param {number} turns Срок.
 * @param {boolean} [allow_zero=true] Разрешить истёкший срок.
 * @returns {void}
 */
export function validateStatusDuration(turns, allow_zero = true)
{
	if (!Number.isSafeInteger(turns) || turns < -1 || (!allow_zero && turns === 0))
	{
		throw new Error(
			"Некорректный срок статуса: ожидается -1 или положительное целое; ноль допустим только при изменении срока",
		)
	}
}

/**
 * Проверяет полное определение и вложенные примитивы; пропущенные списки пусты.
 * @param {Object} definition Определение.
 * @param {boolean} [allow_zero=false] Проверяется dynamic-экземпляр, а не новое определение.
 * @returns {void}
 */
export function validateStatusDefinition(definition, allow_zero = false)
{
	if (definition && ValidatingStatuses.has(definition))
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
			throw new Error("Ожидалось JSON-определение статуса")
		}
		DefinitionValidation.validateIdentity(definition)
		DefinitionValidation.validateTags(definition.tags)
		if (Object.hasOwn(definition, "is_visible") && typeof definition.is_visible !== "boolean")
		{
			throw new Error("is_visible: ожидалось boolean")
		}
		validateStatusDuration(
			Object.hasOwn(definition, "turns_left") ? definition.turns_left : -1,
			allow_zero,
		)
		IconValidation.validateEntityIcons(definition)
		ValidatingStatuses.add(definition)
		ModifierValidation.validateModifierList(
			Object.hasOwn(definition, "modifiers") ? definition.modifiers : [],
		)
		EffectValidation.validateEffectList(
			Object.hasOwn(definition, "on_turn_effects") ? definition.on_turn_effects : [],
		)
		EffectValidation.validateEffectList(
			Object.hasOwn(definition, "on_expire_effects") ? definition.on_expire_effects : [],
		)
	}
	catch (error)
	{
		throw new Error(`Статус ${definition?.id ?? "?"}: ${error.message}`, { cause: error })
	}
	finally
	{
		ValidatingStatuses.delete(definition)
	}
}

/**
 * Разрешает defined-ссылку либо проверяет dynamic-определение и ненулевой начальный срок.
 * @param {Object} status Ссылка {definition_id} или полное определение.
 * @param {number} [turns] Переопределённый срок.
 * @returns {Object} Проверенное определение.
 */
export function validateStatusAddition(status, turns)
{
	if (status && Object.hasOwn(status, "definition_id") && Object.keys(status).length !== 1)
	{
		throw new Error(
			"Добавление принимает {definition_id} либо новое определение с исходным id, а не runtime-объект",
		)
	}
	if (!status || typeof status !== "object" || Array.isArray(status))
	{
		throw new Error("Ожидался статус")
	}
	const definition =
		Object.keys(status).length === 1 && Object.hasOwn(status, "definition_id")
			? getDefinition("active_status", status.definition_id)
			: status
	validateStatusDefinition(definition)
	if (turns !== undefined)
	{
		validateStatusDuration(turns, false)
	}
	return definition
}

/**
 * Проверяет сериализованный экземпляр; id уникален, definition_id ссылается на исходное определение.
 * @param {Object} status Defined- или dynamic-экземпляр.
 * @returns {void}
 */
export function validateStatusInstance(status)
{
	if (!status || typeof status !== "object" || Array.isArray(status) || !Json.isJsonValue(status))
	{
		throw new Error("Ожидался JSON-экземпляр статуса")
	}
	if (
		typeof status.id !== "string" ||
		!status.id ||
		typeof status.definition_id !== "string" ||
		!status.definition_id
	)
	{
		throw new Error("Ожидались id и definition_id экземпляра")
	}
	validateStatusDuration(status.turns_left)
	if (Object.hasOwn(status, "is_visible") && typeof status.is_visible !== "boolean")
	{
		throw new Error("is_visible: ожидалось boolean")
	}
	if (Object.hasOwn(status, "tags"))
	{
		validateStatusDefinition(status, true)
	}
	else
	{
		validateStatusDefinition(getDefinition("active_status", status.definition_id))
	}
}
