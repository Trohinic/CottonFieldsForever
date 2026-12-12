/** Общий выбор: ID либо строка/непустой массив тегов (AND). */
export function isTagSelector(tag) {
	return typeof tag === "string" && tag.length > 0 ||
		Array.isArray(tag) && tag.length > 0 && tag.every((entry) => typeof entry === "string" && entry.length > 0)
}

/** Проверяет ровно одно из id и tag до поиска целей. */
export function validateEntitySelector(selector) {
	if (!selector || typeof selector !== "object" || Array.isArray(selector) ||
		Object.hasOwn(selector, "id") === Object.hasOwn(selector, "tag"))
		throw new Error("Необходимо ровно одно из id и tag")
	if (Object.hasOwn(selector, "id") ? typeof selector.id !== "string" || !selector.id : !isTagSelector(selector.tag))
		throw new Error("Некорректный селектор id/tag")
}
