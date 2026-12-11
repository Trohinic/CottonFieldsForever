/**
 * Детерминированный 32-битный генератор Mulberry32 с сохраняемыми seed/value и взвешенный выбор.
 * ПОМЕНЯТЬ ПОЗЖЕ: старый Random использует Math.random, необъявленные randint/getRandomInt
 * и неверное сравнение шанса. Он сохранён без изменения тел и не должен использоваться новым движком.
 */

/** Устаревший объект случайности; новые вызовы должны использовать функции с random_state ниже. */
const Random = {
	/**
	 * Выдаёт целое число по прежней реализации.
	 * @param {number} max Исключительная верхняя граница.
	 * @param {number} [min=0] Включительная нижняя граница.
	 * @returns {number} Случайное число.
	 */
	randint(max, min = 0) {
		return Math.floor(Math.random() * (max - min) + min)
	},

	/**
	 * Выбирает элемент по прежней реализации, требующей исправления.
	 * @param {Array} list Набор значений.
	 * @returns {*} Элемент.
	 */
	choose(list) {
		return list[randint(list.length)]
	},

	/**
	 * Проверяет шанс по прежней реализации, требующей исправления.
	 * @param {number} treshold Шанс в процентах.
	 * @returns {boolean} Результат броска.
	 */
	throwD100(treshold) {
		return treshold <= getRandomInt(100) // treshold = chance (0 - 100)
	},
}

/**
 * Инициализирует Mulberry32; целый seed приводится к беззнаковому 32-битному состоянию.
 * @param {{seed: number, value: number}} random_state Объект внутри GameState.
 * @param {number} seed Начальное целое значение.
 * @returns {void}
 */
export function initializeRandom(random_state, seed) {
	if (!Number.isSafeInteger(seed)) throw new Error("seed должен быть безопасным целым числом")
	random_state.seed = seed
	random_state.value = seed >>> 0
}

/**
 * Выдаёт следующее значение и продвигает только переданное состояние генератора.
 * @param {{seed: number, value: number}} random_state Сохраняемое состояние.
 * @returns {number} Число от 0 включительно до 1 исключительно.
 */
export function nextRandom(random_state) {
	if (!random_state || !Number.isInteger(random_state.value) ||
		random_state.value < 0 || random_state.value > 0xffffffff) {
		throw new Error("Некорректное состояние генератора")
	}
	random_state.value = (random_state.value + 0x6d2b79f5) >>> 0
	let value = random_state.value
	value = Math.imul(value ^ (value >>> 15), value | 1)
	value ^= value + Math.imul(value ^ (value >>> 7), value | 61)
	return ((value ^ (value >>> 14)) >>> 0) / 4294967296
}

/**
 * Делает один бросок с ограничением шанса диапазоном 0–100%.
 * @param {{seed: number, value: number}} random_state Состояние генератора.
 * @param {number} chance Шанс в процентах; 0 всегда false, 100 всегда true.
 * @returns {boolean} Успех.
 */
export function rollChance(random_state, chance) {
	if (typeof chance !== "number" || !Number.isFinite(chance))
		throw new Error("chance должен быть конечным числом")
	return nextRandom(random_state) * 100 < Math.min(100, Math.max(0, chance))
}

/**
 * Выбирает одну запись по положительным весам; пустой набор положительных весов даёт null.
 * @param {{seed: number, value: number}} random_state Состояние генератора.
 * @param {Object[]} options Записи с числовым weight.
 * @returns {Object|null} Выбранная запись.
 */
export function chooseWeighted(random_state, options) {
	if (!Array.isArray(options)) throw new Error("Ожидался массив вариантов")
	let max_weight = 0
	for (const option of options) {
		if (!option || typeof option.weight !== "number" || !Number.isFinite(option.weight))
			throw new Error("weight должен быть конечным числом")
		max_weight = Math.max(max_weight, option.weight)
	}
	if (max_weight === 0) return null
	const positive_options = options.filter((option) => option.weight > 0)
	// Нормализация сохраняет пропорции и предотвращает переполнение суммы весов.
	const total_weight = positive_options.reduce((total, option) => total + option.weight / max_weight, 0)
	let remainder = nextRandom(random_state) * total_weight
	for (const option of positive_options) {
		remainder -= option.weight / max_weight
		if (remainder < 0) return option
	}
	return positive_options[positive_options.length - 1]
}

export { Random }
