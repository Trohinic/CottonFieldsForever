/** Полная проверка сохранённых фактов без эффектов, исправлений и случайных бросков. */
import { GameRules } from "../core/constants.js"
import { validateEntityIdentities } from "../core/entity_ids.js"
import { getDefinition, resolveEntity } from "../core/registry.js"
import { getGameEndTurn } from "../utils/other.js"
import { isJsonValue } from "../utils/json.js"
import { validateBuildingDefinition } from "./buildings.js"
import { validateJobDefinition } from "./jobs.js"
import { validateStatusInstance } from "./statuses.js"
import { validateDecisionDefinition } from "./decisions.js"
import { validateEventDefinition } from "./events.js"
import { calculateJobCapacity, hasJobProduction } from "../systems/jobs.js"

function requireValue(test, message) {
	if (!test) throw new Error(`Сохранение: ${message}`)
}
function integer(value, name, min = 0, max = Number.MAX_SAFE_INTEGER) {
	requireValue(Number.isSafeInteger(value) && value >= min && value <= max, `неверное поле ${name}`)
}
function object(value) {
	return value !== null && typeof value === "object" && !Array.isArray(value)
}
function definedFields(value, fields) {
	requireValue(Object.keys(value).every((key) => fields.includes(key)), `лишние поля defined-записи ${value.id}`)
}

/** Только законченные состояния player/events: compute нельзя продолжить без frame. */
export function validateGameState(state) {
	requireValue(object(state) && isJsonValue(state), "ожидался JSON-объект состояния")
	integer(state.turn, "turn", 0, getGameEndTurn())
	integer(state.money, "money", Number.MIN_SAFE_INTEGER)
	integer(state.slaves, "slaves")
	integer(state.stress, "stress", GameRules.MIN_STRESS, GameRules.MAX_STRESS)
	integer(state.grace, "grace", GameRules.MIN_GRACE, GameRules.MAX_GRACE)
	for (const key of ["jobs", "buildings", "decisions", "active_statuses", "event_queue", "event_history"])
		requireValue(Array.isArray(state[key]) && state[key].every(object), `${key}: ожидался массив объектов`)
	requireValue(Array.isArray(state.flags) && state.flags.every((item) => typeof item === "string") && new Set(state.flags).size === state.flags.length, "неверное поле flags")
	requireValue(object(state.data), "data: ожидался объект")
	requireValue(object(state.random_state), "random_state: ожидался объект")
	integer(state.random_state.seed, "seed", Number.MIN_SAFE_INTEGER)
	integer(state.random_state.value, "value", 0, 0xffffffff)
	requireValue(["player", "events"].includes(state.phase), "нельзя восстановить незаконченный расчёт compute")
	requireValue((state.phase === "events") === (state.event_queue.length > 0), "фаза не соответствует очереди событий")
	validateEntityIdentities(state)
	for (const key of ["jobs", "buildings", "active_statuses", "event_queue", "event_history"]) {
		for (const entry of state[key]) {
			const match = /_(\d+)_(\d{2})_\d+$/.exec(entry.id)
			const created = (Number(match[1]) - GameRules.START_YEAR) * 12 + Number(match[2]) - 1
			integer(created, "дата runtime ID", 0, state.turn)
			if (key === "event_history") requireValue(created <= entry.turn, "событие выбрано раньше создания")
		}
	}
	const requiredJobs = new Set()
	const buildingKinds = new Set()
	for (const building of state.buildings) {
		definedFields(building, ["id", "definition_id", "amount"])
		integer(building.amount, "building.amount", 1)
		requireValue(!buildingKinds.has(building.definition_id), "повторная запись вида здания")
		buildingKinds.add(building.definition_id)
		const definition = getDefinition("building", building.definition_id)
		validateBuildingDefinition(definition)
		requireValue(definition.id === building.definition_id, "ID здания не соответствует каталогу")
		for (const id of definition.job_ids ?? []) requiredJobs.add(id)
	}
	const permanentJobs = new Set()
	let assigned = 0
	for (const job of state.jobs) {
		const definition = resolveEntity("job", job)
		validateJobDefinition(definition, job.mode)
		if (!Object.hasOwn(job, "tags")) {
			definedFields(job, ["id", "definition_id", "mode", "assigned_slaves", "production_gained", "paid_money"])
			requireValue(definition.id === job.definition_id && definition.mode === job.mode, "несогласованное определение работы")
		}
		integer(job.assigned_slaves, "assigned_slaves")
		if (job.mode === "temporary") integer(job.paid_money, "paid_money")
		if (hasJobProduction(job)) {
			integer(job.production_gained, "production_gained")
			requireValue(job.mode === "permanent" || job.production_gained < definition.production_required, "сохранена незавершённая обработка готовой работы")
		} else requireValue(!Object.hasOwn(job, "production_gained"), "прогресс работы без производства")
		if (Object.hasOwn(job, "building_id")) {
			getDefinition("building", job.building_id)
			requireValue(job.mode === "temporary" && definition.tags.includes("construction"), "неверная строительная работа")
		}
		if (job.mode === "permanent") {
			requireValue(!Object.hasOwn(job, "tags") && requiredJobs.has(job.definition_id) && !permanentJobs.has(job.definition_id), "постоянная работа без единственного источника")
			permanentJobs.add(job.definition_id)
		}
		assigned += job.assigned_slaves
		requireValue(Number.isSafeInteger(assigned), "переполнение назначений")
	}
	requireValue(permanentJobs.size === requiredJobs.size, "отсутствует работа построенного здания")
	for (const status of state.active_statuses) {
		validateStatusInstance(status)
		requireValue(status.turns_left !== 0, "сохранено необработанное истечение статуса")
		if (!Object.hasOwn(status, "tags")) {
			definedFields(status, ["id", "definition_id", "turns_left", "is_visible"])
			requireValue(getDefinition("active_status", status.definition_id).id === status.definition_id, "неверный ID статуса")
		}
	}
	for (const job of state.jobs) {
		const capacity = calculateJobCapacity(state, job)
		requireValue(capacity === -1 || job.assigned_slaves <= capacity, "превышена вместимость работы")
	}
	requireValue(assigned <= state.slaves, "назначено больше работников, чем имеется")
	const decisions = new Set()
	for (const usage of state.decisions) {
		definedFields(usage, ["id", "cooldown", "uses", "used_this_turn"])
		const definition = getDefinition("decision", usage.id)
		validateDecisionDefinition(definition)
		requireValue(definition.id === usage.id && !decisions.has(usage.id), "неверное или повторное решение")
		decisions.add(usage.id)
		integer(usage.cooldown, "cooldown")
		integer(usage.uses, "uses")
		requireValue(typeof usage.used_this_turn === "boolean", "used_this_turn: ожидалось boolean")
	}
	for (const entry of state.event_queue) {
		definedFields(entry, ["id", "definition_id", "event"])
		const definition = resolveEntity("event", entry)
		validateEventDefinition(definition)
		requireValue(definition.id === entry.definition_id, "несогласованное определение события")
	}
	for (const entry of state.event_history) {
		definedFields(entry, ["id", "definition_id", "turn", "option_id", "tags"])
		integer(entry.turn, "event_history.turn", 0, state.turn)
		requireValue(typeof entry.option_id === "string" && entry.option_id.length > 0, "неверный ID ответа")
		if (Object.hasOwn(entry, "tags")) {
			requireValue(Array.isArray(entry.tags) && entry.tags.every((tag) => typeof tag === "string"), "неверные теги истории")
		} else {
			const definition = getDefinition("event", entry.definition_id)
			validateEventDefinition(definition)
			requireValue(definition.options.some((option) => option.id === entry.option_id), "неизвестный ответ в истории")
		}
	}
}
