/** Каталоги defined-сущностей и разрешение ссылок. Примеры контента не регистрируются автоматически. */

import { Buildings } from "../content/buildings.js"
import { Jobs } from "../content/jobs.js"
import { Statuses } from "../content/statuses.js"
import { Decisions } from "../content/decisions.js"
import { Events } from "../content/events.js"
import { validateEntityIcons } from "../validation/icons.js"

/** Каталоги по виду сущности; ключи вложенных объектов — ID определений. */
export const Registry = {
	building: Buildings,
	job: Jobs,
	active_status: Statuses,
	decision: Decisions,
	event: Events,
}

/**
 * @typedef {Object} EntityContext
 * @property {Object} [source] Сущность, вызвавшая проверку или эффект.
 * @property {Object} [job] Текущая работа.
 * @property {Object} [building] Текущее здание.
 * @property {Object} [status] Текущий статус.
 * @property {Object} [event] Текущее событие.
 * @property {Object} [option] Текущий вариант ответа.
 * @property {Object} [read_state] Снимок для месячных формул; эффекты меняют основное состояние.
 * @property {boolean} [stop_on_job_removal] Прекратить месячный список и вложенные ветви после удаления job.
 */

/**
 * Получает определение; неизвестные вид или ID являются ошибкой.
 * @param {string} entity_kind Вид сущности.
 * @param {string} entity_id ID определения.
 * @returns {Object} Определение.
 */
export function getDefinition(entity_kind, entity_id) {
	if (!Object.hasOwn(Registry, entity_kind)) {
		throw new Error(`Неизвестный вид сущности: ${entity_kind}`)
	}
	if (typeof entity_id !== "string" || !Object.hasOwn(Registry[entity_kind], entity_id)) {
		throw new Error(`Неизвестный ID ${entity_kind}: ${entity_id}`)
	}
	const definition = Registry[entity_kind][entity_id]
	validateEntityIcons(definition)
	return definition
}

/**
 * Разрешает defined-ссылку либо возвращает dynamic-определение без изменения оригинала.
 * @param {string} entity_kind Вид сущности.
 * @param {Object} instance Ссылка или полная сущность.
 * @returns {Object} Определение сущности.
 */
export function resolveEntity(entity_kind, instance) {
	if (!Object.hasOwn(Registry, entity_kind)) {
		throw new Error(`Неизвестный вид сущности: ${entity_kind}`)
	}
	if (!instance || typeof instance !== "object" || Array.isArray(instance)) {
		throw new Error(`Ожидалась запись сущности ${entity_kind}`)
	}
	if (entity_kind === "event") {
		if (Object.hasOwn(instance, "event") === Object.hasOwn(instance, "event_id")) {
			throw new Error("Событие должно содержать ровно одно из event и event_id")
		}
		if (Object.hasOwn(instance, "event_id")) {
			return getDefinition(entity_kind, instance.event_id)
		}
		const definition = instance.event
		if (!definition || typeof definition.id !== "string" || !Array.isArray(definition.tags)) {
			throw new Error("Некорректное dynamic-определение события")
		}
		validateEntityIcons(definition)
		return definition
	}
	if (entity_kind === "job" && !["permanent", "temporary"].includes(instance.mode)) {
		throw new Error("Неизвестный mode работы")
	}
	const is_dynamic = entity_kind === "job"
		? instance.mode === "temporary"
		: entity_kind !== "building" && Object.hasOwn(instance, "tags")
	if (is_dynamic) {
		if (typeof instance.id !== "string" || !Array.isArray(instance.tags)) {
			throw new Error(`Некорректное dynamic-определение ${entity_kind}`)
		}
		validateEntityIcons(instance)
		return instance
	}
	return getDefinition(entity_kind, instance.id)
}

/**
 * Проверяет один тег; all соответствует любой сущности.
 * @param {Object} entity Разрешённое определение.
 * @param {string} tag Искомый тег.
 * @returns {boolean} Совпадение.
 */
export function hasTag(entity, tag) {
	if (typeof tag !== "string" || !entity || !Array.isArray(entity.tags)) {
		throw new Error("Для поиска необходимы строковый tag и массив tags определения")
	}
	return tag === "all" || entity.tags.includes(tag)
}
