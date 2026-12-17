/** Рендер модели API; UI не меняет игровые факты и не рассчитывает ход. */
import { getUI, element } from "./state.js"
import { MONTHS, RESOURCE_NAMES } from "./labels.js"
import {
	createIcon,
	createIconGroup,
	createRichText,
} from "./tooltips/rich_text.js"
import { initializeTooltips } from "./tooltips/tooltips.js"
import { InterfaceDescriptions } from "./tooltips/interface_descriptions.js"
import {
	formatNumber as number,
	formatMoney as money,
	formatPercent as percent,
	formatDate,
	signed,
} from "../utils/formatting.js"

const query = (root, selector) => root.querySelector(selector)
const limit = (value) => (value === -1 ? "∞" : number(value))
export const richText = (root, text) =>
	createRichText(text, (id) => getUI(root).view?.entities[id])

function available(node, permission) {
	node.setAttribute("aria-disabled", String(!permission.is_available))
}

function actionButton(text, action, id, permission) {
	const node = element("button", "", text)
	node.type = "button"
	node.dataset.action = action
	if (id) node.dataset.id = id
	if (permission) available(node, permission)
	return node
}

function attachTip(root, node, item) {
	const ui = getUI(root)
	const id = item.definition_id ?? item.id
	const definition = ui.view.entities[id]
	if (!definition) return
	const sections = [...definition.sections]
	if (item.reasons?.length)
		sections.push({
			title: "Недоступно",
			items: item.reasons.map((reason) => ({ text: reason.message })),
		})
	const key = `view:${item.id}`
	ui.tips.set(key, { ...definition, sections })
	node.dataset.tooltip = key
	if (node.tagName !== "BUTTON") node.tabIndex = 0
}

function renderHeader(root, view) {
	const s = view.summary
	const money_tip = { ...InterfaceDescriptions.money, sections: [] }
	if (s.forecast) {
		const sources = s.forecast.money_sources ?? []
		const format = (value) =>
			signed(value, (amount) => money(amount, { icon: false }))
		const sourceText = (source) => {
			if (source.kind === "slaves") return "Содержание рабов"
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
		]) {
			const items = sources
				.filter((source) => Math.sign(source.money) === sign)
				.map((source) => ({
					text: `${sourceText(source)}: ${format(source.money)}`,
				}))
			money_tip.sections.push({
				title,
				items: items.length ? items : [{ text: "Нет" }],
			})
		}
		money_tip.sections.push({
			title: "Итого за месяц",
			items: [{ text: format(s.forecast.money) }],
		})
	}
	getUI(root).tips.set("ui:money", money_tip)
	const date = query(root, "#current-date")
	const season = createIcon(s.date.season.toLowerCase())
	const date_text = element("div")
	date_text.append(
		element("small", "", MONTHS[s.date.month - 1]),
		element("p", "value", s.date.year),
	)
	date.replaceChildren(season, date_text)
	function stat(
		selector,
		icon,
		label,
		value,
		{ note = "", maximum = "", warning = "", warning_tip = "" } = {},
	) {
		const text = element("div", "stat-text")
		const line = element("p", "value stat-value")
		line.append(
			element(
				"span",
				`stat-number${warning ? ` is-${warning}` : ""}`,
				value,
			),
		)
		if (maximum) line.append(element("span", "stat-maximum", `/${maximum}`))
		text.append(line)
		if (note) {
			const sub = element("p", "sub-value")
			sub.append(richText(root, note))
			text.append(sub)
		}
		const node = query(root, selector)
		node.setAttribute("aria-label", label)
		const alert = createIcon("exclamation_mark")
		alert.classList.add("stat-warning")
		alert.classList.toggle("is-inactive", !warning)
		alert.alt = warning
			? warning === "low"
				? "Недостаточно"
				: "Предупреждение"
			: ""
		alert.setAttribute("aria-hidden", String(!warning))
		if (warning) {
			alert.dataset.tooltip = `ui:${warning_tip}`
			alert.tabIndex = 0
		}
		node.replaceChildren(createIcon(icon), text, alert)
	}
	stat(
		"#money-stat",
		"money",
		"Деньги и доход",
		money(s.money, { icon: false }),
		{
			note: s.forecast
				? signed(s.forecast.money, (value) =>
						money(value, { income: true, icon: false }),
					)
				: "",
			warning: s.money < 0 ? "high" : "",
			warning_tip: "warning_money",
		},
	)
	stat("#slaves-stat", "slave", "Рабы / жильё", number(s.slaves), {
		maximum: number(s.max_slaves),
		warning: s.slaves > s.max_slaves ? "high" : "",
		warning_tip: "warning_slaves",
	})
	stat(
		"#slave-power",
		"power",
		"Сила рабов",
		s.power !== 1
			? signed(Math.round((s.power - 1) * 100), percent)
			: "+0%",
		{
			warning: Math.round((s.power - 1) * 100) < 0 ? "high" : "",
			warning_tip: "warning_power",
		},
	)
	stat("#slave-stress", "stress", "Стресс", String(s.stress), {
		maximum: "100",
		note: s.forecast ? signed(s.forecast.stress) : "",
		warning: s.stress < 30 ? "low" : s.stress > 70 ? "high" : "",
		warning_tip:
			s.stress < 30 ? "warning_stress_low" : "warning_stress_high",
	})
	const debug_stats = query(root, "#debug-stats")
	debug_stats.hidden = !(view.debug && getUI(root).preferences.extra_stats)
	debug_stats.replaceChildren()
	if (!debug_stats.hidden) {
		for (const [label, value] of [
			[RESOURCE_NAMES.grace, number(view.debug_summary.grace)],
			["Сложность", percent(view.debug_summary.difficulty * 100)],
		]) {
			const stat = element("div")
			stat.append(
				element("small", "", label),
				element("p", "value", value),
			)
			debug_stats.append(stat)
		}
	}
}

function renderJobs(root, view) {
	const permanent = query(root, "#Permanent-Work")
	const temporary = query(root, "#Temporary-Work")
	permanent.replaceChildren()
	temporary.replaceChildren()
	for (const job of view.jobs) {
		const block = element("div", "job-block")
		const row = element("div", "work-assigment")
		const name = element("span", "name")
		name.append(createIconGroup(job.icon), richText(root, job.name))
		attachTip(root, name, job)
		const slider = element("input")
		slider.type = "range"
		slider.min = "0"
		slider.max = String(
			job.capacity === -1 ? view.summary.slaves : job.capacity,
		)
		slider.dataset.assignmentLimit = String(job.max_assignment)
		slider.step = "1"
		slider.value = String(job.assigned_slaves)
		slider.dataset.job = job.id
		slider.dataset.focusKey = `job:${job.id}`
		slider.setAttribute("aria-label", `Назначения: ${job.name}`)
		available(slider, job.assignment)
		slider.disabled = !job.assignment.is_available
		const amount = element(
			"output",
			"amount",
			`${number(job.assigned_slaves)}/${limit(job.capacity)}`,
		)
		const label = element("div", "job-name")
		if (job.mode === "temporary") {
			const cancel = actionButton(
				"×",
				"cancel-job",
				job.id,
				job.cancellation,
			)
			cancel.className = "remove-button cancel-job"
			cancel.setAttribute("aria-label", `Отменить: ${job.name}`)
			label.append(cancel)
		}
		label.append(name)
		row.append(label, slider, amount)
		block.append(row)
		if (job.mode === "temporary" && job.production_required !== null) {
			const line = element("div", "job-progress")
			const progress = element("progress")
			progress.max = job.production_required
			progress.value = job.production_gained
			progress.setAttribute("aria-label", `Прогресс: ${job.name}`)
			line.append(
				progress,
				element(
					"span",
					"",
					`${number(job.production_gained)}/${number(job.production_required)}`,
				),
			)
			const duration =
				job.assigned_slaves === 0 || job.months_remaining === null
					? "—"
					: `${number(job.months_remaining)} мес.`
			line.append(element("span", "job-duration", duration))
			block.append(line)
		}
		;(job.mode === "permanent" ? permanent : temporary).append(block)
	}
	if (!permanent.children.length)
		permanent.append(element("p", "panel-note", "Нет постоянных работ."))
	if (!temporary.children.length)
		temporary.append(element("p", "panel-note", "Нет временных работ."))
	query(root, "#Free-Slaves").textContent =
		`Свободно: ${number(view.summary.free_slaves)} / ${number(view.summary.slaves)}`
}

function visibleContent(root, view, kind) {
	return [
		...view[kind],
		...(view.debug && getUI(root).preferences.hidden_content
			? view[`hidden_${kind}`] ?? []
			: []),
	]
}

function renderBuildings(root, view) {
	const fields = query(root, "#farm-buildings")
	const other = query(root, "#other-buildings")
	fields.replaceChildren()
	other.replaceChildren()
	for (const building of visibleContent(root, view, "buildings").sort(
		(a, b) => a.cost_money - b.cost_money,
	)) {
		const item = element("div", "building-item")
		const button = actionButton("", "build", building.id, building)
		button.className = `building-project${building.is_dimmed ? " is-unavailable" : ""}${building.amount ? " is-built" : ""}${building.construction_amount ? " is-building" : ""}`
		button.setAttribute("aria-label", building.name)
		button.dataset.focusKey = `build:${building.id}`
		attachTip(root, button, building)
		button.append(
			createIconGroup(building.icon),
			element(
				"span",
				"building-count",
				`${building.amount}${building.construction_amount ? ` + ${building.construction_amount}` : ""}`,
			),
		)
		if (building.construction_amount) {
			const badge = createIcon("construction")
			badge.classList.add("construction-badge")
			button.append(badge)
		}
		item.append(button)
		if (building.amount) {
			const demolish = actionButton(
				"×",
				"demolish",
				building.id,
				building.demolition,
			)
			demolish.className = "remove-button demolish-building"
			demolish.setAttribute("aria-label", `Снести: ${building.name}`)
			item.append(demolish)
		}
		;(building.tags.includes("field") ? fields : other).append(item)
	}
	const s = view.summary
	query(root, "#Farm-Limit").textContent =
		`Лимит: ${s.farm_size_used} / ${limit(s.farm_size)}`
	query(root, "#Construction-Slots").textContent =
		`Строительных ячеек: ${s.construction_slots_used} / ${limit(s.construction_slots)}`
}

function renderDecisions(root, view) {
	const list = query(root, "#Decisions")
	list.replaceChildren()
	const decisions = visibleContent(root, view, "decisions")
	query(root, "#Decision-Count").textContent = String(decisions.length)
	for (const decision of decisions) {
		const item = element("div", "decision")
		const button = actionButton("", "decision", decision.id, decision)
		const name = element("span", "decision-name")
		name.append(
			createIconGroup(decision.icon),
			richText(root, decision.name),
		)
		button.append(name)
		if (decision.cooldown > 0) {
			const cooldown = element("span", "decision-cooldown", "")
			cooldown.append(
				createIcon("unknown"),
				document.createTextNode(`${decision.cooldown} мес.`),
			)
			cooldown.setAttribute(
				"aria-label",
				`Откат: ${decision.cooldown} мес.`,
			)
			name.append(cooldown)
		}
		const note =
			decision.reasons.map((item) => item.message).join(" · ") ||
			decision.description
		const text = element("span", "decision-details")
		text.append(richText(root, note))
		button.append(text)
		attachTip(root, button, decision)
		item.append(button)
		list.append(item)
	}
	if (!decisions.length)
		list.append(element("p", "panel-note", "Пока нет доступных решений."))
}

function renderStatuses(root, view) {
	const list = query(root, "#Statuses")
	list.replaceChildren()
	const statuses = visibleContent(root, view, "statuses")
	for (const status of statuses) {
		const node = element(
			"span",
			`status${!status.is_visible ? " is-hidden-status" : ""}`,
		)
		node.append(
			createIconGroup(status.icon),
			element(
				"span",
				"",
				status.turns_left === -1 ? "∞" : `${status.turns_left} мес.`,
			),
		)
		if (!status.icon.length)
			node.prepend(document.createTextNode(`${status.name} `))
		node.setAttribute(
			"aria-label",
			`${status.name}, ${status.turns_left === -1 ? "бессрочно" : `${status.turns_left} мес.`}${!status.is_visible ? ", скрытый" : ""}`,
		)
		attachTip(root, node, status)
		list.append(node)
	}
	if (!statuses.length)
		list.append(element("span", "panel-note", "Нет активных статусов"))
}

export function resetTooltips(root) {
	const ui = getUI(root)
	ui.dispose_tooltips?.()
	ui.dispose_tooltips = initializeTooltips(
		root,
		(key) =>
			key.startsWith("entity:")
				? ui.view?.entities[key.slice(7)]
				: ui.tips.get(key),
		{
			resolve_entity: (id) => ui.view?.entities[id],
			show_hidden: () => Boolean(ui.view?.debug && ui.preferences.hidden_content),
			show_metadata: () =>
				Boolean(ui.view?.debug && ui.preferences.entity_metadata),
		},
	)
}

export function renderGame(root, view) {
	const ui = getUI(root)
	const focus_key = document.activeElement?.dataset.focusKey
	ui.view = view
	if (view.phase !== "player" || view.error) {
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
	available(query(root, "#next-month-button"), view.permissions.next_month)
	available(query(root, '[data-action="menu"]'), view.permissions.save)
	query(root, "#Game-Note").hidden = !view.is_finished
	query(root, "#Content-Notice").hidden = view.notice?.code !== 'CONTENT_CHANGED'
	query(root, "#Content-Notice").textContent = view.notice?.code === 'CONTENT_CHANGED' ? view.notice.message : ''
	query(root, "#Game-Note").textContent = view.is_finished
		? "Игра завершена. Вы можете осмотреть владения и сохранить прохождение."
		: ""
	for (const node of root.querySelectorAll("[data-rich-text]"))
		node.replaceChildren(richText(root, node.dataset.richText))
	query(root, "#Keyboard-Hint").textContent = view.debug
		? "Esc · меню   Ё / ~ · отладка"
		: "Esc · меню"
	for (const input of root.querySelectorAll("[data-preference]"))
		input.checked = ui.preferences[input.dataset.preference]
	for (const button of root.querySelectorAll(
		".debug-resources button, #Execute-Effect",
	))
		available(button, view.permissions.debug_effects)
	renderEvent(root, view.current_event)
	if (view.notice && view.notice.code !== 'CONTENT_CHANGED') renderError(root, view.notice.message)
	if (
		focus_key &&
		!ui.event_id &&
		!ui.menu &&
		!ui.debug_menu &&
		!ui.recovery
	) {
		;[...root.querySelectorAll("[data-focus-key]")]
			.find((node) => node.dataset.focusKey === focus_key)
			?.focus({ preventScroll: true })
	}
	syncWindows(root)
}

export function clampEventPosition(root) {
	const ui = getUI(root)
	const window = query(root, "#Event-Overlay .event-window")
	if (!ui.event_position || query(root, "#Event-Overlay").hidden) return
	const box = window.getBoundingClientRect()
	const x = Math.max(
		8,
		Math.min(ui.event_position.x, innerWidth - box.width - 8),
	)
	const y = Math.max(
		8,
		Math.min(ui.event_position.y, innerHeight - box.height - 8),
	)
	ui.event_position = { x, y }
	window.style.position = "fixed"
	window.style.left = `${x}px`
	window.style.top = `${y}px`
}

export function renderEvent(root, event) {
	const ui = getUI(root)
	const overlay = query(root, "#Event-Overlay")
	const changed = ui.event_id !== (event?.id ?? null)
	ui.event_id = event?.id ?? null
	overlay.hidden = !event
	if (!event) {
		ui.event_position = null
		if (changed && !ui.menu && !ui.debug_menu && !ui.recovery)
			query(root, "#next-month-button").focus({ preventScroll: true })
		return
	}
	if (changed) {
		ui.event_position = null
		query(root, ".event-window").removeAttribute("style")
	}
	const title = query(root, "#Event-Title")
	title.replaceChildren(
		createIconGroup(event.icon),
		richText(root, event.name),
	)
	query(root, "#Event-Description").replaceChildren(
		richText(root, event.description),
	)
	const list = query(root, "#Event-Options")
	list.replaceChildren()
	for (const option of event.options) {
		const li = element("li")
		const button = actionButton("", "event-option", option.id, option)
		button.className = "event-option"
		button.dataset.event = event.id
		if (option.no_tooltip === false)
			button.dataset.tooltip = `entity:option:${event.definition_id}:${option.id}`
		button.append(createIconGroup(option.icon), richText(root, option.name))
		const description = element("span", "event-option-description")
		description.append(richText(root, option.description))
		button.append(description)
		li.append(button)
		list.append(li)
	}
	clampEventPosition(root)
	if (changed && !ui.debug_menu && !ui.recovery)
		query(root, ".event-window").focus({ preventScroll: true })
}

export function renderSaveSlots(root, selector, slots) {
	const list = query(root, selector)
	list.replaceChildren()
	for (const slot of [...slots].sort(
		(a, b) =>
			Number(b.is_autosave) - Number(a.is_autosave) ||
			(b.saved_at ?? "").localeCompare(a.saved_at ?? ""),
	)) {
		const row = element("div", "save-slot")
		const text = element("div")
		text.append(
			element(
				"strong",
				"",
				slot.is_autosave ? "Автосохранение" : slot.name,
			),
		)
		const metadata = slot.is_valid
			? `${formatDate(slot.turn)}${slot.saved_at ? ` · ${new Date(slot.saved_at).toLocaleString("ru-RU")}` : ""}`
			: `Повреждено: ${slot.error}`
		text.append(element("small", "", metadata))
		const button = actionButton("Загрузить", "load", slot.name)
		button.disabled = !slot.is_valid
		const actions = element("div", "save-slot-actions")
		const remove = actionButton("Удалить", "delete-save", slot.name)
		remove.dataset.slotLabel = slot.is_autosave
			? "Автосохранение"
			: slot.name
		remove.setAttribute(
			"aria-label",
			`Удалить: ${slot.is_autosave ? "Автосохранение" : slot.name}`,
		)
		actions.append(button, remove)
		row.append(text, actions)
		list.append(row)
	}
	if (!slots.length)
		list.append(element("p", "panel-note", "Сохранений пока нет."))
}

export function renderMenu(root, is_open) {
	const ui = getUI(root)
	ui.menu = is_open
	query(root, "#Save-Button").disabled =
		!ui.view?.permissions.save.is_available
	query(root, "#Export-Button").disabled =
		!ui.view?.permissions.export.is_available
	syncWindows(root)
}

export function syncWindows(root) {
	const ui = getUI(root)
	const windows = [
		["Event-Overlay", Boolean(ui.event_id)],
		["Menu-Overlay", ui.menu],
		["Recovery-Overlay", Boolean(ui.recovery)],
		["Confirm-Overlay", Boolean(ui.confirmation)],
		["Debug-Overlay", ui.debug_menu],
		["Error-Overlay", Boolean(ui.error_dialog)],
	]
	let active = null
	for (const [id, visible] of windows) if (visible) active = id
	for (const [id, visible] of windows) {
		const overlay = query(root, `#${id}`)
		overlay.hidden = !visible
		overlay.querySelector('[role$="dialog"]').inert =
			visible && active !== id
	}
	// inert подавляет hover, поэтому при событии фон блокируется обработчиками команд.
	query(root, "#Game-App").inert = Boolean(
		active && active !== "Event-Overlay",
	)
	ui.active_dialog = active
}

export function renderError(root, message) {
	const node = query(root, "#UI-Message")
	node.textContent = message
	node.hidden = !message
}
