/** Определения зданий: только данные, условия, эффекты и модификаторы. Пустой каталог отделён от учебного примера. */

/** Каталог defined-зданий по ID; наполняется автором позднее, примеры сюда не включены. */
export const Buildings = {}

/** Пример хлопкового поля. Цена, производство и содержание — условные числа для формы данных, не утверждённый баланс. */
export const BuildingExample = {
	id: "bld_cotton_field",
	icon: ["cotton_field"],
	name: "Cotton Field",
	description: "Adds ten places to the shared cotton field job.",
	tags: ["field", "cotton"],
	is_visible_conditions: [],
	build_conditions: [],
	cost_money: 1000,
	cost_production: 100,
	upkeep_effects: [{ type: "effct_changeMoney", mode: "add", amount: -10 }],
	max_amount: -1, // -1 означает отсутствие индивидуального лимита; общий лимит действует всегда.
	job_ids: ["job_cotton_field"], // Общие работы, существующие при наличии хотя бы одного источника.
	modifiers: [
		{ type: "modf_jobCapacity", tag: "cotton", mode: "add", amount: 10 },
	],
	on_turn_effects: [],
	on_build_effects: [],
}
