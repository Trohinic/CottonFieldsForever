// Состояние интерфейса отдельно от прохождения и его сохранений.
const applications = new WeakMap()
const PREFERENCES_KEY = "cotton-fields-ui-preferences"
const DEFAULTS = {
	hidden_content: false,
	extra_stats: false,
	entity_metadata: false,
}

// Получает или создаёт состояние интерфейса для корня.
export function getUiState(root)
{
	if (!applications.has(root))
	{
		const preferences = { ...DEFAULTS }
		try
		{
			const stored = JSON.parse(localStorage.getItem(PREFERENCES_KEY))
			if (typeof stored?.hidden_statuses === "boolean" && stored.hidden_content === undefined)
			{
				preferences.hidden_content = stored.hidden_statuses
			}
			for (const key of Object.keys(DEFAULTS))
			{
				if (typeof stored?.[key] === "boolean")
				{
					preferences[key] = stored[key]
				}
			}
		}
		catch
		{
			/* Недоступное хранилище не мешает запуску игры. */
		}
		applications.set(root, {
			preferences,
			view: null,
			tips: new Map(),
			menu: false,
			debug_menu: false,
			confirmation: null,
			recovery: null,
			error_dialog: false,
			error_report: null,
			last_notice: null,
			last_command: null,
			event_id: null,
			event_position: null,
			dispose_tooltips: null,
		})
	}
	return applications.get(root)
}

// Сохраняет настройки интерфейса в localStorage.
export function savePreferences(root)
{
	localStorage.setItem(PREFERENCES_KEY, JSON.stringify(getUiState(root).preferences))
}

// Создаёт DOM-элемент с классом и текстом.
export function createElement(tag, class_name = "", text = "")
{
	const node = document.createElement(tag)
	node.className = class_name
	node.textContent = text
	return node
}
