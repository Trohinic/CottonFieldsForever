/** Определения решений с префиксом dcsn_: видимость, доступность, ограничения и мгновенные эффекты. */

/** Каталог defined-решений по ID; автор наполняет его позднее. */
export const Decisions = {}

/** Пример структуры решения; флаг иллюстрирует эффект, кулдаун — формат данных, стартовый контент не задаётся. */
export const DecisionExample = {
	id: "dcsn_inspect_fields",
	icon: [],
	name: "Inspect Fields",
	description: "Inspect the plantation fields.",
	tags: ["field", "inspection"],
	is_visible_conditions: [],
	take_conditions: [],
	base_cooldown: 12,
	max_uses: -1, // -1 — неограниченное число использований.
	take_effects: [{ type: "effct_setFlag", flag: "fields_inspected", value: true }],
}
