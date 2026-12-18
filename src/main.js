// Точка запуска браузерной игры. Для отладки используйте ?debug=1.
import * as Game from "./core/game.js"
import { createShell } from "./ui/shell.js"
import { bindActions, refreshGame } from "./ui/actions.js"
import { showError } from "./ui/diagnostics.js"
import { renderSaveSlots } from "./ui/render.js"
import * as ContentLoader from "./core/content/loader.js"

// Запускает интерфейс и открывает последний слот или новую игру.
export function startApplication(root_element, seed = Date.now(), { debug = false } = {})
{
	createShell(root_element)
	const dispose = bindActions(root_element)
	let action = "getSaveSlots"
	let args = []
	try
	{
		// Получает метку времени слота для сортировки.
		const getSaveTimestamp = (slot) => (slot.saved_at ? Date.parse(slot.saved_at) : -Infinity)
		const slots = Game.getSaveSlots().sort(
			// Сортирует слоты от новых к старым.
			(a, b) => getSaveTimestamp(b) - getSaveTimestamp(a),
		)
		const latest =
			slots.find(
				// Выбирает первый корректный слот.
				(slot) => slot.is_valid,
			) ?? slots[0]
		if (latest)
		{
			action = "loadGame"
			args = [latest.name, { debug }]
			Game.loadGame(...args)
		}
		else
		{
			action = "initializeGame"
			args = [seed, { debug }]
			Game.initializeGame(...args)
		}
		refreshGame(root_element)
	}
	catch (error)
	{
		showError(root_element, error, action, args, true)
		try
		{
			renderSaveSlots(root_element, "#Recovery-Slots", Game.getSaveSlots())
		}
		catch
		{
			/* Ошибка хранилища уже доступна в окне и логе. */
		}
	}
	return dispose
}

const root = document.querySelector("#App")
if (root)
{
	root.textContent = "Загрузка контента…"
	try
	{
		await ContentLoader.loadGameContent()
		startApplication(root, Date.now(), {
			debug: new URLSearchParams(location.search).get("debug") === "1",
		})
	}
	catch (error)
	{
		const title = document.createElement("h1")
		title.textContent = "Не удалось загрузить контент"
		const message = document.createElement("pre")
		message.style.whiteSpace = "pre-wrap"
		message.textContent = error.message
		root.replaceChildren(title, message)
	}
}
