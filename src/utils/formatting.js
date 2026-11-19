// форматирование денег, дат и чисел для UI.
// makes numbers more pleasant to read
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

// money less that 100 - with ¢, money more than 100 - with $ and formatted
function formatMoney(cents) {
	if (abs(cents) < 100) {
		return `${cents}¢`
	}
	return `${formatNumber(cents / 100)}$`
}
