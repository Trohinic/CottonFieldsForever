// Проверка схемы условий и селекторов истории без выполнения вложенных веток.

import * as SelectorValidation from "./selectors.js"
import * as Json from "../utils/json.js"
import * as Calendar from "../utils/calendar.js"
import * as Visibility from "../utils/primitive_visibility.js"

// Обязательные поля условий; остальные поля не влияют на проверку.
const ConditionFields = {
	cond_any: { conditions: "array" },
	cond_all: { conditions: "array" },
	cond_not: { condition: "object" },
	cond_moneyAtLeast: { amount: "number" },
	cond_moneyBelow: { amount: "number" },
	cond_slavesAtLeast: { amount: "number" },
	cond_slavesBelow: { amount: "number" },
	cond_stressAtLeast: { amount: "number" },
	cond_stressBelow: { amount: "number" },
	cond_graceAtLeast: { amount: "number" },
	cond_graceBelow: { amount: "number" },
	cond_yearIs: { year: "integer" },
	cond_yearAtLeast: { year: "integer" },
	cond_yearBelow: { year: "integer" },
	cond_seasonIs: { season: "string" },
	cond_monthIs: { month: "string" },
	cond_hasBuilding: { tag: "tag" },
	cond_hasBuildingsAtLeast: { tag: "tag", amount: "number" },
	cond_hasFlag: { flag: "string" },
	cond_hasStatus: { tag: "tag" },
	cond_hasJob: { tag: "tag" },
	cond_jobHasSlavesAtLeast: { tag: "tag", amount: "number" },
	cond_dataIs: { key: "string", value: "json" },
	cond_dataAtLeast: { key: "string", value: "number" },
	cond_dataBelow: { key: "string", value: "number" },
	cond_eventOptionIs: { definition_id: "string", option_id: "string" },
	cond_eventOccurred: {},
	cond_eventOccurredAtLeastAgo: { turns: "integer" },
}

/**
 * Проверяет обязательные поля без обхода невыполняемых веток.
 * @param {Object} condition Проверяемое условие.
 * @returns {void}
 */
export function validateCondition(condition)
{
	if (!condition || typeof condition !== "object" || Array.isArray(condition))
	{
		throw new Error("Ожидался объект условия с полем type")
	}
	Visibility.validateVisibility(condition)
	if (typeof condition.type !== "string" || !Object.hasOwn(ConditionFields, condition.type))
	{
		throw new Error(`Неизвестный тип условия: ${condition.type}`)
	}
	for (const [field, expected_type] of Object.entries(ConditionFields[condition.type]))
	{
		const value = condition[field]
		let is_valid = Object.hasOwn(condition, field)
		if (expected_type === "tag")
		{
			is_valid = is_valid && SelectorValidation.isTagSelector(value)
		}
		else if (expected_type === "number")
		{
			is_valid = is_valid && typeof value === "number" && Number.isFinite(value)
		}
		else if (expected_type === "integer")
		{
			is_valid = is_valid && Number.isSafeInteger(value)
		}
		else if (expected_type === "array")
		{
			is_valid = is_valid && Array.isArray(value)
		}
		else if (expected_type === "object")
		{
			is_valid = is_valid && value !== null && typeof value === "object" && !Array.isArray(value)
		}
		else if (expected_type === "json")
		{
			is_valid = is_valid && Json.isJsonValue(value)
		}
		else
		{
			is_valid = is_valid && typeof value === expected_type
		}
		if (!is_valid)
		{
			throw new Error(`${condition.type}: некорректное поле ${field}, ожидалось ${expected_type}`)
		}
	}
	if (
		condition.type === "cond_seasonIs" &&
		!["Winter", "Spring", "Summer", "Autumn"].includes(condition.season)
	)
	{
		throw new Error("cond_seasonIs: неизвестный сезон")
	}
	if (condition.type === "cond_monthIs")
	{
		const is_known_month = Array.from(
			{ length: 12 },
			// Получает название месяца для допустимого набора.
			(_, turn) => Calendar.getCalendarDate(turn).month_name,
		).includes(condition.month)
		if (!is_known_month)
		{
			throw new Error("cond_monthIs: неизвестный месяц")
		}
	}
}

/**
 * Проверяет единственный селектор истории.
 * @param {Object} selector ID события либо тег.
 * @returns {void}
 */
export function validateEventSelector(selector)
{
	if (!selector || Object.hasOwn(selector, "definition_id") === Object.hasOwn(selector, "tag"))
	{
		throw new Error("Для истории необходимо ровно одно из definition_id и tag")
	}
	const value = Object.hasOwn(selector, "definition_id") ? selector.definition_id : selector.tag
	if (
		Object.hasOwn(selector, "tag")
			? !SelectorValidation.isTagSelector(value)
			: typeof value !== "string"
	)
	{
		throw new Error("Селектор истории должен быть строкой")
	}
}

/**
 * Проверяет форму списка, не обходя его ветки.
 * @param {Object[]} conditions Список условий.
 * @returns {void}
 */
export function validateConditionList(conditions)
{
	if (!Array.isArray(conditions))
	{
		throw new Error("Ожидался массив условий")
	}
}

/**
 * Проверяет всё дерево условия, включая ветви, пропускаемые логическим сокращением.
 * @param {Object} condition Условие.
 * @returns {void}
 */
export function validateConditionTree(condition)
{
	validateCondition(condition)
	if (condition.type === "cond_all" || condition.type === "cond_any")
	{
		for (const nested of condition.conditions)
		{
			validateConditionTree(nested)
		}
	}
	else if (condition.type === "cond_not")
	{
		validateConditionTree(condition.condition)
	}
	if (["cond_eventOccurred", "cond_eventOccurredAtLeastAgo"].includes(condition.type))
	{
		validateEventSelector(condition)
	}
}
