// Видимость описаний примитивов; не влияет на их исполнение.
const HIDDEN_TYPES = new Set([
	"effct_changeGrace",
	"effct_changeData",
	"effct_setData",
	"effct_addEventToQueue",
	"effct_changeStatusVisibility",
	"effct_setFlag",
	"effct_if",
	"cond_graceAtLeast",
	"cond_graceBelow",
	"cond_hasFlag",
	"cond_dataIs",
	"cond_dataAtLeast",
	"cond_dataBelow",
	"cond_eventOptionIs",
	"cond_eventOccurred",
	"cond_eventOccurredAtLeastAgo",
	"modf_graceDecline",
])

// Вычисляет видимость по полю, каталогу и типу.
export function isPrimitiveVisible(item, modifier_definitions = {})
{
	return (
		item.is_visible ?? modifier_definitions[item.type]?.is_visible ?? !HIDDEN_TYPES.has(item.type)
	)
}

// Проверяет тип необязательного поля is_visible.
export function validateVisibility(item)
{
	if (Object.hasOwn(item, "is_visible") && typeof item.is_visible !== "boolean")
	{
		throw new Error("is_visible: ожидалось boolean")
	}
}
