// Отчёт фиксируется при ошибке, до загрузки/новой игры, отдельно от игровых сохранений.
import * as Game from "../core/game.js"
import { getUiState } from "./state.js"
import { resetTooltips, syncWindows } from "./render.js"

// Скачивает данные JSON через временный URL.
export function downloadJson(content, filename, mime_type = "application/json")
{
	const url = URL.createObjectURL(new Blob([content], { type: mime_type }))
	const anchor = document.createElement("a")
	anchor.href = url
	anchor.download = filename
	document.body.append(anchor)
	anchor.click()
	anchor.remove()
	setTimeout(
		// Освобождает URL после скачивания.
		() => URL.revokeObjectURL(url),
		1000,
	)
}

// Подготавливает сведения о сбое и показывает ошибку.
export function showError(root, error, action = "interface", args = [], fatal = false)
{
	const ui = getUiState(root)
	let diagnostic
	try
	{
		diagnostic = Game.getDiagnosticReport()
	}
	catch (snapshot_error)
	{
		diagnostic = { snapshot_error: snapshot_error.message }
	}
	const failure = Game.getGameError()
	ui.last_notice = diagnostic.session?.notice ? JSON.stringify(diagnostic.session.notice) : null
	ui.error_report = {
		version: 1,
		captured_at: new Date().toISOString(),
		error: {
			name: error.name ?? "Error",
			message: error.message ?? String(error),
			code: error.code ?? failure?.code ?? null,
			stack: error.stack ?? failure?.stack ?? null,
			reasons: error.reasons ?? [],
			cause: error.cause?.stack ?? null,
		},
		command: { name: action, arguments: structuredClone(args) },
		...diagnostic,
		browser: {
			url: location.href,
			user_agent: navigator.userAgent,
			language: navigator.language,
			viewport: { width: innerWidth, height: innerHeight },
		},
	}
	resetTooltips(root)
	ui.error_return_focus = document.activeElement
	if (failure || fatal)
	{
		ui.debug_menu = false
		ui.error_dialog = false
		ui.recovery = failure ?? {
			message: error.message,
			action,
			ui_error: true,
		}
		ui.menu = false
		ui.confirmation = null
		root.querySelector("#Recovery-Text").textContent = error.message
	}
	else
	{
		ui.error_dialog = true
		root.querySelector("#Error-Text").textContent = error.message ?? String(error)
	}
	syncWindows(root)
	root.querySelector(`#${ui.active_dialog} [role$="dialog"]`).focus({
		preventScroll: true,
	})
}

// Скачивает диагностический отчёт.
export function downloadErrorLog(root)
{
	const report = getUiState(root).error_report
	if (!report)
	{
		return
	}
	const content = JSON.stringify(
		report,
		// Преобразует неконечные числа при сериализации отчёта.
		(_key, value) =>
			typeof value === "number" && !Number.isFinite(value)
				? { non_finite_number: String(value) }
				: value,
		2,
	)
	downloadJson(content, `cotton-fields-error-${report.captured_at.replace(/[:.]/g, "-")}.json`)
}
