/** Форматирование UI; денежные значения API выражены в центах. */
import * as Calendar from "./calendar.js"

// Сокращает и локализует число.
export function formatNumber(value, { income = false } = {})
{
	const suffixes = ["", "k", "m", "b", "t"]
	let scale = Math.min(4, Math.max(0, Math.floor(Math.log10(Math.abs(value) || 1) / 3)))
	// Округляет значение в выбранном масштабе.
	function roundScaledValue()
	{
		const scaled = value / 1000 ** scale
		const digits = Math.max(0, 2 - Math.floor(Math.log10(Math.abs(scaled) || 1)))
		const decimals = income ? Math.min(2, digits + 1) : Math.min(20, digits)
		return Number(scaled.toFixed(decimals))
	}
	let result = roundScaledValue()
	if (Math.abs(result) >= 1000 && scale < 4)
	{
		scale++
		result = roundScaledValue()
	}
	return (
		new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 20, useGrouping: false }).format(
			result,
		) + suffixes[scale]
	)
}

// Переводит центы в денежную строку.
export function formatMoney(cents, { income = false, icon = true } = {})
{
	return `${formatNumber(cents / 100, { income })}${icon ? " @money" : ""}`
}

// Показывает месяц и год по номеру хода.
export function formatDate(turn)
{
	const date = Calendar.getCalendarDate(turn)
	return new Intl.DateTimeFormat("ru-RU", {
		month: "long",
		year: "numeric",
		timeZone: "UTC",
	}).format(new Date(Date.UTC(date.year, date.month - 1, 1)))
}

// Округляет число и добавляет знак процента.
export function formatPercent(value)
{
	return `${Math.round(value)}%`
}

// Добавляет плюс к положительным значениям.
export function formatSignedValue(value, formatter = formatNumber)
{
	return `${value > 0 ? "+" : ""}${formatter(value)}`
}
