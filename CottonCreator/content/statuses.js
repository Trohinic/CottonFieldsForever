/** Определения статусов: срок, видимость, модификаторы, месячные эффекты и эффекты естественного истечения. */

/** Каталог defined-статусов по ID; начальная вместимость зарегистрирована, пример погоды — нет. */
export const Statuses = {
    sts_starting_housing: {
        id: "sts_starting_housing",
        name: "Начальная вместимость",
        description: "Базовые 20 мест на плантации.",
        tags: [
            "starting",
        ],
        is_visible: false,
        turns_left: -1,
        modifiers: [
            {
                type: "modf_maxSlaves",
                mode: "add",
                amount: 20,
            },
        ],
        on_turn_effects: [],
        on_expire_effects: [],
    },
    sts_event_cotton_owlets: {
        id: "sts_event_cotton_owlets",
        name: "Борьба с совками",
        description: "",
        tags: [
            "negative",
            "insects",
        ],
        icon: [
            "cotton",
            "arrow_down",
        ],
        is_visible: true,
        turns_left: 5,
        modifiers: [
            {
                type: "modf_jobEfficiency",
                tag: "cotton",
                mode: "add_procent",
                amount: -10,
            },
        ],
        on_turn_effects: [],
        on_expire_effects: [],
    },
    sts_giant_pumpkin_bad_slaves_poisoning: {
        id: "sts_giant_pumpkin_bad_slaves_poisoning",
        name: "Отравление тыквой",
        description: "Понос мешает трудоспособности",
        tags: [
            "poisoning",
            "negative",
            "slave",
            "effeciency",
        ],
        icon: [
            "power",
            "arrow_down",
        ],
        is_visible: true,
        turns_left: 1,
        modifiers: [
            {
                type: "modf_jobEfficiency",
                tag: "all",
                mode: "add_procent",
                amount: -10,
            },
        ],
        on_turn_effects: [],
        on_expire_effects: [],
    },
}

/** Пример однократного месячного статуса; числовая сила условная. Тот же формат допустим для dynamic-статуса. */
export const StatusExample = {
	id: "sts_drought",
	icon: ["cotton", "arrow_down"],
	name: "Drought",
	description: "Reduces cotton field efficiency for the next month.",
	tags: ["weather", "drought", "negative"],
	is_visible: true,
	turns_left: 1, // -1 — бессрочно; экземпляр хранит оставшуюся длительность.
	modifiers: [
		{
			type: "modf_jobEfficiency",
			tag: "cotton",
			mode: "multiply",
			amount: 0.8,
		},
	],
	on_turn_effects: [],
	on_expire_effects: [],
}
