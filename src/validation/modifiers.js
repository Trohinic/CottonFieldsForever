// Проверка типов, полей и масштаба модификаторов без изменения данных и выполнения формул.

import * as SelectorValidation from "./selectors.js"
import { ModifierDefinitions } from "../core/content/catalogs.js"
import * as Visibility from "../utils/primitive_visibility.js"

/**
 * Проверяет известность типа и числовую базу каталога.
 * @param {string} modifier_type Тип modf_.
 * @returns {Object} Запись каталога.
 */
export function validateModifierType(modifier_type)
{
	if (typeof modifier_type !== "string" || !Object.hasOwn(ModifierDefinitions, modifier_type))
	{
		throw new Error(`Неизвестный тип модификатора: ${modifier_type}`)
	}
	const definition = ModifierDefinitions[modifier_type]
	Visibility.validateVisibility(definition)
	if (!Number.isFinite(definition.default_base))
	{
		throw new Error(`${modifier_type}: default_base должен быть конечным числом`)
	}
	return definition
}

/**
 * Проверяет обязательные поля; отрицательные amount и множители разрешены.
 * @param {Object} modifier Проверяемый бонус.
 * @returns {void}
 */
export function validateModifier(modifier)
{
	if (!modifier || typeof modifier !== "object" || Array.isArray(modifier))
	{
		throw new Error("Ожидался объект модификатора")
	}
	const definition = validateModifierType(modifier.type)
	Visibility.validateVisibility(modifier)
	if (!["add", "multiply", "add_procent"].includes(modifier.mode))
	{
		throw new Error(`${modifier.type}: недопустимый mode: ${modifier.mode}`)
	}
	if (!Number.isFinite(modifier.amount))
	{
		throw new Error(`${modifier.type}: amount должен быть конечным числом`)
	}
	if (definition.requires_tag && !SelectorValidation.isTagSelector(modifier.tag))
	{
		throw new Error(`${modifier.type}: обязателен tag (строка или непустой массив)`)
	}
	if (Object.hasOwn(modifier, "tag") && !SelectorValidation.isTagSelector(modifier.tag))
	{
		throw new Error(`${modifier.type}: tag должен быть строкой или непустым массивом`)
	}
}

/**
 * Проверяет весь список, включая бонусы других типов и тегов.
 * @param {Object[]} modifiers Список бонусов источника.
 * @returns {void}
 */
export function validateModifierList(modifiers)
{
	if (!Array.isArray(modifiers))
	{
		throw new Error("Ожидался массив модификаторов")
	}
	for (const modifier of modifiers)
	{
		validateModifier(modifier)
	}
}

/**
 * Проверяет масштаб; дробные значения разрешены для будущих правил систем.
 * @param {number} source_count Масштаб источника.
 * @returns {void}
 */
export function validateSourceCount(source_count)
{
	if (!Number.isFinite(source_count) || source_count < 0)
	{
		throw new Error("Масштаб источника должен быть конечным неотрицательным числом")
	}
}
