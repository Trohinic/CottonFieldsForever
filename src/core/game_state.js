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
 * @property {Object[]} jobs Постоянные ссылки и полные определения временных работ.
 * @property {{id: string, amount: number}[]} buildings Количество построенных зданий каждого вида.
 * @property {Object[]} decisions Экземпляры defined/dynamic решений: cooldown, uses, used_this_turn.
 * @property {Object[]} event_queue Упорядоченные записи {event_id} либо {event}; первая показана игроку.
 * @property {Object[]} active_statuses Экземпляры статусов с duration_turns и applied_turn.
 * @property {string[]} flags Уникальные истинные флаги.
 * @property {Object<string, *>} data Произвольные сериализуемые данные контента.
 * @property {Object[]} event_history Записи {event_id|event, turn, option_id} после выбора игрока.
 * @property {Object<string, {cooldown: number, uses: number}>} event_runtime Ограничения событий по ID.
 * @property {{seed: number, value: number}} random_state Начальный сид и текущее состояние генератора.
 * @property {number} next_job_number Сохраняемый счётчик для уникальных ID динамических работ.
 * @property {string} phase player, resolving, events либо finished; ограничивает команды интерфейса.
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

	jobs: [],
	buildings: [],
	decisions: [],
	event_queue: [],
	active_statuses: [],

	flags: [],
	data: {},
	event_history: [],

	event_runtime: {},
	// Нули заменяются инициализацией генератора при новой игре; Math.random в движке не используется.
	random_state: { seed: 0, value: 0 },
	next_job_number: 1,
	phase: "player",
}
