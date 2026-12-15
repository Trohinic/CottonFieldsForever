/** Краткие подписи примитивов. Получает только модель API; ничего не исполняет. */
import { createRichText } from "./rich_text.js"
import { formatNumber, formatMoney, formatPercent, signed } from "../utils/formatting.js"

const MODIFIERS = {
    modf_jobCapacity: "Рабочие места", modf_jobEfficiency: "Эффективность труда",
    modf_maxSlaves: "Вместимость жилья", modf_slavePurchaseCost: "Цена покупки раба",
    modf_slaveUpkeep: "Содержание рабов", modf_slaveBirthRate: "Рождаемость",
    modf_constructionSpeed: "Скорость строительства", modf_constructionSlots: "Строительные слоты",
    modf_farmSize: "Размер владений", modf_maxBuildings: "Лимит зданий",
    modf_buildingUpkeep: "Содержание зданий", modf_eventWeight: "Вес событий",
    modf_eventWeightBonus: "Прибавка к весу событий", modf_stressGain: "Прирост стресса",
    modf_stressReduction: "Снижение стресса", modf_graceDecline: "Убыль благодати",
}
const TAGS = {
    all: "все", field: "поля", cotton: "хлопок", corn: "кукуруза", coffee: "кофе",
    tobacco: "табак", watermelon: "арбузы", construction: "строительство", riot: "восстания",
    housing: "жильё", negative: "отрицательные", good: "положительные", random: "случайные",
    forge: "кузня", stables: "конюшни", church: "церковь", permanent: "постоянные",
}
const tagName = tag => (Array.isArray(tag) ? tag : [tag]).map(item => TAGS[item] ?? item).join(" и ")
const reference = id => `[${id}]`
const target = item => item.definition_id ? reference(item.definition_id)
    : item.id === "self" ? "текущий источник" : item.id ? item.id
    : item.tag ? tagName(item.tag) : ""
const list = value => value === undefined ? [] : Array.isArray(value) ? value : [value]
const operation = (item, formatter = formatNumber) => item.mode === "multiply"
    ? `×${formatNumber(item.amount)}` : signed(item.amount, formatter)

export function describeCondition(item) {
    const labels = { money: "Казна", slaves: "Рабы", stress: "Стресс", grace: "Благодать", year: "Год" }
    for (const [field, label] of Object.entries(labels)) {
        for (const [suffix, comparison] of [["AtLeast", "≥"], ["Below", "<"], ["Is", "="]]) {
            if (item.type === `cond_${field}${suffix}`) return `${label} ${comparison} ${field === "money" ? formatMoney(item.amount) : formatNumber(item.amount ?? item.year)}`
        }
    }
    const names = {
        Winter: "зима", Spring: "весна", Summer: "лето", Autumn: "осень",
        January: "январь", February: "февраль", March: "март", April: "апрель", May: "май", June: "июнь",
        July: "июль", August: "август", September: "сентябрь", October: "октябрь", November: "ноябрь", December: "декабрь",
    }
    switch (item.type) {
        case "cond_all": return `Все условия: ${item.conditions.map(describeCondition).join("; ")}`
        case "cond_any": return `Хотя бы одно: ${item.conditions.map(describeCondition).join("; ")}`
        case "cond_not": return `Не выполнено: ${describeCondition(item.condition)}`
        case "cond_seasonIs": return `Сезон: ${names[item.season] ?? item.season}`
        case "cond_monthIs": return `Месяц: ${names[item.month] ?? item.month}`
        case "cond_hasBuilding": return `Есть здание: ${tagName(item.tag)}`
        case "cond_hasBuildingsAtLeast": return `Здания (${tagName(item.tag)}) ≥ ${item.amount}`
        case "cond_hasStatus": return `Есть статус: ${tagName(item.tag)}`
        case "cond_hasJob": return `Есть работа: ${tagName(item.tag)}`
        case "cond_jobHasSlavesAtLeast": return `Назначено на работы (${tagName(item.tag)}) ≥ ${item.amount}`
        case "cond_hasFlag": return `Установлен флаг «${item.flag}»`
        case "cond_dataIs": return `Значение «${item.key}» = ${JSON.stringify(item.value)}`
        case "cond_dataAtLeast": return `Значение «${item.key}» ≥ ${item.value}`
        case "cond_dataBelow": return `Значение «${item.key}» < ${item.value}`
        case "cond_eventOptionIs": return `В ${reference(item.definition_id)} выбран ответ «${item.option_id}»`
        case "cond_eventOccurred": return `Произошло событие: ${target(item)}`
        case "cond_eventOccurredAtLeastAgo": return `После события (${target(item)}) прошло ≥ ${item.turns} мес.`
        default: return item.type
    }
}

export function describeModifier(item) {
    const amount = item.mode === "add_procent" ? `${signed(item.amount)}%` : operation(item)
    return `${MODIFIERS[item.type] ?? item.type}: ${amount}${item.tag ? ` (${tagName(item.tag)})` : ""}`
}

export function describeEffect(item) {
    const numeric = {
        effct_changeMoney: ["Казна", formatMoney], effct_changeStress: ["Стресс", formatNumber],
        effct_changeGrace: ["Благодать", formatNumber], effct_changeSlaves: ["Рабы", formatNumber],
        effct_changeJobProgress: ["Прогресс работы", formatNumber],
        effct_changeStatusDuration: ["Срок статуса", formatNumber],
        effct_changeDecisionCooldown: ["Откат решения", formatNumber],
    }
    if (numeric[item.type]) {
        const [label, formatter] = numeric[item.type]
        return `${label}: ${operation(item, formatter)}${target(item) ? ` (${target(item)})` : ""}`
    }
    switch (item.type) {
        case "effct_addBuilding": return `Добавить здание: ${reference(item.definition_id)} ×${item.amount}`
        case "effct_startConctruction": return `Начать строительство: ${reference(item.id)}`
        case "effct_addJob": return `Добавить работу: ${reference(item.definition_id ?? item.job.id)}`
        case "effct_addStatus": return `Добавить статус: ${reference(item.definition_id ?? item.status.id)}${item.turns !== undefined ? ` (${item.turns === -1 ? "бессрочно" : `${item.turns} мес.`})` : ""}`
        case "effct_addDecision": return `Добавить решение: ${reference(item.definition_id ?? item.decision.id)}`
        case "effct_addEventToQueue": return `Вызвать событие: ${reference(item.definition_id ?? item.event.id)}`
        case "effct_assignFreeSlaves": return `Назначить ${item.amount === -1 ? "всех свободных" : item.amount} рабов: ${target(item)}`
        case "effct_setStatusDuration": return `Срок статуса (${target(item)}): ${item.turns_left === -1 ? "бессрочно" : `${item.turns_left} мес.`}`
        case "effct_changeStatusVisibility": return `${item.visibility ? "Показать" : "Скрыть"} статус: ${target(item)}`
        case "effct_setDecisionCooldown": return `Откат решения (${target(item)}): ${item.cooldown} мес.`
        case "effct_removeBuilding": return `Удалить здания: ${target(item)}`
        case "effct_removeJob": return `Удалить работы: ${target(item)}`
        case "effct_removeStatus": return `Удалить статусы: ${target(item)}`
        case "effct_removeDecision": return `Удалить решения: ${target(item)}`
        case "effct_setFlag": return `${item.value ? "Установить" : "Снять"} флаг «${item.flag}»`
        case "effct_setData": return `Значение «${item.key}»: ${JSON.stringify(item.value)}`
        case "effct_if": return `Если ${list(item.condition).map(describeCondition).join(" и ")}`
        case "effct_randomChance": return `С вероятностью ${formatPercent(item.chance)}`
        case "effct_randomList": return "Случайный исход"
        default: return item.type
    }
}

export function appendTooltipDetails(panel, definition, resolve_entity, show_metadata) {
    const rich = text => createRichText(text, resolve_entity)
    function effectList(effects) {
        const ul = document.createElement("ul")
        for (const effect of effects) {
            const li = document.createElement("li")
            li.append(rich(describeEffect(effect)))
            const branches = effect.type === "effct_if" ? [["Да", list(effect.then)], ["Нет", list(effect.else)]]
                : effect.type === "effct_randomChance" ? [["Успех", effect.success], ["Иначе", effect.failure]]
                : effect.type === "effct_randomList" ? effect.options.map(option => [`Вес ${formatNumber(option.weight)}`, option.effects]) : []
            for (const [label, nested] of branches) {
                if (!nested.length) continue
                const branch = document.createElement("div")
                branch.append(`${label}:`, effectList(nested))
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
            ? ({ cond_all: "Все условия", cond_any: "Хотя бы одно условие", cond_not: "Условие не выполнено" })[item.condition.type]
            : describeCondition(item.condition)
        li.append(rich(`${item.fulfilled ? "✓" : "✗"} ${text}`))
        if (item.children?.length) {
            const nested = document.createElement("ul")
            nested.append(...item.children.map(conditionItem))
            li.append(nested)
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
            if (item.condition) {
                ul.append(conditionItem(item))
                continue
            }
            if (item.effect) {
                ul.append(...effectList([item.effect]).children)
                continue
            }
            const li = document.createElement("li")
            let text = item.text ?? (item.money !== undefined ? `${item.label}: ${formatMoney(item.money)}` : "")
            if (item.production !== undefined) text = `${item.label}: ${formatNumber(item.production)} @cog`
            if (item.modifier) text = describeModifier(item.modifier)
            li.append(rich(text))
            ul.append(li)
        }
        block.append(title, ul)
        panel.append(block)
    }
    if (show_metadata && definition.id) {
        const metadata = document.createElement("div")
        metadata.className = "tooltip-metadata"
        metadata.textContent = `ID: ${definition.id}\nТеги: ${(definition.tags ?? []).join(", ") || "—"}`
        panel.append(metadata)
    }
}
