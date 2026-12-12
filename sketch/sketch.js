/** Заполняет скетч примерами; назначения локальные, игровой GameState не изменяется. */
import { Jobs, Buildings, Decisions, Statuses, DemoEvent } from "./data.js"
import { createIconGroup, createRichText } from "../src/ui/rich_text.js"
import { initializeTooltips } from "../src/ui/tooltips.js"

const TOTAL_SLAVES = 10
/** Объекты, доступные подсказкам по id. @type {Map<string, Object>} */
const Definitions = new Map([...Jobs, ...Buildings, ...Decisions, ...Statuses, ...DemoEvent.options].map(item => [item.id, item]))
/** Локальные назначения в демонстрации. @type {Map<string, number>} */
const Assignments = new Map(Jobs.map(job => [job.id, job.assigned_slaves]))

/** Создаёт DOM-элемент. @param {string} tag Тег. @param {string} class_name Класс. @param {string} text Текст. @returns {HTMLElement} Элемент. */
function element(tag, class_name = "", text = "") {
    const node = document.createElement(tag)
    node.className = class_name
    node.textContent = text
    return node
}

/** Привязывает описание объекта к элементу. @param {HTMLElement} node Элемент. @param {Object} definition Объект. @returns {void} */
function attachTip(node, definition) {
    node.dataset.tooltip = definition.id
    if (node.tagName !== "BUTTON") node.tabIndex = 0
}

/** Обновляет счётчик свободных рабов без игровых расчётов. @returns {void} */
function updateAssignments() {
    const total = [...Assignments.values()].reduce((sum, amount) => sum + amount, 0)
    document.querySelectorAll("[data-free-count]").forEach(node => { node.textContent = TOTAL_SLAVES - total })
}

for (const job of Jobs) {
    const row = element("div", "work-assigment")
    const name = element("span", "name")
    name.append(createIconGroup(job.icon), document.createTextNode(job.name))
    attachTip(name, job)
    const slider = element("input")
    slider.type = "range"
    slider.min = 0
    slider.max = job.capacity
    slider.step = 1
    slider.value = job.assigned_slaves
    slider.setAttribute("aria-label", `Назначения: ${job.name}`)
    const amount = element("output", "amount", `${job.assigned_slaves}/${job.capacity}`)
    slider.addEventListener("input", () => {
        const others = [...Assignments.entries()].reduce((sum, [id, count]) => sum + (id === job.id ? 0 : count), 0)
        const requested = Number(slider.value)
        const assigned = Math.min(requested, TOTAL_SLAVES - others)
        Assignments.set(job.id, assigned)
        slider.value = assigned
        amount.textContent = `${assigned}/${job.capacity}`
        document.querySelector("#Work-Note").textContent = requested > assigned ? "Свободных рабов больше нет. Уменьшите назначения на других работах." : "Ползунки распределяют 10 рабов между работами."
        updateAssignments()
    })
    row.append(name, slider, amount)
    const parent = document.querySelector(job.production_required ? "#Temporary-Work" : "#Permanent-Work")
    parent.append(row)
    if (job.production_required) {
        const line = element("div", "job-progress")
        const progress = element("progress")
        progress.max = job.production_required
        progress.value = job.production_gained
        progress.setAttribute("aria-label", "Прогресс строительства")
        const cancel = element("button", "text-button", "Отменить")
        cancel.type = "button"
        attachTip(cancel, job)
        line.append(progress, element("span", "", "35/100"), cancel)
        parent.append(line)
    }
}

for (const building of Buildings) {
    const item = element("div", "building-item")
    const button = element("button", `building-project${building.unavailable ? " is-unavailable" : ""}${building.state === "building" ? " is-building" : ""}`)
    button.type = "button"
    button.setAttribute("aria-label", building.name)
    if (building.unavailable) button.setAttribute("aria-disabled", "true")
    attachTip(button, building)
    button.append(createIconGroup(building.icon), element("span", "building-count", building.state === "building" ? "1 + 1" : String(building.amount)))
    item.append(button)
    document.querySelector(building.group === "farm" ? "#farm-buildings" : "#other-buildings").append(item)
}

for (const decision of Decisions) {
    const item = element("div", "decision")
    const button = element("button")
    button.type = "button"
    if (decision.unavailable) button.setAttribute("aria-disabled", "true")
    attachTip(button, decision)
    const name = element("span", "decision-name")
    name.append(createIconGroup(decision.icon), document.createTextNode(decision.name))
    const note = element("span", "decision-details", decision.note)
    button.append(name, note)
    item.append(button)
    document.querySelector("#Decisions").append(item)
}

for (const status of Statuses) {
    const button = element("button", "status")
    button.type = "button"
    button.setAttribute("aria-label", `${status.name}, ${status.duration}`)
    button.append(createIconGroup(status.icon), element("span", "", status.duration))
    attachTip(button, status)
    document.querySelector("#Statuses").append(button)
}

/** Очистка активной системы подсказок при переходе в событие и обратно. @type {Function} */
let dispose_tooltips = initializeTooltips(document.body, key => Definitions.get(key))

/** Перезапускает подсказки без оставшихся окон и таймеров. @returns {void} */
function resetTooltips() {
    dispose_tooltips()
    dispose_tooltips = initializeTooltips(document.body, key => Definitions.get(key))
}

/** Открывает пример события без расчёта месяца и изменения GameState. @returns {void} */
function openDemoEvent() {
    const overlay = document.querySelector("#Event-Overlay")
    if (!overlay.hidden) return
    resetTooltips()
    document.querySelector("#Event-Title").replaceChildren(createIconGroup(DemoEvent.icon), document.createTextNode(DemoEvent.name))
    document.querySelector("#Event-Description").replaceChildren(createRichText(DemoEvent.description))
    const list = document.querySelector("#Event-Options")
    list.replaceChildren()
    for (const option of DemoEvent.options) {
        const item = element("li")
        const button = element("button", "event-option")
        button.append(createIconGroup(option.icon), document.createTextNode(option.name))
        button.type = "button"
        attachTip(button, option)
        button.addEventListener("click", closeDemoEvent)
        item.append(button)
        list.append(item)
    }
    document.querySelector("#Sketch-App").inert = true
    overlay.hidden = false
    overlay.querySelector(".event-window").focus()
}

/** Закрывает событие после выбора ответа; игровые эффекты в скетче не исполняются. @returns {void} */
function closeDemoEvent() {
    document.querySelector("#Event-Overlay").hidden = true
    document.querySelector("#Sketch-App").inert = false
    document.querySelector("#next-month-button").focus({ preventScroll: true })
    resetTooltips()
}

/** Удерживает клавиатурный фокус в событии и его вложенных подсказках. @param {KeyboardEvent} event Событие. @returns {void} */
function trapEventFocus(event) {
    if (event.key !== "Tab" || document.querySelector("#Event-Overlay").hidden) return
    const buttons = [...document.querySelectorAll("#Event-Overlay button, .game-tooltip.is-pinned button")]
    const index = buttons.indexOf(document.activeElement)
    if (index < 0 || (!event.shiftKey && index === buttons.length - 1) || (event.shiftKey && index === 0)) {
        event.preventDefault()
        buttons[event.shiftKey ? buttons.length - 1 : 0]?.focus()
    }
}

document.querySelector("#next-month-button").addEventListener("click", openDemoEvent)
document.addEventListener("keydown", trapEventFocus)
updateAssignments()
