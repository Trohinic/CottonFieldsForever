/** Точка запуска браузерной игры. Для отладки используйте ?debug=1. */
import { initializeGame, getSaveSlots, loadGame } from "./core/game.js"
import { createShell } from "./ui/shell.js"
import { bindActions, refreshGame } from "./ui/actions.js"
import { showError } from "./ui/diagnostics.js"
import { renderSaveSlots } from "./ui/render.js"
import { loadGameContent } from "./core/content_loader.js"

export function startApplication(root_element, seed = Date.now(), { debug = false } = {}) {
    createShell(root_element)
    const dispose = bindActions(root_element)
    let action = "getSaveSlots"
    let args = []
    try {
        const savedAt = slot => slot.saved_at ? Date.parse(slot.saved_at) : -Infinity
        const slots = getSaveSlots().sort((a, b) => savedAt(b) - savedAt(a))
        const latest = slots.find(slot => slot.is_valid) ?? slots[0]
        if (latest) {
            action = "loadGame"
            args = [latest.name, { debug }]
            loadGame(...args)
        } else {
            action = "initializeGame"
            args = [seed, { debug }]
            initializeGame(...args)
        }
        refreshGame(root_element)
    } catch (error) {
        showError(root_element, error, action, args, true)
        try { renderSaveSlots(root_element, "#Recovery-Slots", getSaveSlots()) }
        catch { /* Ошибка хранилища уже доступна в окне и логе. */ }
    }
    return dispose
}

const root = document.querySelector("#App")
if (root) {
    root.textContent = "Загрузка контента…"
    try {
        await loadGameContent()
        startApplication(root, Date.now(), { debug: new URLSearchParams(location.search).get("debug") === "1" })
    } catch (error) {
        const title = document.createElement('h1')
        title.textContent = 'Не удалось загрузить контент'
        const message = document.createElement('pre')
        message.style.whiteSpace = 'pre-wrap'
        message.textContent = error.message
        root.replaceChildren(title, message)
    }
}
