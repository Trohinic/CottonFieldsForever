// Чистое масштабирование списков эффектов по общему контракту Effects.md.

import * as EffectValidation from "../../validation/effects.js"

/**
 * Копирует эффект и масштабирует числовое действие либо шанс; вложенные награды сохраняет.
 * @param {Object} effect Исходный эффект.
 * @param {number} scale Конечный неотрицательный масштаб.
 * @returns {Object} Независимая копия.
 */
export function scaleEffect(effect, scale)
{
	EffectValidation.validateEffect(effect)
	if (!Number.isFinite(scale) || scale < 0)
	{
		throw new Error("Некорректный масштаб эффекта")
	}
	const scaled = structuredClone(effect)
	const numeric_types = [
		"effct_changeMoney",
		"effct_changeData",
		"effct_changeStress",
		"effct_changeGrace",
		"effct_changeSlaves",
		"effct_changeJobProgress",
		"effct_changeStatusDuration",
		"effct_changeDecisionCooldown",
	]
	if (numeric_types.includes(effect.type))
	{
		scaled.amount =
			effect.mode === "multiply" ? 1 + (effect.amount - 1) * scale : effect.amount * scale
		if (!Number.isFinite(scaled.amount))
		{
			throw new Error("Переполнение масштаба эффекта")
		}
	}
	else if (effect.type === "effct_randomChance")
	{
		scaled.chance = Math.min(100, Math.max(0, effect.chance * scale))
	}
	return scaled
}
