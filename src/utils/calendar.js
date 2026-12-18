import { GameRules } from "../core/constants.js"

// Английские названия месяцев в календарном порядке.
const MONTH_NAMES = [
	"January",
	"February",
	"March",
	"April",
	"May",
	"June",
	"July",
	"August",
	"September",
	"October",
	"November",
	"December",
]

/**
 * Вычисляет календарь из turn без хранения производной даты в состоянии.
 * @param {number} turn Месяцы после января 1800.
 * @returns {{year: number, month: number, month_name: string, season: string}} Месяц 1–12, английские month_name и season.
 */
export function getCalendarDate(turn)
{
	if (!Number.isSafeInteger(turn) || turn < 0)
	{
		throw new Error("turn должен быть неотрицательным целым числом")
	}
	const month_index = turn % GameRules.MONTHS_PER_YEAR
	let season = "Winter"
	if (month_index >= 2 && month_index <= 4)
	{
		season = "Spring"
	}
	if (month_index >= 5 && month_index <= 7)
	{
		season = "Summer"
	}
	if (month_index >= 8 && month_index <= 10)
	{
		season = "Autumn"
	}
	return {
		year: GameRules.START_YEAR + Math.floor(turn / GameRules.MONTHS_PER_YEAR),
		month: month_index + 1,
		month_name: MONTH_NAMES[month_index],
		season,
	}
}

// Номер первого месяца после окончания игры, относительно стартовой даты.
export function getGameEndTurn()
{
	return (
		(GameRules.END_YEAR - GameRules.START_YEAR) * GameRules.MONTHS_PER_YEAR +
		GameRules.END_MONTH -
		GameRules.START_MONTH
	)
}
