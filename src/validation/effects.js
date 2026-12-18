// Минимальная проверка контрактов эффектов и всех вложенных ветвей до исполнения.

import * as SelectorValidation from "./selectors.js"
import { getDefinition } from "../core/entities/registry.js"
import * as Json from "../utils/json.js"
import * as JobValidation from "./jobs.js"
import * as IconValidation from "./icons.js"
import * as BuildingValidation from "./buildings.js"
import * as StatusValidation from "./statuses.js"
import * as ConditionValidation from "./conditions.js"
import * as EventValidation from "./events.js"
import * as Visibility from "../utils/primitive_visibility.js"

// Обязательные поля известных типов; ссылки и вложенные списки проверяются отдельно.
const EffectFields = {
	effct_changeMoney: { mode: "mode", amount: "number" },
	effct_changeStress: { mode: "mode", amount: "number" },
	effct_changeGrace: { mode: "mode", amount: "number" },
	effct_changeSlaves: { mode: "mode", amount: "number" },
	effct_changeJobProgress: { mode: "mode", amount: "number" },
	effct_changeStatusDuration: { mode: "mode", amount: "number" },
	effct_changeStatusVisibility: { visibility: "boolean" },
	effct_changeDecisionCooldown: { mode: "mode", amount: "number" },
	effct_addBuilding: { definition_id: "string", amount: "integer" },
	effct_startConctruction: { id: "string" },
	effct_addJob: {},
	effct_assignFreeSlaves: { amount: "integer" },
	effct_addStatus: {},
	effct_addDecision: {},
	effct_addEventToQueue: {},
	effct_setStatusDuration: { turns_left: "integer" },
	effct_setDecisionCooldown: { cooldown: "integer" },
	effct_removeBuilding: {},
	effct_removeJob: {},
	effct_removeStatus: {},
	effct_removeDecision: {},
	effct_setFlag: { flag: "string", value: "boolean" },
	effct_setData: { key: "string", value: "json" },
	effct_changeData: { key: "string", mode: "mode", amount: "number" },
	effct_randomChance: {
		chance: "number",
		success: "array",
		failure: "array",
	},
	effct_randomList: { options: "array" },
	effct_if: {},
}

/**
 * Проверяет значение поля без преобразования типов.
 * @param {*} value Значение.
 * @param {string} expected_type Ожидаемый тип.
 * @returns {boolean} Корректность.
 */
function matchesType(value, expected_type)
{
	if (expected_type === "tag")
	{
		return SelectorValidation.isTagSelector(value)
	}
	if (expected_type === "number")
	{
		return typeof value === "number" && Number.isFinite(value)
	}
	if (expected_type === "integer")
	{
		return Number.isSafeInteger(value)
	}
	if (expected_type === "mode")
	{
		return value === "add" || value === "multiply"
	}
	if (expected_type === "array")
	{
		return Array.isArray(value)
	}
	if (expected_type === "object")
	{
		return value !== null && typeof value === "object" && !Array.isArray(value)
	}
	if (expected_type === "json")
	{
		return Json.isJsonValue(value)
	}
	return typeof value === expected_type
}

/**
 * Проверяет минимальную форму dynamic-определения; полные схемы принадлежат системам.
 * @param {Object} definition Определение сущности.
 * @returns {void}
 */
function validateDynamicDefinition(definition)
{
	if (
		!matchesType(definition, "object") ||
		typeof definition.id !== "string" ||
		!definition.id ||
		definition.id === "self" ||
		!Array.isArray(definition.tags) ||
		!definition.tags.every(
			// Проверяет строковый тип тега встроенного объекта.
			(tag) => typeof tag === "string",
		) ||
		!Json.isJsonValue(definition)
	)
	{
		throw new Error("Ожидалось JSON-определение сущности с id и tags")
	}
	IconValidation.validateEntityIcons(definition)
}

/**
 * Проверяет выбор между defined-ID и dynamic-определением.
 * @param {Object} effect Эффект.
 * @param {string} field Поле dynamic-определения.
 * @param {string} kind Вид каталога.
 * @returns {void}
 */
function validateReference(effect, field, kind)
{
	if (Object.hasOwn(effect, "id"))
	{
		throw new Error("Добавление принимает definition_id, а не runtime id")
	}
	if (Object.hasOwn(effect, "definition_id") === Object.hasOwn(effect, field))
	{
		throw new Error(`Необходимо ровно одно из definition_id и ${field}`)
	}
	if (Object.hasOwn(effect, "definition_id"))
	{
		getDefinition(kind, effect.definition_id)
	}
	else
	{
		validateDynamicDefinition(effect[field])
	}
}

// Проверяет тип эффекта и его обязательные поля.
function validateEffectFields(effect)
{
	if (!matchesType(effect, "object"))
	{
		throw new Error("Ожидался объект эффекта")
	}
	Visibility.validateVisibility(effect)
	if (typeof effect.type !== "string" || !Object.hasOwn(EffectFields, effect.type))
	{
		throw new Error("Неизвестный тип эффекта")
	}
	for (const [field, expected_type] of Object.entries(EffectFields[effect.type]))
	{
		if (!Object.hasOwn(effect, field) || !matchesType(effect[field], expected_type))
		{
			throw new Error(`Некорректное поле ${field}, ожидалось ${expected_type}`)
		}
	}
}

// Проверяет селекторы и параметры операций со зданиями.
function validateEffectTargets(effect)
{
	if (
		[
			"effct_changeJobProgress",
			"effct_changeStatusDuration",
			"effct_changeDecisionCooldown",
		].includes(effect.type)
	)
	{
		SelectorValidation.validateEntitySelector(effect)
	}
	if (
		[
			"effct_setStatusDuration",
			"effct_removeStatus",
			"effct_changeStatusVisibility",
			"effct_removeJob",
			"effct_removeBuilding",
			"effct_removeDecision",
			"effct_setDecisionCooldown",
		].includes(effect.type)
	)
	{
		SelectorValidation.validateEntitySelector(effect)
	}
	if (effect.type === "effct_removeBuilding" && Object.hasOwn(effect, "amount"))
	{
		BuildingValidation.validateBuildingInteger(effect.amount, "amount")
	}
	if (effect.type === "effct_addBuilding")
	{
		BuildingValidation.validateBuildingDefinition(getDefinition("building", effect.definition_id))
		if (effect.amount < 0)
		{
			throw new Error("amount не может быть отрицательным")
		}
	}
	if (effect.type === "effct_startConctruction")
	{
		BuildingValidation.validateBuildingDefinition(getDefinition("building", effect.id))
		if (
			Object.hasOwn(effect, "production_cost") &&
			(!Number.isSafeInteger(effect.production_cost) || effect.production_cost <= 0)
		)
		{
			throw new Error("production_cost должен быть положительным безопасным целым")
		}
	}
}

// Проверяет ссылки, встроенные определения и таймеры.
function validateEntityOperation(effect)
{
	if (effect.type === "effct_addJob")
	{
		validateReference(effect, "job", "job")
		JobValidation.validateJobAddition(effect.job ?? { definition_id: effect.definition_id })
	}
	if (effect.type === "effct_assignFreeSlaves")
	{
		JobValidation.validateJobAssignment(effect, effect.amount)
	}
	if (effect.type === "effct_addStatus")
	{
		validateReference(effect, "status", "active_status")
		StatusValidation.validateStatusAddition(
			effect.status ?? { definition_id: effect.definition_id },
			effect.turns,
		)
		if (
			Object.hasOwn(effect, "turns") &&
			(!Number.isSafeInteger(effect.turns) || effect.turns < -1 || effect.turns === 0)
		)
		{
			throw new Error("Некорректный срок turns")
		}
	}
	if (effect.type === "effct_addDecision")
	{
		validateReference(effect, "decision", "decision")
	}
	if (effect.type === "effct_addEventToQueue")
	{
		validateReference(effect, "event", "event")
		EventValidation.validateEventAddition(
			Object.hasOwn(effect, "event")
				? { event: effect.event }
				: { definition_id: effect.definition_id },
		)
	}
	if (effect.type === "effct_setStatusDuration" && effect.turns_left < -1)
	{
		throw new Error("turns_left должен быть не меньше -1")
	}
	if (effect.type === "effct_setDecisionCooldown" && effect.cooldown < 0)
	{
		throw new Error("cooldown не может быть отрицательным")
	}
}

// Проверяет все ветви, включая те, которые могут не выполниться.
function validateEffectBranches(effect)
{
	if (effect.type === "effct_if")
	{
		const conditions = Array.isArray(effect.condition) ? effect.condition : [effect.condition]
		for (const condition of conditions)
		{
			ConditionValidation.validateConditionTree(condition)
		}
		validateEffectList(Array.isArray(effect.then) ? effect.then : [effect.then])
		if (Object.hasOwn(effect, "else"))
		{
			validateEffectList(Array.isArray(effect.else) ? effect.else : [effect.else])
		}
	}
	if (effect.type === "effct_randomChance")
	{
		if (effect.chance < 0 || effect.chance > 100)
		{
			throw new Error("chance должен быть от 0 до 100")
		}
		validateEffectList(effect.success)
		validateEffectList(effect.failure)
	}
	if (effect.type === "effct_randomList")
	{
		for (const option of effect.options)
		{
			if (!matchesType(option, "object") || !matchesType(option.weight, "number"))
			{
				throw new Error("Ожидалась ветвь с конечным числовым weight")
			}
			validateEffectList(option.effects)
		}
	}
}

/**
 * Проверяет один эффект, рекурсивно обходя также невыбранные ветви.
 * Игровые ограничения текущего состояния проверяет операция при исполнении.
 * @param {Object} effect Эффект.
 * @returns {void}
 */
export function validateEffect(effect)
{
	try
	{
		validateEffectFields(effect)
		validateEffectTargets(effect)
		validateEntityOperation(effect)
		validateEffectBranches(effect)
	}
	catch (error)
	{
		throw new Error(`${effect?.type ?? "effect"}: ${error.message}`, {
			cause: error,
		})
	}
}

/**
 * Проверяет весь список до первого исполнения.
 * @param {Object[]} effects Список эффектов.
 * @returns {void}
 */
export function validateEffectList(effects)
{
	if (!Array.isArray(effects))
	{
		throw new Error("Ожидался массив эффектов")
	}
	for (const effect of effects)
	{
		validateEffect(effect)
	}
}
