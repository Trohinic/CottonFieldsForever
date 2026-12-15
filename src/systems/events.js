/**
 * Не более одного случайного события за месяц с базовым шансом 41%, FIFO-очередь и выбор игрока.
 * Эффекты могут добавлять дополнительные события, включая повторы. uses/cooldown вычисляются по истории.
 * Очередь блокирует обычные команды. История записывается только после завершённого выбора.
 */

import { createEntityIdentity } from "../core/entity_ids.js"
import { Registry, resolveEntity } from "../core/registry.js"
import { GameRules } from "../core/constants.js"
import {
	validateEventAddition,
	validateEventDefinition,
} from "../validation/events.js"
import { getCalendarDate, getGameEndTurn } from "../utils/other.js"
import { rollChance, chooseWeighted } from "../utils/random.js"
import { checkConditions } from "./conditions.js"
import { calculateModifiedValue } from "./modifiers.js"
import { applyEffects } from "./effects.js"

/** @typedef {import("../core/game_state.js").GameStateData} GameStateData */

/**
 * Создаёт факт завершённого выбора без определения события.
 * @param {Object} instance Запись очереди {id, definition_id, event?}.
 * @param {number} turn Ход выбора.
 * @param {string} option_id Выбранный ответ.
 * @returns {Object} Запись истории; dynamic сохраняет только копию тегов.
 */
export function createEventHistoryEntry(instance, turn, option_id) {
	const entry = {
		id: instance.id,
		definition_id: instance.definition_id,
		turn,
		option_id,
	}
	if (Object.hasOwn(instance, "event")) entry.tags = [...instance.event.tags]
	return entry
}

/**
 * Отбирает события по условиям, cooldown и max_uses, делает один бросок 41% и взвешенный выбор; при отсутствии положительных весов ничего не добавляет.
 * @param {GameStateData} state Состояние и генератор случайности.
 * @returns {void}
 */
export function generateRandomEvent(state) {
	getCalendarDate(state.turn)
	if (state.turn >= getGameEndTurn()) return
	const candidates = []
	for (const definition_id of Object.keys(Registry.event)) {
		const event = validateEventAddition({ definition_id })
		if (!event.tags.includes("random")) continue
		const usage = getEventUsage(state, event)
		if (
			usage.cooldown > 0 ||
			(event.max_uses !== -1 && usage.uses >= event.max_uses)
		)
			continue
		if (!checkConditions(state, event.conditions, { source: event, event }))
			continue
		const weight = calculateEventWeight(state, event)
		if (weight > 0) candidates.push({ definition_id, weight })
	}
	if (
		candidates.length === 0 ||
		!rollChance(state.random_state, GameRules.RANDOM_EVENT_CHANCE)
	)
		return
	const selected = chooseWeighted(state.random_state, candidates)
	enqueueEvent(state, { definition_id: selected.definition_id })
}

/**
 * Возвращает первое событие и видимые варианты с name, description и доступностью;
 * отсутствие безусловного ответа — ошибка контента.
 * @param {GameStateData} state Состояние для чтения.
 * @returns {Object|null} Модель окна или null.
 */
export function getCurrentEvent(state) {
	const instance = state.event_queue[0]
	if (!instance) return null
	const event = getQueuedDefinition(instance)
	const options = []
	for (const option of event.options) {
		const context = { source: event, event: instance, option }
		if (
			!checkConditions(state, option.is_visible_conditions ?? [], context)
		)
			continue
		options.push({
			id: option.id,
			icon: [...(option.icon ?? [])],
			name: option.name,
			description: option.description,
			no_tooltip: option.no_tooltip ?? true,
			is_available: checkConditions(
				state,
				option.conditions ?? [],
				context,
			),
		})
	}
	return {
		id: instance.id,
		definition_id: instance.definition_id,
		icon: [...(event.icon ?? [])],
		name: event.name,
		description: event.description,
		tags: [...event.tags],
		grace_change: event.grace_change ?? 0,
		options,
	}
}

/** Проверяет определение первой записи, в том числе согласованность исходного ID. */
function getQueuedDefinition(instance) {
	if (
		typeof instance.id !== "string" ||
		!instance.id ||
		typeof instance.definition_id !== "string" ||
		!instance.definition_id
	)
		throw new Error("Событие очереди должно содержать id и definition_id")
	const event = resolveEntity("event", instance)
	validateEventDefinition(event)
	if (event.id !== instance.definition_id)
		throw new Error(
			`Событие ${instance.definition_id}: id определения не совпадает с definition_id`,
		)
	return event
}

/**
 * Проверяет вариант первого события, применяет эффекты, записывает историю, затем убирает исходную запись очереди.
 * @param {GameStateData} state Состояние.
 * @param {string} option_id ID выбранного ответа; очередь задаёт само событие.
 * @returns {{success: boolean}} Недоступный ответ не изменяет состояние.
 */
export function chooseEventOption(state, option_id) {
	const instance = state.event_queue[0]
	if (!instance) return { success: false }
	getCalendarDate(state.turn)
	const event = getQueuedDefinition(instance)
	const option = event.options.find((entry) => entry.id === option_id)
	if (!option) return { success: false }
	const context = { source: event, event: instance, option }
	if (
		!checkConditions(state, option.is_visible_conditions ?? [], context) ||
		!checkConditions(state, option.conditions ?? [], context)
	)
		return { success: false }
	applyEffects(
		state,
		[
			...option.effects,
			{
				type: "effct_changeGrace",
				mode: "add",
				amount: event.grace_change ?? 0,
			},
		],
		context,
	)
	state.event_history.push(
		createEventHistoryEntry(instance, state.turn, option_id),
	)
	state.event_queue.shift()
	return { success: true }
}

/**
 * Вычисляет uses по числу завершённых событий с тем же ID и cooldown по дате последнего;
 * при отсутствии записей оба значения равны нулю. История и состояние не изменяются.
 * @param {GameStateData} state Состояние для чтения.
 * @param {Object} event Определение события с id и base_cooldown.
 * @returns {{uses: number, cooldown: number}} Производные ограничения события.
 */
export function getEventUsage(state, event) {
	getCalendarDate(state.turn)
	let uses = 0
	let latest_turn = null
	for (const entry of state.event_history) {
		if (entry.definition_id !== event.id) continue
		uses += 1
		latest_turn =
			latest_turn === null
				? entry.turn
				: Math.max(latest_turn, entry.turn)
	}
	return {
		uses,
		cooldown:
			latest_turn === null
				? 0
				: Math.max(0, event.base_cooldown - (state.turn - latest_turn)),
	}
}

/**
 * (weight + modf_eventWeightBonus) × поправки тегов × modf_eventWeight; без округления.
 * @param {GameStateData} state Состояние для чтения.
 * @param {Object} event Определение события.
 * @returns {number} Неотрицательный вес без округления.
 */
export function calculateEventWeight(state, event) {
	validateEventDefinition(event)
	const difficulty = calculateDifficulty(state.turn)
	if (
		!Number.isSafeInteger(state.grace) ||
		state.grace < GameRules.MIN_GRACE ||
		state.grace > GameRules.MAX_GRACE
	)
		throw new Error("grace: ожидалось целое от -100 до 100")
	const base = Math.max(
		0,
		event.weight +
			calculateModifiedValue(state, "modf_eventWeightBonus", event),
	)
	let factor = Math.max(
		0,
		calculateModifiedValue(state, "modf_eventWeight", event),
	)
	if (event.tags.includes("good")) factor *= 1 + state.grace / 200
	if (event.tags.includes("negative"))
		factor *= (1 - state.grace / 200) * (1 + 0.2 * difficulty)
	const weight = base * factor
	if (!Number.isFinite(weight))
		throw new Error(`Событие ${event.id}: вес должен быть конечным числом`)
	return weight
}

/**
 * Точка формулы плавного роста сложности по дате; не изменяет состояние.
 * @param {number} turn Текущий номер месяца.
 * @returns {number} Квадрат доли прохождения; 1 с декабря 1865.
 */
export function calculateDifficulty(turn) {
	getCalendarDate(turn)
	return Math.min(1, turn / (getGameEndTurn() - 1)) ** 2
}

/**
 * Добавляет событие в очередь, минуя ограничения случайного отбора.
 * @param {import("../core/game_state.js").GameStateData} state Изменяемое состояние.
 * @param {Object} event Ссылка {definition_id} либо {event}. Выдаёт {id, definition_id, event?} через общий счётчик; история сохраняет тот же id.
 * @param {import("../core/registry.js").EntityContext} [context] Источник операции.
 * @returns {void}
 */
export function enqueueEvent(state, event, context) {
	const definition = validateEventAddition(event)
	const entry = Object.hasOwn(event, "event")
		? { event: structuredClone(definition) }
		: {}
	Object.assign(entry, createEntityIdentity(state, definition.id))
	state.event_queue.push(entry)
}
