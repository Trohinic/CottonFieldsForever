/** Видимость описаний примитивов; не влияет на их исполнение. */
const hiddenTypes = new Set([
	"effct_changeGrace", "effct_changeData", "effct_setData",
	"effct_addEventToQueue", "effct_changeStatusVisibility", "effct_setFlag", "effct_if",
	"cond_graceAtLeast", "cond_graceBelow", "cond_hasFlag",
	"cond_dataIs", "cond_dataAtLeast", "cond_dataBelow", "cond_eventOptionIs",
	"cond_eventOccurred", "cond_eventOccurredAtLeastAgo", "modf_graceDecline",
])

export function isPrimitiveVisible(item, modifierDefinitions = {}) {
	return item.is_visible ?? modifierDefinitions[item.type]?.is_visible ?? !hiddenTypes.has(item.type)
}

export function validateVisibility(item) {
	if (Object.hasOwn(item, "is_visible") && typeof item.is_visible !== "boolean")
		throw new Error("is_visible: ожидалось boolean")
}
