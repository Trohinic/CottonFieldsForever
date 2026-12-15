/** Проверка авторских определений решений; проверка сохранений здесь не выполняется. */

import { isJsonValue } from "../utils/json.js"
import { validateEntityIcons } from "./icons.js"
import { validateConditionTree } from "./conditions.js"
import { validateEffectList } from "./effects.js"

export function validateDecisionCooldown(cooldown) {
	if (!Number.isSafeInteger(cooldown) || cooldown < 0)
		throw new Error("cooldown: ожидалось неотрицательное безопасное целое")
}

/** Общие поля, обязательные ограничения и необязательные списки условий/эффектов. */
export function validateDecisionDefinition(definition) {
	try {
		if (!definition || typeof definition !== "object" || Array.isArray(definition) || !isJsonValue(definition))
			throw new Error("Ожидалось JSON-определение решения")
		for (const field of ["id", "name", "description"]) {
			if (typeof definition[field] !== "string" || (field === "id" && (!definition.id || definition.id === "self")))
				throw new Error(`${field}: ожидалась строка`)
		}
		if (!Array.isArray(definition.tags) || !definition.tags.every((tag) => typeof tag === "string"))
			throw new Error("tags: ожидался массив строк")
		validateEntityIcons(definition)
		validateDecisionCooldown(definition.base_cooldown)
		if (!Number.isSafeInteger(definition.max_uses) || definition.max_uses < -1)
			throw new Error("max_uses: ожидалось -1 или неотрицательное безопасное целое")
		for (const field of ["is_visible_conditions", "take_conditions"]) {
			const conditions = Object.hasOwn(definition, field) ? definition[field] : []
			if (!Array.isArray(conditions)) throw new Error(`${field}: ожидался массив условий`)
			for (const condition of conditions) validateConditionTree(condition)
		}
		validateEffectList(Object.hasOwn(definition, "take_effects") ? definition.take_effects : [])
	} catch (error) {
		throw new Error(`Решение ${definition?.id ?? "?"}: ${error.message}`, { cause: error })
	}
}
