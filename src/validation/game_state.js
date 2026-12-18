// Полная проверка сохранённых фактов без эффектов, исправлений и случайных бросков.
import { GameRules } from "../core/constants.js"
import * as EntityIds from "../core/entities/entity_ids.js"
import { getDefinition, resolveEntity } from "../core/entities/registry.js"
import * as Calendar from "../utils/calendar.js"
import * as Json from "../utils/json.js"
import * as BuildingValidation from "./buildings.js"
import * as JobValidation from "./jobs.js"
import * as StatusValidation from "./statuses.js"
import * as DecisionValidation from "./decisions.js"
import * as EventValidation from "./events.js"
import * as Jobs from "../systems/jobs.js"

// Выдаёт ошибку сохранения при ложной проверке.
function requireValue(test, message)
{
	if (!test)
	{
		throw new Error(`Сохранение: ${message}`)
	}
}
// Проверяет безопасное целое в границах.
function validateInteger(value, name, min = 0, max = Number.MAX_SAFE_INTEGER)
{
	requireValue(Number.isSafeInteger(value) && value >= min && value <= max, `неверное поле ${name}`)
}
// Отличает объект от массива и null.
function isObject(value)
{
	return value !== null && typeof value === "object" && !Array.isArray(value)
}
// Отклоняет лишние поля записи по определению.
function validateAllowedFields(value, fields)
{
	requireValue(
		Object.keys(value).every(
			// Проверяет ключ по списку допустимых полей.
			(key) => fields.includes(key),
		),
		`лишние поля defined-записи ${value.id}`,
	)
}

// Проверяет ресурсы, форму коллекций, фазу и генератор.
function validateStateFields(state)
{
	requireValue(isObject(state) && Json.isJsonValue(state), "ожидался JSON-объект состояния")
	validateInteger(state.turn, "turn", 0, Calendar.getGameEndTurn())
	validateInteger(state.money, "money", Number.MIN_SAFE_INTEGER)
	validateInteger(state.slaves, "slaves")
	validateInteger(state.stress, "stress", GameRules.MIN_STRESS, GameRules.MAX_STRESS)
	validateInteger(state.grace, "grace", GameRules.MIN_GRACE, GameRules.MAX_GRACE)
	for (const key of [
		"jobs",
		"buildings",
		"decisions",
		"active_statuses",
		"event_queue",
		"event_history",
	])
	{
		requireValue(
			Array.isArray(state[key]) && state[key].every(isObject),
			`${key}: ожидался массив объектов`,
		)
	}
	requireValue(
		Array.isArray(state.flags) &&
			state.flags.every(
				// Проверяет тип элемента строкового списка.
				(item) => typeof item === "string",
			) &&
			new Set(state.flags).size === state.flags.length,
		"неверное поле flags",
	)
	requireValue(isObject(state.data), "data: ожидался объект")
	requireValue(isObject(state.random_state), "random_state: ожидался объект")
	validateInteger(state.random_state.seed, "seed", Number.MIN_SAFE_INTEGER)
	validateInteger(state.random_state.value, "value", 0, 0xffffffff)
	requireValue(
		["player", "events"].includes(state.phase),
		"нельзя восстановить незаконченный расчёт compute",
	)
	requireValue(
		(state.phase === "events") === state.event_queue.length > 0,
		"фаза не соответствует очереди событий",
	)
}

// Сверяет ID экземпляров со счётчиком и датой создания.
function validateCreationDates(state)
{
	EntityIds.validateEntityIdentities(state)
	for (const key of ["jobs", "buildings", "active_statuses", "event_queue", "event_history"])
	{
		for (const entry of state[key])
		{
			const match = /_(\d+)_(\d{2})_\d+$/.exec(entry.id)
			const created = (Number(match[1]) - GameRules.START_YEAR) * 12 + Number(match[2]) - 1
			validateInteger(created, "дата runtime ID", 0, state.turn)
			if (key === "event_history")
			{
				requireValue(created <= entry.turn, "событие выбрано раньше создания")
			}
		}
	}
}

// Проверяет готовые здания и собирает обязательные постоянные работы.
function collectRequiredJobs(state)
{
	const required_job_ids = new Set()
	const building_definition_ids = new Set()
	for (const building of state.buildings)
	{
		validateAllowedFields(building, ["id", "definition_id", "amount"])
		validateInteger(building.amount, "building.amount", 1)
		requireValue(
			!building_definition_ids.has(building.definition_id),
			"повторная запись вида здания",
		)
		building_definition_ids.add(building.definition_id)
		const definition = getDefinition("building", building.definition_id)
		BuildingValidation.validateBuildingDefinition(definition)
		requireValue(definition.id === building.definition_id, "ID здания не соответствует каталогу")
		for (const id of definition.job_ids ?? [])
		{
			required_job_ids.add(id)
		}
	}
	return required_job_ids
}

// Проверяет прогресс, связи работ со зданиями и общее число назначений.
function validateSavedJobs(state, required_job_ids)
{
	const permanent_job_ids = new Set()
	let assigned = 0
	for (const job of state.jobs)
	{
		const definition = resolveEntity("job", job)
		JobValidation.validateJobDefinition(definition, job.mode)
		if (!Object.hasOwn(job, "tags"))
		{
			validateAllowedFields(job, [
				"id",
				"definition_id",
				"mode",
				"assigned_slaves",
				"production_gained",
				"paid_money",
			])
			requireValue(
				definition.id === job.definition_id && definition.mode === job.mode,
				"несогласованное определение работы",
			)
		}
		validateInteger(job.assigned_slaves, "assigned_slaves")
		if (job.mode === "temporary")
		{
			validateInteger(job.paid_money, "paid_money")
		}
		if (Jobs.hasProductionTarget(job))
		{
			validateInteger(job.production_gained, "production_gained")
			requireValue(
				job.mode === "permanent" || job.production_gained < definition.production_required,
				"сохранена незавершённая обработка готовой работы",
			)
		}
		else
		{
			requireValue(!Object.hasOwn(job, "production_gained"), "прогресс работы без производства")
		}
		if (Object.hasOwn(job, "building_id"))
		{
			getDefinition("building", job.building_id)
			requireValue(
				job.mode === "temporary" && definition.tags.includes("construction"),
				"неверная строительная работа",
			)
		}
		if (job.mode === "permanent")
		{
			requireValue(
				!Object.hasOwn(job, "tags") &&
					required_job_ids.has(job.definition_id) &&
					!permanent_job_ids.has(job.definition_id),
				"постоянная работа без единственного источника",
			)
			permanent_job_ids.add(job.definition_id)
		}
		assigned += job.assigned_slaves
		requireValue(Number.isSafeInteger(assigned), "переполнение назначений")
	}
	requireValue(
		permanent_job_ids.size === required_job_ids.size,
		"отсутствует работа построенного здания",
	)
	return assigned
}

// Проверяет сроки статусов и ссылки на их определения.
function validateSavedStatuses(state)
{
	for (const status of state.active_statuses)
	{
		StatusValidation.validateStatusInstance(status)
		requireValue(status.turns_left !== 0, "сохранено необработанное истечение статуса")
		if (!Object.hasOwn(status, "tags"))
		{
			validateAllowedFields(status, ["id", "definition_id", "turns_left", "is_visible"])
			requireValue(
				getDefinition("active_status", status.definition_id).id === status.definition_id,
				"неверный ID статуса",
			)
		}
	}
}

// Сверяет назначения с числом работников и вместимостью после проверки источников бонусов.
function validateCapacity(state, assigned)
{
	for (const job of state.jobs)
	{
		const capacity = Jobs.calculateJobCapacity(state, job)
		requireValue(capacity === -1 || job.assigned_slaves <= capacity, "превышена вместимость работы")
	}
	requireValue(assigned <= state.slaves, "назначено больше работников, чем имеется")
}

// Проверяет счётчики использований и сроки ожидания решений.
function validateSavedDecisions(state)
{
	const decisions = new Set()
	for (const usage of state.decisions)
	{
		validateAllowedFields(usage, ["id", "cooldown", "uses", "used_this_turn"])
		const definition = getDefinition("decision", usage.id)
		DecisionValidation.validateDecisionDefinition(definition)
		requireValue(
			definition.id === usage.id && !decisions.has(usage.id),
			"неверное или повторное решение",
		)
		decisions.add(usage.id)
		validateInteger(usage.cooldown, "cooldown")
		validateInteger(usage.uses, "uses")
		requireValue(typeof usage.used_this_turn === "boolean", "used_this_turn: ожидалось boolean")
	}
}

// Разрешает и проверяет каждое событие в очереди.
function validateQueuedEvents(state)
{
	for (const entry of state.event_queue)
	{
		validateAllowedFields(entry, ["id", "definition_id", "event"])
		const definition = resolveEntity("event", entry)
		EventValidation.validateEventDefinition(definition)
		requireValue(definition.id === entry.definition_id, "несогласованное определение события")
	}
}

// Сверяет историю с определениями событий и ответами.
function validateHistory(state)
{
	for (const entry of state.event_history)
	{
		validateAllowedFields(entry, ["id", "definition_id", "turn", "option_id", "tags"])
		validateInteger(entry.turn, "event_history.turn", 0, state.turn)
		requireValue(
			typeof entry.option_id === "string" && entry.option_id.length > 0,
			"неверный ID ответа",
		)
		if (Object.hasOwn(entry, "tags"))
		{
			requireValue(
				Array.isArray(entry.tags) &&
					entry.tags.every(
						// Проверяет строковый тег записи.
						(tag) => typeof tag === "string",
					),
				"неверные теги истории",
			)
		}
		else
		{
			const definition = getDefinition("event", entry.definition_id)
			EventValidation.validateEventDefinition(definition)
			requireValue(
				definition.options.some(
					// Ищет ответ из истории среди ответов события.
					(option) => option.id === entry.option_id,
				),
				"неизвестный ответ в истории",
			)
		}
	}
}

// Проверяет завершённое состояние без исправления данных и запуска эффектов.
export function validateGameState(state)
{
	validateStateFields(state)
	validateCreationDates(state)
	const required_job_ids = collectRequiredJobs(state)
	const assigned = validateSavedJobs(state, required_job_ids)
	validateSavedStatuses(state)
	validateCapacity(state, assigned)
	validateSavedDecisions(state)
	validateQueuedEvents(state)
	validateHistory(state)
}
