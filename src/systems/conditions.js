/** Чистые проверки условий, календаря и завершённой истории без изменения состояния и случайности. */

import { resolveEntity, hasTag } from "../core/registry.js"
import { getCalendarDate } from "../utils/other.js"
import { equalJson } from "../utils/json.js"
import {
	validateCondition,
	validateConditionList,
	validateEventSelector,
} from "../validation/conditions.js"

/** @typedef {import("../core/game_state.js").GameStateData} GameStateData */
/** @typedef {import("../core/registry.js").EntityContext} EntityContext */

/**
 * Суммирует готовые здания выбранной группы.
 * @param {GameStateData} state Состояние игры.
 * @param {string} tag Тег либо all.
 * @returns {number} Количество экземпляров.
 */
function countBuildings(state, tag) {
	return state.buildings.reduce((amount, building) => {
		return (
			amount +
			(hasTag(resolveEntity("building", building), tag)
				? building.amount
				: 0)
		)
	}, 0)
}

/**
 * Обработчики получают (state, condition, context) и возвращают boolean.
 * Проверку полей и вызов обработчика выполняет checkCondition.
 * @type {Object<string, function(GameStateData, Object, EntityContext=): boolean>}
 */
export const ConditionHandlers = {
	cond_any(state, condition, context) {
		return condition.conditions.some((nested) =>
			checkCondition(state, nested, context),
		)
	},
	cond_all(state, condition, context) {
		return checkConditions(state, condition.conditions, context)
	},
	cond_not(state, condition, context) {
		return !checkCondition(state, condition.condition, context)
	},
	cond_moneyAtLeast(state, condition) {
		return state.money >= condition.amount
	},
	cond_moneyBelow(state, condition) {
		return state.money < condition.amount
	},
	cond_slavesAtLeast(state, condition) {
		return state.slaves >= condition.amount
	},
	cond_slavesBelow(state, condition) {
		return state.slaves < condition.amount
	},
	cond_stressAtLeast(state, condition) {
		return state.stress >= condition.amount
	},
	cond_stressBelow(state, condition) {
		return state.stress < condition.amount
	},
	cond_graceAtLeast(state, condition) {
		return state.grace >= condition.amount
	},
	cond_graceBelow(state, condition) {
		return state.grace < condition.amount
	},
	cond_yearIs(state, condition) {
		return getCalendarDate(state.turn).year === condition.year
	},
	cond_yearAtLeast(state, condition) {
		return getCalendarDate(state.turn).year >= condition.year
	},
	cond_yearBelow(state, condition) {
		return getCalendarDate(state.turn).year < condition.year
	},
	cond_seasonIs(state, condition) {
		return getCalendarDate(state.turn).season === condition.season
	},
	cond_monthIs(state, condition) {
		return getCalendarDate(state.turn).month_name === condition.month
	},
	cond_hasBuilding(state, condition) {
		return countBuildings(state, condition.tag) > 0
	},
	cond_hasBuildingsAtLeast(state, condition) {
		return countBuildings(state, condition.tag) >= condition.amount
	},
	cond_hasFlag(state, condition) {
		return state.flags.includes(condition.flag)
	},
	cond_hasStatus(state, condition) {
		return state.active_statuses.some((status) => {
			const definition = resolveEntity("active_status", status)
			return status.turns_left !== 0 && hasTag(definition, condition.tag)
		})
	},
	cond_hasJob(state, condition) {
		return state.jobs.some((job) =>
			hasTag(resolveEntity("job", job), condition.tag),
		)
	},
	cond_jobHasSlavesAtLeast(state, condition) {
		const assigned = state.jobs.reduce((amount, job) => {
			return (
				amount +
				(hasTag(resolveEntity("job", job), condition.tag)
					? job.assigned_slaves
					: 0)
			)
		}, 0)
		return assigned >= condition.amount
	},
	cond_dataIs(state, condition) {
		return (
			Object.hasOwn(state.data, condition.key) &&
			equalJson(state.data[condition.key], condition.value)
		)
	},
	cond_dataAtLeast(state, condition) {
		return (
			Object.hasOwn(state.data, condition.key) &&
			state.data[condition.key] >= condition.value
		)
	},
	cond_dataBelow(state, condition) {
		return (
			Object.hasOwn(state.data, condition.key) &&
			state.data[condition.key] < condition.value
		)
	},
	cond_eventOptionIs(state, condition) {
		return state.event_history.some((entry) => {
			return (
				entry.definition_id === condition.definition_id &&
				entry.option_id === condition.option_id
			)
		})
	},
	cond_eventOccurred(state, condition) {
		return findLatestEvent(state, condition) !== null
	},
	cond_eventOccurredAtLeastAgo(state, condition) {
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
export function checkConditions(state, conditions, context) {
	if (!Array.isArray(conditions)) throw new Error("Ожидался массив условий")
	return conditions.every((condition) =>
		checkCondition(state, condition, context),
	)
}

/**
 * Проверяет один тип, включая all/any/not; неизвестный type — ошибка.
 * @param {GameStateData} state Состояние для чтения.
 * @param {Object} condition Условие с полем type.
 * @param {EntityContext} [context] Контекст проверки.
 * @returns {boolean} Результат.
 */
export function checkCondition(state, condition, context) {
	try {
		validateCondition(condition)
		return ConditionHandlers[condition.type](state, condition, context)
	} catch (error) {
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
export function findLatestEvent(state, selector) {
	validateEventSelector(selector)
	let latest = null
	for (const entry of state.event_history) {
		const matches = Object.hasOwn(selector, "definition_id")
			? entry.definition_id === selector.definition_id
			: hasTag(Object.hasOwn(entry, "tags") ? entry : resolveEntity("event", entry), selector.tag)
		if (matches && (latest === null || entry.turn >= latest.turn))
			latest = entry
	}
	return latest
}
