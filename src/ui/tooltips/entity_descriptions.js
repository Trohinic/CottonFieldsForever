// Краткие подписи примитивов. Получает только модель API; ничего не исполняет.
import { createRichText } from "./rich_text.js"
import { ModifierDefinitions } from "../../core/content/catalogs.js"
import * as Visibility from "../../utils/primitive_visibility.js"
import { MODIFIER_NAMES, TAG_NAMES, MONTH_NAMES, SEASON_NAMES, RESOURCE_NAMES } from "../labels.js"
import * as Formatting from "../../utils/formatting.js"

// Формирует подпись тега или их сочетания.
const formatTagNames = (tag) =>
	(Array.isArray(tag) ? tag : [tag])
		.map(
			// Подставляет известное название отдельного тега.
			(item) => TAG_NAMES[item] ?? item,
		)
		.join(" и ")
// Формирует ссылку на сущность в разметке.
const formatEntityReference = (id) => `[${id}]`
// Описывает цель по ссылке, self, ID или тегу.
const describeTarget = (item) =>
	item.definition_id
		? formatEntityReference(item.definition_id)
		: item.id === "self"
			? "текущий источник"
			: item.id
				? item.id
				: item.tag
					? formatTagNames(item.tag)
					: ""
// Приводит одиночное значение к массиву.
const toArray = (value) => (value === undefined ? [] : Array.isArray(value) ? value : [value])
// Форматирует сложение и умножение.
const formatOperation = (item, formatter = Formatting.formatNumber) =>
	item.mode === "multiply"
		? `×${Formatting.formatNumber(item.amount)}`
		: Formatting.formatSignedValue(item.amount, formatter)

// Формирует описание игрового условия.
export function describeCondition(item, show_hidden = true)
{
	if (!show_hidden && !Visibility.isPrimitiveVisible(item))
	{
		return ""
	}
	// Описывает вложенное условие с тем же режимом видимости.
	const describe = (condition) => describeCondition(condition, show_hidden)
	const labels = {
		money: RESOURCE_NAMES.money,
		slaves: RESOURCE_NAMES.slaves,
		stress: RESOURCE_NAMES.stress,
		grace: RESOURCE_NAMES.grace,
		year: "Год",
	}
	for (const [field, label] of Object.entries(labels))
	{
		for (const [suffix, comparison] of [
			["AtLeast", "≥"],
			["Below", "<"],
			["Is", "="],
		])
		{
			if (item.type === `cond_${field}${suffix}`)
			{
				return `${label} ${comparison} ${field === "money" ? Formatting.formatMoney(item.amount) : Formatting.formatNumber(item.amount ?? item.year)}`
			}
		}
	}

	switch (item.type)
	{
		case "cond_all":
			return `Все условия: ${item.conditions.map(describe).filter(Boolean).join("; ")}`
		case "cond_any":
			return `Хотя бы одно: ${item.conditions.map(describe).filter(Boolean).join("; ")}`
		case "cond_not":
			return `Не выполнено: ${describe(item.condition)}`
		case "cond_seasonIs":
			return `Сезон: ${SEASON_NAMES[item.season] ?? item.season}`
		case "cond_monthIs":
			return `Месяц: ${MONTH_NAMES[item.month] ?? item.month}`
		case "cond_hasBuilding":
			return `Есть здание: ${formatTagNames(item.tag)}`
		case "cond_hasBuildingsAtLeast":
			return `Здания (${formatTagNames(item.tag)}) ≥ ${item.amount}`
		case "cond_hasStatus":
			return `Есть статус: ${formatTagNames(item.tag)}`
		case "cond_hasJob":
			return `Есть работа: ${formatTagNames(item.tag)}`
		case "cond_jobHasSlavesAtLeast":
			return `Назначено на работы (${formatTagNames(item.tag)}) ≥ ${item.amount}`
		case "cond_hasFlag":
			return `Установлен флаг «${item.flag}»`
		case "cond_dataIs":
			return `Значение «${item.key}» = ${JSON.stringify(item.value)}`
		case "cond_dataAtLeast":
			return `Значение «${item.key}» ≥ ${item.value}`
		case "cond_dataBelow":
			return `Значение «${item.key}» < ${item.value}`
		case "cond_eventOptionIs":
			return `В ${formatEntityReference(item.definition_id)} выбран ответ «${item.option_id}»`
		case "cond_eventOccurred":
			return `Произошло событие: ${describeTarget(item)}`
		case "cond_eventOccurredAtLeastAgo":
			return `После события (${describeTarget(item)}) прошло ≥ ${item.turns} мес.`
		default:
			return item.type
	}
}

// Формирует текст бонуса.
export function describeModifier(item, show_hidden = true)
{
	if (!show_hidden && !Visibility.isPrimitiveVisible(item, ModifierDefinitions))
	{
		return ""
	}
	const amount =
		item.mode === "add_procent"
			? `${Formatting.formatSignedValue(item.amount)}%`
			: formatOperation(item)
	return `${MODIFIER_NAMES[item.type] ?? item.type}: ${amount}${item.tag ? ` (${formatTagNames(item.tag)})` : ""}`
}

// Описывает действие эффекта.
export function describeEffect(item, show_hidden = true)
{
	if (!show_hidden && !Visibility.isPrimitiveVisible(item))
	{
		return ""
	}
	const numeric = {
		effct_changeMoney: [RESOURCE_NAMES.money, Formatting.formatMoney],
		effct_changeStress: [RESOURCE_NAMES.stress, Formatting.formatNumber],
		effct_changeGrace: [RESOURCE_NAMES.grace, Formatting.formatNumber],
		effct_changeSlaves: [RESOURCE_NAMES.slaves, Formatting.formatNumber],
		effct_changeJobProgress: ["Прогресс работы", Formatting.formatNumber],
		effct_changeStatusDuration: ["Срок статуса", Formatting.formatNumber],
		effct_changeDecisionCooldown: ["Откат решения", Formatting.formatNumber],
	}
	if (numeric[item.type])
	{
		const [label, formatter] = numeric[item.type]
		return `${label}: ${formatOperation(item, formatter)}${describeTarget(item) ? ` (${describeTarget(item)})` : ""}`
	}
	switch (item.type)
	{
		case "effct_addBuilding":
			return `Добавить здание: ${formatEntityReference(item.definition_id)} ×${item.amount}`
		case "effct_startConctruction":
			return `Начать строительство: ${formatEntityReference(item.id)}`
		case "effct_addJob":
			return `Добавить работу: ${formatEntityReference(item.definition_id ?? item.job.id)}`
		case "effct_addStatus":
			return `Добавить статус: ${formatEntityReference(item.definition_id ?? item.status.id)}${item.turns !== undefined ? ` (${item.turns === -1 ? "бессрочно" : `${item.turns} мес.`})` : ""}`
		case "effct_addDecision":
			return `Добавить решение: ${formatEntityReference(item.definition_id ?? item.decision.id)}`
		case "effct_addEventToQueue":
			return `Вызвать событие: ${formatEntityReference(item.definition_id ?? item.event.id)}`
		case "effct_assignFreeSlaves":
			return `Назначить ${item.amount === -1 ? "всех свободных" : item.amount} рабов: ${describeTarget(item)}`
		case "effct_setStatusDuration":
			return `Срок статуса (${describeTarget(item)}): ${item.turns_left === -1 ? "бессрочно" : `${item.turns_left} мес.`}`
		case "effct_changeStatusVisibility":
			return `${item.visibility ? "Показать" : "Скрыть"} статус: ${describeTarget(item)}`
		case "effct_setDecisionCooldown":
			return `Откат решения (${describeTarget(item)}): ${item.cooldown} мес.`
		case "effct_removeBuilding":
			return `Удалить здания: ${describeTarget(item)}${item.amount === undefined ? " (все)" : ` ×${item.amount}`}`
		case "effct_removeJob":
			return `Удалить работы: ${describeTarget(item)}`
		case "effct_removeStatus":
			return `Удалить статусы: ${describeTarget(item)}`
		case "effct_removeDecision":
			return `Удалить решения: ${describeTarget(item)}`
		case "effct_setFlag":
			return `${item.value ? "Установить" : "Снять"} флаг «${item.flag}»`
		case "effct_changeData":
			return `Значение «${item.key}»: ${formatOperation(item)}`
		case "effct_setData":
			return `Значение «${item.key}»: ${JSON.stringify(item.value)}`
		case "effct_if":
			return `Если ${toArray(item.condition)
				.map(
					// Описывает условие ветвления эффекта.
					(condition) => describeCondition(condition, show_hidden),
				)
				.filter(Boolean)
				.join(" и ")}`
		case "effct_randomChance":
			return `С вероятностью ${Formatting.formatPercent(item.chance)}`
		case "effct_randomList":
			return "Случайный исход"
		default:
			return item.type
	}
}

// Помечает скрытый примитив.
function markHidden(li, item)
{
	if (Visibility.isPrimitiveVisible(item, ModifierDefinitions))
	{
		return
	}
	li.classList.add("tooltip-hidden-item")
	const label = document.createElement("span")
	label.textContent = " (скрыто)"
	li.append(label)
}

// Готовит построители вложенных списков с общими правилами видимости.
function createDetailRenderers(resolve_entity, show_hidden)
{
	// Создаёт текст со ссылками на сущности.
	const rich = (text) => createRichText(text, resolve_entity)
	// Проверяет показ примитива с учётом отладки.
	const isPrimitiveShown = (item) =>
		show_hidden || Visibility.isPrimitiveVisible(item, ModifierDefinitions)
	// Строит вложенный список эффектов.
	function buildEffectList(effects)
	{
		const ul = document.createElement("ul")
		for (const effect of effects)
		{
			if (!isPrimitiveShown(effect))
			{
				continue
			}
			const li = document.createElement("li")
			li.append(rich(describeEffect(effect, show_hidden)))
			markHidden(li, effect)
			const branches =
				effect.type === "effct_if"
					? [
							["Да", toArray(effect.then)],
							["Нет", toArray(effect.else)],
						]
					: effect.type === "effct_randomChance"
						? [
								["Успех", effect.success],
								["Иначе", effect.failure],
							]
						: effect.type === "effct_randomList"
							? effect.options.map(
									// Готовит заголовок и эффекты варианта по весу.
									(option) => [`Вес ${Formatting.formatNumber(option.weight)}`, option.effects],
								)
							: []
			for (const [label, nested] of branches)
			{
				const nested_list = buildEffectList(nested)
				if (!nested_list.children.length)
				{
					continue
				}
				const branch = document.createElement("div")
				branch.append(`${label}:`, nested_list)
				li.append(branch)
			}
			ul.append(li)
		}
		return ul
	}
	// Строит пункт дерева условий.
	function buildConditionItem(item)
	{
		const li = document.createElement("li")
		li.className = item.fulfilled ? "condition-met" : "condition-unmet"
		const text = item.children?.length
			? {
					cond_all: "Все условия",
					cond_any: "Хотя бы одно условие",
					cond_not: "Условие не выполнено",
				}[item.condition.type]
			: describeCondition(item.condition, show_hidden)
		li.append(rich(`${item.fulfilled ? "✓" : "✗"} ${text}`))
		markHidden(li, item.condition)
		if (item.children?.length)
		{
			const nested = document.createElement("ul")
			nested.append(
				...item.children
					.filter(
						// Оставляет видимые дочерние условия.
						(child) => isPrimitiveShown(child.condition),
					)
					.map(buildConditionItem),
			)
			if (nested.children.length)
			{
				li.append(nested)
			}
		}
		return li
	}
	return { rich, isPrimitiveShown, buildEffectList, buildConditionItem }
}

// Добавляет подробные секции в DOM подсказки.
export function appendTooltipDetails(
	panel,
	definition,
	resolve_entity,
	show_metadata,
	show_hidden = false,
)
{
	const { rich, isPrimitiveShown, buildEffectList, buildConditionItem } = createDetailRenderers(
		resolve_entity,
		show_hidden,
	)
	for (const section of definition.sections ?? [])
	{
		const block = document.createElement("section")
		block.className = "tooltip-section"
		const title = document.createElement("strong")
		title.textContent = section.title
		const ul = document.createElement("ul")
		for (const item of section.items)
		{
			const primitive = item.condition ?? item.effect ?? item.modifier
			if (primitive && !isPrimitiveShown(primitive))
			{
				continue
			}
			if (item.condition)
			{
				ul.append(buildConditionItem(item))
				continue
			}
			if (item.effect)
			{
				ul.append(...buildEffectList([item.effect]).children)
				continue
			}
			const li = document.createElement("li")
			let text =
				item.text ??
				(item.money !== undefined ? `${item.label}: ${Formatting.formatMoney(item.money)}` : "")
			if (item.production !== undefined)
			{
				text = `${item.label}: ${Formatting.formatNumber(item.production)} @cog`
			}
			if (item.modifier)
			{
				text = describeModifier(item.modifier, show_hidden)
			}
			li.append(rich(text))
			if (item.modifier)
			{
				markHidden(li, item.modifier)
			}
			ul.append(li)
		}
		if (ul.children.length)
		{
			block.append(title, ul)
			panel.append(block)
		}
	}
	if (show_metadata && definition.id)
	{
		const metadata = document.createElement("div")
		metadata.className = "tooltip-metadata"
		metadata.textContent = `ID: ${definition.id}\nТеги: ${(definition.tags ?? []).join(", ") || "—"}`
		panel.append(metadata)
	}
}
