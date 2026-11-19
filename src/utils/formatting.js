/**
 * Отображение чисел, денег, дат и процентов для UI; не влияет на игровые расчёты.
 * ПОМЕНЯТЬ ПОЗЖЕ: существующее форматирование не полностью соответствует трём значащим цифрам
 * из GameConcept; abs пока не импортирован. Реализованные тела сохранены по просьбе автора.
 */
/**
 * Форматирует число для UI по существующим правилам.
 * @param {number} value Исходное число.
 * @returns {string} Краткая запись.
 */
function formatNumber(value) {
	let abs_value = abs(value)
	// 0-99.99 - 1 decimal places
	if (abs_value < 100) {
		return value.toFixed(1) // 12.34
	}
	// 100 - 999.99 - 1 decimal place
	if (abs_value < 100_000) {
		return `${(value / 1_000).toFixed(1)}k` // 1.4k 10.5k
	}
	// 100_000 - 999_999.99 - no decimal places
	if (abs_value < 1_000_000) {
		return `${value / 1_000}k` // 123k
	}
	// 1_000_000 and beyond - 2 decimal places
	return `${(value / 1_000_000).toFixed(2)}m` // 6.18m
}

/**
 * Форматирует центы: малые суммы в ¢, остальные в долларах.
 * @param {number} cents Сумма в центах.
 * @returns {string} Денежная подпись.
 */
function formatMoney(cents) {
	if (abs(cents) < 100) {
		return `${cents}¢`
	}
	return `${formatNumber(cents / 100)}$`
}

/**
 * Форматирует дату, вычисляемую из номера хода.
 * @param {number} turn Месяцы после января 1800.
 * @returns {string} Подпись месяца и года.
 */
export function formatDate(turn) {}

/**
 * Показывает процент целым числом от 0 до 100 со знаком %.
 * @param {number} value Процент в шкале 0–100.
 * @returns {string} Подпись процента.
 */
export function formatPercent(value) {}

export { formatNumber, formatMoney }
