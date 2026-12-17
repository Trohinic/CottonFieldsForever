/** Независимая модель UI, включая определения для подсказок и вычисленные проверки условий. */
import { GameRules } from "./constants.js"
import { Registry, resolveEntity, getDefinition } from "./registry.js"
import { getCalendarDate } from "../utils/other.js"
import { isGameFinished } from "./turn_manager.js"
import {
	getFreeSlaves,
	calculateJobCapacity,
	calculateJobEfficiency,
	calculateStressEfficiency,
	calculateJobProduction,
	hasJobProduction,
} from "../systems/jobs.js"
import {
	getBuildingOptions,
	calculateConstructionSlots,
	calculateFarmSize,
	calculateBuildingUpkeep,
} from "../systems/buildings.js"
import { getDecisionOptions } from "../systems/decisions.js"
import { getCurrentEvent, calculateDifficulty } from "../systems/events.js"
import { buildEntityTooltips } from "../ui/tooltips/entity_details.js"
import { calculateModifiedValue } from "../systems/modifiers.js"
import {
	calculateForecast,
	calculateEffectForecast,
} from "../systems/forecast.js"
import { scaleEffect } from "../systems/effect_scaling.js"
import { checkCondition } from "../systems/conditions.js"

export const reason = (code, message) => ({ code, message })
export const availability = (reasons) => ({
	is_available: reasons.length === 0,
	reasons,
})

export function commandPermissions(state, runtime) {
	const gameplay = []
	if (runtime.error)
		gameplay.push(
			reason("GAME_ERROR", "Загрузите сохранение или начните новую игру"),
		)
	if (state.phase !== "player")
		gameplay.push(
			reason(
				"WRONG_PHASE",
				"Сначала завершите текущее событие или расчёт",
			),
		)
	if (isGameFinished(state))
		gameplay.push(reason("GAME_FINISHED", "Игра завершена"))
	const menu = []
	if (runtime.error)
		menu.push(
			reason(
				"GAME_ERROR",
				"Сохранение после технической ошибки запрещено",
			),
		)
	if (state.phase !== "player")
		menu.push(reason("WRONG_PHASE", "Меню доступно только в фазе игрока"))
	return {
		next_month: availability([...gameplay]),
		gameplay: availability([...gameplay]),
		save: availability([...menu]),
		export: availability([...menu]),
		load: availability(runtime.error ? [] : [...menu]),
		debug_effects: availability([
			...gameplay.filter(
				(item) =>
					item.code !== "WRONG_PHASE" &&
					item.code !== "GAME_FINISHED",
			),
			...(state.phase === "compute"
				? [reason("WRONG_PHASE", "Дождитесь завершения расчёта")]
				: []),
			...(!runtime.debug
				? [reason("DEBUG_DISABLED", "Режим отладки выключен")]
				: []),
		]),
	}
}

function display(entity) {
	return {
		name: entity.name,
		description: entity.description,
		icon: [...(entity.icon ?? [])],
		tags: [...entity.tags],
	}
}

function conditionReasons(state, conditions, context, code) {
	return conditions.flatMap((condition, index) =>
		checkCondition(state, condition, context)
			? []
			: [reason(code, `Не выполнено условие №${index + 1}`)],
	)
}

export function buildGameView(state, runtime) {
	const permissions = commandPermissions(state, runtime)
	const free = getFreeSlaves(state)
	const jobs = state.jobs.map((job) => {
		const definition = resolveEntity("job", job)
		const capacity = calculateJobCapacity(state, job)
		const production = calculateJobProduction(state, job)
		const has_production = hasJobProduction(job)
		return {
			id: job.id,
			definition_id: job.definition_id,
			...display(definition),
			mode: job.mode,
			assigned_slaves: job.assigned_slaves,
			capacity,
			max_assignment: Math.min(
				free + job.assigned_slaves,
				capacity === -1 ? Infinity : capacity,
			),
			efficiency: calculateJobEfficiency(state, job),
			production_per_month: has_production ? production : null,
			production_gained: has_production ? job.production_gained : null,
			production_required: has_production
				? definition.production_required
				: null,
			months_remaining:
				has_production && production > 0
					? Math.max(
							0,
							Math.ceil(
								(definition.production_required -
									job.production_gained) /
									production,
							),
						)
					: null,
			assignment: permissions.gameplay,
			cancellation: availability([
				...permissions.gameplay.reasons,
				...(job.mode !== "temporary"
					? [
							reason(
								"PERMANENT_JOB",
								"Постоянную работу нельзя отменить",
							),
						]
					: []),
			]),
			cancel_refund:
				job.mode === "temporary"
					? Math.floor(
							job.paid_money * GameRules.CONSTRUCTION_REFUND_RATE,
						)
					: 0,
			building_id: job.building_id ?? null,
		}
	})
	// Система предлагает сортированный список; публичный API сохраняет авторский порядок каталога.
	const options = new Map(
		getBuildingOptions(state, { include_hidden: runtime.debug }).map(
			(item) => [item.id, item],
		),
	)
	const buildings = Object.keys(Registry.building)
		.filter((id) => options.has(id))
		.map((id) => {
			const option = options.get(id)
			const instance = state.buildings.find(
				(item) => item.definition_id === id,
			)
			const upkeep_factor = calculateBuildingUpkeep(state, option)
			const upkeep = (amount) =>
				amount === 0 || upkeep_factor === 0
					? { money: 0, stress: 0 }
					: calculateEffectForecast(
							state,
							(option.upkeep_effects ?? []).map((effect) =>
								scaleEffect(effect, amount * upkeep_factor),
							),
							{ source: option, building: instance ?? option },
						)
			const reasons = [
				...permissions.gameplay.reasons,
				...option.reasons.map((message) =>
					reason("CONSTRUCTION_UNAVAILABLE", message),
				),
			]
			return {
				id,
				is_visible:
					option.amount > 0 ||
					!conditionReasons(
						state,
						option.is_visible_conditions ?? [],
						{ source: option, building: option },
						"BUILDING_HIDDEN",
					).length,
				definition_id: id,
				runtime_id: instance?.id ?? null,
				...display(option),
				amount: option.amount,
				construction_amount: option.construction_amount,
				limit: option.limit,
				cost_money: option.cost_money,
				cost_production: option.cost_production,
				upkeep_per_instance: upkeep(1),
				upkeep_total: upkeep(option.amount),
				jobs: (option.job_ids ?? []).map((job_id) => {
					const definition = getDefinition("job", job_id)
					const active = state.jobs.find(
						(job) => job.definition_id === job_id,
					)
					return {
						definition_id: job_id,
						...display(definition),
						capacity: calculateJobCapacity(
							state,
							active ?? definition,
						),
					}
				}),
				...availability(reasons),
				is_dimmed: reasons.length > 0,
				demolition: availability([
					...permissions.gameplay.reasons,
					...(!instance
						? [reason("NOT_BUILT", "Нет готового здания")]
						: []),
				]),
				demolition_refund: Math.floor(
					option.cost_money * GameRules.CONSTRUCTION_REFUND_RATE,
				),
			}
		})
	const decisions = getDecisionOptions(state, {
		include_hidden: runtime.debug,
	}).map(({ decision, is_visible = true }) => {
		const context = { source: decision, decision }
		const reasons = [
			...permissions.gameplay.reasons,
			...(!is_visible
				? [
						reason(
							"DECISION_HIDDEN",
							"Решение скрыто условиями видимости или исчерпано",
						),
					]
				: []),
			...(decision.cooldown > 0
				? [reason("COOLDOWN", `Осталось месяцев: ${decision.cooldown}`)]
				: []),
			...(decision.used_this_turn
				? [reason("ALREADY_USED", "Уже использовано в этом месяце")]
				: []),
			...conditionReasons(
				state,
				decision.take_conditions ?? [],
				context,
				"DECISION_CONDITION",
			),
		]
		return {
			id: decision.id,
			is_visible,
			...display(decision),
			cooldown: decision.cooldown,
			uses: decision.uses,
			max_uses: decision.max_uses,
			used_this_turn: decision.used_this_turn,
			...availability(reasons),
			is_dimmed: reasons.length > 0,
		}
	})
	const all_statuses = state.active_statuses.map((status) => {
		const definition = resolveEntity("active_status", status)
		return {
			id: status.id,
			definition_id: status.definition_id,
			...display(definition),
			turns_left: status.turns_left,
			is_visible: status.is_visible ?? definition.is_visible ?? true,
		}
	})
	const current_event = getCurrentEvent(state)
	if (current_event) {
		for (const option of current_event.options) {
			const reasons = [
				...(runtime.error
					? [reason("GAME_ERROR", "Требуется восстановление игры")]
					: []),
				...(!option.is_available
					? [reason("EVENT_CONDITION", "Не выполнены условия ответа")]
					: []),
			]
			Object.assign(option, availability(reasons), {
				is_dimmed: reasons.length > 0,
			})
		}
	}
	const housing = Math.max(
		0,
		Math.floor(calculateModifiedValue(state, "modf_maxSlaves")),
	)
	if (!Number.isSafeInteger(housing))
		throw new Error("Переполнение вместимости жилья")
	return structuredClone({
		phase: state.phase,
		is_finished: isGameFinished(state),
		debug: runtime.debug,
		entities: buildEntityTooltips(state),
		hidden_statuses: runtime.debug
			? all_statuses.filter((item) => !item.is_visible)
			: [],
		hidden_buildings: runtime.debug
			? buildings.filter((item) => !item.is_visible)
			: [],
		hidden_decisions: runtime.debug
			? decisions.filter((item) => !item.is_visible)
			: [],
		debug_summary: runtime.debug
			? {
					grace: state.grace,
					difficulty: calculateDifficulty(state.turn),
				}
			: null,
		permissions,
		error: runtime.error,
		notice: runtime.notice,
		summary: {
			turn: state.turn,
			date: getCalendarDate(state.turn),
			money: state.money,
			slaves: state.slaves,
			free_slaves: free,
			max_slaves: housing,
			stress: state.stress,
			power:
				calculateModifiedValue(state, "modf_jobEfficiency") -
				(1 - calculateStressEfficiency(state)),
			forecast:
				isGameFinished(state) || runtime.error
					? null
					: calculateForecast(state, { include_sources: true }),
			construction_slots: calculateConstructionSlots(state),
			construction_slots_used: jobs.filter((job) =>
				job.tags.includes("construction"),
			).length,
			farm_size: calculateFarmSize(state),
			farm_size_used:
				state.buildings.reduce(
					(sum, building) => sum + building.amount,
					0,
				) +
				jobs.filter((job) => job.tags.includes("construction")).length,
		},
		jobs,
		buildings: buildings.filter((item) => item.is_visible),
		decisions: decisions.filter((item) => item.is_visible),
		statuses: all_statuses.filter((item) => item.is_visible),
		current_event,
	})
}
