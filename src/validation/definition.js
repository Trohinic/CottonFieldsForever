// Проверяет обязательные строки. Имя self зарезервировано для ссылок на источник эффекта.
export function validateIdentity(definition)
{
	for (const field of ["id", "name", "description"])
	{
		if (
			typeof definition[field] !== "string" ||
			(field === "id" && (!definition.id || definition.id === "self"))
		)
		{
			throw new Error(`${field}: ожидалась строка`)
		}
	}
}

// Проверяет список тегов определения. Пустой массив допустим.
export function validateTags(tags)
{
	if (
		!Array.isArray(tags) ||
		!tags.every(
			// Проверяет строковый тип тега.
			(tag) => typeof tag === "string",
		)
	)
	{
		throw new Error("tags: ожидался массив строк")
	}
}
