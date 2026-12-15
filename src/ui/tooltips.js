/** Вложенные тултипы: закрепление через 1 секунду, закрытие через 500 мс после ухода. */
import { Concepts } from "../content/concepts.js"
import { InterfaceDescriptions } from "./interface_descriptions.js"
import { createRichText, createIconGroup } from "./rich_text.js"
import { appendTooltipDetails } from "./entity_descriptions.js"

const PIN_DELAY = 1000
const CLOSE_DELAY = 500
const VIEWPORT_MARGIN = 8
const TOOLTIP_GAP = 6

/**
 * Подключает делегированные события; родительские подсказки живут вместе с дочерними.
 * @param {HTMLElement} root Область интерфейса.
 * @param {Function} resolve_object Поиск объекта по ключу data-tooltip.
 * @returns {Function} Отключение событий, таймеров и подсказок.
 */
export function initializeTooltips(root, resolve_object = () => null, options = {}) {
    const records = []
    let next_id = 0

    /** Удаляет ветвь и очищает её таймеры. @param {number} depth Глубина. @returns {void} */
    function removeFrom(depth) {
        for (const record of records.splice(depth)) {
            clearTimeout(record.pin_timer)
            clearTimeout(record.close_timer)
            record.anchor.removeAttribute("aria-describedby")
            record.panel.remove()
        }
    }

    /** Открывает по диагонали вниз: справа от источника слева от центра и слева — справа от центра. */
    function positionPanel(record) {
        const anchor_box = record.anchor.getBoundingClientRect()
        record.panel.style.maxHeight = `${window.innerHeight - VIEWPORT_MARGIN * 2}px`
        const panel_box = record.panel.getBoundingClientRect()
        const is_left_half = anchor_box.left + anchor_box.width / 2 < window.innerWidth / 2
        const left = is_left_half
            ? anchor_box.right + TOOLTIP_GAP
            : anchor_box.left - panel_box.width - TOOLTIP_GAP
        const below = window.innerHeight - VIEWPORT_MARGIN - anchor_box.bottom - TOOLTIP_GAP
        const above = anchor_box.top - TOOLTIP_GAP - VIEWPORT_MARGIN
        const open_below = below >= Math.min(panel_box.height, 120) || below >= above
        const height = Math.min(panel_box.height, Math.max(0, open_below ? below : above))
        const top = open_below ? anchor_box.bottom + TOOLTIP_GAP : anchor_box.top - TOOLTIP_GAP - height
        record.panel.style.maxHeight = `${height}px`
        record.panel.style.left = `${Math.max(VIEWPORT_MARGIN, Math.min(left, window.innerWidth - panel_box.width - VIEWPORT_MARGIN))}px`
        record.panel.style.top = `${Math.max(VIEWPORT_MARGIN, top)}px`
    }

    /** Закрепляет окно для выделения и перехода к понятиям. @param {Object} record Запись. @returns {void} */
    function pinPanel(record) {
        record.pinned = true
        record.panel.classList.add("is-pinned")
        positionPanel(record)
    }

    /** Создаёт подсказку из name и description. @param {HTMLElement} anchor Источник. @param {number} depth Глубина. @param {boolean} keyboard Клавиатурный фокус. @returns {void} */
    function openPanel(anchor, depth, keyboard) {
        if (records[depth]?.anchor === anchor) return
        removeFrom(depth)
        const key = anchor.dataset.tooltip
        let definition = resolve_object(key)
        if (key.startsWith("concept:")) definition = Concepts[key.slice(8)]
        if (key.startsWith("ui:")) definition = InterfaceDescriptions[key.slice(3)]
        if (!definition) return
        const panel = document.createElement("aside")
        panel.className = "game-tooltip"
        panel.id = `Game-Tooltip-${++next_id}`
        panel.setAttribute("role", "tooltip")
        const layer = anchor.closest("[data-tooltip-layer]")?.dataset.tooltipLayer
            ?? anchor.closest(".game-tooltip")?.dataset.tooltipLayer ?? "1000"
        panel.dataset.tooltipLayer = layer
        panel.style.zIndex = String(Number(layer) + depth)
        panel.style.setProperty("--tooltip-pin-delay", `${PIN_DELAY}ms`)
        const heading = document.createElement("strong")
        heading.className = "tooltip-heading"
        if (definition.icon?.length) heading.append(createIconGroup(definition.icon), " ")
        const resolve_entity = options.resolve_entity ?? (() => null)
        heading.append(createRichText(definition.name ?? "", resolve_entity))
        const body = document.createElement("div")
        body.className = "tooltip-description"
        body.append(createRichText(definition.description ?? "", resolve_entity))
        const progress = document.createElement("div")
        progress.className = "tooltip-pin-progress"
        progress.setAttribute("aria-hidden", "true")
        progress.append(document.createElement("span"))
        panel.append(heading, body, progress)
        appendTooltipDetails(panel, definition, resolve_entity, options.show_metadata?.() ?? false)
        document.body.append(panel)
        anchor.setAttribute("aria-describedby", panel.id)
        const record = { anchor, panel, depth, pinned: false, pin_timer: null, close_timer: null }
        records.push(record)
        positionPanel(record)
        record.pin_timer = setTimeout(() => pinPanel(record), PIN_DELAY)
        if (keyboard) pinPanel(record)
    }

    /** Определяет глубину окна или источника под курсором. @param {Element|null} target Элемент. @returns {number} Глубина или -1. */
    function findDepth(target) {
        if (!(target instanceof Element)) return -1
        for (let index = records.length - 1; index >= 0; index--) {
            if (records[index].panel.contains(target) || records[index].anchor.contains(target)) return index
        }
        return -1
    }

    /** Сохраняет наведённую ветвь и планирует закрытие остальных. @param {Element|null} target Элемент. @returns {void} */
    function updateBranch(target) {
        const depth = findDepth(target)
        for (let index = 0; index < records.length; index++) {
            const record = records[index]
            if (index <= depth) {
                clearTimeout(record.close_timer)
                record.close_timer = null
            } else if (!record.pinned) {
                removeFrom(index)
                break
            } else if (!record.close_timer) {
                record.close_timer = setTimeout(() => removeFrom(index), CLOSE_DELAY)
            }
        }
    }

    /** Обрабатывает наведение или фокус на источнике и вложенном понятии. @param {Event} event Событие. @returns {void} */
    function enterTarget(event) {
        const target = event.target
        updateBranch(target)
        if (!(target instanceof Element)) return
        const anchor = target.closest("[data-tooltip]")
        if (!anchor) return
        const parent_panel = anchor.closest(".game-tooltip")
        const parent_depth = records.findIndex(record => record.panel === parent_panel)
        if (!root.contains(anchor) && parent_depth < 0) return
        openPanel(anchor, parent_depth + 1, event.type === "focusin")
    }

    /** Обрабатывает уход из источника или окна. @param {Event} event Событие. @returns {void} */
    function leaveTarget(event) {
        updateBranch(event.relatedTarget)
    }

    /** Закрывает цепочку клавишей Escape. @param {KeyboardEvent} event Событие. @returns {void} */
    function handleKey(event) {
        if (event.key === "Escape") removeFrom(0)
    }

    /** Переставляет открытые окна после изменения размеров. @returns {void} */
    function reposition() {
        records.forEach(positionPanel)
    }

    document.addEventListener("pointerover", enterTarget)
    document.addEventListener("pointerout", leaveTarget)
    document.addEventListener("focusin", enterTarget)
    document.addEventListener("focusout", leaveTarget)
    document.addEventListener("keydown", handleKey)
    window.addEventListener("resize", reposition)
    window.addEventListener("scroll", reposition, true)
    return () => {
        removeFrom(0)
        document.removeEventListener("pointerover", enterTarget)
        document.removeEventListener("pointerout", leaveTarget)
        document.removeEventListener("focusin", enterTarget)
        document.removeEventListener("focusout", leaveTarget)
        document.removeEventListener("keydown", handleKey)
        window.removeEventListener("resize", reposition)
        window.removeEventListener("scroll", reposition, true)
    }
}
