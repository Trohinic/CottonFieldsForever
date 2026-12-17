/** Краткие подписи примитивов. Получает только модель API; ничего не исполняет. */
import { createRichText } from "./rich_text.js"
import { ModifierDefinitions } from "../../core/content.js"
import { isPrimitiveVisible } from "../../utils/primitive_visibility.js"
import { MODIFIER_NAMES, TAG_NAMES, MONTH_NAMES, SEASON_NAMES, RESOURCE_NAMES } from "../labels.js"
import {
	formatNumber,
	formatMoney,
	formatPercent,
	signed,
} from "../../utils/formatting.js"



const tagName = (tag) =>
	(Array.isArray(tag) ? tag : [tag])
		.map((item) => TAG_NAMES[item] ?? item)
		.join(" и ")
const reference = (id) => `[${id}]`
const target = (item) =>
	item.definition_id
		? reference(item.definition_id)
		: item.id === "self"
			? "текущий источник"
			: item.id
				? item.id
				: item.tag
					? tagName(item.tag)
					: ""
const list = (value) =>
	value === undefined ? [] : Array.isArray(value) ? value : [value]
const operation = (item, formatter = formatNumber) =>
	item.mode === "multiply"
		? `×${formatNumber(item.amount)}`
		: signed(item.amount, formatter)

export function describeCondition(item, show_hidden = true) {
	if (!show_hidden && !isPrimitiveVisible(item)) return ""
	const describe = (condition) => describeCondition(condition, show_hidden)
	const labels = {
		money: RESOURCE_NAMES.money,
		slaves: RESOURCE_NAMES.slaves,
		stress: RESOURCE_NAMES.stress,
		grace: RESOURCE_NAMES.grace,
		year: "Год",
	}
	for (const [field, label] of Object.entries(labels)) {
		for (const [suffix, comparison] of [
			["AtLeast", "≥"],
			["Below", "<"],
			["Is", "="],
		]) {
			if (item.type === `cond_${field}${suffix}`)
				return `${label} ${comparison} ${field === "money" ? formatMoney(item.amount) : formatNumber(item.amount ?? item.year)}`
		}
	}

	switch (item.type) {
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
			return `Есть здание: ${tagName(item.tag)}`
		case "cond_hasBuildingsAtLeast":
			return `Здания (${tagName(item.tag)}) ≥ ${item.amount}`
		case "cond_hasStatus":
			return `Есть статус: ${tagName(item.tag)}`
		case "cond_hasJob":
			return `Есть работа: ${tagName(item.tag)}`
		case "cond_jobHasSlavesAtLeast":
			return `Назначено на работы (${tagName(item.tag)}) ≥ ${item.amount}`
		case "cond_hasFlag":
			return `Установлен флаг «${item.flag}»`
		case "cond_dataIs":
			return `Значение «${item.key}» = ${JSON.stringify(item.value)}`
		case "cond_dataAtLeast":
			return `Значение «${item.key}» ≥ ${item.value}`
		case "cond_dataBelow":
			return `Значение «${item.key}» < ${item.value}`
		case "cond_eventOptionIs":
			return `В ${reference(item.definition_id)} выбран ответ «${item.option_id}»`
		case "cond_eventOccurred":
			return `Произошло событие: ${target(item)}`
		case "cond_eventOccurredAtLeastAgo":
			return `После события (${target(item)}) прошло ≥ ${item.turns} мес.`
		default:
			return item.type
	}
}

export function describeModifier(item, show_hidden = true) {
	if (!show_hidden && !isPrimitiveVisible(item, ModifierDefinitions)) return ""
	const amount =
		item.mode === "add_procent"
			? `${signed(item.amount)}%`
			: operation(item)
	return `${MODIFIER_NAMES[item.type] ?? item.type}: ${amount}${item.tag ? ` (${tagName(item.tag)})` : ""}`
}

export function describeEffect(item, show_hidden = true) {
	if (!show_hidden && !isPrimitiveVisible(item)) return ""
	const numeric = {
		effct_changeMoney: [RESOURCE_NAMES.money, formatMoney],
		effct_changeStress: [RESOURCE_NAMES.stress, formatNumber],
		effct_changeGrace: [RESOURCE_NAMES.grace, formatNumber],
		effct_changeSlaves: [RESOURCE_NAMES.slaves, formatNumber],
		effct_changeJobProgress: ["Прогресс работы", formatNumber],
		effct_changeStatusDuration: ["Срок статуса", formatNumber],
		effct_changeDecisionCooldown: ["Откат решения", formatNumber],
	}
	if (numeric[item.type]) {
		const [label, formatter] = numeric[item.type]
		return `${label}: ${operation(item, formatter)}${target(item) ? ` (${target(item)})` : ""}`
	}
	switch (item.type) {
		case "effct_addBuilding":
			return `Добавить здание: ${reference(item.definition_id)} ×${item.amount}`
		case "effct_startConctruction":
			return `Начать строительство: ${reference(item.id)}`
		case "effct_addJob":
			return `Добавить работу: ${reference(item.definition_id ?? item.job.id)}`
		case "effct_addStatus":
			return `Добавить статус: ${reference(item.definition_id ?? item.status.id)}${item.turns !== undefined ? ` (${item.turns === -1 ? "бессрочно" : `${item.turns} мес.`})` : ""}`
		case "effct_addDecision":
			return `Добавить решение: ${reference(item.definition_id ?? item.decision.id)}`
		case "effct_addEventToQueue":
			return `Вызвать событие: ${reference(item.definition_id ?? item.event.id)}`
		case "effct_assignFreeSlaves":
			return `Назначить ${item.amount === -1 ? "всех свободных" : item.amount} рабов: ${target(item)}`
		case "effct_setStatusDuration":
			return `Срок статуса (${target(item)}): ${item.turns_left === -1 ? "бессрочно" : `${item.turns_left} мес.`}`
		case "effct_changeStatusVisibility":
			return `${item.visibility ? "Показать" : "Скрыть"} статус: ${target(item)}`
		case "effct_setDecisionCooldown":
			return `Откат решения (${target(item)}): ${item.cooldown} мес.`
		case "effct_removeBuilding":
			return `Удалить здания: ${target(item)}${item.amount === undefined ? " (все)" : ` ×${item.amount}`}`
		case "effct_removeJob":
			return `Удалить работы: ${target(item)}`
		case "effct_removeStatus":
			return `Удалить статусы: ${target(item)}`
		case "effct_removeDecision":
			return `Удалить решения: ${target(item)}`
		case "effct_setFlag":
			return `${item.value ? "Установить" : "Снять"} флаг «${item.flag}»`
		case "effct_changeData":
			return `Значение «${item.key}»: ${operation(item)}`
		case "effct_setData":
			return `Значение «${item.key}»: ${JSON.stringify(item.value)}`
		case "effct_if":
			return `Если ${list(item.condition).map(condition => describeCondition(condition, show_hidden)).filter(Boolean).join(" и ")}`
		case "effct_randomChance":
			return `С вероятностью ${formatPercent(item.chance)}`
		case "effct_randomList":
			return "Случайный исход"
		default:
			return item.type
	}
}

export function appendTooltipDetails(
	panel,
	definition,
	resolve_entity,
	show_metadata,
	show_hidden = false,
) {
	const rich = (text) => createRichText(text, resolve_entity)
	const visible = (item) => show_hidden || isPrimitiveVisible(item, ModifierDefinitions)
	function markHidden(li, item) {
		if (isPrimitiveVisible(item, ModifierDefinitions)) return
		li.classList.add("tooltip-hidden-item")
		const label = document.createElement("span")
		label.textContent = " (скрыто)"
		li.append(label)
	}
	function effectList(effects) {
		const ul = document.createElement("ul")
		for (const effect of effects) {
			if (!visible(effect)) continue
			const li = document.createElement("li")
			li.append(rich(describeEffect(effect, show_hidden)))
			markHidden(li, effect)
			const branches =
				effect.type === "effct_if"
					? [
							["Да", list(effect.then)],
							["Нет", list(effect.else)],
						]
					: effect.type === "effct_randomChance"
						? [
								["Успех", effect.success],
								["Иначе", effect.failure],
							]
						: effect.type === "effct_randomList"
							? effect.options.map((option) => [
									`Вес ${formatNumber(option.weight)}`,
									option.effects,
								])
							: []
			for (const [label, nested] of branches) {
				const nestedList = effectList(nested)
				if (!nestedList.children.length) continue
				const branch = document.createElement("div")
				branch.append(`${label}:`, nestedList)
				li.append(branch)
			}
			ul.append(li)
		}
		return ul
	}
	function conditionItem(item) {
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
		if (item.children?.length) {
			const nested = document.createElement("ul")
			nested.append(...item.children.filter(child => visible(child.condition)).map(conditionItem))
			if (nested.children.length) li.append(nested)
		}
		return li
	}
	for (const section of definition.sections ?? []) {
		const block = document.createElement("section")
		block.className = "tooltip-section"
		const title = document.createElement("strong")
		title.textContent = section.title
		const ul = document.createElement("ul")
		for (const item of section.items) {
			const primitive = item.condition ?? item.effect ?? item.modifier
			if (primitive && !visible(primitive)) continue
			if (item.condition) {
				ul.append(conditionItem(item))
				continue
			}
			if (item.effect) {
				ul.append(...effectList([item.effect]).children)
				continue
			}
			const li = document.createElement("li")
			let text =
				item.text ??
				(item.money !== undefined
					? `${item.label}: ${formatMoney(item.money)}`
					: "")
			if (item.production !== undefined)
				text = `${item.label}: ${formatNumber(item.production)} @cog`
			if (item.modifier) text = describeModifier(item.modifier, show_hidden)
			li.append(rich(text))
			if (item.modifier) markHidden(li, item.modifier)
			ul.append(li)
		}
		if (ul.children.length) {
			block.append(title, ul)
			panel.append(block)
		}
	}
	if (show_metadata && definition.id) {
		const metadata = document.createElement("div")
		metadata.className = "tooltip-metadata"
		metadata.textContent = `ID: ${definition.id}\nТеги: ${(definition.tags ?? []).join(", ") || "—"}`
		panel.append(metadata)
	}
}
