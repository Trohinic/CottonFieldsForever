import { ModifierDefinitions } from "../src/core/content/catalogs.js"
import { isPrimitiveVisible } from "../src/utils/primitive_visibility.js"

const code = (name, initial = []) => ({ name, type: "code", initial })
const number = (name, initial, optional = false) => ({
	name,
	type: "number",
	initial,
	optional,
})
const text = (name) => ({ name, type: "text", initial: "" })
const common = [
	text("id"),
	text("name"),
	{ ...text("description"), type: "multiline" },
	{ name: "tags", type: "tags", initial: [] },
	{ name: "icon", type: "icons", initial: [] },
]

export const optionFields = [
	...common.filter((field) => field.name !== "tags"),
	{ name: "no_tooltip", type: "boolean", initial: true },
	code("conditions"),
	code("is_visible_conditions"),
	code("effects"),
]
export const kinds = {
	job: {
		title: "Работы",
		prefix: "job_",
		file: "jobs.json",
		exportName: "Jobs",
		fields: [
			...common,
			{
				name: "mode",
				type: "select",
				initial: "permanent",
				choices: ["permanent", "temporary"],
			},
			number("base_capacity", -1),
			number("production_required", undefined, true),
			code("per_slave_effects"),
			code("per_slave_modifiers"),
			code("on_complete_effects"),
		],
	},
	building: {
		title: "Здания",
		prefix: "bld_",
		file: "buildings.json",
		exportName: "Buildings",
		fields: [
			...common,
			number("cost_money", 0),
			number("cost_production", 1),
			number("base_max_amount", -1),
			code("job_ids"),
			code("is_visible_conditions"),
			code("construction_conditions"),
			code("upkeep_effects"),
			code("modifiers"),
			code("on_turn_effects"),
			code("on_construction_finished_effects"),
		],
	},
	active_status: {
		title: "Статусы",
		prefix: "sts_",
		file: "statuses.json",
		exportName: "Statuses",
		fields: [
			...common,
			{ name: "is_visible", type: "boolean", initial: true },
			number("turns_left", -1),
			code("modifiers"),
			code("on_turn_effects"),
			code("on_expire_effects"),
		],
	},
	decision: {
		title: "Решения",
		prefix: "dcsn_",
		file: "decisions.json",
		exportName: "Decisions",
		fields: [
			...common,
			number("base_cooldown", 0),
			number("max_uses", -1),
			code("is_visible_conditions"),
			code("take_conditions"),
			code("take_effects"),
		],
	},
	event: {
		title: "События",
		prefix: "evnt_",
		file: "events.json",
		exportName: "Events",
		fields: [
			...common,
			number("weight", 1),
			number("base_cooldown", 0),
			number("grace_change", 0),
			number("max_uses", -1),
			code("conditions"),
			{ name: "options", type: "options", initial: [] },
		],
	},
}

export function defaults(fields) {
	return Object.fromEntries(
		fields
			.filter((field) => field.initial !== undefined)
			.map((field) => [field.name, structuredClone(field.initial)]),
	)
}
export function newOption(index = 1) {
	return { ...defaults(optionFields), id: `opt_${index}` }
}
export function newEntity(kind) {
	return {
		...defaults(kinds[kind].fields),
		id: kinds[kind].prefix,
		...(kind === "event" ? { options: [newOption()] } : {}),
	}
}

export const templates = {}
function template(type, fields) {
	templates[type] = {
		type,
		is_visible: isPrimitiveVisible({ type }, ModifierDefinitions),
		...fields,
	}
}
for (const suffix of ["Money", "Stress", "Grace", "Slaves"])
	template(`effct_change${suffix}`, { mode: "add", amount: 0 })
for (const suffix of ["JobProgress", "StatusDuration", "DecisionCooldown"])
	template(`effct_change${suffix}`, { tag: "all", mode: "add", amount: 0 })
template("effct_changeStatusVisibility", { tag: "all", visibility: true })
template("effct_addBuilding", { definition_id: "bld_", amount: 1 })
template("effct_startConctruction", { id: "bld_" })
for (const [type, prefix] of [
	["Job", "job_"],
	["Status", "sts_"],
	["Decision", "dcsn_"],
	["EventToQueue", "evnt_"],
])
	template(`effct_add${type}`, { definition_id: prefix })
template("effct_assignFreeSlaves", { tag: "all", amount: -1 })
template("effct_setStatusDuration", { tag: "all", turns_left: 1 })
template("effct_setDecisionCooldown", { tag: "all", cooldown: 0 })
template("effct_removeBuilding", { tag: "all", amount: 1 })
for (const type of ["Job", "Status", "Decision"])
	template(`effct_remove${type}`, { tag: "all" })
template("effct_setFlag", { flag: "", value: true })
template("effct_setData", { key: "", value: null })
template("effct_changeData", { key: "", mode: "add", amount: 0 })
template("effct_randomChance", { chance: 50, success: [], failure: [] })
template("effct_randomList", { options: [{ weight: 1, effects: [] }] })
template("effct_if", {
	condition: { type: "cond_moneyAtLeast", is_visible: true, amount: 0 },
	then: [],
	else: [],
})
for (const type of ["any", "all"]) template(`cond_${type}`, { conditions: [] })
template("cond_not", {
	condition: { type: "cond_moneyAtLeast", is_visible: true, amount: 0 },
})
for (const resource of ["money", "slaves", "stress", "grace"])
	for (const comparison of ["AtLeast", "Below"])
		template(`cond_${resource}${comparison}`, { amount: 0 })
for (const comparison of ["Is", "AtLeast", "Below"])
	template(`cond_year${comparison}`, { year: 1800 })
template("cond_seasonIs", { season: "Winter" })
template("cond_monthIs", { month: "January" })
for (const type of ["Building", "Status", "Job"])
	template(`cond_has${type}`, { tag: "all" })
template("cond_hasBuildingsAtLeast", { tag: "all", amount: 1 })
template("cond_jobHasSlavesAtLeast", { tag: "all", amount: 1 })
template("cond_hasFlag", { flag: "" })
for (const comparison of ["Is", "AtLeast", "Below"])
	template(`cond_data${comparison}`, { key: "", value: 0 })
template("cond_eventOptionIs", { definition_id: "evnt_", option_id: "opt_" })
template("cond_eventOccurred", { definition_id: "evnt_" })
template("cond_eventOccurredAtLeastAgo", { definition_id: "evnt_", turns: 1 })
export function refreshModifierTemplates() {
	for (const type of Object.keys(templates))
		if (type.startsWith("modf_")) delete templates[type]
	for (const [type, definition] of Object.entries(ModifierDefinitions))
		template(type, {
			...(definition.requires_tag ? { tag: "all" } : {}),
			mode: "add",
			amount: 0,
		})
}
refreshModifierTemplates()
