// Общий выбор: runtime ID, definition_id либо строка/непустой массив тегов (AND).
export function isTagSelector(tag)
{
	return (
		(typeof tag === "string" && tag.length > 0) ||
		(Array.isArray(tag) &&
			tag.length > 0 &&
			tag.every(
				// Проверяет непустую строку в массиве тегов.
				(entry) => typeof entry === "string" && entry.length > 0,
			))
	)
}

// Проверяет ровно один из id, definition_id и tag до поиска целей.
export function validateEntitySelector(selector)
{
	if (
		!selector ||
		typeof selector !== "object" ||
		Array.isArray(selector) ||
		["id", "definition_id", "tag"].filter(
			// Выделяет заданные поля селектора.
			(key) => Object.hasOwn(selector, key),
		).length !== 1
	)
	{
		throw new Error("Необходимо ровно одно из id, definition_id и tag")
	}
	const key = Object.hasOwn(selector, "id") ? "id" : "definition_id"
	if (
		Object.hasOwn(selector, "tag")
			? !isTagSelector(selector.tag)
			: typeof selector[key] !== "string" ||
				!selector[key] ||
				(key === "definition_id" && selector[key] === "self")
	)
	{
		throw new Error("Некорректный селектор id/definition_id/tag")
	}
}
