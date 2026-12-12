/**
 * Строительство, готовые здания, содержание и синхронизация общих работ.
 * Расчёты получают состояние явно; система не зависит от организатора месячного цикла.
 */

import { isTagSelector } from "../validation/selectors.js"
import { Balance, GameRules } from "../core/constants.js"
import {
	Registry,
	getDefinition,
	resolveEntity,
	hasTag,
} from "../core/registry.js"
import { checkCondition, checkConditions } from "./conditions.js"
import { calculateModifiedValue } from "./modifiers.js"
import { addJob, cancelTemporaryJob, reconcileAssignments } from "./jobs.js"
import { applyEffects } from "./effects.js"
import { scaleEffect } from "./effect_scaling.js"
import {
	validateBuildingDefinition,
	validateBuildingInteger,
} from "../validation/buildings.js"
import { validateJobAddition, validateJobDefinition } from "../validation/jobs.js"

/** @typedef {import("../core/game_state.js").GameStateData} GameStateData */
/** @typedef {import("../core/registry.js").EntityContext} EntityContext */

/**
 * Разрешает и проверяет определение перед операцией.
 * @param {string} id ID здания.
 * @returns {Object} Определение.
 */
function getBuildingDefinition(id) {
	const definition = getDefinition("building", id)
	validateBuildingDefinition(definition)
	return definition
}

/**
 * Ограничивает конечный числовой лимит и округляет вниз.
 * @param {number} value Рассчитанный лимит.
 * @returns {number} Неотрицательное безопасное целое.
 */
function normalizeLimit(value) {
	if (!Number.isFinite(value)) throw new Error("Переполнение лимита зданий")
	const result = Math.max(0, Math.floor(value))
	validateBuildingInteger(result, "limit")
	return result
}

/**
 * Возвращает количество готовых экземпляров вида; отсутствие записи означает ноль.
 * @param {GameStateData} state Состояние.
 * @param {string} id ID здания.
 * @returns {number} Количество.
 */
function countBuilding(state, id) {
	return state.buildings.find((building) => building.id === id)?.amount ?? 0
}

/**
 * Выбирает все активные работы с тегом construction.
 * @param {GameStateData} state Состояние.
 * @returns {Object[]} Работы, занимающие строительные слоты.
 */
function getConstructions(state) {
	return state.jobs.filter((job) =>
		hasTag(resolveEntity("job", job), "construction"),
	)
}

/**
 * Рассчитывает число строительных слотов с аддитивным бонусом.
 * @param {GameStateData} state Состояние для расчёта.
 * @returns {number} Число слотов.
 */
export function calculateConstructionSlots(state) {
	return normalizeLimit(
		Balance.CONSTRUCTION_SLOTS +
			calculateModifiedValue(state, "modf_constructionSlots"),
	)
}

/**
 * Рассчитывает общий максимум готовых зданий и активных строек.
 * @param {GameStateData} state Состояние для расчёта.
 * @returns {number} Общий лимит плантации.
 */
export function calculateFarmSize(state) {
	return normalizeLimit(
		GameRules.BASE_MAX_BUILDINGS +
			calculateModifiedValue(state, "modf_farmSize"),
	)
}

/**
 * Рассчитывает индивидуальный максимум по тегам; -1 сохраняет отсутствие ограничения.
 * @param {GameStateData} state Состояние для расчёта.
 * @param {string} building_id ID здания.
 * @returns {number} Лимит либо -1.
 */
export function calculateBuildingLimit(state, building_id) {
	const building = getBuildingDefinition(building_id)
	if (building.base_max_amount === -1) return -1
	return normalizeLimit(
		building.base_max_amount +
			calculateModifiedValue(state, "modf_maxBuildings", building),
	)
}

/**
 * Проверяет все причины недоступности запуска без изменения состояния.
 * @param {GameStateData} state Состояние.
 * @param {string} building_id ID здания.
 * @returns {{allowed: boolean, reasons: string[]}} Все причины запрета.
 */
export function checkConstruction(state, building_id) {
	const definition = getBuildingDefinition(building_id)
	const context = { source: definition, building: definition }
	const reasons = []
	if (state.phase !== "player")
		reasons.push("Строительство доступно только в фазе игрока")
	if (
		countBuilding(state, building_id) === 0 &&
		!checkConditions(state, definition.is_visible_conditions ?? [], context)
	)
		reasons.push("Здание скрыто условиями видимости")
	for (const [index, condition] of (
		definition.construction_conditions ?? []
	).entries()) {
		if (!checkCondition(state, condition, context))
			reasons.push(`Не выполнено условие строительства №${index + 1}`)
	}
	if (definition.cost_money > 0 && state.money < definition.cost_money)
		reasons.push("Недостаточно денег")
	const constructions = getConstructions(state)
	if (constructions.length >= calculateConstructionSlots(state))
		reasons.push("Нет свободных строительных слотов")
	const total =
		state.buildings.reduce((sum, building) => sum + building.amount, 0) +
		constructions.length
	if (total >= calculateFarmSize(state))
		reasons.push("Достигнут общий лимит построек")
	const limit = calculateBuildingLimit(state, building_id)
	const amount =
		countBuilding(state, building_id) +
		constructions.filter((job) => job.building_id === building_id).length
	if (limit !== -1 && amount >= limit)
		reasons.push("Достигнут индивидуальный лимит здания")
	return { allowed: reasons.length === 0, reasons }
}

/**
 * Возвращает видимые определения с количеством, лимитом и доступностью; построенное всегда видно.
 * @param {GameStateData} state Состояние для чтения.
 * @returns {Object[]} Чистые модели доступного строительства по возрастанию цены.
 */
export function getBuildingOptions(state) {
	return Object.keys(Registry.building)
		.map((id) => getBuildingDefinition(id))
		.filter(
			(definition) =>
				countBuilding(state, definition.id) > 0 ||
				checkConditions(state, definition.is_visible_conditions ?? [], {
					source: definition,
					building: definition,
				}),
		)
		.sort((first, second) => first.cost_money - second.cost_money)
		.map((definition) => {
			const availability = checkConstruction(state, definition.id)
			return {
				...structuredClone(definition),
				amount: countBuilding(state, definition.id),
				construction_amount: getConstructions(state).filter(
					(job) => job.building_id === definition.id,
				).length,
				limit: calculateBuildingLimit(state, definition.id),
				is_available: availability.allowed,
				is_dimmed: !availability.allowed,
				reasons: availability.reasons,
			}
		})
}

/**
 * Списывает цену и создаёт dynamic-стройку с уникальным среди активных работ ID.
 * @param {GameStateData} state Изменяемое состояние.
 * @param {string} building_id ID здания.
 * @returns {void}
 */
export function startConstruction(state, building_id) {
	const availability = checkConstruction(state, building_id)
	if (!availability.allowed) throw new Error(availability.reasons.join("; "))
	const definition = getBuildingDefinition(building_id)
	const prefix = `job_construction_${building_id.replace(/^bld_/, "")}_`
	let number = countBuilding(state, building_id) + 1
	while (state.jobs.some((job) => job.id === prefix + number)) number++
	const job = {
		id: prefix + number,
		icon: ["construction", ...(definition.icon ?? [])],
		name: `Строительство: ${definition.name}`,
		description: `После завершения добавляет здание «${definition.name}».`,
		tags: ["construction"],
		mode: "temporary",
		base_capacity: -1,
		assigned_slaves: 0,
		production_required: definition.cost_production,
		production_gained: 0,
		building_id,
		paid_money: definition.cost_money,
		per_slave_effects: [],
		per_slave_modifiers: [],
		on_complete_effects: [
			{ type: "effct_addBuilding", id: building_id, amount: 1 },
		],
	}
	validateJobAddition(job)
	const money = state.money - definition.cost_money
	if (!Number.isSafeInteger(money))
		throw new Error("Переполнение денег при строительстве")
	addJob(state, job)
	state.money = money
}

/**
 * Отменяет временную работу с тегом construction и возвращает половину оплаты.
 * @param {GameStateData} state Состояние.
 * @param {string} job_id ID стройки.
 * @returns {void}
 */
export function cancelConstruction(state, job_id) {
	const job = state.jobs.find((entry) => entry.id === job_id)
	if (!job || !hasTag(resolveEntity("job", job), "construction"))
		throw new Error(`Нет активной стройки: ${job_id}`)
	cancelTemporaryJob(state, job_id)
}

/**
 * Создаёт недостающие общие работы и удаляет потерявшие последний источник.
 * Все ссылки проверяет до изменения jobs; назначения сохраняет в пределах вместимости.
 * @param {GameStateData} state Состояние после изменения зданий.
 * @returns {void}
 */
export function syncBuildingJobs(state) {
	const required_ids = new Set()
	for (const building of state.buildings) {
		validateBuildingInteger(building.amount, "amount", 1)
		for (const id of getDefinition("building", building.id).job_ids ?? [])
			required_ids.add(id)
	}
	for (const id of required_ids) {
		validateJobDefinition(getDefinition("job", id), "permanent")
		validateJobAddition({ id })
		const existing = state.jobs.filter((job) => job.id === id)
		if (
			existing.length > 1 ||
			existing.some((job) => job.mode !== "permanent")
		)
			throw new Error(`Конфликт ID общей работы: ${id}`)
	}
	state.jobs = state.jobs.filter(
		(job) =>
			job.mode !== "permanent" || required_ids.has(job.id),
	)
	for (const id of required_ids) {
		if (!state.jobs.some((job) => job.id === id)) addJob(state, { id })
	}
	reconcileAssignments(state)
}

/**
 * Добавляет экземпляры последовательно, выполняя полный on_construction_finished_effects каждого.
 * Принудительное добавление не проверяет цену и строительные лимиты.
 * @param {GameStateData} state Изменяемое состояние.
 * @param {string} building_id ID здания.
 * @param {number} amount Неотрицательное количество.
 * @param {EntityContext} [context] Контекст эффектов.
 * @returns {void}
 */
export function addBuilding(state, building_id, amount, context) {
	const definition = getBuildingDefinition(building_id)
	validateBuildingInteger(amount, "amount")
	validateBuildingInteger(
		countBuilding(state, building_id) + amount,
		"amount",
	)
	for (let index = 0; index < amount; index++) {
		let building = state.buildings.find((entry) => entry.id === building_id)
		if (building) building.amount++
		else {
			building = { id: building_id, amount: 1 }
			state.buildings.push(building)
		}
		syncBuildingJobs(state)
		applyEffects(state, definition.on_construction_finished_effects ?? [], {
			...context,
			source: definition,
			building,
			stop_on_job_removal: false,
		})
	}
}

/**
 * Удаляет все совпавшие по тегу готовые здания без возврата; стройки сохраняет.
 * @param {GameStateData} state Изменяемое состояние.
 * @param {string} tag Тег либо all.
 * @param {EntityContext} [context] Контекст вызывающего эффекта.
 * @returns {void}
 */
export function removeBuildings(state, tag, context) {
	if (!isTagSelector(tag)) throw new Error("Ожидался тег здания")
	const removed = state.buildings.filter((building) =>
		hasTag(getDefinition("building", building.id), tag),
	)
	state.buildings = state.buildings.filter(
		(building) => !removed.includes(building),
	)
	syncBuildingJobs(state)
}

/**
 * Мгновенно сносит один готовый экземпляр с возвратом половины цены.
 * @param {GameStateData} state Изменяемое состояние.
 * @param {string} building_id ID здания.
 * @returns {void}
 */
export function demolishBuilding(state, building_id) {
	const definition = getBuildingDefinition(building_id)
	const building = state.buildings.find((entry) => entry.id === building_id)
	if (!building) throw new Error(`Нет готового здания: ${building_id}`)
	const money =
		state.money +
		Math.floor(definition.cost_money * GameRules.CONSTRUCTION_REFUND_RATE)
	if (!Number.isSafeInteger(money))
		throw new Error("Переполнение денег при сносе")
	state.money = money
	building.amount--
	if (building.amount === 0)
		state.buildings = state.buildings.filter((entry) => entry !== building)
	syncBuildingJobs(state)
}

/**
 * Рассчитывает неотрицательный множитель содержания с бонусами по тегам здания.
 * @param {GameStateData} state Состояние для расчёта.
 * @param {Object|string} building Определение, runtime-запись либо ID.
 * @returns {number} Коэффициент без округления.
 */
export function calculateBuildingUpkeep(state, building) {
	const target =
		typeof building === "string"
			? getBuildingDefinition(building)
			: building
	const factor = calculateModifiedValue(state, "modf_buildingUpkeep", target)
	if (!Number.isFinite(factor))
		throw new Error("Переполнение коэффициента содержания")
	return Math.max(0, factor)
}

/**
 * Готовит независимый список содержания по количествам и модификаторам переданного состояния.
 * Нулевой коэффициент отключает весь список, включая случайность и операции сущностей.
 * @param {GameStateData} state Состояние для расчёта.
 * @param {EntityContext} [context] При наличии read_state расчёт использует его.
 * @returns {Object[]} Подготовленные эффекты без раннего округления.
 */
export function getBuildingUpkeepEffects(state, context) {
	const read_state = context?.read_state ?? state
	return read_state.buildings.flatMap((building) => {
		validateBuildingInteger(building.amount, "amount", 1)
		const definition = getBuildingDefinition(building.id)
		const scale =
			building.amount * calculateBuildingUpkeep(read_state, definition)
		if (scale === 0) return []
		return (definition.upkeep_effects ?? []).map((effect) =>
			scaleEffect(effect, scale),
		)
	})
}

/**
 * Выполняет месячные эффекты исходных зданий, даже удалённых после снимка.
 * Весь расчёт подготавливается до первого эффекта; исходные списки выполняются целиком.
 * @param {GameStateData} state Основное изменяемое состояние.
 * @param {EntityContext} [context] read_state содержит состояние для расчёта.
 * @returns {void}
 */
export function processBuildings(state, context) {
	const read_state = context?.read_state ?? state
	const entries = read_state.buildings.map((building) => {
		validateBuildingInteger(building.amount, "amount", 1)
		const definition = getBuildingDefinition(building.id)
		return {
			building: structuredClone(building),
			source: definition,
			effects: (definition.on_turn_effects ?? []).map((effect) =>
				scaleEffect(effect, building.amount),
			),
		}
	})
	for (const entry of entries) {
		applyEffects(state, entry.effects, {
			...context,
			read_state,
			source: entry.source,
			building: entry.building,
			stop_on_job_removal: false,
		})
	}
}
