// Прогноз только денег и стресса. Не запускает ход, эффекты сущностей и RNG.
import { resolveEntity } from "../core/entities/registry.js"
import * as Upkeep from "./upkeep.js"
import * as Jobs from "./jobs.js"
import * as Buildings from "./buildings.js"
import * as Effects from "./effects/effects.js"
import * as EffectScaling from "./effects/scaling.js"
import * as Conditions from "./conditions.js"
import * as EffectValidation from "../validation/effects.js"

// Учитывает прогнозируемые эффекты денег и стресса.
function projectEffects(state, projected, list, context, record_money)
{
	EffectValidation.validateEffectList(list)
	for (const effect of list)
	{
		if (effect.type === "effct_changeMoney")
		{
			const before = projected.money
			const value =
				effect.mode === "add" ? projected.money + effect.amount : projected.money * effect.amount
			projected.money = Math.floor(value)
			if (!Number.isSafeInteger(projected.money))
			{
				throw new Error("Переполнение прогноза денег")
			}
			record_money?.(projected.money - before)
		}
		else if (effect.type === "effct_changeStress")
		{
			projected.stress = Effects.calculateStressValue(projected.stress, effect, state)
		}
		else if (effect.type === "effct_if")
		{
			const passed = Array.isArray(effect.condition)
				? Conditions.areAllMet(state, effect.condition, context)
				: Conditions.isMet(state, effect.condition, context)
			const branch = passed ? effect.then : effect.else
			if (branch !== undefined)
			{
				projectEffects(
					state,
					projected,
					Array.isArray(branch) ? branch : [branch],
					context,
					record_money,
				)
			}
		}
		// Случайные обёртки и остальные операции целиком исключены.
	}
}

// Подготовленные значения для подсказок, по тем же правилам, что и общий прогноз.
export function calculateEffectForecast(state, list, context)
{
	const projected = { money: state.money, stress: state.stress }
	projectEffects(state, projected, list, context)
	const result = {
		money: projected.money - state.money,
		stress: projected.stress - state.stress,
	}
	if (!Object.values(result).every(Number.isSafeInteger))
	{
		throw new Error("Переполнение прогноза эффектов")
	}
	return result
}

// Учитывает действия исходных зданий, статусов и работ в порядке хода.
function projectTurnEffects(state, projectSourceEffects)
{
	for (const building of state.buildings)
	{
		const definition = resolveEntity("building", building)
		projectSourceEffects(
			(definition.on_turn_effects ?? []).map(
				// Масштабирует месячное действие по числу зданий.
				(effect) => EffectScaling.scaleEffect(effect, building.amount),
			),
			{ source: definition, building },
			"building",
		)
	}
	for (const status of state.active_statuses)
	{
		if (status.turns_left === 0)
		{
			continue
		}
		projectSourceEffects(
			resolveEntity("active_status", status).on_turn_effects ?? [],
			{ source: status, status },
			"active_status",
		)
	}
	for (const job of state.jobs)
	{
		projectSourceEffects(
			Jobs.getScaledEffects(state, job),
			{ source: resolveEntity("job", job), job },
			"job",
		)
	}
}

// Прогнозирует завершённые циклы производства, ограничивая временные работы одним циклом.
function projectCompletions(state, projectSourceEffects)
{
	for (const job of state.jobs)
	{
		if (!Jobs.hasProductionTarget(job))
		{
			continue
		}
		const definition = resolveEntity("job", job)
		const progress = (job.production_gained ?? 0) + Jobs.calculateJobProduction(state, job)
		if (!Number.isSafeInteger(progress))
		{
			throw new Error("Переполнение прогноза производства")
		}
		const cycles = Math.floor(progress / definition.production_required)
		if (!definition.on_complete_effects?.length)
		{
			continue
		}
		for (
			let cycle = 0;
			cycle < (job.mode === "temporary" ? Math.min(1, cycles) : cycles);
			cycle++
		)
		{
			projectSourceEffects(
				definition.on_complete_effects ?? [],
				{ source: job, job },
				"job",
				"completion",
			)
		}
	}
}

// Учитывает содержание зданий с ненулевым коэффициентом.
function projectBuildingUpkeep(state, projectSourceEffects)
{
	for (const building of state.buildings)
	{
		const definition = resolveEntity("building", building)
		const scale = building.amount * Buildings.calculateUpkeepMultiplier(state, definition)
		if (scale !== 0)
		{
			projectSourceEffects(
				(definition.upkeep_effects ?? []).map(
					// Учитывает коэффициент содержания здания.
					(effect) => EffectScaling.scaleEffect(effect, scale),
				),
				{ source: building, building },
				"building",
				"upkeep",
			)
		}
	}
}

// Учитывает статусы, истекающие после расчёта содержания.
function projectExpiringStatuses(state, projectSourceEffects)
{
	for (const status of state.active_statuses)
	{
		if (status.turns_left === 1)
		{
			projectSourceEffects(
				resolveEntity("active_status", status).on_expire_effects ?? [],
				{ source: status, status },
				"active_status",
				"expiry",
			)
		}
	}
}

// Считает прогноз хода и при необходимости его источники.
export function calculateTurnForecast(state, { include_sources = false } = {})
{
	const projected = { money: state.money, stress: state.stress }
	const sources = new Map()
	// Группирует изменение денег по источнику и этапу.
	function accumulateMoneyBySource(source, amount)
	{
		if (!include_sources || amount === 0)
		{
			return
		}
		const key = JSON.stringify([source.kind, source.definition_id, source.stage, Math.sign(amount)])
		const entry = sources.get(key) ?? { ...source, money: 0 }
		entry.money += amount
		if (!Number.isSafeInteger(entry.money))
		{
			throw new Error("Переполнение источника прогноза")
		}
		sources.set(key, entry)
	}
	// Связывает прогноз списка с источником.
	const projectSourceEffects = (list, context, kind, stage = "monthly") =>
	{
		const instance = context[kind === "active_status" ? "status" : kind]
		const source = {
			kind,
			definition_id: instance.definition_id ?? instance.id,
			stage,
		}
		projectEffects(
			state,
			projected,
			list,
			context,
			// Передаёт денежное изменение в сводку источников.
			(amount) => accumulateMoneyBySource(source, amount),
		)
	}
	// Порядок совпадает с расчётом хода. Случайные ветви не расходуют генератор.
	projectTurnEffects(state, projectSourceEffects)
	projectCompletions(state, projectSourceEffects)
	projectBuildingUpkeep(state, projectSourceEffects)
	const slave_upkeep = Upkeep.calculateSlaveUpkeep(state)
	projected.money -= slave_upkeep
	accumulateMoneyBySource({ kind: "slaves", definition_id: null, stage: "upkeep" }, -slave_upkeep)
	projectExpiringStatuses(state, projectSourceEffects)
	const result = {
		money: projected.money - state.money,
		stress: projected.stress - state.stress,
	}
	if (!Object.values(result).every(Number.isSafeInteger))
	{
		throw new Error("Переполнение прогноза")
	}
	if (include_sources)
	{
		result.money_sources = [...sources.values()]
	}
	return result
}
