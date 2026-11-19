/** Формат постоянных работ и пример динамической стройки. Контент не содержит функций, формулы находятся в systems/jobs. */

/** Каталог defined-постоянных работ по ID; примеры не добавлены в каталог и в начальное состояние. */
export const Jobs = {}

/** Пример общей хлопковой работы: базовая вместимость нулевая, места дают здания, доход — 100 центов на раба до модификаторов. */
export const JobExample = {
	id: "job_cotton_field",
	name: "Cotton Field",
	description: "Picking cotton and selling it.",
	tags: ["field", "cotton", "permanent"],
	mode: "permanent",
	base_capacity: 0,
	per_slave_effects: [{ type: "effct_changeMoney", mode: "add", amount: 100 }],
	per_slave_modifiers: [],
}

/** Пример полной dynamic-стройки в GameState.jobs; ID, цена и требуемое производство в реальной игре задаются при запуске. */
export const ConstructionJobExample = {
	id: "job_construction_cotton_field_1",
	name: "Cotton Field construction",
	description: "Adds a cotton field after completion.",
	tags: ["construction", "temporary"],
	mode: "temporary",
	assigned_slaves: 0,
	base_capacity: -1, // Без собственного лимита; ограничение числом свободных рабов сохраняется.
	base_production: 1, // Пример базового производства одного раба; подлежит настройке.
	production_required: 100,
	production_gained: 0,
	building_id: "bld_cotton_field",
	paid_money: 1000, // Фактически уплаченная цена для возврата при отмене.
	per_slave_effects: [],
	per_slave_modifiers: [],
	on_complete_effects: [{ type: "effct_addBuilding", id: "bld_cotton_field", amount: 1 }],
}
