/**
 * Строительство, готовые здания, содержание и синхронизация общих работ.
 * Расчёты получают состояние явно; система не зависит от организатора месячного цикла.
 */

import { createEntityIdentity } from "../core/entity_ids.js"
import { Balance, GameRules } from "../core/constants.js"
import {
	Registry,
	getDefinition,
	resolveEntity,
	hasTag,
	matchesEntitySelector,
	resolveEntitySelector,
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
	return state.buildings.find((building) => building.definition_id === id)?.amount ?? 0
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
export function getBuildingOptions(state, { include_hidden = false } = {}) {
	return Object.keys(Registry.building)
		.map((id) => getBuildingDefinition(id))
		.filter(
			(definition) =>
				include_hidden ||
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
	createConstruction(state, building_id, definition.cost_production, definition.cost_money)
}

/**
 * Бесплатно создаёт стройку без проверки фазы, видимости, условий, слотов и лимитов.
 * @param {GameStateData} state Изменяемое состояние.
 * @param {string} building_id ID определения здания.
 * @param {number} [production_cost] Положительная целая цель; по умолчанию из здания.
 * @returns {void}
 */
export function startConstructionFromEffect(state, building_id, production_cost) {
	const definition = getBuildingDefinition(building_id)
	createConstruction(state, building_id, production_cost ?? definition.cost_production, 0)
}

/**
 * Создаёт стройку и списывает переданную оплату после проверки данных.
 * @param {GameStateData} state Изменяемое состояние.
 * @param {string} building_id ID определения здания.
 * @param {number} production_cost Требуемое производство.
 * @param {number} paid_money Оплата в центах.
 * @returns {void}
 */
function createConstruction(state, building_id, production_cost, paid_money) {
	const definition = getBuildingDefinition(building_id)
	const definition_id = `job_construction_${building_id.replace(/^bld_/, "")}`
	const job = {
		id: definition_id,
		icon: ["construction", ...(definition.icon ?? [])],
		name: `Строительство: ${definition.name}`,
		description: `После завершения добавляет здание «${definition.name}».`,
		tags: ["construction"],
		mode: "temporary",
		base_capacity: -1,
		assigned_slaves: 0,
		production_required: production_cost,
		production_gained: 0,
		building_id,
		paid_money,
		per_slave_effects: [],
		per_slave_modifiers: [],
		on_complete_effects: [
			{ type: "effct_addBuilding", definition_id: building_id, amount: 1 },
		],
	}
	validateJobAddition(job)
	const money = state.money - paid_money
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
		for (const id of getDefinition("building", building.definition_id).job_ids ?? [])
			required_ids.add(id)
	}
	for (const id of required_ids) {
		validateJobDefinition(getDefinition("job", id), "permanent")
		validateJobAddition({ definition_id: id })
		const existing = state.jobs.filter((job) => job.definition_id === id)
		if (
			existing.length > 1 ||
			existing.some((job) => job.mode !== "permanent")
		)
			throw new Error(`Конфликт ID общей работы: ${id}`)
	}
	state.jobs = state.jobs.filter(
		(job) =>
			job.mode !== "permanent" || required_ids.has(job.definition_id),
	)
	for (const id of required_ids) {
		if (!state.jobs.some((job) => job.definition_id === id)) addJob(state, { definition_id: id })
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
		let building = state.buildings.find((entry) => entry.definition_id === building_id)
		if (building) building.amount++
		else {
			building = { ...createEntityIdentity(state, building_id), amount: 1 }
			state.buildings.push(building)
		}
		syncBuildingJobs(state)
		applyEffects(state, definition.on_construction_finished_effects ?? [], {
			...context,
			source: building,
			building,
			stop_on_job_removal: false,
		})
	}
}

/**
 * Удаляет готовые экземпляры по порядку buildings без возврата; стройки сохраняет.
 * @param {GameStateData} state Изменяемое состояние.
 * @param {Object|string|string[]} selector Выбор id/definition_id/tag либо прямой тег.
 * @param {EntityContext} [context] Контекст вызывающего эффекта.
 * @param {number} [amount] Общий лимит удаления; без него удаляются все совпадения.
 * @returns {void}
 */
export function removeBuildings(state, selector, context, amount) {
	if (amount !== undefined) validateBuildingInteger(amount, "amount")
	if (typeof selector === "string" || Array.isArray(selector)) selector = { tag: selector }
	selector = resolveEntitySelector("building", selector, context)
	if (amount === 0) return
	let remaining = amount ?? Infinity
	state.buildings = state.buildings.filter((building) => {
		if (remaining === 0 || !matchesEntitySelector("building", building, selector)) return true
		const removed = Math.min(building.amount, remaining)
		building.amount -= removed
		remaining -= removed
		return building.amount > 0
	})
	syncBuildingJobs(state)
}

/**
 * Мгновенно сносит один готовый экземпляр с возвратом половины цены.
 * @param {GameStateData} state Изменяемое состояние.
 * @param {string} building_id ID здания.
 * @returns {void}
 */
export function demolishBuilding(state, building_id) {
	const building = state.buildings.find((entry) => entry.id === building_id)
	if (!building) throw new Error(`Нет готового здания: ${building_id}`)
	const definition = getBuildingDefinition(building.definition_id)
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
	return getBuildingUpkeepEntries(state, context).flatMap((entry) => entry.effects)
}

/**
 * Готовит списки содержания с runtime-источником для self, до первого изменения состояния.
 * @param {GameStateData} state Основное состояние.
 * @param {EntityContext} [context] Снимок для чтения.
 * @returns {Object[]} Источники и подготовленные эффекты.
 */
function getBuildingUpkeepEntries(state, context) {
	const read_state = context?.read_state ?? state
	return read_state.buildings.flatMap((building) => {
		validateBuildingInteger(building.amount, "amount", 1)
		const definition = getBuildingDefinition(building.definition_id)
		const scale =
			building.amount * calculateBuildingUpkeep(read_state, definition)
		if (scale === 0) return []
		return [{ building, effects: (definition.upkeep_effects ?? []).map((effect) => scaleEffect(effect, scale)) }]
	})
}

/**
 * Выполняет содержание с контекстом каждого здания, включая удалённые после снимка источники.
 * @param {GameStateData} state Основное состояние.
 * @param {EntityContext} [context] Снимок для чтения.
 * @returns {void}
 */
export function processBuildingUpkeep(state, context) {
	for (const entry of getBuildingUpkeepEntries(state, context)) {
		applyEffects(state, entry.effects, {
			...context, source: entry.building, building: entry.building, stop_on_job_removal: false,
		})
	}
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
		const definition = getBuildingDefinition(building.definition_id)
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
