// Каталоги defined-сущностей и разрешение ссылок. Примеры контента не регистрируются автоматически.

import * as SelectorValidation from "../../validation/selectors.js"
import { Content } from "../content/catalogs.js"
import * as IconValidation from "../../validation/icons.js"

// Каталоги по виду сущности; ключи вложенных объектов — ID определений.
export const Registry = {
	building: Content.buildings,
	job: Content.jobs,
	active_status: Content.statuses,
	decision: Content.decisions,
	event: Content.events,
}

/**
 * @typedef {Object} EntityContext
 * @property {Object} [source] Сущность, вызвавшая проверку или эффект.
 * @property {Object} [job] Текущая работа.
 * @property {Object} [building] Текущее здание.
 * @property {Object} [status] Текущий статус.
 * @property {Object} [decision] Текущее решение для разрешения self.
 * @property {Object} [event] Текущее событие.
 * @property {Object} [option] Текущий вариант ответа.
 * @property {import("../session/game_state.js").GameStateData} [read_state] Снимок для месячных формул; эффекты меняют основное состояние.
 * @property {boolean} [stop_on_job_removal] Прекратить месячный список и вложенные ветви после удаления job.
 * @property {boolean} [stop_on_status_removal] Прекратить месячный список и вложенные ветви после удаления конкретного экземпляра status.
 */

/**
 * Получает определение; неизвестные вид или ID являются ошибкой.
 * @param {string} entity_kind Вид сущности.
 * @param {string} definition_id ID определения.
 * @returns {Object} Определение.
 */
export function getDefinition(entity_kind, definition_id)
{
	if (!Object.hasOwn(Registry, entity_kind))
	{
		throw new Error(`Неизвестный вид сущности: ${entity_kind}`)
	}
	if (typeof definition_id !== "string" || !Object.hasOwn(Registry[entity_kind], definition_id))
	{
		throw new Error(`Неизвестный ID ${entity_kind}: ${definition_id}`)
	}
	const definition = Registry[entity_kind][definition_id]
	IconValidation.validateEntityIcons(definition)
	return definition
}

/**
 * Разрешает defined-ссылку, запись счётчиков решения по id либо возвращает полное определение без изменения оригинала.
 * @param {string} entity_kind Вид сущности.
 * @param {Object} instance Ссылка или полная сущность.
 * @returns {Object} Определение сущности.
 */
export function resolveEntity(entity_kind, instance)
{
	if (!Object.hasOwn(Registry, entity_kind))
	{
		throw new Error(`Неизвестный вид сущности: ${entity_kind}`)
	}
	if (!instance || typeof instance !== "object" || Array.isArray(instance))
	{
		throw new Error(`Ожидалась запись сущности ${entity_kind}`)
	}
	if (entity_kind === "event")
	{
		if (!instance.definition_id)
		{
			throw new Error("Событие должно содержать definition_id")
		}
		if (!Object.hasOwn(instance, "event"))
		{
			return getDefinition(entity_kind, instance.definition_id)
		}
		const definition = instance.event
		if (!definition || typeof definition.id !== "string" || !Array.isArray(definition.tags))
		{
			throw new Error("Некорректное dynamic-определение события")
		}
		IconValidation.validateEntityIcons(definition)
		return definition
	}
	if (entity_kind === "job" && !["permanent", "temporary"].includes(instance.mode))
	{
		throw new Error("Неизвестный mode работы")
	}
	if (entity_kind === "decision" && !Object.hasOwn(instance, "tags"))
	{
		return getDefinition(entity_kind, instance.id)
	}
	const is_dynamic = entity_kind !== "building" && Object.hasOwn(instance, "tags")
	if (is_dynamic)
	{
		if (typeof instance.id !== "string" || !Array.isArray(instance.tags))
		{
			throw new Error(`Некорректное dynamic-определение ${entity_kind}`)
		}
		IconValidation.validateEntityIcons(instance)
		return instance
	}
	return getDefinition(entity_kind, instance.definition_id)
}

/**
 * Проверяет все запрошенные теги; all соответствует любой сущности.
 * @param {Object} entity Разрешённое определение.
 * @param {string|string[]} tag Искомый тег или их пересечение.
 * @returns {boolean} Совпадение.
 */
export function hasTag(entity, tag)
{
	if (!SelectorValidation.isTagSelector(tag) || !entity || !Array.isArray(entity.tags))
	{
		throw new Error("Для поиска необходимы tag и массив tags определения")
	}
	return (Array.isArray(tag) ? tag : [tag]).every(
		// Принимает общий тег all или ищет тег у сущности.
		(entry) => entry === "all" || entity.tags.includes(entry),
	)
}

/**
 * Разрешает self в ID подходящего источника (для решения — ID определения); проверяет контекст даже при пустом выборе.
 * @param {string} kind Вид цели.
 * @param {Object} selector Один из id/definition_id/tag.
 * @param {EntityContext} [context] Контекст текущей сущности.
 * @returns {Object} Разрешённый критерий.
 */
export function resolveEntitySelector(kind, selector, context)
{
	SelectorValidation.validateEntitySelector(selector)
	if (selector.id !== "self")
	{
		return selector
	}
	const key = kind === "active_status" ? "status" : kind
	const entity = context?.[key]
	if (
		!entity ||
		typeof entity.id !== "string" ||
		!entity.id ||
		(kind !== "decision" && !entity.definition_id)
	)
	{
		throw new Error(`self: нет текущего runtime-источника ${kind}`)
	}
	return { id: entity.id }
}

/**
 * Сравнивает ID, исходный definition_id либо пересечение тегов; у решения оба ID обозначают определение.
 * @param {string} kind Вид сущности.
 * @param {Object} instance Runtime-экземпляр.
 * @param {Object} selector Разрешённый критерий без self.
 * @returns {boolean} Совпадение.
 */
export function matchesEntitySelector(kind, instance, selector)
{
	if (Object.hasOwn(selector, "id"))
	{
		return instance.id === selector.id
	}
	if (Object.hasOwn(selector, "definition_id"))
	{
		return (kind === "decision" ? instance.id : instance.definition_id) === selector.definition_id
	}
	return hasTag(resolveEntity(kind, instance), selector.tag)
}
