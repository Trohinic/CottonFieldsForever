/** Форматирование UI; денежные значения API выражены в центах. */
import { getCalendarDate } from "./other.js"

export function formatNumber(value, { income = false } = {}) {
    const suffixes = ["", "k", "m", "b", "t"]
    let scale = Math.min(4, Math.max(0, Math.floor(Math.log10(Math.abs(value) || 1) / 3)))
    function rounded() {
        const scaled = value / 1000 ** scale
        const digits = Math.max(0, 2 - Math.floor(Math.log10(Math.abs(scaled) || 1)))
        const decimals = income ? Math.min(2, digits + 1) : Math.min(20, digits)
        return Number(scaled.toFixed(decimals))
    }
    let result = rounded()
    if (Math.abs(result) >= 1000 && scale < 4) { scale++; result = rounded() }
    return new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 20, useGrouping: false }).format(result) + suffixes[scale]
}

export function formatMoney(cents, { income = false, icon = true } = {}) {
    return `${formatNumber(cents / 100, { income })}${icon ? " @money" : ""}`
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
