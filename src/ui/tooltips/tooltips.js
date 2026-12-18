// Вложенные тултипы: закрепление через 1 секунду, закрытие через 500 мс после ухода.
import { Concepts } from "../../core/content/catalogs.js"
import { InterfaceDescriptions } from "./interface_descriptions.js"
import { createRichText, createIconGroup } from "./rich_text.js"
import { appendTooltipDetails } from "./entity_descriptions.js"

const PIN_DELAY = 800
const CLOSE_DELAY = 500
const VIEWPORT_MARGIN = 8
const TOOLTIP_GAP = 6
// Доля высоты окна от верхнего края, ниже которой подсказка открывается сверху.
const TOOLTIP_VERTICAL_FLIP = 0.6

// Выбирает сторону по горизонтали; открывает сверху, если нижний край источника ниже заданной границы.
function positionPanel(record)
{
	const anchor_box = record.anchor.getBoundingClientRect()
	const viewport_width = document.documentElement.clientWidth
	const viewport_height = document.documentElement.clientHeight
	const available_width = Math.max(1, viewport_width - VIEWPORT_MARGIN * 2)
	const available_height = Math.max(1, viewport_height - VIEWPORT_MARGIN * 2)
	const panel = record.panel
	// Сначала возвращаем обычный размер, чтобы пересчитывать его после изменения окна.
	panel.style.width = ""
	panel.style.transform = ""
	let panel_box = panel.getBoundingClientRect()
	if (panel_box.height > available_height)
	{
		// Расширяем длинную подсказку до минимальной ширины, при которой она помещается.
		let narrow = panel_box.width
		let wide = available_width
		for (let step = 0; step < 10; step++)
		{
			const width = (narrow + wide) / 2
			panel.style.width = `${width}px`
			if (panel.getBoundingClientRect().height > available_height)
			{
				narrow = width
			}
			else
			{
				wide = width
			}
		}
		panel.style.width = `${wide}px`
		panel_box = panel.getBoundingClientRect()
	}
	// Если даже ширины окна недостаточно, уменьшаем весь блок без обрезания текста.
	const scale = Math.min(1, available_width / panel_box.width, available_height / panel_box.height)
	panel.style.transform = `scale(${scale})`
	panel_box = panel.getBoundingClientRect()
	const is_left_half = anchor_box.left + anchor_box.width / 2 < viewport_width / 2
	const left = is_left_half
		? anchor_box.right + TOOLTIP_GAP
		: anchor_box.left - panel_box.width - TOOLTIP_GAP
	const open_below = anchor_box.bottom <= viewport_height * TOOLTIP_VERTICAL_FLIP
	const top = open_below
		? anchor_box.bottom + TOOLTIP_GAP
		: anchor_box.top - TOOLTIP_GAP - panel_box.height
	panel.style.left = `${Math.max(VIEWPORT_MARGIN, Math.min(left, viewport_width - panel_box.width - VIEWPORT_MARGIN))}px`
	panel.style.top = `${Math.max(VIEWPORT_MARGIN, Math.min(top, viewport_height - panel_box.height - VIEWPORT_MARGIN))}px`
}

// Закрепляет окно для выделения и перехода к понятиям.
/**
 * @param {Object} record Запись.
 * @returns {void}
 */
function pinPanel(record)
{
	record.pinned = true
	record.panel.classList.add("is-pinned")
	positionPanel(record)
}

// Строит заголовок, описание и разделы подсказки для выбранного источника.
function createTooltipPanel(anchor, key, definition, depth, options, panel_id)
{
	const panel = document.createElement("aside")
	panel.className = "game-tooltip"
	panel.id = `Game-Tooltip-${panel_id}`
	panel.setAttribute("role", "tooltip")
	const layer =
		anchor.closest("[data-tooltip-layer]")?.dataset.tooltipLayer ??
		anchor.closest(".game-tooltip")?.dataset.tooltipLayer ??
		"1000"
	panel.dataset.tooltipLayer = layer
	panel.style.zIndex = String(Number(layer) + depth)
	panel.style.setProperty("--tooltip-pin-delay", `${PIN_DELAY}ms`)
	const heading = document.createElement("strong")
	heading.className = "tooltip-heading"
	if (definition.icon?.length)
	{
		heading.append(createIconGroup(definition.icon), " ")
	}
	const resolve_entity =
		options.resolve_entity ??
		// Возвращает пустой результат без поиска сущностей.
		(() => null)
	heading.append(createRichText(definition.name ?? "", resolve_entity))
	const body = document.createElement("div")
	body.className = "tooltip-description"
	body.append(createRichText(definition.description ?? "", resolve_entity))
	const progress = document.createElement("div")
	progress.className = "tooltip-pin-progress"
	progress.setAttribute("aria-hidden", "true")
	progress.append(document.createElement("span"))
	if (!key.startsWith("entity:option:"))
	{
		panel.append(heading, body)
	}
	panel.append(progress)
	appendTooltipDetails(
		panel,
		definition,
		resolve_entity,
		options.show_metadata?.() ?? false,
		options.show_hidden?.() ?? false,
	)
	return panel
}

// Получает данные подсказки из модели, словаря понятий или подписей интерфейса.
function resolveTooltipDefinition(key, resolve_object)
{
	let definition = resolve_object(key)
	if (key.startsWith("concept:"))
	{
		definition = Concepts[key.slice(8)]
	}
	if (key.startsWith("ui:"))
	{
		definition ??= InterfaceDescriptions[key.slice(3)]
	}
	return definition
}

// Определяет глубину окна или источника под курсором.
/**
 * @param {Object[]} records Цепочка открытых панелей.
 * @param {Element|null} target Элемент.
 * @returns {number} Глубина или -1.
 */
function findDepth(records, target)
{
	if (!(target instanceof Element))
	{
		return -1
	}
	for (let index = records.length - 1; index >= 0; index--)
	{
		if (records[index].panel.contains(target) || records[index].anchor.contains(target))
		{
			return index
		}
	}
	return -1
}

// Создаёт цепочку открытых подсказок и управляет их таймерами.
function createTooltipBranch(resolve_object, options)
{
	const records = []
	let next_id = 0

	// Удаляет ветвь и очищает её таймеры.
	/**
	 * @param {number} depth Глубина.
	 * @returns {void}
	 */
	function closePanelsFromDepth(depth)
	{
		for (const record of records.splice(depth))
		{
			clearTimeout(record.pin_timer)
			clearTimeout(record.close_timer)
			record.anchor.removeAttribute("aria-describedby")
			record.panel.remove()
		}
	}

	// Создаёт подсказку из name и description.
	/**
	 * @param {HTMLElement} anchor Источник.
	 * @param {number} depth Глубина.
	 * @param {boolean} keyboard Клавиатурный фокус.
	 * @returns {void}
	 */
	function openPanel(anchor, depth, keyboard)
	{
		if (records[depth]?.anchor === anchor)
		{
			return
		}
		closePanelsFromDepth(depth)
		const key = anchor.dataset.tooltip
		const definition = resolveTooltipDefinition(key, resolve_object)
		if (!definition)
		{
			return
		}
		const panel = createTooltipPanel(anchor, key, definition, depth, options, ++next_id)
		document.body.append(panel)
		anchor.setAttribute("aria-describedby", panel.id)
		const record = {
			anchor,
			panel,
			depth,
			pinned: false,
			pin_timer: null,
			close_timer: null,
		}
		records.push(record)
		positionPanel(record)
		record.pin_timer = setTimeout(
			// Закрепляет панель после задержки.
			() => pinPanel(record),
			PIN_DELAY,
		)
		if (keyboard)
		{
			pinPanel(record)
		}
	}

	// Сохраняет наведённую ветвь и планирует закрытие остальных.
	/**
	 * @param {Element|null} target Элемент.
	 * @returns {void}
	 */
	function updateBranch(target)
	{
		const depth = findDepth(records, target)
		for (let index = 0; index < records.length; index++)
		{
			const record = records[index]
			if (index <= depth)
			{
				clearTimeout(record.close_timer)
				record.close_timer = null
			}
			else if (!record.pinned)
			{
				closePanelsFromDepth(index)
				break
			}
			else if (!record.close_timer)
			{
				record.close_timer = setTimeout(
					// Закрывает ветку после задержки.
					() => closePanelsFromDepth(index),
					CLOSE_DELAY,
				)
			}
		}
	}
	// Переставляет открытые окна после изменения размеров.
	/**
	 * @returns {void}
	 */
	function repositionPanels()
	{
		records.forEach(positionPanel)
	}
	return { records, openPanel, closePanelsFromDepth, updateBranch, repositionPanels }
}

/**
 * Подключает делегированные события; родительские подсказки живут вместе с дочерними.
 * @param {HTMLElement} root Область интерфейса.
 * @param {Function} resolve_object Поиск объекта по ключу data-tooltip.
 * @returns {Function} Отключение событий, таймеров и подсказок.
 */
export function initializeTooltips(
	root,
	// Возвращает пустой результат без поставщика подсказок.
	resolve_object = () => null,
	options = {},
)
{
	const { records, openPanel, closePanelsFromDepth, updateBranch, repositionPanels } =
		createTooltipBranch(resolve_object, options)
	// Обрабатывает наведение или фокус на источнике и вложенном понятии.
	/**
	 * @param {Event} event Событие.
	 * @returns {void}
	 */
	function enterTarget(event)
	{
		const target = event.target
		updateBranch(target)
		if (!(target instanceof Element))
		{
			return
		}
		const anchor = target.closest("[data-tooltip]")
		if (!anchor)
		{
			return
		}
		const parent_panel = anchor.closest(".game-tooltip")
		const parent_depth = records.findIndex(
			// Ищет индекс родительской панели.
			(record) => record.panel === parent_panel,
		)
		if (!root.contains(anchor) && parent_depth < 0)
		{
			return
		}
		openPanel(anchor, parent_depth + 1, event.type === "focusin")
	}

	// Обрабатывает уход из источника или окна.
	/**
	 * @param {Event} event Событие.
	 * @returns {void}
	 */
	function leaveTarget(event)
	{
		updateBranch(event.relatedTarget)
	}

	// Закрывает цепочку клавишей Escape.
	/**
	 * @param {KeyboardEvent} event Событие.
	 * @returns {void}
	 */
	function handleKey(event)
	{
		if (event.key === "Escape")
		{
			closePanelsFromDepth(0)
		}
	}

	document.addEventListener("pointerover", enterTarget)
	document.addEventListener("pointerout", leaveTarget)
	document.addEventListener("focusin", enterTarget)
	document.addEventListener("focusout", leaveTarget)
	document.addEventListener("keydown", handleKey)
	window.addEventListener("resize", repositionPanels)
	window.addEventListener("scroll", repositionPanels, true)
	// Закрывает подсказки и удаляет слушатели.
	return () =>
	{
		closePanelsFromDepth(0)
		document.removeEventListener("pointerover", enterTarget)
		document.removeEventListener("pointerout", leaveTarget)
		document.removeEventListener("focusin", enterTarget)
		document.removeEventListener("focusout", leaveTarget)
		document.removeEventListener("keydown", handleKey)
		window.removeEventListener("resize", repositionPanels)
		window.removeEventListener("scroll", repositionPanels, true)
	}
}
