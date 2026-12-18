// Чистый сбор бонусов по текущему состоянию и их расчёт без округления и ограничений.

import { ModifierDefinitions } from "../../core/content/catalogs.js"
import { hasTag, resolveEntity } from "../../core/entities/registry.js"
import * as ModifierValidation from "../../validation/modifiers.js"
import * as BuildingModifierSources from "./sources/buildings.js"
import * as StatusModifierSources from "./sources/statuses.js"
import * as JobModifierSources from "./sources/jobs.js"

export { ModifierDefinitions }

/** @typedef {import("../../core/session/game_state.js").GameStateData} GameStateData */

/**
 * Собирает копии бонусов с расшифровкой источников; без цели учитывает только all у типов с тегами.
 * Работа не получает собственный бонус. Теги runtime-цели разрешаются через registry.
 * @param {GameStateData} state Состояние для чтения.
 * @param {string} modifier_type Тип modf_.
 * @param {Object|string} [target] Тег, определение цели либо runtime-ссылка соответствующего вида.
 * @returns {Object[]} Бонусы с modifier, source_kind, source_id, source_count и масштабированным amount.
 */
export function collectModifiers(state, modifier_type, target)
{
	const definition = ModifierValidation.validateModifierType(modifier_type)
	let target_definition
	if (definition.requires_tag && target !== undefined)
	{
		if (typeof target === "string")
		{
			target_definition = { tags: [target] }
		}
		else if (Array.isArray(target?.tags))
		{
			target_definition = target
		}
		else
		{
			target_definition = resolveEntity(definition.target_kind, target)
		}
	}
	const sources = [
		...BuildingModifierSources.getBuildingModifierSources(state),
		...StatusModifierSources.getStatusModifierSources(state),
		...JobModifierSources.getJobModifierSources(state),
	]
	const modifiers = []
	for (const source of sources)
	{
		const modifier = source.modifier
		if (modifier.type !== modifier_type)
		{
			continue
		}
		if (definition.requires_tag)
		{
			const matches =
				target_definition === undefined
					? hasTag({ tags: [] }, modifier.tag)
					: hasTag(target_definition, modifier.tag)
			if (!matches)
			{
				continue
			}
		}
		const is_own_job =
			definition.target_kind === "job" &&
			source.source_kind === "job" &&
			source.source_id === (typeof target === "object" ? target.id : target_definition?.id)
		if (is_own_job)
		{
			continue
		}
		modifiers.push({
			...source,
			...scaleModifier(modifier, source.source_count),
		})
	}
	return modifiers
}

/**
 * Вычисляет (база + сумма add) × произведение multiply × (100 + сумма add_procent) / 100.
 * База берётся только из каталога; игровые формулы используют полученный бонус самостоятельно.
 * @param {GameStateData} state Состояние для чтения.
 * @param {string} modifier_type Тип показателя.
 * @param {Object|string} [target] Тег, определение цели либо runtime-ссылка.
 * @returns {number} Бонус без округления, ограничения знака или диапазона.
 */
export function calculateModifiedValue(state, modifier_type, target)
{
	const definition = ModifierValidation.validateModifierType(modifier_type)
	let addition = 0
	let multiplier = 1
	let percentage = 0
	for (const modifier of collectModifiers(state, modifier_type, target))
	{
		if (modifier.mode === "add")
		{
			addition += modifier.amount
		}
		else if (modifier.mode === "multiply")
		{
			multiplier *= modifier.amount
		}
		else
		{
			percentage += modifier.amount
		}
	}
	return ((definition.default_base + addition) * multiplier * (100 + percentage)) / 100
}

/**
 * Масштабирует копию бонуса; система источника определяет source_count.
 * @param {Object} modifier Исходный бонус.
 * @param {number} source_count Неотрицательный масштаб источника.
 * @returns {Object} Копия с масштабированным amount.
 */
export function scaleModifier(modifier, source_count)
{
	ModifierValidation.validateModifier(modifier)
	ModifierValidation.validateSourceCount(source_count)
	const amount =
		modifier.mode === "multiply"
			? 1 + (modifier.amount - 1) * source_count
			: modifier.amount * source_count
	return { ...modifier, amount }
}
