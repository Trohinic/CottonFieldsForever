// Независимые определения для подсказок; условия вычисляются без исполнения эффектов.
import { Registry, resolveEntity } from "../entities/registry.js"
import * as Conditions from "../../systems/conditions.js"

// Разделы эффектов по моменту применения; содержание выводится отдельно в конце.
const EFFECT_GROUPS = {
	on_turn_effects: "Каждый месяц",
	per_slave_effects: "За назначенного раба",
	on_complete_effects: "При завершении работы",
	on_expire_effects: "При истечении",
	take_effects: "При принятии решения",
	effects: "При выборе",
	upkeep_effects: "Содержание за месяц",
	on_construction_finished_effects: "При получении здания",
}
// Разделы проверок, определяющих видимость и доступность действий.
const CONDITION_GROUPS = {
	is_visible_conditions: "Условия видимости",
	construction_conditions: "Условия строительства",
	take_conditions: "Условия принятия",
	conditions: "Условия",
}

// Извлекает стоимость, производственную цель и ограничения решения.
function getEntityFacts(definition)
{
	const facts = []
	if (definition.cost_money !== undefined)
	{
		facts.push({ label: "Цена", money: definition.cost_money })
	}
	if (definition.cost_production !== undefined)
	{
		facts.push({
			label: "Постройка",
			production: definition.cost_production,
		})
	}
	if (definition.production_required !== undefined)
	{
		facts.push({
			text: `Цель производства: ${definition.production_required}`,
		})
	}
	if (definition.base_cooldown !== undefined)
	{
		facts.push({ text: `Откат: ${definition.base_cooldown} мес.` })
	}
	if (definition.max_uses !== undefined && definition.max_uses !== -1)
	{
		facts.push({
			text: `Максимум использований: ${definition.max_uses}`,
		})
	}
	return facts
}

// Собирает секции подсказки в порядке показа.
function buildTooltipSections(state, definition, context)
{
	const sections = []
	// Готовит дерево условий с результатами проверок.
	const buildConditionTree = (condition) => ({
		condition,
		fulfilled: Conditions.isMet(state, condition, {
			source: definition,
			...context,
		}),
		children: (condition.conditions ?? (condition.condition ? [condition.condition] : [])).map(
			buildConditionTree,
		),
	})
	// Добавляет только непустую секцию.
	const addSection = (title, items) =>
	{
		if (items?.length)
		{
			sections.push({ title, items })
		}
	}
	// Эффекты: отдельная секция для каждой непустой группы из определения.
	for (const [field, title] of Object.entries(EFFECT_GROUPS).filter(
		// Откладывает содержание до отдельной секции.
		([field]) => field !== "upkeep_effects",
	))
	{
		addSection(
			title,
			definition[field]?.map(
				// Оборачивает действие для секции эффектов.
				(effect) => ({ effect }),
			),
		)
	}
	// Условия: результат каждой проверки вместе с вложенными условиями.
	for (const [field, title] of Object.entries(CONDITION_GROUPS))
	{
		addSection(title, definition[field]?.map(buildConditionTree))
	}
	// Модификаторы: общие изменения характеристик от этого объекта.
	addSection(
		"Модификаторы",
		definition.modifiers?.map(
			// Готовит строку общего модификатора.
			(modifier) => ({ modifier }),
		),
	)
	// За раба: модификаторы, масштабируемые числом назначенных рабов.
	addSection(
		EFFECT_GROUPS.per_slave_effects,
		definition.per_slave_modifiers?.map(
			// Готовит строку бонуса на одного работника.
			(modifier) => ({ modifier }),
		),
	)
	addSection("Параметры", getEntityFacts(definition))
	// Содержание за месяц: регулярные затраты после остальных параметров.
	addSection(
		EFFECT_GROUPS.upkeep_effects,
		definition.upkeep_effects?.map(
			// Готовит строку эффекта содержания.
			(effect) => ({ effect }),
		),
	)
	return sections
}

// Строит словарь моделей подсказок по состоянию.
export function buildEntityTooltips(state)
{
	const result = Object.create(null)
	const visited = new WeakSet()

	// Регистрирует описание сущности и вложенные определения.
	function addEntityTooltip(definition, id = definition.id, context = {})
	{
		if (!id || visited.has(definition))
		{
			return
		}
		visited.add(definition)
		const sections = buildTooltipSections(state, definition, context)
		// Шапка и описание подсказки вместе с подготовленными секциями.
		result[id] = {
			id,
			name: definition.name ?? id,
			description: definition.description ?? "",
			icon: [...(definition.icon ?? [])],
			tags: [...(definition.tags ?? [])],
			sections,
		}
		// Вложения эффектов могут ссылаться на ещё не созданные dynamic-определения.
		function collectNestedDefinitions(value)
		{
			if (!value || typeof value !== "object")
			{
				return
			}
			for (const [key, nested] of Object.entries(value))
			{
				if (["job", "status", "event"].includes(key) && nested?.id && Array.isArray(nested.tags))
				{
					addEntityTooltip(nested)
				}
				else if (nested && typeof nested === "object")
				{
					collectNestedDefinitions(nested)
				}
			}
		}
		collectNestedDefinitions(definition)
		for (const option of definition.options ?? [])
		{
			if (option.id)
			{
				addEntityTooltip(option, `option:${id}:${option.id}`, { ...context, option })
			}
		}
	}

	for (const [kind, catalog] of Object.entries(Registry))
	{
		for (const definition of Object.values(catalog))
		{
			const key = kind === "active_status" ? "status" : kind
			addEntityTooltip(definition, definition.id, { [key]: definition })
		}
	}
	for (const [kind, instances] of [
		["job", state.jobs],
		["active_status", state.active_statuses],
		["event", state.event_queue],
	])
	{
		for (const instance of instances)
		{
			const definition = resolveEntity(kind, instance)
			if (definition === Registry[kind][instance.definition_id])
			{
				continue
			}
			// У динамических работ и статусов данные прохождения лежат рядом с определением. В подсказку попадают только поля для показа.
			addEntityTooltip(definition, instance.definition_id, {
				[kind === "active_status" ? "status" : kind]: instance,
			})
		}
	}
	return result
}
