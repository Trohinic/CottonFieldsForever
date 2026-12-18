// Числовое изменение оставшегося времени с округлением вниз и нижней границей 0.
export function calculateRemainingTurns(current, mode, amount)
{
	if (
		!Number.isSafeInteger(current) ||
		current < 0 ||
		!["add", "multiply"].includes(mode) ||
		!Number.isFinite(amount)
	)
	{
		throw new Error("Некорректная операция времени")
	}
	const value = mode === "add" ? current + amount : current * amount
	if (!Number.isFinite(value))
	{
		throw new Error("Переполнение времени")
	}
	const result = Math.max(0, Math.floor(value))
	if (!Number.isSafeInteger(result))
	{
		throw new Error("Переполнение времени")
	}
	return result
}
