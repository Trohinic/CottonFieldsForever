import { Content, ContentInfo, StartingSetup } from '../core/content.js'
import { isObject, kindSections } from '../core/content_packages.js'
import { validateBuildingDefinition } from './buildings.js'
import { validateJobDefinition } from './jobs.js'
import { validateStatusDefinition } from './statuses.js'
import { validateDecisionDefinition } from './decisions.js'
import { validateEventDefinition } from './events.js'
import { validateEntityIcons } from './icons.js'
import { validateConditionTree } from './conditions.js'
import { createNewGameState } from '../core/new_game.js'
import { validateGameState } from './game_state.js'
import { validateVisibility } from '../utils/primitive_visibility.js'

const validators = { buildings: validateBuildingDefinition, jobs: value => validateJobDefinition(value, value.mode), statuses: validateStatusDefinition, decisions: validateDecisionDefinition, events: validateEventDefinition }

function inspect(value, field = '', path = '') {
    if (typeof value === 'string' && ['name', 'description'].includes(field)) {
        for (const match of value.matchAll(/<([^<>;\n]+)(?:;[^<>\n]*)?>|@([\p{L}\p{N}_]+)|\[([^\[\];\n]+)(?:;[^\[\]\n]*)?\]/gu)) {
            if (match[1] && !Object.hasOwn(Content.concepts, match[1])) throw new Error(`${path}: неизвестное понятие ${match[1]}`)
            if (match[2] && !Object.hasOwn(Content.icons, match[2])) throw new Error(`${path}: неизвестная иконка ${match[2]}`)
            if (match[3] && !Object.values(kindSections).some(section => Object.hasOwn(Content[section], match[3]))) throw new Error(`${path}: неизвестная ссылка ${match[3]}`)
        }
    } else if (Array.isArray(value)) value.forEach((entry, index) => inspect(entry, field, `${path}[${index}]`))
    else if (isObject(value)) {
        if (typeof value.type === 'string' && value.type.startsWith('cond_')) {
            validateConditionTree(value)
            if (['cond_eventOptionIs', 'cond_eventOccurred', 'cond_eventOccurredAtLeastAgo'].includes(value.type) && value.definition_id) {
                const event = Content.events[value.definition_id]
                if (!event) throw new Error(`${path}: неизвестное событие ${value.definition_id}`)
                if (value.type === 'cond_eventOptionIs' && !event.options.some(option => option.id === value.option_id)) throw new Error(`${path}: неизвестный ответ ${value.option_id}`)
            }
        }
        for (const [key, entry] of Object.entries(value)) inspect(entry, key, path ? `${path}.${key}` : key)
    }
}

export function validateLoadedContent() {
    for (const [section, entries] of Object.entries(Content)) {
        if (['starting_setup', 'examples', 'icons'].includes(section)) continue
        for (const [id, value] of Object.entries(entries)) {
            try {
                if (validators[section]) validators[section](value)
                else if (section === 'concepts') {
                    if (typeof value.name !== 'string' || typeof value.description !== 'string') throw new Error('name и description должны быть строками')
                    validateEntityIcons(value)
                } else if (section === 'modifiers') {
                    validateVisibility(value)
                    if (!Number.isFinite(value.default_base) || typeof value.requires_tag !== 'boolean') throw new Error('Ожидались числовой default_base и boolean requires_tag')
                    if (value.target_kind !== undefined && !Object.hasOwn(kindSections, value.target_kind)) throw new Error('Неизвестный target_kind')
                }
                inspect(value)
            } catch (error) { throw new Error(`${ContentInfo.sources[`${section}.${id}`] ?? section}: ${section}.${id}: ${error.message}`, { cause: error }) }
        }
    }
    try {
        if (!isObject(StartingSetup.resources) || !Array.isArray(StartingSetup.buildings) || !Array.isArray(StartingSetup.statuses) || !(StartingSetup.intro_event_id === null || typeof StartingSetup.intro_event_id === 'string')) throw new Error('Ожидались resources, buildings, statuses и intro_event_id')
        if (Object.keys(StartingSetup.resources).some(key => !['money', 'slaves', 'stress', 'grace'].includes(key))) throw new Error('resources: разрешены только money, slaves, stress, grace')
        validateGameState(createNewGameState(1))
    } catch (error) { throw new Error(`${ContentInfo.sources.starting_setup ?? 'starting_setup'}: starting_setup: ${error.message}`, { cause: error }) }
}
