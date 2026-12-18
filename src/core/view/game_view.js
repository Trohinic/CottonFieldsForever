// Независимая модель UI, включая определения для подсказок и вычисленные проверки условий.
import { GameRules } from "../constants.js"
import { Registry, resolveEntity, getDefinition } from "../entities/registry.js"
import * as Calendar from "../../utils/calendar.js"
import * as TurnManager from "../turn_manager.js"
import * as Jobs from "../../systems/jobs.js"
import * as Buildings from "../../systems/buildings.js"
import * as Decisions from "../../systems/decisions.js"
import * as Events from "../../systems/events.js"
import { buildEntityTooltips } from "./entity_details.js"
import * as Modifiers from "../../systems/modifiers/modifiers.js"
import * as Forecast from "../../systems/forecast.js"
import * as EffectScaling from "../../systems/effects/scaling.js"
import * as Conditions from "../../systems/conditions.js"

// Создаёт причину отказа с кодом и текстом.
export const createReason = (code, message) => ({ code, message })
// Выводит доступность из списка причин.
export const buildAvailability = (reasons) => ({
	is_available: reasons.length === 0,
	reasons,
})

// Собирает разрешения команд по фазе и состоянию сеанса.
export function buildCommandPermissions(state, runtime)
{
	const gameplay = []
	if (runtime.error)
	{
		gameplay.push(createReason("GAME_ERROR", "Загрузите сохранение или начните новую игру"))
	}
	if (state.phase !== "player")
	{
		gameplay.push(createReason("WRONG_PHASE", "Сначала завершите текущее событие или расчёт"))
	}
	if (TurnManager.isGameFinished(state))
	{
		gameplay.push(createReason("GAME_FINISHED", "Игра завершена"))
	}
	const menu = []
	if (runtime.error)
	{
		menu.push(createReason("GAME_ERROR", "Сохранение после технической ошибки запрещено"))
	}
	if (state.phase !== "player")
	{
		menu.push(createReason("WRONG_PHASE", "Меню доступно только в фазе игрока"))
	}
	return {
		next_month: buildAvailability([...gameplay]),
		gameplay: buildAvailability([...gameplay]),
		save: buildAvailability([...menu]),
		export: buildAvailability([...menu]),
		load: buildAvailability(runtime.error ? [] : [...menu]),
		debug_effects: buildAvailability([
			...gameplay.filter(
				// Исключает ограничения фазы игрока и конца игры для отладки.
				(item) => item.code !== "WRONG_PHASE" && item.code !== "GAME_FINISHED",
			),
			...(state.phase === "compute"
				? [createReason("WRONG_PHASE", "Дождитесь завершения расчёта")]
				: []),
			...(!runtime.debug ? [createReason("DEBUG_DISABLED", "Режим отладки выключен")] : []),
		]),
	}
}

// Копирует поля отображения сущности.
function getDisplayFields(entity)
{
	return {
		name: entity.name,
		description: entity.description,
		icon: [...(entity.icon ?? [])],
		tags: [...entity.tags],
	}
}

// Собирает причины невыполненных условий.
function getUnmetConditionReasons(state, conditions, context, code)
{
	return conditions.flatMap(
		// Описывает отказ отдельного условия по индексу.
		(condition, index) =>
			Conditions.isMet(state, condition, context)
				? []
				: [createReason(code, `Не выполнено условие №${index + 1}`)],
	)
}

// Строит строку работы с вместимостью, назначениями и условиями отмены.
function buildJobView(state, job, free, permissions)
{
	const definition = resolveEntity("job", job)
	const capacity = Jobs.calculateJobCapacity(state, job)
	const production = Jobs.calculateJobProduction(state, job)
	const has_production = Jobs.hasProductionTarget(job)
	return {
		id: job.id,
		definition_id: job.definition_id,
		...getDisplayFields(definition),
		mode: job.mode,
		assigned_slaves: job.assigned_slaves,
		capacity,
		max_assignment: Math.min(free + job.assigned_slaves, capacity === -1 ? Infinity : capacity),
		efficiency: Jobs.calculateJobEfficiency(state, job),
		production_per_month: has_production ? production : null,
		production_gained: has_production ? job.production_gained : null,
		production_required: has_production ? definition.production_required : null,
		months_remaining:
			has_production && production > 0
				? Math.max(
						0,
						Math.ceil((definition.production_required - job.production_gained) / production),
					)
				: null,
		assignment: permissions.gameplay,
		cancellation: buildAvailability([
			...permissions.gameplay.reasons,
			...(job.mode !== "temporary"
				? [createReason("PERMANENT_JOB", "Постоянную работу нельзя отменить")]
				: []),
		]),
		cancel_refund:
			job.mode === "temporary"
				? Math.floor(job.paid_money * GameRules.CONSTRUCTION_REFUND_RATE)
				: 0,
		building_id: job.building_id ?? null,
	}
}

// Показывает вместимость связанной работы, даже если она ещё не создана.
function buildLinkedJobView(state, job_definition_id)
{
	const definition = getDefinition("job", job_definition_id)
	const active = state.jobs.find(
		// Находит активную работу по определению.
		(job) => job.definition_id === job_definition_id,
	)
	return {
		definition_id: job_definition_id,
		...getDisplayFields(definition),
		capacity: Jobs.calculateJobCapacity(state, active ?? definition),
	}
}

// Собирает стоимость, содержание, условия строительства и сноса.
function buildBuildingView(state, option, permissions)
{
	const definition_id = option.id
	const instance = state.buildings.find(
		// Ищет готовую запись по ID определения.
		(item) => item.definition_id === definition_id,
	)
	const upkeep_factor = Buildings.calculateUpkeepMultiplier(state, option)
	// Прогнозирует содержание заданного количества зданий.
	const forecastUpkeep = (amount) =>
		amount === 0 || upkeep_factor === 0
			? { money: 0, stress: 0 }
			: Forecast.calculateEffectForecast(
					state,
					(option.upkeep_effects ?? []).map(
						// Масштабирует эффект по количеству и коэффициенту.
						(effect) => EffectScaling.scaleEffect(effect, amount * upkeep_factor),
					),
					{ source: option, building: instance ?? option },
				)
	const reasons = [
		...permissions.gameplay.reasons,
		...option.reasons.map(
			// Кодирует причину недоступности стройки.
			(message) => createReason("CONSTRUCTION_UNAVAILABLE", message),
		),
	]
	return {
		id: definition_id,
		is_visible:
			option.amount > 0 ||
			!getUnmetConditionReasons(
				state,
				option.is_visible_conditions ?? [],
				{ source: option, building: option },
				"BUILDING_HIDDEN",
			).length,
		definition_id,
		runtime_id: instance?.id ?? null,
		...getDisplayFields(option),
		amount: option.amount,
		construction_amount: option.construction_amount,
		limit: option.limit,
		cost_money: option.cost_money,
		cost_production: option.cost_production,
		upkeep_per_instance: forecastUpkeep(1),
		upkeep_total: forecastUpkeep(option.amount),
		jobs: (option.job_ids ?? []).map(
			// Добавляет текущую вместимость каждой работы здания.
			(job_definition_id) => buildLinkedJobView(state, job_definition_id),
		),
		...buildAvailability(reasons),
		is_dimmed: reasons.length > 0,
		demolition: buildAvailability([
			...permissions.gameplay.reasons,
			...(!instance ? [createReason("NOT_BUILT", "Нет готового здания")] : []),
		]),
		demolition_refund: Math.floor(option.cost_money * GameRules.CONSTRUCTION_REFUND_RATE),
	}
}

// Возвращает видимые варианты в порядке каталога, включая скрытые при отладке.
function buildBuildingViews(state, permissions, debug)
{
	// Система предлагает сортированный список; публичный API сохраняет авторский порядок каталога.
	const options = new Map(
		Buildings.getConstructionOptions(state, { include_hidden: debug }).map(
			// Создаёт пару для индекса вариантов строительства.
			(item) => [item.id, item],
		),
	)
	return Object.keys(Registry.building)
		.filter(
			// Оставляет ID из набора вариантов.
			(definition_id) => options.has(definition_id),
		)
		.map(
			// Связывает определение с данными прохождения.
			(definition_id) => buildBuildingView(state, options.get(definition_id), permissions),
		)
}

// Собирает доступность решения и полный список причин отказа.
function buildDecisionView(state, { decision, is_visible = true }, permissions)
{
	const context = { source: decision, decision }
	const reasons = [
		...permissions.gameplay.reasons,
		...(!is_visible
			? [createReason("DECISION_HIDDEN", "Решение скрыто условиями видимости или исчерпано")]
			: []),
		...(decision.cooldown > 0
			? [createReason("COOLDOWN", `Осталось месяцев: ${decision.cooldown}`)]
			: []),
		...(decision.used_this_turn
			? [createReason("ALREADY_USED", "Уже использовано в этом месяце")]
			: []),
		...getUnmetConditionReasons(
			state,
			decision.take_conditions ?? [],
			context,
			"DECISION_CONDITION",
		),
	]
	return {
		id: decision.id,
		is_visible,
		...getDisplayFields(decision),
		cooldown: decision.cooldown,
		uses: decision.uses,
		max_uses: decision.max_uses,
		used_this_turn: decision.used_this_turn,
		...buildAvailability(reasons),
		is_dimmed: reasons.length > 0,
	}
}

// Формирует модель статуса с учётом видимости экземпляра.
function buildStatusView(status)
{
	const definition = resolveEntity("active_status", status)
	return {
		id: status.id,
		definition_id: status.definition_id,
		...getDisplayFields(definition),
		turns_left: status.turns_left,
		is_visible: status.is_visible ?? definition.is_visible ?? true,
	}
}

// Дополняет ответы первого события причинами недоступности.
function buildCurrentEvent(state, runtime)
{
	const current_event = Events.getCurrentEvent(state)
	if (current_event)
	{
		for (const option of current_event.options)
		{
			const reasons = [
				...(runtime.error ? [createReason("GAME_ERROR", "Требуется восстановление игры")] : []),
				...(!option.is_available
					? [createReason("EVENT_CONDITION", "Не выполнены условия ответа")]
					: []),
			]
			Object.assign(option, buildAvailability(reasons), {
				is_dimmed: reasons.length > 0,
			})
		}
	}
	return current_event
}

// Рассчитывает показатели панели и прогноз следующего хода.
function buildSummary(state, runtime, jobs, free)
{
	const housing = Math.max(0, Math.floor(Modifiers.calculateModifiedValue(state, "modf_maxSlaves")))
	if (!Number.isSafeInteger(housing))
	{
		throw new Error("Переполнение вместимости жилья")
	}
	const construction_count = jobs.filter(
		// Строительные работы одновременно занимают слот и резервируют место.
		(job) => job.tags.includes("construction"),
	).length
	return {
		turn: state.turn,
		date: Calendar.getCalendarDate(state.turn),
		money: state.money,
		slaves: state.slaves,
		free_slaves: free,
		max_slaves: housing,
		stress: state.stress,
		power:
			Modifiers.calculateModifiedValue(state, "modf_jobEfficiency") -
			(1 - Jobs.calculateStressEfficiency(state)),
		forecast:
			TurnManager.isGameFinished(state) || runtime.error
				? null
				: Forecast.calculateTurnForecast(state, { include_sources: true }),
		construction_slots: Buildings.calculateConstructionSlots(state),
		construction_slots_used: construction_count,
		farm_size: Buildings.calculateTotalBuildingLimit(state),
		farm_size_used:
			state.buildings.reduce(
				// Суммирует готовые экземпляры.
				(sum, building) => sum + building.amount,
				0,
			) + construction_count,
	}
}

// Собирает модель интерфейса, прогнозы и доступные команды.
export function buildGameView(state, runtime)
{
	const permissions = buildCommandPermissions(state, runtime)
	const free = Jobs.getFreeSlaves(state)
	const jobs = state.jobs.map(
		// Рассчитывает назначения с учётом общего запаса работников.
		(job) => buildJobView(state, job, free, permissions),
	)
	const buildings = buildBuildingViews(state, permissions, runtime.debug)
	const decisions = Decisions.getOptions(state, {
		include_hidden: runtime.debug,
	}).map(
		// Добавляет ограничения сеанса к условиям решения.
		(option) => buildDecisionView(state, option, permissions),
	)
	const all_statuses = state.active_statuses.map(buildStatusView)
	const current_event = buildCurrentEvent(state, runtime)
	const summary = buildSummary(state, runtime, jobs, free)
	return structuredClone({
		phase: state.phase,
		is_finished: TurnManager.isGameFinished(state),
		debug: runtime.debug,
		entities: buildEntityTooltips(state),
		hidden_statuses: runtime.debug
			? all_statuses.filter(
					// Отбирает скрытые статусы для отладки.
					(item) => !item.is_visible,
				)
			: [],
		hidden_buildings: runtime.debug
			? buildings.filter(
					// Отбирает скрытые здания для отладки.
					(item) => !item.is_visible,
				)
			: [],
		hidden_decisions: runtime.debug
			? decisions.filter(
					// Отбирает скрытые решения для отладки.
					(item) => !item.is_visible,
				)
			: [],
		debug_summary: runtime.debug
			? {
					grace: state.grace,
					difficulty: Events.calculateDifficultyFactor(state.turn),
				}
			: null,
		permissions,
		error: runtime.error,
		notice: runtime.notice,
		summary,
		jobs,
		buildings: buildings.filter(
			// Оставляет видимые здания.
			(item) => item.is_visible,
		),
		decisions: decisions.filter(
			// Оставляет видимые решения.
			(item) => item.is_visible,
		),
		statuses: all_statuses.filter(
			// Оставляет видимые статусы.
			(item) => item.is_visible,
		),
		current_event,
	})
}
