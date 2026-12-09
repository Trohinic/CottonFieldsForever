/** Вложенные тултипы: закрепление через 1 секунду, закрытие через 500 мс после ухода. */
import { Concepts } from "./concepts.js"
import { InterfaceDescriptions } from "./interface_descriptions.js"
import { createRichText, createIconGroup } from "./rich_text.js"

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
export function initializeTooltips(root, resolve_object = () => null) {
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

    /** Размещает окно возле источника в пределах экрана. @param {Object} record Запись. @returns {void} */
    function positionPanel(record) {
        const anchor_box = record.anchor.getBoundingClientRect()
        const panel_box = record.panel.getBoundingClientRect()
        let left = anchor_box.left
        let top = anchor_box.bottom + TOOLTIP_GAP
        if (record.depth > 0) {
            left = anchor_box.right + TOOLTIP_GAP
            top = anchor_box.top
            if (left + panel_box.width > window.innerWidth - VIEWPORT_MARGIN) {
                left = anchor_box.left - panel_box.width - TOOLTIP_GAP
            }
        } else if (top + panel_box.height > window.innerHeight - VIEWPORT_MARGIN) {
            top = anchor_box.top - panel_box.height - TOOLTIP_GAP
        }
        record.panel.style.left = `${Math.max(VIEWPORT_MARGIN, Math.min(left, window.innerWidth - panel_box.width - VIEWPORT_MARGIN))}px`
        record.panel.style.top = `${Math.max(VIEWPORT_MARGIN, Math.min(top, window.innerHeight - panel_box.height - VIEWPORT_MARGIN))}px`
    }

    /** Закрепляет окно для выделения и перехода к понятиям. @param {Object} record Запись. @returns {void} */
    function pinPanel(record) {
        record.pinned = true
        record.panel.classList.add("is-pinned")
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
        panel.style.zIndex = String(1000 + depth)
        panel.style.setProperty("--tooltip-pin-delay", `${PIN_DELAY}ms`)
        const heading = document.createElement("strong")
        heading.className = "tooltip-heading"
        if (definition.icons || definition.icon) heading.append(createIconGroup(definition.icons ?? definition.icon), " ")
        heading.append(createRichText(definition.name))
        const body = document.createElement("div")
        body.className = "tooltip-description"
        body.append(createRichText(definition.description))
        const progress = document.createElement("div")
        progress.className = "tooltip-pin-progress"
        progress.setAttribute("aria-hidden", "true")
        progress.append(document.createElement("span"))
        panel.append(heading, body, progress)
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
