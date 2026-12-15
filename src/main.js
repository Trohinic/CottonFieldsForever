/** Точка запуска браузерной игры. Для отладки используйте ?debug=1. */
import { initializeGame, getSaveSlots, loadGame } from "./core/game.js"
import { createShell } from "./ui/shell.js"
import { bindActions, refreshGame } from "./ui/actions.js"
import { showError } from "./ui/diagnostics.js"
import { renderSaveSlots } from "./ui/render.js"

export function startApplication(root_element, seed = Date.now(), { debug = false } = {}) {
    createShell(root_element)
    const dispose = bindActions(root_element)
    let action = "getSaveSlots"
    let args = []
    try {
        const autosave = getSaveSlots().find(slot => slot.is_autosave)
        if (autosave) {
            action = "loadGame"
            args = [autosave.name, { debug }]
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
if (root) startApplication(root, Date.now(), { debug: new URLSearchParams(location.search).get("debug") === "1" })
