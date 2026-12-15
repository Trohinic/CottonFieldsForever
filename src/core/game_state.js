/**
 * Единственный изменяемый объект прохождения. Не содержит определений defined-сущностей,
 * DOM, функций и вычисляемых показателей. Загружается изменением полей того же объекта.
 * Новые технические поля сохраняются вместе с игровыми фактами.
 */

import { createEntityIdentity } from "./entity_ids.js"

/**
 * @typedef {Object} GameStateData
 * @property {number} turn Число месяцев после января 1800.
 * @property {number} money Деньги в целых центах; долг допустим.
 * @property {number} slaves Число рабов, не меньше нуля; превышение жилья допустимо.
 * @property {number} stress Целое число от 0 до 100.
 * @property {number} grace Целое число от -100 до 100.
 * @property {Object[]} jobs Defined-ссылки и dynamic-определения работ с изменяемыми полями.
 * @property {number} id_counter Общий счётчик созданных runtime-сущностей; не уменьшается.
 * @property {{id: string, definition_id: string, amount: number}[]} buildings Количество построенных зданий каждого вида.
 * @property {{id: string, cooldown: number, uses: number, used_this_turn: boolean}[]} decisions Счётчики решений по ID определения; запись создаётся при использовании или изменении кулдауна.
 * @property {Object[]} event_queue Упорядоченные записи {id, definition_id} с необязательным полным event; первая показана игроку.
 * @property {Object[]} active_statuses Независимые экземпляры статусов, новые первыми; уникальные id и исходные definition_id, turns_left = -1 означает бессрочность.
 * @property {string[]} flags Уникальные истинные флаги.
 * @property {Object<string, *>} data Произвольные сериализуемые данные контента.
 * @property {Object[]} event_history Записи {id, definition_id, tags?, turn, option_id} без определения события; dynamic сохраняет теги.
 * @property {{seed: number, value: number}} random_state Начальный сид и текущее состояние генератора.
 * @property {string} phase player, compute либо events; окончание игры определяется по дате.
 */

/**
 * Факты прохождения; исходные игровые числа сохранены, новые поля описывают служебное состояние.
 * @type {GameStateData}
 */
export const GameState = createInitialState()

/**
 * Создаёт начальное состояние с учётом всех трёх стартовых runtime-записей в счётчике.
 * @returns {GameStateData} Новое независимое состояние.
 */
export function createInitialState() {
	const state = {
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

		// Нули заменяются инициализацией генератора при новой игре; Math.random в движке не используется.
		random_state: { seed: 0, value: 0 },
		phase: "player",
		id_counter: 0,
	}
	state.jobs.push({ ...createEntityIdentity(state, "job_cotton_field"), mode: "permanent", assigned_slaves: 0 })
	state.buildings.push({ ...createEntityIdentity(state, "bld_cotton_field"), amount: 1 })
	state.buildings.push({ ...createEntityIdentity(state, "bld_slave_shack"), amount: 1 })
	return state
}
