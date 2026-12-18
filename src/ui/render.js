// Рендер модели API; UI не меняет игровые факты и не рассчитывает ход.
import { getUiState, createElement } from "./state.js"
import { MONTHS, RESOURCE_NAMES } from "./labels.js"
import { createIcon, createIconGroup, createRichText } from "./tooltips/rich_text.js"
import { initializeTooltips } from "./tooltips/tooltips.js"
import { InterfaceDescriptions } from "./tooltips/interface_descriptions.js"
import * as Formatting from "../utils/formatting.js"

// Ищет элемент по селектору от корня.
const query = (root, selector) => root.querySelector(selector)
// Форматирует предел с символом бесконечности для −1.
const formatLimit = (value) => (value === -1 ? "∞" : Formatting.formatNumber(value))
// Создаёт размеченный текст с доступом к модели.
export const createRichTextFragment = (root, text) =>
	createRichText(
		text,
		// Разрешает ссылку на сущность в тексте.
		(id) => getUiState(root).view?.entities[id],
	)

// Обновляет атрибут aria-disabled по разрешению.
function setAriaDisabled(node, permission)
{
	node.setAttribute("aria-disabled", String(!permission.is_available))
}

// Создаёт кнопку с действием, ID и доступностью.
function createActionButton(text, action, id, permission)
{
	const node = createElement("button", "", text)
	node.type = "button"
	node.dataset.action = action
	if (id)
	{
		node.dataset.id = id
	}
	if (permission)
	{
		setAriaDisabled(node, permission)
	}
	return node
}

// Связывает элемент с содержимым подсказки.
function attachEntityTooltip(root, node, item)
{
	const ui = getUiState(root)
	const id = item.definition_id ?? item.id
	const definition = ui.view.entities[id]
	if (!definition)
	{
		return
	}
	const sections = [...definition.sections]
	if (item.turns_left !== undefined)
	{
		sections.push({
			title: "Длительность",
			items: [
				{ text: `Осталось ходов: ${item.turns_left === -1 ? "бессрочно" : item.turns_left}` },
			],
		})
	}
	if (item.reasons?.length)
	{
		sections.push({
			title: "Недоступно",
			items: item.reasons.map(
				// Готовит строки причин отказа.
				(reason) => ({ text: reason.message }),
			),
		})
	}
	const key = `view:${item.id}`
	ui.tips.set(key, { ...definition, sections })
	node.dataset.tooltip = key
	if (node.tagName !== "BUTTON")
	{
		node.tabIndex = 0
	}
}

// Группирует доходы и расходы в подсказке денежного прогноза.
function buildMoneyTooltip(forecast)
{
	const money_tip = { ...InterfaceDescriptions.money, sections: [] }
	if (forecast)
	{
		const sources = forecast.money_sources ?? []
		// Форматирует денежное изменение со знаком.
		const formatSignedMoney = (value) =>
			Formatting.formatSignedValue(
				value,
				// Отключает повторный значок у суммы.
				(amount) => Formatting.formatMoney(amount, { icon: false }),
			)
		// Формирует подпись источника изменения денег.
		const formatSourceLabel = (source) =>
		{
			if (source.kind === "slaves")
			{
				return "Содержание рабов"
			}
			const label =
				source.stage === "upkeep"
					? "Содержание"
					: source.stage === "completion"
						? "Завершение работы"
						: source.stage === "expiry"
							? "Окончание статуса"
							: {
									job: "Работа",
									building: "Здание",
									active_status: "Статус",
								}[source.kind]
			return `${label} [${source.definition_id}]`
		}
		for (const [title, sign] of [
			["Доходы", 1],
			["Расходы", -1],
		])
		{
			const items = sources
				.filter(
					// Разделяет источники по знаку суммы.
					(source) => Math.sign(source.money) === sign,
				)
				.map(
					// Готовит строку разбивки по источнику.
					(source) => ({
						text: `${formatSourceLabel(source)}: ${formatSignedMoney(source.money)}`,
					}),
				)
			money_tip.sections.push({
				title,
				items: items.length ? items : [{ text: "Нет" }],
			})
		}
		money_tip.sections.push({
			title: "Итого за месяц",
			items: [{ text: formatSignedMoney(forecast.money) }],
		})
	}
	return money_tip
}

// Обновляет сезон, месяц и год на панели.
function renderDate(root, date_info)
{
	const date = query(root, "#current-date")
	const season = createIcon(date_info.season.toLowerCase())
	const date_text = createElement("div")
	date_text.append(
		createElement("small", "", MONTHS[date_info.month - 1]),
		createElement("p", "value", date_info.year),
	)
	date.replaceChildren(season, date_text)
}

// Отрисовывает один показатель шапки.
function renderStat(
	root,
	selector,
	icon,
	label,
	value,
	{ note = "", maximum = "", warning = "", warning_tip = "" } = {},
)
{
	const text = createElement("div", "stat-text")
	const line = createElement("p", "value stat-value")
	line.append(createElement("span", `stat-number${warning ? ` is-${warning}` : ""}`, value))
	if (maximum)
	{
		line.append(createElement("span", "stat-maximum", `/${maximum}`))
	}
	text.append(line)
	if (note)
	{
		const sub = createElement("p", "sub-value")
		sub.append(createRichTextFragment(root, note))
		text.append(sub)
	}
	const node = query(root, selector)
	node.setAttribute("aria-label", label)
	const alert = createIcon("exclamation_mark")
	alert.classList.add("stat-warning")
	alert.classList.toggle("is-inactive", !warning)
	alert.alt = warning ? (warning === "low" ? "Недостаточно" : "Предупреждение") : ""
	alert.setAttribute("aria-hidden", String(!warning))
	if (warning)
	{
		alert.dataset.tooltip = `ui:${warning_tip}`
		alert.tabIndex = 0
	}
	node.replaceChildren(createIcon(icon), text, alert)
}

// Показывает дополнительные показатели при включённой отладке.
function renderDebugStats(root, view)
{
	const debug_stats = query(root, "#debug-stats")
	debug_stats.hidden = !(view.debug && getUiState(root).preferences.extra_stats)
	debug_stats.replaceChildren()
	if (!debug_stats.hidden)
	{
		for (const [label, value] of [
			[RESOURCE_NAMES.grace, Formatting.formatNumber(view.debug_summary.grace)],
			["Сложность", Formatting.formatPercent(view.debug_summary.difficulty * 100)],
		])
		{
			const stat = createElement("div")
			stat.append(createElement("small", "", label), createElement("p", "value", value))
			debug_stats.append(stat)
		}
	}
}

// Отрисовывает ресурсы, прогнозы и календарь.
function renderHeader(root, view)
{
	const s = view.summary
	getUiState(root).tips.set("ui:money", buildMoneyTooltip(s.forecast))
	renderDate(root, s.date)
	renderStat(
		root,
		"#money-stat",
		"money",
		"Деньги и доход",
		Formatting.formatMoney(s.money, { icon: false }),
		{
			note: s.forecast
				? Formatting.formatSignedValue(
						s.forecast.money,
						// Форматирует доход без значка валюты.
						(value) => Formatting.formatMoney(value, { income: true, icon: false }),
					)
				: "",
			warning: s.money < 0 ? "high" : "",
			warning_tip: "warning_money",
		},
	)
	renderStat(root, "#slaves-stat", "slave", "Рабы / жильё", Formatting.formatNumber(s.slaves), {
		maximum: Formatting.formatNumber(s.max_slaves),
		warning: s.slaves > s.max_slaves ? "high" : "",
		warning_tip: "warning_slaves",
	})
	renderStat(
		root,
		"#slave-power",
		"power",
		"Сила рабов",
		s.power !== 1
			? Formatting.formatSignedValue(Math.round((s.power - 1) * 100), Formatting.formatPercent)
			: "+0%",
		{
			warning: Math.round((s.power - 1) * 100) < 0 ? "high" : "",
			warning_tip: "warning_power",
		},
	)
	renderStat(root, "#slave-stress", "stress", "Стресс", String(s.stress), {
		maximum: "100",
		note: s.forecast ? Formatting.formatSignedValue(s.forecast.stress) : "",
		warning: s.stress < 30 ? "low" : s.stress > 70 ? "high" : "",
		warning_tip: s.stress < 30 ? "warning_stress_low" : "warning_stress_high",
	})
	renderDebugStats(root, view)
}

// Настраивает предел ползунка и его доступность. При −1 шкала охватывает всех работников.
function createAssignmentSlider(job, total_slaves)
{
	const slider = createElement("input")
	slider.type = "range"
	slider.min = "0"
	slider.max = String(job.capacity === -1 ? total_slaves : job.capacity)
	slider.dataset.assignmentLimit = String(job.max_assignment)
	slider.step = "1"
	slider.value = String(job.assigned_slaves)
	slider.dataset.job = job.id
	slider.dataset.focusKey = `job:${job.id}`
	slider.setAttribute("aria-label", `Назначения: ${job.name}`)
	setAriaDisabled(slider, job.assignment)
	slider.disabled = !job.assignment.is_available

	return slider
}

// Собирает строку работы с названием, ползунком и текущим назначением.
function createJobAssignment(root, job, total_slaves)
{
	const row = createElement("div", "work-assigment")
	const name = createElement("span", "name")
	name.append(createIconGroup(job.icon), createRichTextFragment(root, job.name))
	attachEntityTooltip(root, name, job)
	const slider = createAssignmentSlider(job, total_slaves)
	const amount = createElement(
		"output",
		"amount",
		`${Formatting.formatNumber(job.assigned_slaves)}/${formatLimit(job.capacity)}`,
	)
	const label = createElement("div", "job-name")
	if (job.mode === "temporary")
	{
		const cancel = createActionButton("×", "cancel-job", job.id, job.cancellation)
		cancel.className = "remove-button cancel-job"
		cancel.setAttribute("aria-label", `Отменить: ${job.name}`)
		label.append(cancel)
	}
	label.append(name)
	row.append(label, slider, amount)
	return row
}

// Показывает прогресс временной работы и оценку срока при текущем назначении.
function createJobProgress(job)
{
	const line = createElement("div", "job-progress")
	const progress = createElement("progress")
	progress.max = job.production_required
	progress.value = job.production_gained
	progress.setAttribute("aria-label", `Прогресс: ${job.name}`)
	line.append(
		progress,
		createElement(
			"span",
			"",
			`${Formatting.formatNumber(job.production_gained)}/${Formatting.formatNumber(job.production_required)}`,
		),
	)
	const duration =
		job.assigned_slaves === 0 || job.months_remaining === null
			? "—"
			: `${Formatting.formatNumber(job.months_remaining)} мес.`
	line.append(createElement("span", "job-duration", duration))
	return line
}

// Отрисовывает постоянные и временные работы.
function renderJobs(root, view)
{
	const permanent = query(root, "#Permanent-Work")
	const temporary = query(root, "#Temporary-Work")
	permanent.replaceChildren()
	temporary.replaceChildren()
	for (const job of view.jobs)
	{
		const block = createElement("div", "job-block")
		block.append(createJobAssignment(root, job, view.summary.slaves))
		if (job.mode === "temporary" && job.production_required !== null)
		{
			block.append(createJobProgress(job))
		}
		const container = job.mode === "permanent" ? permanent : temporary
		container.append(block)
	}
	if (!permanent.children.length)
	{
		permanent.append(createElement("p", "panel-note", "Нет постоянных работ."))
	}
	if (!temporary.children.length)
	{
		temporary.append(createElement("p", "panel-note", "Нет временных работ."))
	}
	query(root, "#Free-Slaves").textContent =
		`Свободно: ${Formatting.formatNumber(view.summary.free_slaves)} / ${Formatting.formatNumber(view.summary.slaves)}`
}

// Собирает видимые и разрешённые для отладки элементы.
function getDisplayItems(root, view, kind)
{
	return [
		...view[kind],
		...(view.debug && getUiState(root).preferences.hidden_content
			? (view[`hidden_${kind}`] ?? [])
			: []),
	]
}

// Отрисовывает варианты строительства и сноса.
function renderBuildings(root, view)
{
	const fields = query(root, "#farm-buildings")
	const other = query(root, "#other-buildings")
	fields.replaceChildren()
	other.replaceChildren()
	for (const building of getDisplayItems(root, view, "buildings").sort(
		// Сравнивает здания по стоимости.
		(a, b) => a.cost_money - b.cost_money,
	))
	{
		const item = createElement("div", "building-item")
		const button = createActionButton("", "build", building.id, building)
		button.className = `building-project${building.is_dimmed ? " is-unavailable" : ""}${building.amount ? " is-built" : ""}${building.construction_amount ? " is-building" : ""}`
		button.setAttribute("aria-label", building.name)
		button.dataset.focusKey = `build:${building.id}`
		attachEntityTooltip(root, button, building)
		button.append(
			createIconGroup(building.icon),
			createElement(
				"span",
				"building-count",
				`${building.amount}${building.construction_amount ? ` + ${building.construction_amount}` : ""}`,
			),
		)
		if (building.construction_amount)
		{
			const badge = createIcon("construction")
			badge.classList.add("construction-badge")
			button.append(badge)
		}
		item.append(button)
		if (building.amount)
		{
			const demolish = createActionButton("×", "demolish", building.id, building.demolition)
			demolish.className = "remove-button demolish-building"
			demolish.setAttribute("aria-label", `Снести: ${building.name}`)
			item.append(demolish)
		}
		;(building.tags.includes("field") ? fields : other).append(item)
	}
	const s = view.summary
	query(root, "#Farm-Limit").textContent =
		`Лимит: ${s.farm_size_used} / ${formatLimit(s.farm_size)}`
	query(root, "#Construction-Slots").textContent =
		`Строительных ячеек: ${s.construction_slots_used} / ${formatLimit(s.construction_slots)}`
}

// Отрисовывает список решений и доступность.
function renderDecisions(root, view)
{
	const list = query(root, "#Decisions")
	list.replaceChildren()
	const decisions = getDisplayItems(root, view, "decisions")
	query(root, "#Decision-Count").textContent = String(decisions.length)
	for (const decision of decisions)
	{
		const item = createElement("div", "decision")
		const button = createActionButton("", "decision", decision.id, decision)
		const name = createElement("span", "decision-name")
		name.append(createIconGroup(decision.icon), createRichTextFragment(root, decision.name))
		button.append(name)
		if (decision.cooldown > 0)
		{
			const cooldown = createElement("span", "decision-cooldown", "")
			cooldown.append(createIcon("hourglass"), document.createTextNode(`${decision.cooldown} мес.`))
			cooldown.setAttribute("aria-label", `Откат: ${decision.cooldown} мес.`)
			name.append(cooldown)
		}
		attachEntityTooltip(root, button, decision)
		item.append(button)
		list.append(item)
	}
	if (!decisions.length)
	{
		list.append(createElement("p", "panel-note", "Пока нет доступных решений."))
	}
}

// Отрисовывает статусы и их сроки.
function renderStatuses(root, view)
{
	const list = query(root, "#Statuses")
	list.replaceChildren()
	const statuses = getDisplayItems(root, view, "statuses")
	for (const status of statuses)
	{
		const node = createElement("span", `status${!status.is_visible ? " is-hidden-status" : ""}`)
		node.append(
			createIconGroup(status.icon),
			createElement("span", "", status.turns_left === -1 ? "∞" : `${status.turns_left} мес.`),
		)
		if (!status.icon.length)
		{
			node.prepend(document.createTextNode(`${status.name} `))
		}
		node.setAttribute(
			"aria-label",
			`${status.name}, ${status.turns_left === -1 ? "бессрочно" : `${status.turns_left} мес.`}${!status.is_visible ? ", скрытый" : ""}`,
		)
		attachEntityTooltip(root, node, status)
		list.append(node)
	}
	if (!statuses.length)
	{
		list.append(createElement("span", "panel-note", "Нет активных статусов"))
	}
}

// Переустанавливает подсказки для текущей модели.
export function resetTooltips(root)
{
	const ui = getUiState(root)
	ui.dispose_tooltips?.()
	ui.dispose_tooltips = initializeTooltips(
		root,
		// Разрешает ключ подсказки или определение сущности.
		(key) => (key.startsWith("entity:") ? ui.view?.entities[key.slice(7)] : ui.tips.get(key)),
		{
			// Находит сущность в модели интерфейса по ID.
			resolve_entity: (id) => ui.view?.entities[id],
			// Возвращает настройку показа скрытых данных.
			show_hidden: () => Boolean(ui.view?.debug && ui.preferences.hidden_content),
			// Возвращает настройку показа метаданных.
			show_metadata: () => Boolean(ui.view?.debug && ui.preferences.entity_metadata),
		},
	)
}

// Обновляет игровые панели по модели и восстанавливает фокус.
export function renderGame(root, view)
{
	const ui = getUiState(root)
	const focus_key = document.activeElement?.dataset.focusKey
	ui.view = view
	if (view.phase !== "player" || view.error)
	{
		ui.menu = false
		ui.confirmation = null
	}
	ui.tips.clear()
	resetTooltips(root)
	renderHeader(root, view)
	renderJobs(root, view)
	renderBuildings(root, view)
	renderDecisions(root, view)
	renderStatuses(root, view)
	setAriaDisabled(query(root, "#next-month-button"), view.permissions.next_month)
	setAriaDisabled(query(root, '[data-action="menu"]'), view.permissions.save)
	query(root, "#Game-Note").hidden = !view.is_finished
	query(root, "#Content-Notice").hidden = view.notice?.code !== "CONTENT_CHANGED"
	query(root, "#Content-Notice").textContent =
		view.notice?.code === "CONTENT_CHANGED" ? view.notice.message : ""
	query(root, "#Game-Note").textContent = view.is_finished
		? "Игра завершена. Вы можете осмотреть владения и сохранить прохождение."
		: ""
	for (const node of root.querySelectorAll("[data-rich-text]"))
	{
		node.replaceChildren(createRichTextFragment(root, node.dataset.richText))
	}
	query(root, "#Keyboard-Hint").textContent = view.debug
		? "Esc · меню   Ё / ~ · отладка"
		: "Esc · меню"
	for (const input of root.querySelectorAll("[data-preference]"))
	{
		input.checked = ui.preferences[input.dataset.preference]
	}
	for (const button of root.querySelectorAll(".debug-resources button, #Execute-Effect"))
	{
		setAriaDisabled(button, view.permissions.debug_effects)
	}
	renderEvent(root, view.current_event)
	if (view.notice && view.notice.code !== "CONTENT_CHANGED")
	{
		renderError(root, view.notice.message)
	}
	if (focus_key && !ui.event_id && !ui.menu && !ui.debug_menu && !ui.recovery)
	{
		;[...root.querySelectorAll("[data-focus-key]")]
			.find(
				// Ищет ранее выбранный элемент по ключу фокуса.
				(node) => node.dataset.focusKey === focus_key,
			)
			?.focus({ preventScroll: true })
	}
	syncWindows(root)
}

// Удерживает окно события в границах экрана.
export function clampEventPosition(root)
{
	const ui = getUiState(root)
	const window = query(root, "#Event-Overlay .event-window")
	if (!ui.event_position || query(root, "#Event-Overlay").hidden)
	{
		return
	}
	const box = window.getBoundingClientRect()
	const x = Math.max(8, Math.min(ui.event_position.x, innerWidth - box.width - 8))
	const y = Math.max(8, Math.min(ui.event_position.y, innerHeight - box.height - 8))
	ui.event_position = { x, y }
	window.style.position = "fixed"
	window.style.left = `${x}px`
	window.style.top = `${y}px`
}

// Показывает текущее событие и варианты ответов.
export function renderEvent(root, event)
{
	const ui = getUiState(root)
	const overlay = query(root, "#Event-Overlay")
	const changed = ui.event_id !== (event?.id ?? null)
	ui.event_id = event?.id ?? null
	overlay.hidden = !event
	if (!event)
	{
		ui.event_position = null
		if (changed && !ui.menu && !ui.debug_menu && !ui.recovery)
		{
			query(root, "#next-month-button").focus({ preventScroll: true })
		}
		return
	}
	if (changed)
	{
		ui.event_position = null
		query(root, ".event-window").removeAttribute("style")
	}
	const title = query(root, "#Event-Title")
	title.replaceChildren(createIconGroup(event.icon), createRichTextFragment(root, event.name))
	query(root, "#Event-Description").replaceChildren(createRichTextFragment(root, event.description))
	const list = query(root, "#Event-Options")
	list.replaceChildren()
	for (const option of event.options)
	{
		const li = createElement("li")
		const button = createActionButton("", "event-option", option.id, option)
		button.className = "event-option"
		button.dataset.event = event.id
		if (option.no_tooltip === false)
		{
			button.dataset.tooltip = `entity:option:${event.definition_id}:${option.id}`
		}
		button.append(createIconGroup(option.icon), createRichTextFragment(root, option.name))
		const description = createElement("span", "event-option-description")
		description.append(createRichTextFragment(root, option.description))
		button.append(description)
		li.append(button)
		list.append(li)
	}
	clampEventPosition(root)
	if (changed && !ui.debug_menu && !ui.recovery)
	{
		query(root, ".event-window").focus({ preventScroll: true })
	}
}

// Отображает слоты сохранений.
export function renderSaveSlots(root, selector, slots)
{
	const list = query(root, selector)
	list.replaceChildren()
	for (const slot of [...slots].sort(
		// Ставит автослот первым и сравнивает даты.
		(a, b) =>
			Number(b.is_autosave) - Number(a.is_autosave) ||
			(b.saved_at ?? "").localeCompare(a.saved_at ?? ""),
	))
	{
		const row = createElement("div", "save-slot")
		const text = createElement("div")
		text.append(createElement("strong", "", slot.is_autosave ? "Автосохранение" : slot.name))
		const metadata = slot.is_valid
			? `${Formatting.formatDate(slot.turn)}${slot.saved_at ? ` · ${new Date(slot.saved_at).toLocaleString("ru-RU")}` : ""}`
			: `Повреждено: ${slot.error}`
		text.append(createElement("small", "", metadata))
		const button = createActionButton("Загрузить", "load", slot.name)
		button.disabled = !slot.is_valid
		const actions = createElement("div", "save-slot-actions")
		const remove = createActionButton("Удалить", "delete-save", slot.name)
		remove.dataset.slotLabel = slot.is_autosave ? "Автосохранение" : slot.name
		remove.setAttribute("aria-label", `Удалить: ${slot.is_autosave ? "Автосохранение" : slot.name}`)
		actions.append(button, remove)
		row.append(text, actions)
		list.append(row)
	}
	if (!slots.length)
	{
		list.append(createElement("p", "panel-note", "Сохранений пока нет."))
	}
}

// Обновляет состояние меню.
export function renderMenu(root, is_open)
{
	const ui = getUiState(root)
	ui.menu = is_open
	query(root, "#Save-Button").disabled = !ui.view?.permissions.save.is_available
	query(root, "#Export-Button").disabled = !ui.view?.permissions.export.is_available
	syncWindows(root)
}

// Согласует активное окно и блокировку остальных панелей.
export function syncWindows(root)
{
	const ui = getUiState(root)
	const windows = [
		["Event-Overlay", Boolean(ui.event_id)],
		["Menu-Overlay", ui.menu],
		["Recovery-Overlay", Boolean(ui.recovery)],
		["Confirm-Overlay", Boolean(ui.confirmation)],
		["Debug-Overlay", ui.debug_menu],
		["Error-Overlay", Boolean(ui.error_dialog)],
	]
	let active = null
	for (const [id, visible] of windows)
	{
		if (visible)
		{
			active = id
		}
	}
	for (const [id, visible] of windows)
	{
		const overlay = query(root, `#${id}`)
		overlay.hidden = !visible
		overlay.querySelector('[role$="dialog"]').inert = visible && active !== id
	}
	// inert подавляет hover, поэтому при событии фон блокируется обработчиками команд.
	query(root, "#Game-App").inert = Boolean(active && active !== "Event-Overlay")
	ui.active_dialog = active
}

// Показывает текст ошибки интерфейса.
export function renderError(root, message)
{
	const node = query(root, "#UI-Message")
	node.textContent = message
	node.hidden = !message
}
