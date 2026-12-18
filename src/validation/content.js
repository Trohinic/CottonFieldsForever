import { Content, ContentInfo, StartingSetup } from "../core/content/catalogs.js"
import * as ContentPackages from "../core/content/packages.js"
import * as BuildingValidation from "./buildings.js"
import * as JobValidation from "./jobs.js"
import * as StatusValidation from "./statuses.js"
import * as DecisionValidation from "./decisions.js"
import * as EventValidation from "./events.js"
import * as IconValidation from "./icons.js"
import * as ConditionValidation from "./conditions.js"
import { createNewGameState } from "../core/session/new_game.js"
import * as GameStateValidation from "./game_state.js"
import * as Visibility from "../utils/primitive_visibility.js"

// Привязывает каждый раздел игровых сущностей к проверке одного определения.
const VALIDATORS = {
	buildings: BuildingValidation.validateBuildingDefinition,
	// Проверяет работу с учётом её режима.
	jobs: (value) => JobValidation.validateJobDefinition(value, value.mode),
	statuses: StatusValidation.validateStatusDefinition,
	decisions: DecisionValidation.validateDecisionDefinition,
	events: EventValidation.validateEventDefinition,
}

// Обходит ссылки в тексте и вложенные условия.
function validateNestedReferences(value, field = "", path = "")
{
	if (typeof value === "string" && ["name", "description"].includes(field))
	{
		for (const match of value.matchAll(
			/<([^<>;\n]+)(?:;[^<>\n]*)?>|@([\p{L}\p{N}_]+)|\[([^\[\];\n]+)(?:;[^\[\]\n]*)?\]/gu,
		))
		{
			if (match[1] && !Object.hasOwn(Content.concepts, match[1]))
			{
				throw new Error(`${path}: неизвестное понятие ${match[1]}`)
			}
			if (match[2] && !Object.hasOwn(Content.icons, match[2]))
			{
				throw new Error(`${path}: неизвестная иконка ${match[2]}`)
			}
			if (
				match[3] &&
				!Object.values(ContentPackages.KIND_SECTIONS).some(
					// Ищет ID в разделах определений.
					(section) => Object.hasOwn(Content[section], match[3]),
				)
			)
			{
				throw new Error(`${path}: неизвестная ссылка ${match[3]}`)
			}
		}
	}
	else if (Array.isArray(value))
	{
		value.forEach(
			// Обходит элемент массива с путём до него.
			(entry, index) => validateNestedReferences(entry, field, `${path}[${index}]`),
		)
	}
	else if (ContentPackages.isObject(value))
	{
		if (typeof value.type === "string" && value.type.startsWith("cond_"))
		{
			ConditionValidation.validateConditionTree(value)
			if (
				["cond_eventOptionIs", "cond_eventOccurred", "cond_eventOccurredAtLeastAgo"].includes(
					value.type,
				) &&
				value.definition_id
			)
			{
				const event = Content.events[value.definition_id]
				if (!event)
				{
					throw new Error(`${path}: неизвестное событие ${value.definition_id}`)
				}
				if (
					value.type === "cond_eventOptionIs" &&
					!event.options.some(
						// Проверяет существование ответа события.
						(option) => option.id === value.option_id,
					)
				)
				{
					throw new Error(`${path}: неизвестный ответ ${value.option_id}`)
				}
			}
		}
		for (const [key, entry] of Object.entries(value))
		{
			validateNestedReferences(entry, key, path ? `${path}.${key}` : key)
		}
	}
}

// Проверяет поля записи по правилам её каталога и разрешает вложенные ссылки.
function validateCatalogEntry(section, value)
{
	if (VALIDATORS[section])
	{
		VALIDATORS[section](value)
	}
	else if (section === "concepts")
	{
		if (typeof value.name !== "string" || typeof value.description !== "string")
		{
			throw new Error("name и description должны быть строками")
		}
		IconValidation.validateEntityIcons(value)
	}
	else if (section === "modifiers")
	{
		Visibility.validateVisibility(value)
		if (!Number.isFinite(value.default_base) || typeof value.requires_tag !== "boolean")
		{
			throw new Error("Ожидались числовой default_base и boolean requires_tag")
		}
		if (
			value.target_kind !== undefined &&
			!Object.hasOwn(ContentPackages.KIND_SECTIONS, value.target_kind)
		)
		{
			throw new Error("Неизвестный target_kind")
		}
	}
	validateNestedReferences(value)
}

// Проверяет загруженные каталоги и стартовый набор.
export function validateLoadedContent()
{
	for (const [section, entries] of Object.entries(Content))
	{
		if (["starting_setup", "examples", "icons"].includes(section))
		{
			continue
		}
		for (const [id, value] of Object.entries(entries))
		{
			try
			{
				validateCatalogEntry(section, value)
			}
			catch (error)
			{
				throw new Error(
					`${ContentInfo.sources[`${section}.${id}`] ?? section}: ${section}.${id}: ${error.message}`,
					{ cause: error },
				)
			}
		}
	}
	validateStartingSetup()
}

// Проверяет стартовые ресурсы и создаёт пробное состояние с фиксированным seed.
function validateStartingSetup()
{
	try
	{
		if (
			!ContentPackages.isObject(StartingSetup.resources) ||
			!Array.isArray(StartingSetup.buildings) ||
			!Array.isArray(StartingSetup.statuses) ||
			!Array.isArray(StartingSetup.events)
		)
		{
			throw new Error("Ожидались resources, buildings, statuses и events")
		}
		if (
			Object.keys(StartingSetup.resources).some(
				// Ищет неизвестные ключи стартовых ресурсов.
				(key) => !["money", "slaves", "stress", "grace"].includes(key),
			)
		)
		{
			throw new Error("resources: разрешены только money, slaves, stress, grace")
		}
		GameStateValidation.validateGameState(createNewGameState(1))
	}
	catch (error)
	{
		throw new Error(
			`${ContentInfo.sources.starting_setup ?? "starting_setup"}: starting_setup: ${error.message}`,
			{ cause: error },
		)
	}
}
