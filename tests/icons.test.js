/** Проверки общего формата icon и его применения к определениям и эффектам. */
import test from "node:test"
import assert from "node:assert/strict"
import { accessSync } from "node:fs"
import { IconPaths } from "../src/content/icons.js"
import { validateIconList, validateEntityIcons } from "../src/validation/icons.js"
import { Registry, getDefinition, resolveEntity } from "../src/core/registry.js"
import { validateJobDefinition } from "../src/validation/jobs.js"
import { applyEffects } from "../src/systems/effects.js"
import { ScenarioState as GameState } from "./fixtures.js"
import { Jobs } from "../src/content/jobs.js"
import { BuildingExample } from "../src/content/buildings.js"
import { StatusExample } from "../src/content/statuses.js"
import { EventExample } from "../src/content/events.js"
import { DecisionExample } from "../src/content/decisions.js"

test("общий каталог указывает на существующие изображения", () => {
	for (const path of Object.values(IconPaths)) accessSync(new URL(`../public/icons/${path}`, import.meta.url))
})

test("нет иконок по умолчанию, порядок нескольких иконок сохраняется без изменения данных", () => {
	for (const value of [undefined, [], ["cotton"], ["cotton", "arrow_down", "cotton"]]) validateIconList(value)
	const definition = { icon: ["cotton", "arrow_down"], options: [{}, { icon: [] }] }
	const previous = structuredClone(definition)
	validateEntityIcons(definition)
	assert.deepEqual(definition, previous)
	for (const value of [null, "cotton", ["missing"], [1], ["constructor"], [""]]) assert.throws(() => validateIconList(value), /icon/)
	assert.throws(() => validateEntityIcons({ icons: ["cotton"] }), /icons/)
})

test("каталог работ и примеры остальных сущностей используют массив icon", () => {
	for (const definition of [...Object.values(Jobs), BuildingExample, StatusExample, EventExample, DecisionExample, ...EventExample.options]) {
		assert.ok(Array.isArray(definition.icon))
		validateEntityIcons(definition)
	}
})

test("defined и dynamic определения всех видов проверяют иконки без их копирования в ссылки", (context) => {
	for (const kind of Object.keys(Registry)) {
		const definition = { id: "icon_test", tags: [], icon: ["missing"] }
		Registry[kind][definition.id] = definition
		context.after(() => delete Registry[kind][definition.id])
		assert.throws(() => getDefinition(kind, definition.id), /icon/)
		definition.icon = []
		assert.equal(getDefinition(kind, definition.id), definition)
		if (kind !== "building") {
			const dynamic = { ...definition, mode: "temporary", icon: "cotton" }
			assert.throws(() => resolveEntity(kind, kind === "event" ? { id: "event-runtime", definition_id: definition.id, event: dynamic } : dynamic), /icon/)
		}
	}
})

test("проверка jobs допускает отсутствие icon и отклоняет строковый формат", () => {
	const definition = { ...Jobs.job_cotton_field }
	delete definition.icon
	validateJobDefinition(definition, "permanent")
	assert.throws(() => validateJobDefinition({ ...definition, icon: "cotton" }, "permanent"), /icon/)
})

test("неверная иконка ответа в невыбранной ветви останавливает эффекты до изменений", () => {
	const state = structuredClone(GameState)
	const previous = structuredClone(state)
	assert.throws(() => applyEffects(state, [
		{ type: "effct_changeMoney", mode: "add", amount: 10 },
		{ type: "effct_randomChance", chance: 0, success: [
			{ type: "effct_addEventToQueue", event: { id: "event", tags: [], options: [{ id: "answer", icon: ["missing"] }] } },
		], failure: [] },
	]), /icon/)
	assert.deepEqual(state, previous)
})
