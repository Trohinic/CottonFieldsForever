// Проверка JSON-значений и сравнение их содержимого.

/**
 * Проверяет JSON-значение без сериализации и преобразования типов.
 * @param {*} value Проверяемое значение.
 * @returns {boolean} Значение соответствует JSON.
 */
export function isJsonValue(value)
{
	if (value === null || typeof value === "string" || typeof value === "boolean")
	{
		return true
	}
	if (typeof value === "number")
	{
		return Number.isFinite(value)
	}
	if (Array.isArray(value))
	{
		return value.every(isJsonValue)
	}
	if (!value || Object.getPrototypeOf(value) !== Object.prototype)
	{
		return false
	}
	return Object.values(value).every(isJsonValue)
}

/**
 * Сравнивает JSON по содержимому; порядок ключей объектов не учитывается.
 * @param {*} left Первый JSON-факт.
 * @param {*} right Второй JSON-факт.
 * @returns {boolean} Значения равны.
 */
export function areJsonValuesEqual(left, right)
{
	if (left === right)
	{
		return true
	}
	if (left === null || right === null || typeof left !== "object" || typeof right !== "object")
	{
		return false
	}
	if (Array.isArray(left) !== Array.isArray(right))
	{
		return false
	}
	if (Array.isArray(left))
	{
		return (
			left.length === right.length &&
			left.every(
				// Сравнивает элементы массивов по индексу.
				(value, index) => areJsonValuesEqual(value, right[index]),
			)
		)
	}
	const keys = Object.keys(left)
	return (
		keys.length === Object.keys(right).length &&
		keys.every(
			// Проверяет совпадение ключа и значения объекта.
			(key) => Object.hasOwn(right, key) && areJsonValuesEqual(left[key], right[key]),
		)
	)
}
