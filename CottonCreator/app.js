import { kinds, newEntity, newOption, optionFields, templates, refreshModifierTemplates } from './schema.js'
import { installContent } from '../src/core/content.js'
import { parseLiteral, printLiteral } from './literals.js'
import { useCatalogs, referencesTo, validateEntity, applyAction } from './model.js'
import { Icons } from '../src/ui/icons.js'
import { Concepts } from '../src/core/content.js'
import { initializePreview } from './preview.js'
import { indentCode, expandCodeOnFocus } from './code-editing.js'

const $ = selector => document.querySelector(selector)
const list = $('#entity-list'), form = $('#editor'), fields = $('#fields'), popup = $('#suggestions')
let apiBase = ''
let selectedPackage = 'creator', contentSources = {}
let catalogs = {}, supplements = {}, revision, kind = 'job', originalId = null, selectedId = null, draft = null, controls = [], busy = false
let latestPreview = null, undo = [], suggestion = null, deletion = null, iconsTarget = null, toastTimer

function node(tag, className, text) {
    const result = document.createElement(tag)
    if (className) result.className = className
    if (text !== undefined) result.textContent = text
    return result
}
function button(text, action, className) {
    const result = node('button', className, text); result.type = 'button'; result.addEventListener('click', action); return result
}
function toast(text, error = false) {
    clearTimeout(toastTimer)
    const target = $('#toast'); target.textContent = text; target.classList.toggle('error', error); target.hidden = false
    toastTimer = setTimeout(() => { target.hidden = true }, error ? 7000 : 2400)
}
async function request(path, data) {
    if (path !== '/api/packages') path += `?package=${encodeURIComponent(selectedPackage)}`
    const response = await fetch(`${apiBase}${path}`, data ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) } : { cache: 'no-store' })
    if (!response.headers.get('content-type')?.includes('application/json')) {
        const error = new Error('Помощник не найден по этому адресу'); error.noHelper = true; throw error
    }
    const result = await response.json()
    if (!response.ok) throw new Error(result.error ?? 'Не удалось сохранить')
    return result
}
function accept(result) {
    installContent(result.runtime); refreshModifierTemplates(); contentSources = result.runtime.sources
    catalogs = result.catalogs; supplements = result.supplements ?? {}; revision = result.revision; useCatalogs(catalogs)
    $('#add').disabled = false; $('#connection').textContent = '● Подключено'; $('#connection').classList.add('connected')
}
async function load() {
    if (busy) return
    busy = true; $('#package').disabled = true
    try {
        let result
        try { result = await request('/api/catalogs') }
        catch (error) {
            if (apiBase || location.port === '4317' || (!error.noHelper && !(error instanceof TypeError))) throw error
            apiBase = 'http://127.0.0.1:4317'; result = await request('/api/catalogs')
        }
        const packages = await request('/api/packages')
        $('#package').replaceChildren(...packages.map(pack => { const option = document.createElement('option'); option.value = pack.id; option.textContent = pack.name; return option }))
        $('#package').value = selectedPackage
        accept(result); undo = []; clearEditor(); renderList()
    }
    catch (error) {
        $('#connection').textContent = '● Нет подключения'
        $('#connection').classList.remove('connected')
        showErrors([`Запустите CottonCreator/start.cmd или node CottonCreator/server.mjs, затем нажмите «Перечитать».\n${error.message}`])
        $('#editor-empty').hidden = true; form.hidden = false
    }
    finally { busy = false; $('#package').disabled = false }
}
function visibleEntities() {
    const query = $('#search').value.toLocaleLowerCase().trim()
    return Object.values(catalogs[kind] ?? {}).filter(entity => `${entity.id} ${entity.name} ${(entity.tags ?? []).join(' ')}`.toLocaleLowerCase().includes(query))
}
function renderList() {
    const rows = $('#entity-rows')
    rows.replaceChildren()
    const entities = visibleEntities()
    $('#count').textContent = entities.length
    $('#add').setAttribute('aria-selected', String(selectedId === null))
    list.removeAttribute('aria-activedescendant')
    if (selectedId === null) list.setAttribute('aria-activedescendant', 'add')
    entities.forEach((entity, index) => {
        const row = node('div', 'entity-row')
        row.id = `entity-row-${index}`; row.dataset.id = entity.id; row.setAttribute('role', 'option')
        row.setAttribute('aria-selected', String(entity.id === selectedId))
        if (entity.id === selectedId) list.setAttribute('aria-activedescendant', row.id)
        const identity = node('div')
        identity.append(node('span', 'entity-id', entity.id), node('span', 'entity-name', entity.name || 'Без названия'))
        const actions = node('div', 'row-actions')
        const copy = button('⧉', event => { event.stopPropagation(); copyEntity(entity) })
        copy.title = 'КОПИРОВАТЬ'; copy.setAttribute('aria-label', `Копировать ${entity.name}`)
        const remove = button('×', event => { event.stopPropagation(); confirmDelete(entity) })
        remove.title = 'УДАЛИТЬ'; remove.setAttribute('aria-label', `Удалить ${entity.name}`)
        actions.append(copy, remove)
        row.append(identity, node('span', 'entity-tags', (entity.tags ?? []).join(' ')), actions)
        row.addEventListener('click', () => { if (busy) return; openEntity(entity); list.focus({ preventScroll: true }) })
        rows.append(row)
    })
    if (!entities.length) rows.append(node('div', 'list-empty', $('#search').value ? 'Ничего не найдено' : 'Пока нет сущностей'))
}
function focusFirst() { controls[0]?.input.focus() }
list.addEventListener('keydown', event => {
    if (![list, $('#add')].includes(event.target) || busy) return
    if (event.shiftKey && !event.ctrlKey && !event.metaKey && !event.altKey && ['ArrowLeft', 'ArrowRight'].includes(event.key)) {
        event.preventDefault()
        const keys = Object.keys(kinds), index = keys.indexOf(kind)
        changeKind(keys[(index + (event.key === 'ArrowRight' ? 1 : -1) + keys.length) % keys.length])
        list.focus({ preventScroll: true })
        return
    }
    const entities = visibleEntities()
    if (event.key === 'Enter' && !event.ctrlKey && !event.metaKey && !event.altKey) {
        event.preventDefault()
        if (selectedId && draft) focusFirst()
        else $('#add').click()
        return
    }
    if (!['ArrowDown', 'ArrowUp'].includes(event.key)) return
    event.preventDefault()
    const current = entities.findIndex(entity => entity.id === selectedId) + 1
    const index = (current + (event.key === 'ArrowDown' ? 1 : -1) + entities.length + 1) % (entities.length + 1)
    if (index === 0) { clearEditor(); renderList() }
    else openEntity(entities[index - 1])
    list.focus({ preventScroll: true })
    document.getElementById(list.getAttribute('aria-activedescendant'))?.scrollIntoView({ block: 'nearest' })
})

function clearEditor() {
    closeSuggestions(); draft = null; originalId = null; selectedId = null; controls = []; latestPreview = null
    fields.replaceChildren(); form.hidden = true; $('#editor-empty').hidden = false
    $('#errors').hidden = true; $('#file-name').textContent = ''; renderPreview(null)
    $('#preview-empty').hidden = false
}
function openEntity(entity, original = entity.id) {
    closeSuggestions(); draft = structuredClone(entity); originalId = original; selectedId = original
    latestPreview = null; $('#errors').hidden = true
    const section = { job: 'jobs', building: 'buildings', active_status: 'statuses', decision: 'decisions', event: 'events' }[kind]
    $('#file-name').textContent = contentSources[`${section}.${entity?.id}`] ?? `${selectedPackage} / ${kinds[kind].file}`
    $('#editor-empty').hidden = true; form.hidden = false
    renderFields(); updatePreview(); renderList()
}
function copyEntity(entity) {
    if (busy) return
    let suffix = '_copy', index = 2
    while (Object.hasOwn(catalogs[kind], entity.id + suffix)) suffix = `_copy_${index++}`
    openEntity({ ...structuredClone(entity), id: entity.id + suffix }, null)
    focusFirst()
}
function showErrors(errors) {
    $('#errors').textContent = errors.join('\n\n'); $('#errors').hidden = false
}

function renderFields() {
    fields.replaceChildren(); controls = []
    for (const spec of kinds[kind].fields) {
        if (spec.type === 'options') { renderOptions(); continue }
        makeField(fields, spec, draft, spec.name, kinds[kind].prefix)
    }
    const unknown = Object.keys(draft).filter(key => !kinds[kind].fields.some(field => field.name === key))
    for (const key of unknown) makeField(fields, { name: key, type: 'code', initial: null }, draft, key)
}
function makeField(parent, spec, owner, path, prefix = '') {
    const wrapper = node('div', 'field'), label = node('label', 'field-label', spec.name)
    const inputId = `field-${path.replaceAll('.', '-')}`
    label.htmlFor = inputId; wrapper.append(label)
    let input, read, refresh
    const current = owner[spec.name] ?? spec.initial
    if (spec.type === 'icons') {
        const holder = node('div', 'icons-control')
        const values = [...(current ?? [])]
        const picker = button('＋ Выбрать', () => openIcons(values, () => { refresh(); updatePreview() }))
        picker.id = inputId
        refresh = () => {
            holder.replaceChildren()
            values.forEach((name, index) => {
                const chip = node('span', 'icon-chip'), image = node('img'); image.src = Icons[name]; image.alt = name; image.title = name
                chip.append(image)
                if (index > 0) chip.append(button('‹', () => { [values[index - 1], values[index]] = [values[index], values[index - 1]]; refresh(); updatePreview() }))
                chip.append(button('×', () => { values.splice(index, 1); refresh(); updatePreview() }))
                holder.append(chip)
            })
            holder.append(picker)
        }
        refresh(); wrapper.append(holder); input = picker; read = () => [...values]
    } else if (spec.type === 'select') {
        input = node('select')
        for (const choice of spec.choices) { const option = node('option', '', choice); option.value = choice; input.append(option) }
        input.value = current; read = () => input.value; wrapper.append(input)
    } else if (spec.type === 'boolean') {
        input = node('input', 'boolean-control'); input.type = 'checkbox'; input.checked = !!current
        read = () => input.checked; wrapper.append(input)
    } else {
        input = node(['code', 'multiline'].includes(spec.type) ? 'textarea' : 'input')
        input.autocomplete = 'off'; input.spellcheck = spec.type === 'multiline'; input.dataset.fieldType = spec.type
        if (spec.type === 'code') {
            input.className = 'code'; input.value = printLiteral(current ?? null); input.rows = Math.max(4, Math.min(13, input.value.split('\n').length))
            const insert = button('＋ заготовка', event => { event.preventDefault(); input.focus(); showSuggestions(input, true) })
            insert.tabIndex = -1; label.append(insert)
            read = () => parseLiteral(input.value).value
        } else if (spec.name === 'id') {
            const fixed = prefix || 'opt_'
            const holder = node('div', 'id-control')
            input.value = String(current ?? '').startsWith(fixed) ? String(current).slice(fixed.length) : String(current ?? '')
            holder.append(node('span', 'id-prefix', fixed), input); wrapper.append(holder)
            read = () => fixed + input.value.trim()
        } else if (spec.type === 'tags') {
            input.value = (current ?? []).join(' '); read = () => [...new Set(input.value.trim().split(/\s+/).filter(Boolean))]
        } else if (spec.type === 'number') {
            input.type = 'number'; input.step = 'any'; input.value = current === undefined ? '' : current
            read = () => {
                if (!input.value.trim()) { if (spec.optional) return undefined; throw new Error('Укажите число') }
                const result = Number(input.value); if (!Number.isFinite(result)) throw new Error('Укажите конечное число'); return result
            }
        } else { input.value = current ?? ''; read = () => input.value }
        if (spec.name !== 'id') wrapper.append(input)
    }
    input.id = inputId
    if (input.tagName === 'TEXTAREA') expandCodeOnFocus(input)
    input.dataset.path = path
    controls.push({ input, read, owner, spec, path, wrapper })
    input.addEventListener('input', () => { updatePreview(); if (input.tagName === 'TEXTAREA' || spec.type === 'tags') showSuggestions(input) })
    input.addEventListener('change', updatePreview)
    input.addEventListener('click', () => { if (spec.type === 'code') showSuggestions(input) })
    input.addEventListener('keydown', fieldKey)
    parent.append(wrapper)
}
function renderOptions() {
    const section = node('section', 'options-section'); section.append(node('div', 'field-label', 'options'))
    for (const [index, option] of draft.options.entries()) {
        const block = node('div', 'option-block'), heading = node('div', 'option-header')
        heading.append(node('span', '', `option ${index + 1}`), button('Удалить', () => {
            try { collect() } catch { /* Keep invalid text by not rebuilding. */ return toast('Сначала исправьте код в полях.', true) }
            draft.options.splice(index, 1); renderFields(); updatePreview()
        }))
        block.append(heading)
        for (const spec of optionFields) makeField(block, spec, option, `options.${index}.${spec.name}`, 'opt_')
        for (const key of Object.keys(option).filter(key => !optionFields.some(field => field.name === key))) makeField(block, { name: key, type: 'code', initial: null }, option, `options.${index}.${key}`)
        section.append(block)
    }
    section.append(button('＋ Добавить ответ', () => {
        try { collect() } catch { return toast('Сначала исправьте код в полях.', true) }
        let index = 1; while (draft.options.some(option => option.id === `opt_${index}`)) index++
        draft.options.push(newOption(index)); renderFields(); updatePreview()
        controls.find(control => control.path === `options.${draft.options.length - 1}.id`)?.input.focus()
    }))
    fields.append(section)
}
function collect(strict = true) {
    const errors = []
    for (const control of controls) {
        control.wrapper.classList.remove('has-error')
        try {
            const value = control.read()
            if (value === undefined) delete control.owner[control.spec.name]
            else control.owner[control.spec.name] = value
        } catch (error) {
            errors.push(`${control.path}: ${error.message}`)
            if (strict) control.wrapper.classList.add('has-error')
        }
    }
    if (strict && errors.length) throw new Error(errors.join('\n\n'))
    return { value: structuredClone(draft), errors }
}
const renderPreview = initializePreview($('#preview'), () => catalogs, () => latestPreview, () => $('#preview-show-hidden').checked)
$('#preview-show-hidden').addEventListener('change', updatePreview)
function updatePreview() {
    if (!draft) return
    const { value, errors } = collect(false)
    latestPreview = value; $('#preview-empty').hidden = true
    renderPreview(value, kind)
    if (errors.length) $('#preview').append(node('p', 'preview-note', 'В коде есть незавершённое значение. Показан последний прочитанный вариант этого поля.'))
}

function fieldKey(event) {
    const input = event.currentTarget
    if (suggestion?.input === input && !popup.hidden) {
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') { event.preventDefault(); suggestion.index = (suggestion.index + (event.key === 'ArrowDown' ? 1 : -1) + suggestion.items.length) % suggestion.items.length; paintSuggestions(); return }
        if (['Enter', 'Tab'].includes(event.key) && !event.shiftKey && !event.ctrlKey && !event.metaKey && !event.altKey) { event.preventDefault(); chooseSuggestion(); return }
        if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); closeSuggestions(); return }
    }
    if (event.key === 'Tab' && input.classList.contains('code') && !event.ctrlKey && !event.metaKey && !event.altKey) {
        event.preventDefault(); indentCode(input, event.shiftKey); closeSuggestions(); return
    }
    if ((event.ctrlKey || event.metaKey) && event.code === 'Space') { event.preventDefault(); showSuggestions(input, true); return }
    if (event.key === 'Enter' && !event.ctrlKey && !event.metaKey) {
        if (event.shiftKey) {
            event.preventDefault()
            if (input.tagName === 'TEXTAREA') { input.setRangeText('\n', input.selectionStart, input.selectionEnd, 'end'); input.dispatchEvent(new Event('input', { bubbles: true })) }
            return
        }
        event.preventDefault(); closeSuggestions()
        const index = controls.findIndex(control => control.input === input)
        ;(controls[index + 1]?.input ?? $('#save')).focus()
    }
}
function closeSuggestions() {
    if (suggestion) { suggestion.input.removeAttribute('aria-activedescendant'); suggestion.input.setAttribute('aria-expanded', 'false') }
    suggestion = null; popup.hidden = true
}
function suggestionContext(input) {
    const cursor = input.selectionStart ?? input.value.length
    const before = input.value.slice(0, cursor)
    const match = /([@<\[]?)([\p{L}\p{N}_]*)$/u.exec(before)
    if (!match) return null
    return { cursor, start: cursor - match[0].length, marker: match[1], token: match[2], before }
}
function showSuggestions(input, force = false) {
    if (!['code', 'multiline', 'tags'].includes(input.dataset.fieldType)) return
    if (force && /^\s*\[\s*\]\s*$/.test(input.value)) input.setSelectionRange(input.value.indexOf('[') + 1, input.value.indexOf('[') + 1)
    const context = suggestionContext(input)
    if (!context) { closeSuggestions(); return }
    const { marker, token, before } = context
    const spec = controls.find(control => control.input === input)?.spec
    let items = []
    const addValues = values => values.forEach(value => items.push({ label: value, value }))
    const allTags = () => [...new Set(['all', ...Object.values(catalogs).flatMap(catalog => Object.values(catalog).flatMap(entity => entity.tags ?? []))])]
    if (marker === '@') addValues(Object.keys(Icons))
    else if (marker === '<') addValues(Object.keys(Concepts))
    else if (marker === '[') {
        // A '[' in code usually starts an array, not a rich-text reference.
        if (spec.type !== 'multiline') { context.marker = ''; context.start++ }
        else addValues(Object.values(catalogs).flatMap(catalog => Object.keys(catalog)))
    }
    if (!items.length && !marker && spec.type === 'tags') addValues(allTags())
    else if (!items.length && spec.type === 'code') {
        const names = Object.keys(templates)
        const prefix = spec.name.includes('modifier') ? 'modf_' : spec.name.includes('condition') ? 'cond_' : 'effct_'
        const wordStart = context.start
        const previous = input.value.slice(0, wordStart)
        const inString = /["']$/.test(previous)
        const isTypeValue = /(?:type|["']type["'])\s*:\s*["']?$/.test(previous)
        for (const name of names) if ((token || force) && spec.name !== 'job_ids') {
            if (force && !token && !name.startsWith(prefix)) continue
            items.push({ label: name, value: name, template: !inString && !isTypeValue ? templates[name] : null })
        }
        addValues(Object.values(catalogs).flatMap(catalog => Object.keys(catalog)))
        if (/\b(?:tag|tags)["']?\s*:\s*(?:\[[^\]]*)?["']?[^"']*$/.test(before)) addValues(allTags())
        if (/\bicon["']?\s*:\s*\[[^\]]*$/.test(before)) addValues(Object.keys(Icons))
        if (/\bmode["']?\s*:\s*["']?\w*$/.test(before)) addValues(['add', 'multiply', 'add_procent', 'permanent', 'temporary'])
        if (/\bseason["']?\s*:\s*["']?\w*$/.test(before)) addValues(['Winter', 'Spring', 'Summer', 'Autumn'])
        if (/\bmonth["']?\s*:\s*["']?\w*$/.test(before)) addValues(['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'])
        if (/\boption_id["']?\s*:\s*["']?\w*$/.test(before)) addValues([...new Set(Object.values(catalogs.event ?? {}).flatMap(event => event.options.map(option => option.id)))])
    }
    if (!force && !marker && token.length < 2) { closeSuggestions(); return }
    items = [...new Map(items.filter(item => item.label.toLocaleLowerCase().startsWith(token.toLocaleLowerCase())).map(item => [item.label, item])).values()].slice(0, 100)
    if (!items.length) { closeSuggestions(); return }
    suggestion = { input, ...context, items, index: 0 }
    input.setAttribute('aria-controls', 'suggestions'); input.setAttribute('aria-expanded', 'true')
    popup.hidden = false; paintSuggestions()
    positionSuggestions()
}
function positionSuggestions() {
    if (!suggestion || popup.hidden) return
    const box = suggestion.input.getBoundingClientRect()
    popup.style.left = `${Math.min(box.left, innerWidth - 450)}px`
    const top = box.bottom + 3
    popup.style.top = `${top + 250 < innerHeight ? top : Math.max(8, box.top - Math.min(250, popup.scrollHeight) - 3)}px`
}
function paintSuggestions() {
    popup.replaceChildren()
    suggestion.items.forEach((item, index) => {
        const choice = button(item.label, () => { suggestion.index = index; chooseSuggestion() })
        choice.tabIndex = -1; choice.id = `suggestion-${index}`; choice.setAttribute('role', 'option'); choice.setAttribute('aria-selected', String(index === suggestion.index))
        choice.addEventListener('pointerdown', event => event.preventDefault()); popup.append(choice)
    })
    suggestion.input.setAttribute('aria-activedescendant', `suggestion-${suggestion.index}`)
    popup.children[suggestion.index]?.scrollIntoView({ block: 'nearest' })
}
function chooseSuggestion() {
    if (!suggestion) return
    const { input, start, cursor, marker, items, index } = suggestion
    const item = items[index]
    let inserted = item.value, from = start, end = cursor
    if (item.template) {
        inserted = printLiteral(item.template)
        const indent = input.value.slice(0, from).split('\n').at(-1).match(/^\s*/)[0]
        inserted = inserted.replaceAll('\n', `\n${indent}`)
        const existingComma = /^(?:\s|\/\*[\s\S]*?\*\/|\/\/[^\n]*(?:\n|$))*,/.exec(input.value.slice(end))
        inserted += existingComma ? existingComma[0] : ','
        if (existingComma) end += existingComma[0].length
    } else if (marker === '[') {
        inserted = `[${item.value}]`; if (input.value[end] === ']') end++
    } else if (marker === '<') {
        inserted = `<${item.value}>`; if (input.value[end] === '>') end++
    } else if (marker === '@') inserted = `@${item.value}`
    else if (input.dataset.fieldType === 'code') {
        const before = input.value.slice(0, from)
        if (!/["']$/.test(before)) inserted = JSON.stringify(inserted)
    }
    input.setRangeText(inserted, from, end, 'end')
    closeSuggestions(); input.focus(); input.dispatchEvent(new Event('input', { bubbles: true })); closeSuggestions()
}
document.addEventListener('pointerdown', event => { if (!popup.contains(event.target) && event.target !== suggestion?.input) closeSuggestions() })
document.addEventListener('focusin', event => { if (suggestion && event.target !== suggestion.input && !popup.contains(event.target)) closeSuggestions() })
window.addEventListener('resize', closeSuggestions)
document.addEventListener('scroll', event => { if (!popup.contains(event.target)) positionSuggestions() }, true)

async function commit(action) {
    busy = true; $('#save').disabled = true; $('#package').disabled = true
    try {
        const result = await request('/api/action', { ...action, revision })
        accept(result); return true
    } catch (error) { showErrors([error.message]); toast(error.message, true); return false }
    finally { busy = false; $('#save').disabled = false; $('#package').disabled = false }
}
async function save({ keepOpen = false } = {}) {
    if (!draft || busy) return
    closeSuggestions()
    let entity
    try {
        entity = collect().value
        const candidate = applyAction(catalogs, { action: 'save', kind, originalId, entity })
        validateEntity(candidate, kind, candidate[kind][entity.id])
    } catch (error) { showErrors([error.message]); $('#errors').scrollIntoView({ block: 'nearest' }); return }
    if (await commit({ action: 'save', kind, originalId, entity })) {
        if (keepOpen) { originalId = entity.id; selectedId = entity.id; renderList(); updatePreview() }
        else { clearEditor(); renderList(); $('#add').focus() }
        toast('Сохранено')
    }
}
function confirmDelete(entity) {
    if (busy) return
    deletion = { kind, entity: structuredClone(entity), index: Object.keys(catalogs[kind]).indexOf(entity.id) }
    $('#delete-name').textContent = `${entity.id} — ${entity.name}`
    const references = referencesTo(catalogs, entity.id, supplements)
    $('#delete-references').textContent = references.length ? `Ссылки на сущность (${references.length}):\n${references.join('\n')}\n\nПосле удаления ссылки останутся в контенте.` : 'Ссылок на сущность нет.'
    $('#delete-dialog').showModal(); $('#delete-cancel').focus()
}
$('#delete-confirm').addEventListener('click', async () => {
    if (busy || !deletion) return
    const record = deletion
    $('#delete-dialog').close()
    if (await commit({ action: 'delete', kind: record.kind, id: record.entity.id })) {
        undo.push(record); $('#undo').disabled = false
        if (selectedId === record.entity.id) clearEditor()
        renderList(); list.focus(); toast('Удалено. Можно отменить удаление.')
    }
})
$('#delete-cancel').addEventListener('click', () => $('#delete-dialog').close())
$('#undo').addEventListener('click', async () => {
    if (!undo.length || busy) return
    const record = undo.at(-1)
    if (await commit({ action: 'restore', ...record })) { undo.pop(); $('#undo').disabled = !undo.length; renderList(); toast('Удаление отменено') }
})

function openIcons(values, onChange) {
    closeSuggestions(); iconsTarget = { values, onChange, returnFocus: document.activeElement }
    $('#icon-search').value = ''; renderIcons(); $('#icon-dialog').showModal(); $('#icon-search').focus()
}
function renderIcons(focusName) {
    const query = $('#icon-search').value.toLowerCase(), grid = $('#icon-grid')
    grid.replaceChildren()
    for (const [name, url] of Object.entries(Icons).filter(([name]) => name.toLowerCase().includes(query))) {
        const cell = button('', () => {
            const index = iconsTarget.values.indexOf(name)
            if (index < 0) iconsTarget.values.push(name)
            else iconsTarget.values.splice(index, 1)
            iconsTarget.onChange(); renderIcons(name)
        }, 'icon-cell')
        cell.dataset.icon = name; cell.title = name; cell.setAttribute('role', 'gridcell'); cell.setAttribute('aria-selected', String(iconsTarget.values.includes(name)))
        const image = node('img'); image.src = url; image.alt = ''; cell.append(image, node('span', '', name)); grid.append(cell)
    }
    if (!grid.children.length) grid.append(node('p', '', 'Ничего не найдено'))
    $('#icon-picked').replaceChildren(...iconsTarget.values.map(name => { const image = node('img', 'inline-icon'); image.src = Icons[name]; image.alt = name; image.title = name; return image }))
    if (focusName) [...grid.querySelectorAll('button')].find(cell => cell.dataset.icon === focusName)?.focus()
}
$('#icon-search').addEventListener('input', () => renderIcons())
$('#icon-search').addEventListener('keydown', event => {
    if (['ArrowDown', 'Enter'].includes(event.key)) { event.preventDefault(); $('#icon-grid button')?.focus() }
})
$('#icon-grid').addEventListener('keydown', event => {
    if (event.key === 'Enter' && event.target.matches('button')) { event.preventDefault(); event.target.click(); return }
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) return
    const cells = [...$('#icon-grid').querySelectorAll('button')], index = cells.indexOf(document.activeElement)
    if (index < 0) return
    event.preventDefault()
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -8, ArrowDown: 8 }[event.key]
    cells[Math.max(0, Math.min(cells.length - 1, index + step))].focus()
})
$('#icon-close').addEventListener('click', () => $('#icon-dialog').close())
$('#icon-dialog').addEventListener('close', () => {
    if (document.activeElement === document.body || $('#icon-dialog').contains(document.activeElement)) iconsTarget?.returnFocus?.focus()
})
for (const dialog of [$('#icon-dialog'), $('#delete-dialog')]) dialog.addEventListener('keydown', event => {
    if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); dialog.close() }
})

function changeKind(next) {
    if (busy) return
    kind = next; $('#search').value = ''; clearEditor(); renderList(); paintTabs()
}
for (const [key, spec] of Object.entries(kinds)) {
    const tab = button(spec.title, () => changeKind(key))
    tab.dataset.kind = key; tab.setAttribute('role', 'tab'); $('#kinds').append(tab)
}
$('#kinds').setAttribute('role', 'tablist')
function paintTabs() { for (const tab of $('#kinds').children) tab.setAttribute('aria-selected', String(tab.dataset.kind === kind)) }
paintTabs()
$('#search').addEventListener('input', renderList)
$('#search').addEventListener('keydown', event => { if (event.key === 'ArrowDown') { event.preventDefault(); list.focus(); list.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true })) } })
$('#add').addEventListener('click', () => { if (busy) return; openEntity(newEntity(kind), null); focusFirst() })
$('#add').addEventListener('focus', () => {
    if (!busy && draft) { clearEditor(); renderList() }
})
$('#cancel').addEventListener('click', () => { if (busy) return; clearEditor(); renderList(); $('#add').focus() })
$('#reload').addEventListener('click', load)
$('#package').addEventListener('change', () => { selectedPackage = $('#package').value; load() })
form.addEventListener('submit', event => { event.preventDefault(); save() })
document.addEventListener('keydown', event => {
    if ($('#icon-dialog').open || $('#delete-dialog').open) return
    if ((event.ctrlKey || event.metaKey) && (event.code === 'KeyS' || event.key === 'Enter')) { event.preventDefault(); save({ keepOpen: event.code === 'KeyS' }) }
    if (event.key === 'Escape' && !event.defaultPrevented) {
        if (suggestion) closeSuggestions()
        else if (draft && !busy) { clearEditor(); renderList(); $('#add').focus() }
    }
})
window.addEventListener('keydown', event => {
    if (event.key === 'Escape' && document.querySelector('.game-tooltip') && !suggestion) event.preventDefault()
}, true)
load()
