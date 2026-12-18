// DOM-команды вызывают только публичный API. Окна и настройки не входят в GameState.
import * as Game from "../core/game.js"
import { getUiState, savePreferences } from "./state.js"
import {
	renderGame,
	renderMenu,
	renderError,
	renderSaveSlots,
	resetTooltips,
	syncWindows,
	clampEventPosition,
	createRichTextFragment,
} from "./render.js"
import { showError, downloadErrorLog, downloadJson } from "./diagnostics.js"
import * as Formatting from "../utils/formatting.js"

// Находит элемент по селектору внутри корня.
const query = (root, selector) => root.querySelector(selector)

// Обновляет список слотов в выбранной панели.
function showSlots(root, selector)
{
	try
	{
		renderSaveSlots(root, selector, Game.getSaveSlots())
	}
	catch (error)
	{
		query(root, selector).textContent = `Не удалось прочитать сохранения: ${error.message}`
		if (!Game.getGameError())
		{
			showError(root, error, "getSaveSlots")
		}
	}
}

// Получает текущую модель и обновляет экран.
export function refreshGame(root)
{
	const ui = getUiState(root)
	if (!Game.getGameError() && !(ui.recovery && !ui.view))
	{
		try
		{
			const view = Game.getGameView()
			renderGame(root, view)
			const notice = view.notice ? JSON.stringify(view.notice) : null
			if (notice && notice !== ui.last_notice && view.notice.code !== "CONTENT_CHANGED")
			{
				showError(
					root,
					new Error(view.notice.message),
					ui.last_command?.name ?? "getGameView",
					ui.last_command?.args ?? [],
				)
			}
			ui.last_notice = notice
		}
		catch (error)
		{
			showError(root, error, "getGameView", [], true)
		}
	}
	const error = Game.getGameError() ?? (ui.recovery?.ui_error ? ui.recovery : null)
	ui.recovery = error
	if (error)
	{
		if (ui.error_report?.error?.message !== error.message)
		{
			showError(root, error, error.action, [], true)
		}
		ui.menu = false
		ui.confirmation = null
		resetTooltips(root)
		query(root, "#Recovery-Text").textContent = `${error.message} (${error.action})`
		showSlots(root, "#Recovery-Slots")
		for (const button of root.querySelectorAll(".debug-resources button, #Execute-Effect"))
		{
			button.setAttribute("aria-disabled", "true")
		}
	}
	syncWindows(root)
	if (error && !ui.debug_menu)
	{
		focusDialog(root)
	}
}

// Переносит фокус в диалог.
function focusDialog(root)
{
	const id = getUiState(root).active_dialog
	if (id)
	{
		query(root, `#${id} [role$="dialog"]`).focus({ preventScroll: true })
	}
}

// Возвращает фокус после закрытия окна.
function restoreFocus(root)
{
	const ui = getUiState(root)
	syncWindows(root)
	if (ui.active_dialog)
	{
		focusDialog(root)
	}
	else if (ui.return_focus?.isConnected && !ui.return_focus.closest("[hidden]"))
	{
		ui.return_focus.focus({ preventScroll: true })
	}
	else
	{
		query(root, "#next-month-button").focus({ preventScroll: true })
	}
}

// Выполняет игровую команду, обновляет экран и обрабатывает ошибки.
export function handleGameAction(action, action_arguments, root)
{
	const ui = getUiState(root)
	renderError(root, "")
	let success = true
	ui.last_command = {
		name: action.name || "command",
		args: structuredClone(action_arguments),
	}
	try
	{
		action(...action_arguments)
	}
	catch (error)
	{
		success = false
		showError(root, error, action.name || "command", action_arguments)
		if (ui.debug_menu)
		{
			query(root, "#Debug-Message").textContent = error.message
		}
	}
	if (success && [Game.loadGame, Game.importSave, Game.initializeGame].includes(action))
	{
		ui.recovery = null
		ui.menu = false
	}
	refreshGame(root)
	return success
}

// Обрабатывает команду меню для слота.
export function handleMenuAction(action, slot_name, root)
{
	const ui = getUiState(root)
	if (action === "open")
	{
		if (!ui.view?.permissions.save.is_available || ui.recovery)
		{
			return
		}
		ui.return_focus = document.activeElement
		resetTooltips(root)
		showSlots(root, "#Save-Slots")
		renderMenu(root, true)
		focusDialog(root)
	}
	else if (action === "close")
	{
		renderMenu(root, false)
		resetTooltips(root)
		restoreFocus(root)
	}
	else if (action === "save")
	{
		if (handleGameAction(Game.saveGame, [slot_name || undefined], root))
		{
			showSlots(root, "#Save-Slots")
			renderError(root, "Игра сохранена.")
		}
	}
	else if (action === "load")
	{
		if (handleGameAction(Game.loadGame, [slot_name], root))
		{
			ui.menu = false
			ui.recovery = null
			restoreFocus(root)
			renderError(root, "Сохранение загружено.")
		}
	}
}

// Готовит диалог подтверждения команды.
function showConfirmation(root, title, text, action, args)
{
	const ui = getUiState(root)
	ui.return_focus = document.activeElement
	ui.confirmation = { action, args }
	query(root, "#Confirm-Title").textContent = title
	query(root, "#Confirm-Text").replaceChildren(createRichTextFragment(root, text))
	resetTooltips(root)
	syncWindows(root)
	focusDialog(root)
}

// Переключает отладочную панель.
function toggleDebug(root, force)
{
	const ui = getUiState(root)
	if (!ui.view?.debug)
	{
		return
	}
	const opening = force ?? !ui.debug_menu
	if (opening)
	{
		ui.return_focus = document.activeElement
	}
	ui.debug_menu = opening
	resetTooltips(root)
	syncWindows(root)
	if (opening)
	{
		focusDialog(root)
	}
	else
	{
		restoreFocus(root)
	}
}

// Запрашивает и скачивает сохранение.
function downloadSave(root)
{
	try
	{
		const save = Game.exportSave()
		downloadJson(save.content, save.filename, save.mime_type)
		renderError(root, "Файл сохранения экспортирован.")
	}
	catch (error)
	{
		showError(root, error, "exportSave")
		refreshGame(root)
	}
}

// Проверяет блокировку элемента активным окном.
function isInteractionBlocked(ui, target)
{
	if (!(target instanceof Element))
	{
		return false
	}
	if (target.id === "Import-File")
	{
		return false
	}
	const active = ui.active_dialog
	if (!active)
	{
		return false
	}
	if (target.closest(`#${active}`))
	{
		return false
	}
	if (active === "Event-Overlay" && target.closest(".concept-link"))
	{
		return false
	}
	return true
}

// Блокирует фон активного окна до выполнения обработчиков.
function bindDialogGuard(root, ui, listen)
{
	// Сохраняем hover событий, блокируя фактическое взаимодействие с фоном.
	for (const type of ["click", "pointerdown", "input", "change", "submit"])
	{
		listen(
			root,
			type,
			// Перехватывает взаимодействие с фоном модального окна.
			(event) =>
			{
				if (isInteractionBlocked(ui, event.target))
				{
					event.preventDefault()
					event.stopImmediatePropagation()
				}
			},
			{ capture: true },
		)
	}
}

// Запрашивает подтверждение стройки, сноса или отмены работы.
function confirmPropertyAction(root, view, action, id)
{
	if (action === "build")
	{
		const building = view.buildings.find(
			// Получает вариант для подтверждения стройки.
			(item) => item.id === id,
		)
		if (building?.is_available)
		{
			showConfirmation(
				root,
				`Построить: ${building.name}?`,
				`Цена: ${Formatting.formatMoney(building.cost_money)}. Постройка: ${Formatting.formatNumber(building.cost_production)} @cog.`,
				Game.startConstruction,
				[id],
			)
		}
	}
	else if (action === "demolish")
	{
		const building = view.buildings.find(
			// Получает данные для подтверждения сноса.
			(item) => item.id === id,
		)
		if (building?.demolition.is_available)
		{
			showConfirmation(
				root,
				`Снести: ${building.name}?`,
				`Возврат: ${Formatting.formatMoney(building.demolition_refund)}.`,
				Game.demolishBuilding,
				[building.runtime_id],
			)
		}
	}
	else if (action === "cancel-job")
	{
		const job = view.jobs.find(
			// Получает работу для подтверждения отмены.
			(item) => item.id === id,
		)
		if (job?.cancellation.is_available)
		{
			showConfirmation(
				root,
				`Отменить: ${job.name}?`,
				`Возврат: ${Formatting.formatMoney(job.cancel_refund)}.`,
				job.tags.includes("construction") ? Game.cancelConstruction : Game.cancelTemporaryJob,
				[id],
			)
		}
	}
}

// Выполняет подтверждённую команду и возвращает фокус.
function acceptConfirmation(root, ui)
{
	const confirmation = ui.confirmation
	ui.confirmation = null
	if (confirmation && handleGameAction(confirmation.action, confirmation.args, root) && ui.menu)
	{
		showSlots(root, "#Save-Slots")
	}
	restoreFocus(root)
}

// Выполняет эффекты из отладочной формы.
function runDebugEffects(root, input)
{
	if (handleGameAction(Game.executeDebugEffects, [input], root))
	{
		query(root, "#Debug-Message").textContent = "Эффекты исполнены."
	}
}

// Применяет выбранное изменение ресурсов отладочной панели.
function handleDebugButton(root, action)
{
	if (action === "debug-money" || action === "debug-money-down")
	{
		runDebugEffects(root, {
			type: "effct_changeMoney",
			mode: "add",
			amount: action === "debug-money" ? 100000 : -100000,
		})
	}
	else if (action === "debug-slaves" || action === "debug-slaves-down")
	{
		runDebugEffects(root, {
			type: "effct_changeSlaves",
			mode: "add",
			amount: action === "debug-slaves" ? 10 : -10,
		})
	}
	else if (action === "debug-stress-up" || action === "debug-stress-down")
	{
		if (handleGameAction(Game.changeDebugStress, [action === "debug-stress-up" ? 20 : -20], root))
		{
			query(root, "#Debug-Message").textContent = "Стресс изменён."
		}
	}
}

// Закрывает сообщение об ошибке.
function closeError(root, ui)
{
	ui.error_dialog = false
	syncWindows(root)
	const target = ui.error_return_focus
	if (target?.isConnected && !target.closest("[hidden], [inert]"))
	{
		target.focus({ preventScroll: true })
	}
	else
	{
		restoreFocus(root)
	}
}

// Обрабатывает меню, файлы сохранений и начало новой игры.
function handleSessionButton(root, view, button)
{
	const { action, id } = button.dataset
	if (action === "menu")
	{
		handleMenuAction("open", null, root)
	}
	else if (action === "close-menu")
	{
		handleMenuAction("close", null, root)
	}
	else if (action === "load")
	{
		handleMenuAction("load", id, root)
	}
	else if (action === "delete-save")
	{
		showConfirmation(
			root,
			"Удалить сохранение?",
			`Сохранение «${button.dataset.slotLabel}» будет удалено.`,
			Game.deleteSave,
			[id],
		)
	}
	else if (action === "export")
	{
		downloadSave(root)
	}
	else if (action === "import")
	{
		query(root, "#Import-File").click()
	}
	else if (action === "new-game")
	{
		showConfirmation(
			root,
			"Начать новую игру?",
			"Текущее прохождение будет заменено новой игрой.",
			Game.initializeGame,
			[Date.now(), { debug: view?.debug ?? false }],
		)
	}
}

// Направляет нажатие кнопки по data-action.
function handleButtonClick(root, ui, event)
{
	const button = event.target.closest("[data-action]")
	if (!button || button.getAttribute("aria-disabled") === "true")
	{
		return
	}
	const action = button.dataset.action
	const id = button.dataset.id
	const view = ui.view
	if (action === "next-month")
	{
		handleGameAction(Game.nextTurn, [], root)
	}
	else if (action === "decision")
	{
		handleGameAction(Game.takeDecision, [id], root)
	}
	else if (action === "event-option")
	{
		handleGameAction(Game.chooseEventOption, [button.dataset.event, id], root)
	}
	else if (["build", "demolish", "cancel-job"].includes(action))
	{
		confirmPropertyAction(root, view, action, id)
	}
	else if (action === "accept-confirm")
	{
		acceptConfirmation(root, ui)
	}
	else if (action === "cancel-confirm")
	{
		ui.confirmation = null
		restoreFocus(root)
	}
	else if (action === "download-log")
	{
		downloadErrorLog(root)
	}
	else if (action === "close-error")
	{
		closeError(root, ui)
	}
	else if (action === "close-debug")
	{
		toggleDebug(root, false)
	}
	else if (action?.startsWith("debug-"))
	{
		handleDebugButton(root, action)
	}
	else
	{
		handleSessionButton(root, view, button)
	}
}

// Обрабатывает отправку форм отладки и сохранения.
function handleFormSubmit(root, ui, event)
{
	event.preventDefault()
	if (event.target.id === "Debug-Form")
	{
		runDebugEffects(root, query(root, "#Debug-Effect").value)
	}
	else if (event.target.id === "Save-Form")
	{
		const name = query(root, "#Save-Name").value.trim()
		try
		{
			if (
				name &&
				Game.getSaveSlots().some(
					// Проверяет существование одноимённого слота.
					(slot) => slot.name === name,
				)
			)
			{
				showConfirmation(
					root,
					"Перезаписать сохранение?",
					`Слот «${name}» будет заменён.`,
					Game.saveGame,
					[name],
				)
			}
			else
			{
				handleMenuAction("save", name, root)
			}
		}
		catch (error)
		{
			showError(root, error, "saveGame")
		}
	}
}

// Ограничивает назначение доступной численностью и возвращает соответствующую работу.
function clampJobAssignment(ui, slider)
{
	const job = ui.view.jobs.find(
		// Находит работу по ползунку назначения.
		(item) => item.id === slider.dataset.job,
	)
	slider.value = String(Math.min(Number(slider.value), job.max_assignment))
	return job
}

// Читает файл сохранения и закрывает меню только после успешного импорта.
async function importSelectedSave(root, ui, target)
{
	const file = target.files[0]
	target.value = ""
	try
	{
		const content = await file.text()
		if (handleGameAction(Game.importSave, [content], root))
		{
			ui.menu = false
			restoreFocus(root)
			renderError(root, "Сохранение импортировано.")
		}
	}
	catch (error)
	{
		showError(root, error, "importSave", [{ filename: file.name }])
	}
}

// Подключает предпросмотр назначений, настройки и импорт сохранений.
function bindInputChanges(root, ui, listen)
{
	listen(
		root,
		"input",
		// Обновляет предварительное число назначений при движении ползунка.
		(event) =>
		{
			const slider = event.target.closest("input[data-job]")
			if (!slider || slider.getAttribute("aria-disabled") === "true")
			{
				return
			}
			const job = clampJobAssignment(ui, slider)
			slider.closest(".work-assigment").querySelector("output").textContent =
				`${slider.value}/${job.capacity === -1 ? "∞" : job.capacity}`
		},
	)
	listen(
		root,
		"change",
		// Обрабатывает изменения настроек, назначений и импорт файла.
		async (event) =>
		{
			const target = event.target
			if (target.matches("input[data-job]"))
			{
				if (target.getAttribute("aria-disabled") !== "true")
				{
					clampJobAssignment(ui, target)
					handleGameAction(Game.assignSlaves, [target.dataset.job, Number(target.value)], root)
				}
			}
			else if (target.matches("[data-preference]") && ui.view?.debug)
			{
				ui.preferences[target.dataset.preference] = target.checked
				try
				{
					savePreferences(root)
				}
				catch (error)
				{
					showError(root, error, "savePreferences")
				}
				refreshGame(root)
			}
			else if (target.id === "Import-File" && target.files[0])
			{
				await importSelectedSave(root, ui, target)
			}
		},
	)
}

// Замыкает переход по Tab на диалоге и закреплённых подсказках.
function keepDialogFocus(root, ui, event)
{
	const dialog = query(root, `#${ui.active_dialog}`)
	const focusable = [
		...dialog.querySelectorAll(
			'button:not(:disabled), input:not(:disabled), textarea, [tabindex="0"]',
		),
		...document.querySelectorAll(".game-tooltip.is-pinned button"),
	].filter(
		// Исключает скрытые и заблокированные элементы из обхода.
		(node) => !node.closest("[hidden], [inert]") && node.getAttribute("aria-disabled") !== "true",
	)
	const index = focusable.indexOf(document.activeElement)
	if (
		index < 0 ||
		(!event.shiftKey && index === focusable.length - 1) ||
		(event.shiftKey && index === 0)
	)
	{
		event.preventDefault()
		focusable[event.shiftKey ? focusable.length - 1 : 0]?.focus()
	}
}

// Обрабатывает клавиши отладки, меню и активного окна.
function handleShortcut(root, ui, event)
{
	if (event.code === "Backquote" && !event.repeat)
	{
		if (ui.view?.debug)
		{
			event.preventDefault()
			toggleDebug(root)
		}
		return
	}
	if (event.key === "Escape")
	{
		event.preventDefault()
		if (ui.error_dialog)
		{
			closeError(root, ui)
		}
		else if (ui.debug_menu)
		{
			toggleDebug(root, false)
		}
		else if (ui.confirmation)
		{
			ui.confirmation = null
			restoreFocus(root)
		}
		else if (ui.menu)
		{
			handleMenuAction("close", null, root)
		}
		else if (!ui.event_id && !ui.recovery)
		{
			handleMenuAction("open", null, root)
		}
		return
	}
	if (event.key === "Tab" && ui.active_dialog)
	{
		keepDialogFocus(root, ui, event)
	}
	else if (
		isInteractionBlocked(ui, event.target) &&
		[
			"Enter",
			" ",
			"ArrowLeft",
			"ArrowRight",
			"ArrowUp",
			"ArrowDown",
			"Home",
			"End",
			"PageUp",
			"PageDown",
		].includes(event.key)
	)
	{
		event.preventDefault()
	}
}

// Направляет ошибки окна и отклонённые промисы в диагностику.
function bindDiagnostics(root, listen)
{
	listen(
		window,
		"error",
		// Передаёт необработанную ошибку окна в диагностику.
		(event) => showError(root, event.error ?? new Error(event.message), "window.error", [], true),
	)
	listen(
		window,
		"unhandledrejection",
		// Показывает необработанный отказ промиса.
		(event) =>
		{
			event.preventDefault()
			showError(
				root,
				event.reason instanceof Error ? event.reason : new Error(String(event.reason)),
				"unhandledrejection",
				[],
				true,
			)
		},
	)
}

// Ведёт перетаскивание окна события до отпускания указателя или потери фокуса.
function bindEventDrag(root, ui, listen)
{
	let drag = null
	const title = query(root, "#Event-Title")
	listen(
		title,
		"pointerdown",
		// Начинает перетаскивание окна события.
		(event) =>
		{
			if (
				event.button !== 0 ||
				event.target.closest("button") ||
				ui.active_dialog !== "Event-Overlay"
			)
			{
				return
			}
			const box = query(root, ".event-window").getBoundingClientRect()
			drag = {
				id: event.pointerId,
				x: event.clientX - box.left,
				y: event.clientY - box.top,
			}
			title.setPointerCapture(event.pointerId)
			resetTooltips(root)
			event.preventDefault()
		},
	)
	listen(
		document,
		"pointermove",
		// Перемещает окно по координатам указателя.
		(event) =>
		{
			if (!drag || drag.id !== event.pointerId || ui.active_dialog !== "Event-Overlay")
			{
				return
			}
			ui.event_position = {
				x: event.clientX - drag.x,
				y: event.clientY - drag.y,
			}
			clampEventPosition(root)
		},
	)
	// Завершает перетаскивание.
	const finishEventDrag = () =>
	{
		drag = null
	}
	listen(document, "pointerup", finishEventDrag)
	listen(document, "pointercancel", finishEventDrag)
	listen(window, "blur", finishEventDrag)
	listen(
		window,
		"resize",
		// Возвращает окно в границы экрана при изменении размера.
		() => clampEventPosition(root),
	)
}

// Подключает делегирование один раз; возвращает освобождение обработчиков.
export function bindActions(root)
{
	const ui = getUiState(root)
	const controller = new AbortController()
	const options = { signal: controller.signal }
	// Подключает слушатель с общими настройками отмены.
	const listen = (target, type, listener, extra = {}) =>
		target.addEventListener(type, listener, { ...options, ...extra })

	bindDialogGuard(root, ui, listen)
	listen(
		root,
		"click",
		// Выполняет команду выбранной кнопки.
		(event) => handleButtonClick(root, ui, event),
	)
	listen(
		root,
		"submit",
		// Обрабатывает форму без перезагрузки страницы.
		(event) => handleFormSubmit(root, ui, event),
	)
	bindInputChanges(root, ui, listen)
	listen(
		document,
		"keydown",
		// Перехватывает клавишу до стандартного действия браузера.
		(event) => handleShortcut(root, ui, event),
		{ capture: true },
	)
	bindDiagnostics(root, listen)
	bindEventDrag(root, ui, listen)
	// Отключает слушатели и подсказки приложения.
	return () =>
	{
		controller.abort()
		ui.dispose_tooltips?.()
	}
}
