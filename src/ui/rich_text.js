/** Безопасное преобразование игрового текста в DOM: понятия и иконки, без исполнения HTML. */
import { Concepts } from "../content/concepts.js"
import { Icons } from "./icons.js"
import { validateIconList } from "../validation/icons.js"

/**
 * Создаёт фрагмент текста; неизвестные и некорректные вставки сохраняет буквально.
 * @param {string} text Исходная строка с <ключ;текст>, <ключ> и @иконка.
 * @returns {DocumentFragment} Текст, ссылки на понятия и изображения.
 */
export function createRichText(text) {
    const fragment = document.createDocumentFragment()
    const pattern = /<([^<>;\n]+)(?:;([^<>\n]*))?>|@([\p{L}\p{N}_]+)/gu
    let last_index = 0
    for (const match of String(text).matchAll(pattern)) {
        fragment.append(String(text).slice(last_index, match.index))
        const concept = Object.hasOwn(Concepts, match[1]) ? Concepts[match[1]] : null
        const icon = Object.hasOwn(Icons, match[3]) ? Icons[match[3]] : null
        if (concept) {
            const link = document.createElement("button")
            link.type = "button"
            link.className = "concept-link"
            link.dataset.tooltip = `concept:${match[1]}`
            link.textContent = match[2] === undefined ? concept.name : match[2]
            fragment.append(link)
        } else if (icon) {
            fragment.append(createIcon(match[3]))
        } else {
            fragment.append(match[0])
        }
        last_index = match.index + match[0].length
    }
    fragment.append(String(text).slice(last_index))
    return fragment
}

/**
 * Создаёт строчную иконку из словаря.
 * @param {string} name Имя иконки.
 * @returns {HTMLImageElement} Изображение с текстовой альтернативой.
 */
export function createIcon(name) {
    const image = document.createElement("img")
    image.className = "inline-icon"
    image.src = Icons[name]
    image.alt = `@${name}`
    image.draggable = false
    return image
}

/**
 * Объединяет несколько иконок в компактную группу, сохраняя порядок из данных.
 * @param {string[]} [names=[]] Упорядоченный массив имён из словаря.
 * @returns {HTMLSpanElement} Группа иконок.
 */
export function createIconGroup(names = []) {
    validateIconList(names)
    const group = document.createElement("span")
    group.className = "icon-group"
    for (const name of names) {
        group.append(createIcon(name))
    }
    return group
}
