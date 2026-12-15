/** Правила календаря, числовых границ и сохранений. Баланс отделён от правил игры. */

/** Подтверждённые правила; месяцы нумеруются от 1, turn = 0 соответствует январю 1800. */
export const GameRules = {
	START_YEAR: 1800,
	START_MONTH: 1,
	END_YEAR: 1866,
	END_MONTH: 1,
	MONTHS_PER_YEAR: 12,
	MIN_STRESS: 0,
	MAX_STRESS: 100,
	FULL_EFFICIENCY_STRESS: 30,
	MIN_STRESS_CHANGE_FACTOR: 0.01,
	MIN_GRACE: -100,
	MAX_GRACE: 100,
	BASE_MAX_BUILDINGS: 5,
	RANDOM_EVENT_CHANCE: 41,
	CONSTRUCTION_REFUND_RATE: 0.5,
	SAVE_VERSION: 1,
	SAVE_KEY: "cotton_fields_forever_save",
	AUTOSAVE_KEY: "cotton_fields_forever_autosave",
}

/** Базы слотов, производства и жилья утверждены; остальные значения требуют настройки автором. */
export const Balance = {
	CONSTRUCTION_SLOTS: 1,
	BASE_PRODUCTION_PER_SLAVE: 10, // Единая база производства для всех работ.
	SLAVE_UPKEEP: 10, // Центы на одного раба в месяц.
	BASE_MAX_SLAVES: 20,
	SLAVE_PURCHASE_COST: 0,
	SLAVE_BIRTH_RATE: 0,
}
