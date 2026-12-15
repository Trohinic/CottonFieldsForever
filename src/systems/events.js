/**
 * Не более одного случайного события за месяц с базовым шансом 41%, FIFO-очередь и выбор игрока.
 * Эффекты могут добавлять дополнительные события, включая повторы. uses/cooldown вычисляются по истории.
 * Очередь блокирует обычные команды. История записывается только после завершённого выбора.
 */

import { createEntityIdentity } from "../core/entity_ids.js"
import { getDefinition } from "../core/registry.js"
import { validateEffect } from "../validation/effects.js"

/** @typedef {import("../core/game_state.js").GameStateData} GameStateData */

/**
 * Создаёт факт завершённого выбора без определения события.
 * @param {Object} instance Запись очереди {id, definition_id, event?}.
 * @param {number} turn Ход выбора.
 * @param {string} option_id Выбранный ответ.
 * @returns {Object} Запись истории; dynamic сохраняет только копию тегов.
 */
export function createEventHistoryEntry(instance, turn, option_id) {
	const entry = { id: instance.id, definition_id: instance.definition_id, turn, option_id }
	if (Object.hasOwn(instance, "event")) entry.tags = [...instance.event.tags]
	return entry
}

/**
 * Отбирает события по условиям, cooldown и max_uses, делает один бросок 41% и взвешенный выбор; при отсутствии положительных весов ничего не добавляет.
 * @param {GameStateData} state Состояние и генератор случайности.
 * @returns {void}
 */
export function generateRandomEvent(state) {}

/**
 * Возвращает первое событие и видимые варианты с name, description и доступностью;
 * отсутствие безусловного ответа — ошибка контента.
 * @param {GameStateData} state Состояние для чтения.
 * @returns {Object|null} Модель окна или null.
 */
export function getCurrentEvent(state) {}

/**
 * Проверяет вариант первого события, применяет эффекты, записывает историю, затем убирает исходную запись очереди.
 * @param {GameStateData} state Состояние.
 * @param {string} option_id ID выбранного ответа; очередь задаёт само событие.
 * @returns {void}
 */
export function chooseEventOption(state, option_id) {}

/**
 * Вычисляет uses по числу завершённых событий с тем же ID и cooldown по дате последнего;
 * при отсутствии записей оба значения равны нулю. История и состояние не изменяются.
 * @param {GameStateData} state Состояние для чтения.
 * @param {Object} event Определение события с id и base_cooldown.
 * @returns {{uses: number, cooldown: number}} Производные ограничения события.
 */
export function getEventUsage(state, event) {}

/**
 * Точка формулы веса: базовый weight, grace, difficulty, теги good/neutral/negative и modf_eventWeight.
 * @param {GameStateData} state Состояние для чтения.
 * @param {Object} event Определение события.
 * @returns {number} Неотрицательный вес без округления.
 */
export function calculateEventWeight(state, event) {}

/**
 * Точка формулы плавного роста сложности по дате; не изменяет состояние.
 * @param {number} turn Текущий номер месяца.
 * @returns {number} Коэффициент сложности; формула будет задана автором.
 */
export function calculateDifficulty(turn) {}

/**
 * Добавляет событие в очередь, минуя ограничения случайного отбора.
 * @param {import("../core/game_state.js").GameStateData} state Изменяемое состояние.
 * @param {Object} event Ссылка {definition_id} либо {event}. Выдаёт {id, definition_id, event?} через общий счётчик; история сохраняет тот же id.
 * @param {import("../core/registry.js").EntityContext} [context] Источник операции.
 * @returns {void}
 */
export function enqueueEvent(state, event, context) {
	if (!event || typeof event !== "object" || Array.isArray(event) || Object.keys(event).length !== 1)
		throw new Error("Событие: ожидается ровно одно из definition_id и event")
	validateEffect({ ...event, type: "effct_addEventToQueue" })
	const definition = Object.hasOwn(event, "event") ? event.event : getDefinition("event", event.definition_id)
	const entry = Object.hasOwn(event, "event") ? { event: structuredClone(definition) } : {}
	Object.assign(entry, createEntityIdentity(state, definition.id))
	state.event_queue.push(entry)
}
