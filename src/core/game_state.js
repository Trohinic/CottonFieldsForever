/**
 * Единственный изменяемый объект прохождения. Не содержит определений defined-сущностей,
 * DOM, функций и вычисляемых показателей. Загружается изменением полей того же объекта.
 * Новые технические поля сохраняются вместе с игровыми фактами.
 */

/**
 * @typedef {Object} GameStateData
 * @property {number} turn Число месяцев после января 1800.
 * @property {number} money Деньги в целых центах; долг допустим.
 * @property {number} slaves Число рабов, не меньше нуля; превышение жилья допустимо.
 * @property {number} stress Целое число от 0 до 100.
 * @property {number} grace Целое число от -100 до 100.
 * @property {Object[]} jobs Defined-ссылки и dynamic-определения работ с изменяемыми полями.
 * @property {number} jobs_created Общее количество созданных работ, включая стартовые; не уменьшается.
 * @property {{id: string, amount: number}[]} buildings Количество построенных зданий каждого вида.
 * @property {Object[]} decisions Экземпляры defined/dynamic решений: cooldown, uses, used_this_turn.
 * @property {Object[]} event_queue Упорядоченные записи {event_id} либо {event}; первая показана игроку.
 * @property {Object[]} active_statuses Независимые экземпляры статусов, новые первыми; ID могут повторяться, turns_left = -1 означает бессрочность.
 * @property {string[]} flags Уникальные истинные флаги.
 * @property {Object<string, *>} data Произвольные сериализуемые данные контента.
 * @property {Object[]} event_history Записи {event_id|event, turn, option_id} после выбора игрока.
 * @property {{seed: number, value: number}} random_state Начальный сид и текущее состояние генератора.
 * @property {string} phase player, compute либо events; окончание игры определяется по дате.
 */

/**
 * Факты прохождения; исходные игровые числа сохранены, новые поля описывают служебное состояние.
 * @type {GameStateData}
 */
export const GameState = {
	turn: 0,
	money: 1200,
	slaves: 10,
	stress: 20,
	grace: -20,

	jobs: [{ id: "job_cotton_field", mode: "permanent", assigned_slaves: 0 }],
	buildings: [
		{ id: "bld_cotton_field", amount: 1 },
		{ id: "bld_slave_shack", amount: 1 },
	],
	decisions: [],
	event_queue: [],
	active_statuses: [],

	flags: [],
	data: {},
	event_history: [],

	// Нули заменяются инициализацией генератора при новой игре; Math.random в движке не используется.
	random_state: { seed: 0, value: 0 },
	phase: "player",
	jobs_created: 1,
}
