/** Каталоги defined-сущностей и разрешение ссылок. Примеры контента не регистрируются автоматически. */

import { Buildings } from "../content/buildings.js"
import { Jobs } from "../content/jobs.js"
import { Statuses } from "../content/statuses.js"
import { Decisions } from "../content/decisions.js"
import { Events } from "../content/events.js"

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
 * @property {Object} [turn_scope] Снимок источников месячного расчёта; отсутствует на ходу игрока.
 */

/**
 * Получает определение; неизвестные вид или ID являются ошибкой.
 * @param {string} entity_kind Вид сущности.
 * @param {string} entity_id ID определения.
 * @returns {Object} Определение.
 */
export function getDefinition(entity_kind, entity_id) {}

/**
 * Разрешает defined-ссылку либо возвращает dynamic-определение без изменения оригинала.
 * @param {string} entity_kind Вид сущности.
 * @param {Object} instance Ссылка или полная сущность.
 * @returns {Object} Определение сущности.
 */
export function resolveEntity(entity_kind, instance) {}

/**
 * Проверяет один тег; all соответствует любой сущности.
 * @param {Object} entity Разрешённое определение.
 * @param {string} tag Искомый тег.
 * @returns {boolean} Совпадение.
 */
export function hasTag(entity, tag) {}
