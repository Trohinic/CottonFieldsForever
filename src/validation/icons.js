// Общая проверка имён иконок сущностей и вариантов ответа без зависимости от UI.

import { IconPaths } from "../core/content/catalogs.js"

/**
 * Проверяет упорядоченный массив ключей; отсутствие и пустой массив означают отсутствие иконок.
 * @param {string[]} [icon=[]] Ключи словаря.
 * @returns {void}
 */
export function validateIconList(icon = [])
{
	if (!Array.isArray(icon))
	{
		throw new Error("icon: ожидался массив имён иконок")
	}
	for (const name of icon)
	{
		if (typeof name !== "string" || !Object.hasOwn(IconPaths, name))
		{
			throw new Error(`icon: неизвестная иконка ${String(name)}`)
		}
	}
}

/**
 * Проверяет иконки определения и его вариантов ответа, не изменяя данные.
 * @param {Object} definition Определение сущности либо ответа.
 * @returns {void}
 */
export function validateEntityIcons(definition)
{
	if (Object.hasOwn(definition, "icons"))
	{
		throw new Error("Поле icons не поддерживается; используйте icon: []")
	}
	validateIconList(definition.icon)
	if (Array.isArray(definition.options))
	{
		for (const option of definition.options)
		{
			if (option && typeof option === "object")
			{
				validateEntityIcons(option)
			}
		}
	}
}
