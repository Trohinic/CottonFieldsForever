/** Каталог defined-зданий. Цена 100 долларов, производство 2000 и содержание 1 доллар — временный авторский баланс. */

/** Десять видов зданий; определения содержат только данные. */
export const Buildings = {
	bld_cotton_field: {
		id: "bld_cotton_field",
		icon: ["cotton_field"],
		name: "Хлопковые поля",
		description:
			"Основной источник дохода плантации. \n\n Добавляет 10 мест к общей работе «Хлопковые поля»",
		tags: ["field", "cotton"],
		is_visible_conditions: [],
		construction_conditions: [],
		cost_money: 10000,
		cost_production: 2000,
		upkeep_effects: [
			{
				type: "effct_changeMoney",
				mode: "add",
				amount: -100,
			},
		],
		base_max_amount: -1,
		job_ids: ["job_cotton_field"],
		modifiers: [
			{
				type: "modf_jobCapacity",
				tag: "cotton",
				mode: "add",
				amount: 10,
			},
		],
		on_turn_effects: [],
		on_construction_finished_effects: [],
	},
	bld_corn_field: {
		id: "bld_corn_field",
		icon: ["corn_field"],
		name: "Кукурузные поля",
		description:
			"Желтое золото. На самом деле любое золото желтое, но это ещё можно есть \n\nДобавляет 10 мест к общей работе «Кукурузные поля»",
		tags: ["field", "corn"],
		is_visible_conditions: [{ type: "cond_hasFlag", flag: "corn_master" }],
		construction_conditions: [],
		cost_money: 10000,
		cost_production: 2000,
		upkeep_effects: [
			{
				type: "effct_changeMoney",
				mode: "add",
				amount: -100,
			},
		],
		base_max_amount: -1,
		job_ids: ["job_corn_field"],
		modifiers: [
			{
				type: "modf_jobCapacity",
				tag: "corn",
				mode: "add",
				amount: 10,
			},
		],
		on_turn_effects: [],
		on_construction_finished_effects: [],
	},
	bld_coffee_field: {
		id: "bld_coffee_field",
		icon: ["coffee_field"],
		name: "Кофейные поля",
		description:
			"Источни энергии, горькости и проблем со сноим. \n\n Добавляет 10 мест к общей работе «Кофейные поля».",
		tags: ["field", "coffee"],
		is_visible_conditions: [],
		construction_conditions: [],
		cost_money: 10000,
		cost_production: 2000,
		upkeep_effects: [
			{
				type: "effct_changeMoney",
				mode: "add",
				amount: -100,
			},
		],
		base_max_amount: -1,
		job_ids: ["job_coffee_field"],
		modifiers: [
			{
				type: "modf_jobCapacity",
				tag: "coffee",
				mode: "add",
				amount: 10,
			},
		],
		on_turn_effects: [],
		on_construction_finished_effects: [],
	},
	bld_tobacco_field: {
		id: "bld_tobacco_field",
		icon: ["tobacco_field"],
		name: "Табачные поля",
		description: "Добавляет 5 мест к общей работе «Табачные поля».",
		tags: ["field", "tobacco"],
		is_visible_conditions: [],
		construction_conditions: [],
		cost_money: 10000,
		cost_production: 2000,
		upkeep_effects: [
			{
				type: "effct_changeMoney",
				mode: "add",
				amount: -100,
			},
		],
		base_max_amount: -1,
		job_ids: ["job_tobacco_field"],
		modifiers: [
			{
				type: "modf_jobCapacity",
				tag: "tobacco",
				mode: "add",
				amount: 5,
			},
		],
		on_turn_effects: [],
		on_construction_finished_effects: [],
	},
	bld_watermelon_field: {
		id: "bld_watermelon_field",
		icon: ["unknown"],
		name: "Арбузные поля",
		description: "Добавляет 10 мест к общей работе «Арбузные поля».",
		tags: ["field", "watermelon"],
		is_visible_conditions: [],
		construction_conditions: [],
		cost_money: 10000,
		cost_production: 2000,
		upkeep_effects: [
			{
				type: "effct_changeMoney",
				mode: "add",
				amount: -100,
			},
		],
		base_max_amount: -1,
		job_ids: ["job_watermelon_field"],
		modifiers: [
			{
				type: "modf_jobCapacity",
				tag: "watermelon",
				mode: "add",
				amount: 10,
			},
		],
		on_turn_effects: [],
		on_construction_finished_effects: [],
	},
	bld_church: {
		id: "bld_church",
		icon: ["church"],
		name: "Церковь",
		description:
			"Снижает прирост стресса и вес событий с тегом riot вдвое.",
		tags: ["church"],
		is_visible_conditions: [],
		construction_conditions: [],
		cost_money: 10000,
		cost_production: 2000,
		upkeep_effects: [
			{
				type: "effct_changeMoney",
				mode: "add",
				amount: -100,
			},
		],
		base_max_amount: 1,
		job_ids: [],
		modifiers: [
			{
				type: "modf_stressGain",
				mode: "multiply",
				amount: 0.5,
			},
			{
				type: "modf_eventWeight",
				tag: "riot",
				mode: "multiply",
				amount: 0.5,
			},
		],
		on_turn_effects: [],
		on_construction_finished_effects: [],
	},
	bld_slave_shack: {
		id: "bld_slave_shack",
		icon: ["slave_shack"],
		name: "Хижина раба",
		description: "Увеличивает вместимость жилья на 10.",
		tags: ["housing", "slave_shack"],
		is_visible_conditions: [],
		construction_conditions: [],
		cost_money: 10000,
		cost_production: 2000,
		upkeep_effects: [
			{
				type: "effct_changeMoney",
				mode: "add",
				amount: -100,
			},
		],
		base_max_amount: -1,
		job_ids: [],
		modifiers: [
			{
				type: "modf_maxSlaves",
				mode: "add",
				amount: 10,
			},
		],
		on_turn_effects: [],
		on_construction_finished_effects: [],
	},
	bld_stables: {
		id: "bld_stables",
		icon: ["stables"],
		name: "Конюшни",
		description: "Добавляет 1 мест к общей работе «Конюшни».",
		tags: ["stables"],
		is_visible_conditions: [],
		construction_conditions: [],
		cost_money: 10000,
		cost_production: 2000,
		upkeep_effects: [
			{
				type: "effct_changeMoney",
				mode: "add",
				amount: -100,
			},
		],
		base_max_amount: 5,
		job_ids: ["job_stables"],
		modifiers: [
			{
				type: "modf_jobCapacity",
				tag: "stables",
				mode: "add",
				amount: 1,
			},
		],
		on_turn_effects: [],
		on_construction_finished_effects: [],
	},
	bld_forge: {
		id: "bld_forge",
		icon: ["unknown"],
		name: "Кузня",
		description: "Добавляет 1 мест к общей работе «Кузня».",
		tags: ["forge"],
		is_visible_conditions: [],
		construction_conditions: [],
		cost_money: 10000,
		cost_production: 2000,
		upkeep_effects: [
			{
				type: "effct_changeMoney",
				mode: "add",
				amount: -100,
			},
		],
		base_max_amount: 2,
		job_ids: ["job_forge"],
		modifiers: [
			{
				type: "modf_jobCapacity",
				tag: "forge",
				mode: "add",
				amount: 1,
			},
		],
		on_turn_effects: [],
		on_construction_finished_effects: [],
	},
	bld_overseer: {
		id: "bld_overseer",
		icon: ["unknown"],
		name: "Хижина надсмотрщика",
		description: "Добавляет 1 мест к общей работе «Хижина надсмотрщика».",
		tags: ["overseer"],
		is_visible_conditions: [],
		construction_conditions: [],
		cost_money: 10000,
		cost_production: 2000,
		upkeep_effects: [
			{
				type: "effct_changeMoney",
				mode: "add",
				amount: -100,
			},
		],
		base_max_amount: 5,
		job_ids: ["job_overseer"],
		modifiers: [
			{
				type: "modf_jobCapacity",
				tag: "overseer",
				mode: "add",
				amount: 1,
			},
		],
		on_turn_effects: [],
		on_construction_finished_effects: [],
	},
}

/** Независимый пример схемы; изменения примера не меняют рабочий каталог. */
export const BuildingExample = structuredClone(Buildings.bld_cotton_field)
