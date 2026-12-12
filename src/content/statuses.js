/** Определения статусов: срок, видимость, модификаторы, месячные эффекты и эффекты естественного истечения. */

/** Каталог defined-статусов по ID; пример не зарегистрирован. */
export const Statuses = {}

/** Пример однократного месячного статуса; числовая сила условная. Тот же формат допустим для dynamic-статуса. */
export const StatusExample = {
	id: "sts_drought",
	icon: ["cotton", "arrow_down"],
	name: "Drought",
	description: "Reduces cotton field efficiency for the next month.",
	tags: ["weather", "drought", "negative"],
	is_visible: true,
	turns_left: 1, // -1 — бессрочно; экземпляр хранит оставшуюся длительность.
	modifiers: [{ type: "modf_jobEfficiency", tag: "cotton", mode: "multiply", amount: 0.8 }],
	on_turn_effects: [],
	on_expire_effects: [],
}
