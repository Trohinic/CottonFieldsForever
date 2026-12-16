import { createRichText, createIconGroup } from '../src/ui/rich_text.js'
import { appendTooltipDetails } from '../src/ui/entity_descriptions.js'
import { initializeTooltips } from '../src/ui/tooltips.js'

const effects = {
    on_turn_effects: 'Каждый месяц', per_slave_effects: 'За единицу эффективного труда в месяц',
    on_complete_effects: 'При завершении работы', on_expire_effects: 'При истечении',
    take_effects: 'При принятии решения', effects: 'При выборе', upkeep_effects: 'Содержание за месяц',
    on_construction_finished_effects: 'При получении здания',
}
const conditions = { is_visible_conditions: 'Условия видимости', construction_conditions: 'Условия строительства', take_conditions: 'Условия принятия', conditions: 'Условия' }
function conditionModel(condition) {
    return { condition, fulfilled: true, children: (condition.conditions ?? (condition.condition ? [condition.condition] : [])).map(conditionModel) }
}
export function tooltipModel(entity) {
    const sections = []
    const add = (title, items) => { if (items?.length) sections.push({ title, items }) }
    for (const [field, title] of Object.entries(effects).filter(([field]) => field !== 'upkeep_effects')) add(title, entity[field]?.map(effect => ({ effect })))
    for (const [field, title] of Object.entries(conditions)) add(title, entity[field]?.map(conditionModel))
    add('Модификаторы', entity.modifiers?.map(modifier => ({ modifier })))
    add('Модификаторы за единицу эффективного труда', entity.per_slave_modifiers?.map(modifier => ({ modifier })))
    const facts = []
    if (entity.cost_money !== undefined) facts.push({ label: 'Цена', money: entity.cost_money })
    if (entity.cost_production !== undefined) facts.push({ label: 'Постройка', production: entity.cost_production })
    if (entity.production_required !== undefined) facts.push({ text: `Цель производства: ${entity.production_required}` })
    if (entity.base_cooldown !== undefined) facts.push({ text: `Откат: ${entity.base_cooldown} мес.` })
    if (entity.max_uses !== undefined && entity.max_uses !== -1) facts.push({ text: `Максимум использований: ${entity.max_uses}` })
    add('Параметры', facts)
    add(effects.upkeep_effects, entity.upkeep_effects?.map(effect => ({ effect })))
    return { ...entity, sections }
}

export function initializePreview(root, getCatalogs, getDraft) {
    function find(id) {
        const draft = getDraft()
        if (draft?.id === id) return draft
        for (const catalog of Object.values(getCatalogs())) if (Object.hasOwn(catalog, id)) return catalog[id]
        return null
    }
    initializeTooltips(root, key => {
        if (key.startsWith('entity:option:')) {
            const [eventId, optionId] = key.slice(14).split(':')
            const event = find(eventId)
            const option = event?.options?.find(option => option.id === optionId)
            return option ? tooltipModel(option) : null
        }
        const entity = find(key.replace(/^entity:/, ''))
        try { return entity ? tooltipModel(entity) : null } catch { return entity }
    }, { resolve_entity: find, show_metadata: () => true })

    return function render(entity, kind) {
        root.replaceChildren()
        if (!entity) return
        const card = document.createElement('article')
        card.className = 'preview-card'
        const heading = document.createElement('strong')
        heading.className = 'tooltip-heading'
        const body = document.createElement('div')
        body.className = 'tooltip-description'
        try {
            heading.append(createIconGroup(entity.icon ?? []), ' ', createRichText(entity.name || entity.id, find))
            body.append(createRichText(entity.description ?? '', find))
            card.append(heading, body)
            appendTooltipDetails(card, tooltipModel(entity), find, true)
        } catch {
            card.append(heading, body)
            const note = document.createElement('p')
            note.className = 'preview-note'; note.textContent = 'Дополните код, чтобы увидеть все параметры.'
            card.append(note)
        }
        root.append(card)
        if (kind !== 'event') return
        const window = document.createElement('article')
        window.className = 'event-preview'
        const title = document.createElement('h2'), description = document.createElement('div'), list = document.createElement('ul')
        description.className = 'event-description'; list.className = 'event-options'
        try { title.append(createIconGroup(entity.icon ?? []), ' ', createRichText(entity.name || entity.id, find)) } catch { title.textContent = entity.name }
        description.append(createRichText(entity.description ?? '', find))
        for (const option of entity.options ?? []) {
            const li = document.createElement('li'), button = document.createElement('button'), text = document.createElement('span')
            button.type = 'button'; button.className = 'event-option'
            if (option.no_tooltip === false) button.dataset.tooltip = `entity:option:${entity.id}:${option.id}`
            try { button.append(createIconGroup(option.icon ?? [])) } catch { /* Incomplete draft. */ }
            button.append(createRichText(option.name || option.id, find))
            text.className = 'event-option-description'; text.append(createRichText(option.description ?? '', find))
            button.append(text); li.append(button); list.append(li)
        }
        window.append(title, description, list); root.append(window)
    }
}
