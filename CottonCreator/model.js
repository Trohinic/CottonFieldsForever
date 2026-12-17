import { Registry } from "../src/core/registry.js"
import { validateJobDefinition } from "../src/validation/jobs.js"
import { validateBuildingDefinition } from "../src/validation/buildings.js"
import { validateStatusDefinition } from "../src/validation/statuses.js"
import { validateDecisionDefinition } from "../src/validation/decisions.js"
import { validateEventDefinition } from "../src/validation/events.js"
import { kinds } from "./schema.js"

export function useCatalogs(catalogs) {
	for (const kind of Object.keys(kinds)) Registry[kind] = catalogs[kind]
}

export function validateEntity(catalogs, kind, entity) {
	const spec = kinds[kind]
	if (!spec) throw new Error("Неизвестный kind")
	if (
		!entity ||
		typeof entity.id !== "string" ||
		!entity.id.startsWith(spec.prefix) ||
		!/^[a-zA-Z0-9_]+$/.test(entity.id) ||
		entity.id.length <= spec.prefix.length
	)
		throw new Error(
			`id: после ${spec.prefix} укажите имя из латинских букв, цифр и _`,
		)
	if (kind === "event")
		for (const option of entity.options ?? []) {
			if (!/^opt_[a-zA-Z0-9_]+$/.test(option.id))
				throw new Error("options.id: после opt_ укажите имя")
		}
	useCatalogs(catalogs)
	const validators = {
		job: (value) => validateJobDefinition(value, value.mode),
		building: validateBuildingDefinition,
		active_status: validateStatusDefinition,
		decision: validateDecisionDefinition,
		event: validateEventDefinition,
	}
	validators[kind](entity)
}

const referenceKeys = new Set([
	"id",
	"definition_id",
	"building_id",
	"job_ids",
	"event_id",
	"intro_event_id",
])
function isReference(key, value, id) {
	return referenceKeys.has(key) && value === id
}
export function rewriteReferences(value, oldId, newId, key = "") {
	if (typeof value === "string") {
		if (isReference(key, value, oldId)) return newId
		if (key === "name" || key === "description")
			return value.replace(
				/\[([^\];\n]+)(;[^\]\n]*)?\]/g,
				(match, id, label = "") =>
					id === oldId ? `[${newId}${label}]` : match,
			)
		return value
	}
	if (Array.isArray(value))
		return value.map((entry) => rewriteReferences(entry, oldId, newId, key))
	if (value && typeof value === "object")
		return Object.fromEntries(
			Object.entries(value).map(([field, entry]) => [
				field,
				rewriteReferences(entry, oldId, newId, field),
			]),
		)
	return value
}

export function referencesTo(catalogs, id, supplements = {}) {
	const results = []
	function visit(value, key, path, owner) {
		if (typeof value === "string") {
			const markup =
				(key === "name" || key === "description") &&
				[...value.matchAll(/\[([^\];\n]+)(?:;[^\]\n]*)?\]/g)].some(
					(match) => match[1] === id,
				)
			if (isReference(key, value, id) || markup)
				results.push(`${owner} → ${path}`)
		} else if (Array.isArray(value))
			value.forEach((entry, index) =>
				visit(entry, key, `${path}[${index}]`, owner),
			)
		else if (value && typeof value === "object")
			for (const [field, entry] of Object.entries(value))
				visit(entry, field, path ? `${path}.${field}` : field, owner)
	}
	for (const catalog of Object.values(catalogs))
		for (const entity of Object.values(catalog)) {
			if (entity.id === id) continue
			visit(entity, "", "", entity.id)
		}
	for (const [owner, value] of Object.entries(supplements))
		visit(value, "", "", owner)
	return results
}

export function applyAction(source, request) {
	const catalogs = structuredClone(source)
	const { action, kind, originalId, entity, id } = request
	if (!Object.hasOwn(kinds, kind)) throw new Error("Неизвестный kind")
	const catalog = catalogs[kind]
	if (action === "save") {
		if (!entity || typeof entity.id !== "string")
			throw new Error("Не задана сущность")
		if (originalId && !Object.hasOwn(catalog, originalId))
			throw new Error("Сущность уже удалена")
		if (
			entity.id !== originalId &&
			Object.values(catalogs).some((items) =>
				Object.hasOwn(items, entity.id),
			)
		)
			throw new Error(`id уже существует: ${entity.id}`)
		if (originalId)
			catalogs[kind] = Object.fromEntries(
				Object.entries(catalog).map(([key, value]) =>
					key === originalId ? [entity.id, entity] : [key, value],
				),
			)
		else
			Object.defineProperty(catalog, entity.id, {
				value: entity,
				enumerable: true,
				writable: true,
				configurable: true,
			})
		if (originalId && originalId !== entity.id)
			for (const kind of Object.keys(kinds))
				catalogs[kind] = rewriteReferences(
					catalogs[kind],
					originalId,
					entity.id,
				)
		validateEntity(catalogs, kind, catalogs[kind][entity.id])
	} else if (action === "delete") {
		if (!Object.hasOwn(catalog, id)) throw new Error("Сущность уже удалена")
		delete catalog[id]
	} else if (action === "restore") {
		if (
			!entity ||
			typeof entity.id !== "string" ||
			Object.hasOwn(catalog, entity.id)
		)
			throw new Error("Нельзя восстановить: ID уже занят")
		const entries = Object.entries(catalog)
		entries.splice(
			Math.max(
				0,
				Math.min(entries.length, request.index ?? entries.length),
			),
			0,
			[entity.id, entity],
		)
		catalogs[kind] = Object.fromEntries(entries)
		validateEntity(catalogs, kind, catalogs[kind][entity.id])
	} else throw new Error("Неизвестное действие")
	return catalogs
}
