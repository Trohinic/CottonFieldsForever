/** Форматирование UI; денежные значения API выражены в центах. */
import { getCalendarDate } from "./other.js"

export function formatNumber(value) {
    return new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 2 }).format(value)
}

export function formatMoney(cents) {
    return `${new Intl.NumberFormat("ru-RU", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(cents / 100)} $`
}

export function formatDate(turn) {
    const date = getCalendarDate(turn)
    return new Intl.DateTimeFormat("ru-RU", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(Date.UTC(date.year, date.month - 1, 1)))
}

export function formatPercent(value) {
    return `${Math.round(value)}%`
}

export function signed(value, formatter = formatNumber) {
    return `${value > 0 ? "+" : ""}${formatter(value)}`
}
