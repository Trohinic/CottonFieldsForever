/** Точка запуска браузерной игры. Для отладки используйте ?debug=1. */
import { initializeGame } from "./core/game.js"
import { createShell } from "./ui/shell.js"
import { bindActions, refreshGame } from "./ui/actions.js"
import { getUI } from "./ui/state.js"
import { renderError, syncWindows } from "./ui/render.js"

export function startApplication(root_element, seed = Date.now(), { debug = false } = {}) {
    createShell(root_element)
    const dispose = bindActions(root_element)
    try {
        initializeGame(seed, { debug })
        refreshGame(root_element)
    } catch (error) {
        getUI(root_element).recovery = { message: error.message }
        root_element.querySelector("#Recovery-Text").textContent = error.message
        renderError(root_element, error.message)
        syncWindows(root_element)
    }
    return dispose
}

const root = document.querySelector("#App")
if (root) startApplication(root, Date.now(), { debug: new URLSearchParams(location.search).get("debug") === "1" })
