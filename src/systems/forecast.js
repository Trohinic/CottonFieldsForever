/** Прогноз только денег и стресса. Не запускает ход, эффекты сущностей и RNG. */
import { resolveEntity } from "../core/registry.js"
import { calculateSlaveUpkeep } from "../core/turn_manager.js"
import {
	getJobEffects,
	calculateJobProduction,
	hasJobProduction,
} from "./jobs.js"
import { calculateBuildingUpkeep } from "./buildings.js"
import { calculateStressValue } from "./effects.js"
import { scaleEffect } from "./effect_scaling.js"
import { checkCondition, checkConditions } from "./conditions.js"
import { validateEffectList } from "../validation/effects.js"

function projectEffects(state, projected, list, context, record_money) {
	validateEffectList(list)
	for (const effect of list) {
		if (effect.type === "effct_changeMoney") {
			const before = projected.money
			const value =
				effect.mode === "add"
					? projected.money + effect.amount
					: projected.money * effect.amount
			projected.money = Math.floor(value)
			if (!Number.isSafeInteger(projected.money))
				throw new Error("Переполнение прогноза денег")
			record_money?.(projected.money - before)
		} else if (effect.type === "effct_changeStress") {
			projected.stress = calculateStressValue(
				projected.stress,
				effect,
				state,
			)
		} else if (effect.type === "effct_if") {
			const passed = Array.isArray(effect.condition)
				? checkConditions(state, effect.condition, context)
				: checkCondition(state, effect.condition, context)
			const branch = passed ? effect.then : effect.else
			if (branch !== undefined)
				projectEffects(
					state,
					projected,
					Array.isArray(branch) ? branch : [branch],
					context,
					record_money,
				)
		}
		// Случайные обёртки и остальные операции целиком исключены.
	}
}

/** Подготовленные значения для подсказок, по тем же правилам, что и общий прогноз. */
export function calculateEffectForecast(state, list, context) {
	const projected = { money: state.money, stress: state.stress }
	projectEffects(state, projected, list, context)
	const result = {
		money: projected.money - state.money,
		stress: projected.stress - state.stress,
	}
	if (!Object.values(result).every(Number.isSafeInteger))
		throw new Error("Переполнение прогноза эффектов")
	return result
}

export function calculateForecast(state, { include_sources = false } = {}) {
	const projected = { money: state.money, stress: state.stress }
	const sources = new Map()
	function recordMoney(source, amount) {
		if (!include_sources || amount === 0) return
		const key = JSON.stringify([
			source.kind,
			source.definition_id,
			source.stage,
			Math.sign(amount),
		])
		const entry = sources.get(key) ?? { ...source, money: 0 }
		entry.money += amount
		if (!Number.isSafeInteger(entry.money))
			throw new Error("Переполнение источника прогноза")
		sources.set(key, entry)
	}
	const effects = (list, context, kind, stage = "monthly") => {
		const instance = context[kind === "active_status" ? "status" : kind]
		const source = {
			kind,
			definition_id: instance.definition_id ?? instance.id,
			stage,
		}
		projectEffects(state, projected, list, context, (amount) =>
			recordMoney(source, amount),
		)
	}
	for (const building of state.buildings) {
		const definition = resolveEntity("building", building)
		effects(
			(definition.on_turn_effects ?? []).map((effect) =>
				scaleEffect(effect, building.amount),
			),
			{ source: definition, building },
			"building",
		)
	}
	for (const status of state.active_statuses) {
		if (status.turns_left === 0) continue
		effects(
			resolveEntity("active_status", status).on_turn_effects ?? [],
			{ source: status, status },
			"active_status",
		)
	}
	for (const job of state.jobs)
		effects(
			getJobEffects(state, job),
			{ source: resolveEntity("job", job), job },
			"job",
		)
	for (const job of state.jobs) {
		if (!hasJobProduction(job)) continue
		const definition = resolveEntity("job", job)
		const progress =
			(job.production_gained ?? 0) + calculateJobProduction(state, job)
		if (!Number.isSafeInteger(progress))
			throw new Error("Переполнение прогноза производства")
		const cycles = Math.floor(progress / definition.production_required)
		if (!definition.on_complete_effects?.length) continue
		for (
			let cycle = 0;
			cycle < (job.mode === "temporary" ? Math.min(1, cycles) : cycles);
			cycle++
		)
			effects(
				definition.on_complete_effects ?? [],
				{ source: job, job },
				"job",
				"completion",
			)
	}
	for (const building of state.buildings) {
		const definition = resolveEntity("building", building)
		const scale =
			building.amount * calculateBuildingUpkeep(state, definition)
		if (scale !== 0)
			effects(
				(definition.upkeep_effects ?? []).map((effect) =>
					scaleEffect(effect, scale),
				),
				{ source: building, building },
				"building",
				"upkeep",
			)
	}
	const slave_upkeep = calculateSlaveUpkeep(state)
	projected.money -= slave_upkeep
	recordMoney(
		{ kind: "slaves", definition_id: null, stage: "upkeep" },
		-slave_upkeep,
	)
	for (const status of state.active_statuses) {
		if (status.turns_left === 1)
			effects(
				resolveEntity("active_status", status).on_expire_effects ?? [],
				{ source: status, status },
				"active_status",
				"expiry",
			)
	}
	const result = {
		money: projected.money - state.money,
		stress: projected.stress - state.stress,
	}
	if (!Object.values(result).every(Number.isSafeInteger))
		throw new Error("Переполнение прогноза")
	if (include_sources) result.money_sources = [...sources.values()]
	return result
}
