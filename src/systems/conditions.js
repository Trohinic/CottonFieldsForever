// Чистые проверки условий, календаря и завершённой истории без изменения состояния и случайности.

import * as Buildings from "./buildings.js"
import { resolveEntity, hasTag } from "../core/entities/registry.js"
import * as Calendar from "../utils/calendar.js"
import * as Json from "../utils/json.js"
import * as ConditionValidation from "../validation/conditions.js"

/** @typedef {import("../core/session/game_state.js").GameStateData} GameStateData */
/** @typedef {import("../core/entities/registry.js").EntityContext} EntityContext */

/**
 * Обработчики получают (state, condition, context) и возвращают boolean.
 * Проверку полей и вызов обработчика выполняет isMet.
 * @type {Object<string, function(GameStateData, Object, EntityContext=): boolean>}
 */
export const ConditionHandlers = {
	// Проверяет выполнение хотя бы одного условия.
	cond_any(state, condition, context)
	{
		return condition.conditions.some(
			// Вычисляет очередное условие группы ИЛИ.
			(nested) => isMet(state, nested, context),
		)
	},
	// Проверяет все условия группы И.
	cond_all(state, condition, context)
	{
		return areAllMet(state, condition.conditions, context)
	},
	// Инвертирует вложенное условие.
	cond_not(state, condition, context)
	{
		return !isMet(state, condition.condition, context)
	},
	// Проверяет нижнюю границу денег.
	cond_moneyAtLeast(state, condition)
	{
		return state.money >= condition.amount
	},
	// Проверяет, что денег меньше порога.
	cond_moneyBelow(state, condition)
	{
		return state.money < condition.amount
	},
	// Проверяет минимум работников.
	cond_slavesAtLeast(state, condition)
	{
		return state.slaves >= condition.amount
	},
	// Проверяет число работников ниже порога.
	cond_slavesBelow(state, condition)
	{
		return state.slaves < condition.amount
	},
	// Проверяет минимум стресса.
	cond_stressAtLeast(state, condition)
	{
		return state.stress >= condition.amount
	},
	// Сравнивает стресс с верхним порогом без равенства.
	cond_stressBelow(state, condition)
	{
		return state.stress < condition.amount
	},
	// Проверяет минимум благодати.
	cond_graceAtLeast(state, condition)
	{
		return state.grace >= condition.amount
	},
	// Проверяет благодать ниже порога.
	cond_graceBelow(state, condition)
	{
		return state.grace < condition.amount
	},
	// Сверяет год с заданным.
	cond_yearIs(state, condition)
	{
		return Calendar.getCalendarDate(state.turn).year === condition.year
	},
	// Проверяет наступление указанного года.
	cond_yearAtLeast(state, condition)
	{
		return Calendar.getCalendarDate(state.turn).year >= condition.year
	},
	// Проверяет, что год ещё не наступил.
	cond_yearBelow(state, condition)
	{
		return Calendar.getCalendarDate(state.turn).year < condition.year
	},
	// Сверяет сезон.
	cond_seasonIs(state, condition)
	{
		return Calendar.getCalendarDate(state.turn).season === condition.season
	},
	// Сверяет месяц.
	cond_monthIs(state, condition)
	{
		return Calendar.getCalendarDate(state.turn).month_name === condition.month
	},
	// Проверяет наличие готового здания по тегу.
	cond_hasBuilding(state, condition)
	{
		return Buildings.countBuildingsByTag(state, condition.tag) > 0
	},
	// Проверяет минимальное число зданий по тегу.
	cond_hasBuildingsAtLeast(state, condition)
	{
		return Buildings.countBuildingsByTag(state, condition.tag) >= condition.amount
	},
	// Проверяет наличие флага.
	cond_hasFlag(state, condition)
	{
		return state.flags.includes(condition.flag)
	},
	// Ищет действующий статус по тегу.
	cond_hasStatus(state, condition)
	{
		return state.active_statuses.some(
			// Исключает истёкшие статусы и проверяет тег.
			(status) =>
			{
				const definition = resolveEntity("active_status", status)
				return status.turns_left !== 0 && hasTag(definition, condition.tag)
			},
		)
	},
	// Проверяет наличие работы по тегу.
	cond_hasJob(state, condition)
	{
		return state.jobs.some(
			// Проверяет тег определения работы.
			(job) => hasTag(resolveEntity("job", job), condition.tag),
		)
	},
	// Проверяет минимум назначений на работах с тегом.
	cond_jobHasSlavesAtLeast(state, condition)
	{
		const assigned = state.jobs.reduce(
			// Суммирует работников на подходящих работах.
			(amount, job) =>
			{
				return amount + (hasTag(resolveEntity("job", job), condition.tag) ? job.assigned_slaves : 0)
			},
			0,
		)
		return assigned >= condition.amount
	},
	// Сравнивает сохранённое значение по ключу с JSON.
	cond_dataIs(state, condition)
	{
		return (
			Object.hasOwn(state.data, condition.key) &&
			Json.areJsonValuesEqual(state.data[condition.key], condition.value)
		)
	},
	// Проверяет нижнюю границу значения по ключу.
	cond_dataAtLeast(state, condition)
	{
		return Object.hasOwn(state.data, condition.key) && state.data[condition.key] >= condition.value
	},
	// Проверяет значение по ключу ниже порога.
	cond_dataBelow(state, condition)
	{
		return Object.hasOwn(state.data, condition.key) && state.data[condition.key] < condition.value
	},
	// Ищет ответ на событие в истории.
	cond_eventOptionIs(state, condition)
	{
		return state.event_history.some(
			// Сопоставляет определение события и ID ответа.
			(entry) =>
			{
				return (
					entry.definition_id === condition.definition_id && entry.option_id === condition.option_id
				)
			},
		)
	},
	// Проверяет наличие события в истории.
	cond_eventOccurred(state, condition)
	{
		return findLatestEvent(state, condition) !== null
	},
	// Проверяет давность последнего совпадения.
	cond_eventOccurredAtLeastAgo(state, condition)
	{
		const latest = findLatestEvent(state, condition)
		return latest !== null && state.turn - latest.turn >= condition.turns
	},
}

/**
 * Проверяет список как implicit all; пустой список истинен.
 * @param {GameStateData} state Состояние для чтения.
 * @param {Object[]} conditions Условия.
 * @param {EntityContext} [context] Источник и текущие сущности.
 * @returns {boolean} Все условия выполнены.
 */
export function areAllMet(state, conditions, context)
{
	if (!Array.isArray(conditions))
	{
		throw new Error("Ожидался массив условий")
	}
	return conditions.every(
		// Вычисляет очередной элемент списка.
		(condition) => isMet(state, condition, context),
	)
}

/**
 * Проверяет один тип, включая all/any/not; неизвестный type — ошибка.
 * @param {GameStateData} state Состояние для чтения.
 * @param {Object} condition Условие с полем type.
 * @param {EntityContext} [context] Контекст проверки.
 * @returns {boolean} Результат.
 */
export function isMet(state, condition, context)
{
	try
	{
		ConditionValidation.validateCondition(condition)
		return ConditionHandlers[condition.type](state, condition, context)
	}
	catch (error)
	{
		const source_id = context?.source?.id
		throw new Error(
			`${condition?.type ?? "condition"}${source_id ? ` (источник ${source_id})` : ""}: ${error.message}`,
			{ cause: error },
		)
	}
}

/**
 * Находит самое недавнее завершённое событие для условий истории; не зависит от системы генерации событий.
 * @param {GameStateData} state Состояние для чтения.
 * @param {{definition_id?: string, tag?: string|string[]}} selector Ровно один критерий; all — любой тег.
 * @returns {Object|null} Последняя запись или null.
 */
export function findLatestEvent(state, selector)
{
	ConditionValidation.validateEventSelector(selector)
	let latest = null
	for (const entry of state.event_history)
	{
		const matches = Object.hasOwn(selector, "definition_id")
			? entry.definition_id === selector.definition_id
			: hasTag(Object.hasOwn(entry, "tags") ? entry : resolveEntity("event", entry), selector.tag)
		if (matches && (latest === null || entry.turn >= latest.turn))
		{
			latest = entry
		}
	}
	return latest
}
