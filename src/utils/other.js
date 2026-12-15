/**
 * Общие математические функции и перевод номера хода в календарь.
 * ПОМЕНЯТЬ ПОЗЖЕ: в lerp переменная y не объявлена; проверить границы интерполяции.
 * Существующие тела функций сохранены; новые системы не зависят от этой реализации lerp.
 */

import { GameRules } from "../core/constants.js"

/** Английские названия месяцев в календарном порядке. */
const MONTH_NAMES = [
	"January", "February", "March", "April", "May", "June",
	"July", "August", "September", "October", "November", "December",
]

/**
 * Возвращает модуль числа.
 * @param {number} arg Исходное число.
 * @returns {number} Модуль.
 */
function abs(arg) {
	return Math.abs(arg)
}

/**
 * Выводит значение в консоль для отладки.
 * @param {*} arg Выводимое значение.
 * @returns {void}
 */
function print(arg) {
	console.log(arg)
}

/**
 * Интерполирует по набору точек и округляет вниз; реализация требует проверки.
 * @param {number[][]} set Упорядоченные пары [x, y].
 * @param {number} x Аргумент интерполяции.
 * @returns {number} Интерполированное значение.
 */
function lerp(set, x) {
	let x0 = 0
	let x1 = 0
	let y0 = 0
	let y1 = 0

	for (let i = 0; i < set.length - 1; i++) {
		x0 = set[i][0]
		y0 = set[i][1]
		x1 = set[i + 1][0]
		y1 = set[i + 1][1]
		if (x0 <= x && x <= x1) {
			break
		}
	}
	if (x1 == x0) {
		x1 += 0.001
	}
	y = (y0 * (x1 - x) + y1 * (x - x0)) / (x1 - x0)
	return Math.floor(y)
}

/**
 * Вычисляет календарь из turn без хранения производной даты в состоянии.
 * @param {number} turn Месяцы после января 1800.
 * @returns {{year: number, month: number, month_name: string, season: string}} Месяц 1–12, английские month_name и season.
 */
export function getCalendarDate(turn) {
	if (!Number.isSafeInteger(turn) || turn < 0) {
		throw new Error("turn должен быть неотрицательным целым числом")
	}
	const month_index = turn % GameRules.MONTHS_PER_YEAR
	let season = "Winter"
	if (month_index >= 2 && month_index <= 4) season = "Spring"
	if (month_index >= 5 && month_index <= 7) season = "Summer"
	if (month_index >= 8 && month_index <= 10) season = "Autumn"
	return {
		year: GameRules.START_YEAR + Math.floor(turn / GameRules.MONTHS_PER_YEAR),
		month: month_index + 1,
		month_name: MONTH_NAMES[month_index],
		season,
	}
}

/** Номер первого месяца после окончания игры, относительно стартовой даты. */
export function getGameEndTurn() {
	return (GameRules.END_YEAR - GameRules.START_YEAR) * GameRules.MONTHS_PER_YEAR +
		GameRules.END_MONTH - GameRules.START_MONTH
}

export { abs, print, lerp }
