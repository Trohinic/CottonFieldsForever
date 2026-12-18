// @ts-check
// Готовые здания одного вида хранятся общей записью. Каждая стройка — отдельная временная работа.

import * as EntityIds from "../core/entities/entity_ids.js"
import { Balance, GameRules } from "../core/constants.js"
import {
	Registry,
	getDefinition,
	resolveEntity,
	hasTag,
	matchesEntitySelector,
	resolveEntitySelector,
} from "../core/entities/registry.js"
import * as Conditions from "./conditions.js"
import * as Modifiers from "./modifiers/modifiers.js"
import * as Jobs from "./jobs.js"
import * as Effects from "./effects/effects.js"
import * as EffectScaling from "./effects/scaling.js"
import * as BuildingValidation from "../validation/buildings.js"
import * as JobValidation from "../validation/jobs.js"

/** @typedef {import("../core/session/game_state.js").GameStateData} GameStateData */
/** @typedef {import("../core/session/game_state.js").BuildingInstance} BuildingInstance */
/** @typedef {import("../core/entities/registry.js").EntityContext} EntityContext */
/** @typedef {{allowed: boolean, reasons: string[]}} ConstructionAvailability */

/**
 * @typedef {Object} BuildingDefinition
 * @property {string} id
 * @property {string} name
 * @property {string} description
 * @property {string[]} tags
 * @property {string[]} [icon]
 * @property {number} cost_money Цена запуска в центах.
 * @property {number} cost_production Цель строительной работы.
 * @property {number} base_max_amount При −1 лимит вида отключён.
 * @property {string[]} [job_ids] Общие постоянные работы.
 * @property {Object[]} [is_visible_conditions]
 * @property {Object[]} [construction_conditions]
 * @property {Object[]} [upkeep_effects]
 * @property {Object[]} [on_turn_effects]
 * @property {Object[]} [on_construction_finished_effects]
 * @property {Object[]} [modifiers]
 */

// Получает и проверяет определение здания.
/** @param {string} definition_id */
function getValidatedDefinition(definition_id)
{
	const definition = /** @type {BuildingDefinition} */ (getDefinition("building", definition_id))
	BuildingValidation.validateBuildingDefinition(definition)
	return definition
}

// Округляет лимит вниз, ограничивает нулём и проверяет диапазон.
/** @param {number} value */
function normalizeLimit(value)
{
	if (!Number.isFinite(value))
	{
		throw new Error("Переполнение лимита зданий")
	}
	const result = Math.max(0, Math.floor(value))
	BuildingValidation.validateBuildingInteger(result, "limit")
	return result
}

// Считает готовые экземпляры одного вида.
/**
 * @param {GameStateData} state
 * @param {string} definition_id
 */
function countCompleted(state, definition_id)
{
	return (
		state.buildings.find(
			// Находит запись по ID определения.
			(building) => building.definition_id === definition_id,
		)?.amount ?? 0
	)
}

// Считает готовые здания с заданными тегами, исключая стройки.
/**
 * @param {GameStateData} state
 * @param {string|string[]} tag
 */
export function countBuildingsByTag(state, tag)
{
	let count = 0
	for (const building of state.buildings)
	{
		if (hasTag(resolveEntity("building", building), tag))
		{
			count += building.amount
		}
	}
	return count
}

// Работа с тегом construction занимает слот даже без поля building_id.
/** @param {GameStateData} state */
function getActiveConstructions(state)
{
	return state.jobs.filter(
		// Проверяет тег construction у работы.
		(job) => hasTag(resolveEntity("job", job), "construction"),
	)
}

// Рассчитывает число строительных слотов с бонусами.
/** @param {GameStateData} state */
export function calculateConstructionSlots(state)
{
	return normalizeLimit(
		Balance.CONSTRUCTION_SLOTS + Modifiers.calculateModifiedValue(state, "modf_constructionSlots"),
	)
}

// Вычисляет общий лимит готовых зданий и строек.
/** @param {GameStateData} state */
export function calculateTotalBuildingLimit(state)
{
	return normalizeLimit(
		GameRules.BASE_MAX_BUILDINGS + Modifiers.calculateModifiedValue(state, "modf_farmSize"),
	)
}

// Рассчитывает лимит вида с учётом значения −1.
/**
 * @param {GameStateData} state
 * @param {string} definition_id
 */
export function calculateTypeLimit(state, definition_id)
{
	const definition = getValidatedDefinition(definition_id)
	if (definition.base_max_amount === -1)
	{
		return -1
	}
	return normalizeLimit(
		definition.base_max_amount +
			Modifiers.calculateModifiedValue(state, "modf_maxBuildings", definition),
	)
}

// Построенный вид остаётся в каталоге, даже если условия видимости изменились.
/**
 * @param {GameStateData} state
 * @param {BuildingDefinition} definition
 */
function isVisible(state, definition)
{
	return (
		countCompleted(state, definition.id) > 0 ||
		Conditions.areAllMet(state, definition.is_visible_conditions ?? [], {
			source: definition,
			building: definition,
		})
	)
}

// Собирает причины запрета запуска стройки.
/**
 * @param {GameStateData} state
 * @param {string} definition_id
 * @returns {ConstructionAvailability}
 */
export function checkConstructionAvailability(state, definition_id)
{
	const definition = getValidatedDefinition(definition_id)
	const context = { source: definition, building: definition }
	const reasons = []
	// Интерфейс показывает все причины отказа в порядке проверок.
	if (state.phase !== "player")
	{
		reasons.push("Строительство доступно только в фазе игрока")
	}
	if (!isVisible(state, definition))
	{
		reasons.push("Здание скрыто условиями видимости")
	}
	for (const [index, condition] of (definition.construction_conditions ?? []).entries())
	{
		if (!Conditions.isMet(state, condition, context))
		{
			reasons.push(`Не выполнено условие строительства №${index + 1}`)
		}
	}
	if (definition.cost_money > 0 && state.money < definition.cost_money)
	{
		reasons.push("Недостаточно денег")
	}

	// Стройка сразу резервирует слот, место на плантации и место в лимите вида.
	const constructions = getActiveConstructions(state)
	if (constructions.length >= calculateConstructionSlots(state))
	{
		reasons.push("Нет свободных строительных слотов")
	}
	const completed = state.buildings.reduce(
		// Суммирует готовые экземпляры для общего лимита.
		(sum, building) => sum + building.amount,
		0,
	)
	if (completed + constructions.length >= calculateTotalBuildingLimit(state))
	{
		reasons.push("Достигнут общий лимит построек")
	}

	const limit = calculateTypeLimit(state, definition_id)
	const reserved = constructions.filter(
		// Отбирает стройки нужного вида для лимита.
		(job) => job.building_id === definition_id,
	).length
	if (limit !== -1 && countCompleted(state, definition_id) + reserved >= limit)
	{
		reasons.push("Достигнут индивидуальный лимит здания")
	}
	return { allowed: reasons.length === 0, reasons }
}

// Отладка может показать скрытые варианты. Правила запуска остаются прежними.
/**
 * @param {GameStateData} state
 * @param {{include_hidden?: boolean}} [options]
 */
export function getConstructionOptions(state, { include_hidden = false } = {})
{
	return Object.keys(Registry.building)
		.map(getValidatedDefinition)
		.filter(
			// Применяет правила видимости и режим отладки.
			(definition) => include_hidden || isVisible(state, definition),
		)
		.sort(
			// Сравнивает денежную стоимость вариантов.
			(first, second) => first.cost_money - second.cost_money,
		)
		.map(
			// Строит вариант с количеством, лимитом и причинами отказа.
			(definition) =>
			{
				const availability = checkConstructionAvailability(state, definition.id)
				return {
					...structuredClone(definition),
					amount: countCompleted(state, definition.id),
					construction_amount: getActiveConstructions(state).filter(
						// Находит незавершённые стройки текущего вида.
						(job) => job.building_id === definition.id,
					).length,
					limit: calculateTypeLimit(state, definition.id),
					is_available: availability.allowed,
					is_dimmed: !availability.allowed,
					reasons: availability.reasons,
				}
			},
		)
}

// Проверяет условия и запускает оплаченную стройку игрока.
/**
 * @param {GameStateData} state
 * @param {string} definition_id
 */
export function startConstruction(state, definition_id)
{
	const availability = checkConstructionAvailability(state, definition_id)
	if (!availability.allowed)
	{
		throw new Error(availability.reasons.join("; "))
	}
	const definition = getValidatedDefinition(definition_id)
	createConstructionJob(state, definition, definition.cost_production, definition.cost_money)
}

// Эффект пропускает проверки игрока, слотов и лимитов. При отмене возвращать нечего.
/**
 * @param {GameStateData} state
 * @param {string} definition_id
 * @param {number} [production_cost]
 */
export function startConstructionFromEffect(state, definition_id, production_cost)
{
	const definition = getValidatedDefinition(definition_id)
	createConstructionJob(state, definition, production_cost ?? definition.cost_production, 0)
}

// Создаёт строительную работу с заданной оплатой и целью.
/**
 * @param {GameStateData} state
 * @param {BuildingDefinition} definition
 * @param {number} production_cost
 * @param {number} paid_money
 */
function createConstructionJob(state, definition, production_cost, paid_money)
{
	const building_definition_id = definition.id
	const job_definition_id = `job_construction_${building_definition_id.replace(/^bld_/, "")}`
	const job = {
		id: job_definition_id,
		icon: ["construction", ...(definition.icon ?? [])],
		name: `Строительство: ${definition.name}`,
		description: `После завершения добавляет здание «${definition.name}».`,
		tags: ["construction"],
		mode: "temporary",
		base_capacity: -1,
		assigned_slaves: 0,
		production_required: production_cost,
		production_gained: 0,
		building_id: building_definition_id, // Ключ сохранения версии 1.
		paid_money, // Отмена учитывает фактическую оплату.
		per_slave_effects: [],
		per_slave_modifiers: [],
		on_complete_effects: [
			{ type: "effct_addBuilding", definition_id: building_definition_id, amount: 1 },
		],
	}
	JobValidation.validateJobAddition(job)
	const money = state.money - paid_money
	if (!Number.isSafeInteger(money))
	{
		throw new Error("Переполнение денег при строительстве")
	}

	// Списываем цену только после успешного добавления работы.
	Jobs.addJob(state, job)
	state.money = money
}

// Отменяет стройку по ID временной работы.
/**
 * @param {GameStateData} state
 * @param {string} instance_id ID строительной работы.
 */
export function cancelConstruction(state, instance_id)
{
	const job = state.jobs.find(
		// Находит запись стройки по ID экземпляра.
		(entry) => entry.id === instance_id,
	)
	if (!job || !hasTag(resolveEntity("job", job), "construction"))
	{
		throw new Error(`Нет активной стройки: ${instance_id}`)
	}
	Jobs.cancelTemporaryJob(state, instance_id)
}

// Согласует общие работы со зданиями и сверяет назначения.
/** @param {GameStateData} state */
export function syncLinkedJobs(state)
{
	const required_job_ids = new Set()
	for (const building of state.buildings)
	{
		BuildingValidation.validateBuildingInteger(building.amount, "amount", 1)
		const definition = /** @type {BuildingDefinition} */ (
			getDefinition("building", building.definition_id)
		)
		for (const job_definition_id of definition.job_ids ?? [])
		{
			required_job_ids.add(job_definition_id)
		}
	}
	// Проверяем все общие работы до удаления или добавления записей.
	for (const job_definition_id of required_job_ids)
	{
		JobValidation.validateJobDefinition(getDefinition("job", job_definition_id), "permanent")
		JobValidation.validateJobAddition({ definition_id: job_definition_id })
		const existing = state.jobs.filter(
			// Отбирает существующие работы одного определения.
			(job) => job.definition_id === job_definition_id,
		)
		if (
			existing.length > 1 ||
			existing.some(
				// Ищет конфликт с непостоянной работой.
				(job) => job.mode !== "permanent",
			)
		)
		{
			throw new Error(`Конфликт ID общей работы: ${job_definition_id}`)
		}
	}
	// Общая работа нужна, пока её даёт хотя бы одно здание.
	state.jobs = state.jobs.filter(
		// Убирает ставшие ненужными постоянные работы.
		(job) => job.mode !== "permanent" || required_job_ids.has(job.definition_id),
	)
	for (const job_definition_id of required_job_ids)
	{
		if (
			!state.jobs.some(
				// Проверяет наличие обязательной работы.
				(job) => job.definition_id === job_definition_id,
			)
		)
		{
			Jobs.addJob(state, { definition_id: job_definition_id })
		}
	}
	Jobs.reconcileAssignments(state)
}

// Готовые экземпляры добавляются без оплаты и проверки строительных лимитов.
/**
 * @param {GameStateData} state
 * @param {string} definition_id
 * @param {number} amount
 * @param {EntityContext} [context]
 */
export function addCompletedBuildings(state, definition_id, amount, context)
{
	const definition = getValidatedDefinition(definition_id)
	BuildingValidation.validateBuildingInteger(amount, "amount")
	BuildingValidation.validateBuildingInteger(
		countCompleted(state, definition_id) + amount,
		"amount",
	)
	// Эффект завершения может удалить здание. Следующий экземпляр ищет запись заново.
	for (let index = 0; index < amount; index++)
	{
		let instance = state.buildings.find(
			// Ищет запись для увеличения количества.
			(entry) => entry.definition_id === definition_id,
		)
		if (instance)
		{
			instance.amount++
		}
		else
		{
			instance = { ...EntityIds.createEntityIdentity(state, definition_id), amount: 1 }
			state.buildings.push(instance)
		}
		syncLinkedJobs(state)
		Effects.validateAndApplyEffects(state, definition.on_construction_finished_effects ?? [], {
			...context,
			source: instance,
			building: instance,
			stop_on_job_removal: false,
		})
	}
}

// Удаление эффектом не возвращает деньги и не отменяет стройки.
/**
 * @param {GameStateData} state
 * @param {Object|string|string[]} selector
 * @param {EntityContext} [context]
 * @param {number} [amount]
 */
export function removeMatchingBuildings(state, selector, context, amount)
{
	if (amount !== undefined)
	{
		BuildingValidation.validateBuildingInteger(amount, "amount")
	}
	if (typeof selector === "string" || Array.isArray(selector))
	{
		selector = { tag: selector }
	}
	const resolved = resolveEntitySelector("building", selector, context)
	if (amount === 0)
	{
		return
	}
	// Количество для удаления распределяется между видами в порядке записей.
	let remaining = amount ?? Infinity
	state.buildings = state.buildings.filter(
		// Уменьшает количество по селектору и оставляет непустые записи.
		(building) =>
		{
			if (remaining === 0 || !matchesEntitySelector("building", building, resolved))
			{
				return true
			}
			const removed = Math.min(building.amount, remaining)
			building.amount -= removed
			remaining -= removed
			return building.amount > 0
		},
	)
	syncLinkedJobs(state)
}

// Сносит один экземпляр с частичным возвратом цены.
/**
 * @param {GameStateData} state
 * @param {string} instance_id ID записи готового здания.
 */
export function demolish(state, instance_id)
{
	const building = state.buildings.find(
		// Находит сносимое здание по ID экземпляра.
		(entry) => entry.id === instance_id,
	)
	if (!building)
	{
		throw new Error(`Нет готового здания: ${instance_id}`)
	}
	const definition = getValidatedDefinition(building.definition_id)
	const money = state.money + Math.floor(definition.cost_money * GameRules.CONSTRUCTION_REFUND_RATE)
	if (!Number.isSafeInteger(money))
	{
		throw new Error("Переполнение денег при сносе")
	}
	state.money = money
	building.amount--
	if (building.amount === 0)
	{
		state.buildings = state.buildings.filter(
			// Исключает опустевшую запись здания.
			(entry) => entry !== building,
		)
	}
	syncLinkedJobs(state)
}

// Рассчитывает множитель содержания с учётом модификаторов.
/**
 * @param {GameStateData} state
 * @param {BuildingDefinition|BuildingInstance|string} building
 */
export function calculateUpkeepMultiplier(state, building)
{
	const target = typeof building === "string" ? getValidatedDefinition(building) : building
	const factor = Modifiers.calculateModifiedValue(state, "modf_buildingUpkeep", target)
	if (!Number.isFinite(factor))
	{
		throw new Error("Переполнение коэффициента содержания")
	}
	return Math.max(0, factor)
}

// Возвращает общий список эффектов содержания.
/**
 * @param {GameStateData} state
 * @param {EntityContext} [context]
 */
export function getUpkeepEffects(state, context)
{
	return prepareUpkeepEntries(state, context).flatMap(
		// Извлекает подготовленные эффекты одного источника.
		(entry) => entry.effects,
	)
}

// Готовит эффекты содержания с сохранением источников.
/**
 * @param {GameStateData} state
 * @param {EntityContext} [context]
 */
function prepareUpkeepEntries(state, context)
{
	const read_state = context?.read_state ?? state
	return read_state.buildings.flatMap(
		// Пропускает нулевой масштаб и создаёт запись содержания.
		(building) =>
		{
			BuildingValidation.validateBuildingInteger(building.amount, "amount", 1)
			const definition = getValidatedDefinition(building.definition_id)
			const scale = building.amount * calculateUpkeepMultiplier(read_state, definition)
			// При нулевом содержании пропускаем и случайные ветви, не расходуя генератор.
			if (scale === 0)
			{
				return []
			}
			return [
				{
					building,
					effects: (definition.upkeep_effects ?? []).map(
						// Масштабирует один эффект содержания.
						(effect) => EffectScaling.scaleEffect(effect, scale),
					),
				},
			]
		},
	)
}

// Для self сохраняем исходную запись даже после её удаления из текущего состояния.
/**
 * @param {GameStateData} state
 * @param {EntityContext} [context]
 */
export function applyUpkeepEffects(state, context)
{
	for (const entry of prepareUpkeepEntries(state, context))
	{
		Effects.validateAndApplyEffects(state, entry.effects, {
			...context,
			source: entry.building,
			building: entry.building,
			stop_on_job_removal: false,
		})
	}
}

// Выполняет месячные эффекты исходных зданий.
/**
 * @param {GameStateData} state
 * @param {EntityContext} [context]
 */
export function applyTurnEffects(state, context)
{
	const read_state = context?.read_state ?? state
	// Готовим все действия до первого эффекта. Снос в ходе расчёта не отменяет их.
	const entries = read_state.buildings.map(
		// Копирует источник и готовит список до изменения состояния.
		(building) =>
		{
			BuildingValidation.validateBuildingInteger(building.amount, "amount", 1)
			const definition = getValidatedDefinition(building.definition_id)
			return {
				building: structuredClone(building),
				source: definition,
				effects: (definition.on_turn_effects ?? []).map(
					// Умножает действие на число готовых экземпляров.
					(effect) => EffectScaling.scaleEffect(effect, building.amount),
				),
			}
		},
	)
	for (const entry of entries)
	{
		Effects.validateAndApplyEffects(state, entry.effects, {
			...context,
			read_state,
			source: entry.source,
			building: entry.building,
			stop_on_job_removal: false,
		})
	}
}
