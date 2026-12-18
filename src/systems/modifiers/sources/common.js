// Подготовка независимых записей для расшифровки бонусов; политика масштаба остаётся у системы.

import * as ModifierValidation from "../../../validation/modifiers.js"

/**
 * Проверяет бонусы источника и копирует данные без изменения определения.
 * @param {Object[]} modifiers Бонусы из определения.
 * @param {string} source_kind Вид источника в registry.
 * @param {string} source_id ID источника.
 * @param {number} source_count Масштаб, выбранный системой.
 * @returns {Object[]} Записи для общего сборщика; нулевой источник пропускается.
 */
export function createModifierSources(modifiers, source_kind, source_id, source_count)
{
	try
	{
		ModifierValidation.validateModifierList(modifiers)
		ModifierValidation.validateSourceCount(source_count)
		if (source_count === 0)
		{
			return []
		}
		return modifiers.map(
			// Копирует модификатор с метаданными источника.
			(modifier) => ({
				modifier: { ...modifier },
				source_kind,
				source_id,
				source_count,
			}),
		)
	}
	catch (error)
	{
		throw new Error(`Источник ${source_kind} ${source_id}: ${error.message}`, { cause: error })
	}
}
