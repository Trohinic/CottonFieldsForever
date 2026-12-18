import "./setup.js"
import test from "node:test"
import assert from "node:assert/strict"
import { isPrimitiveVisible } from "../src/utils/primitive_visibility.js"
import { ModifierDefinitions } from "../src/core/content/catalogs.js"
import { validateEffect } from "../src/validation/effects.js"
import { validateConditionTree } from "../src/validation/conditions.js"
import { validateModifier } from "../src/validation/modifiers.js"
import { templates, refreshModifierTemplates } from "../CottonCreator/schema.js"
import { validateAndApplyEffects } from "../src/systems/effects/effects.js"
import { isMet } from "../src/systems/conditions.js"

const hidden = [
	"effct_changeGrace", "effct_changeData", "effct_setData", "effct_addEventToQueue",
	"effct_changeStatusVisibility", "effct_setFlag", "effct_if", "cond_graceAtLeast",
	"cond_graceBelow", "cond_hasFlag", "cond_dataIs", "cond_dataAtLeast", "cond_dataBelow",
	"cond_eventOptionIs", "cond_eventOccurred", "cond_eventOccurredAtLeastAgo", "modf_graceDecline",
]

test("видимость по умолчанию и явные значения всех заготовок", () => {
	refreshModifierTemplates()
	for (const [type, template] of Object.entries(templates)) {
		assert.equal(isPrimitiveVisible({ type }, ModifierDefinitions), !hidden.includes(type), type)
		assert.equal(template.is_visible, !hidden.includes(type), type)
		for (const value of [false, true])
			assert.equal(isPrimitiveVisible({ type, is_visible: value }, ModifierDefinitions), value)
	}
	assert.equal(isPrimitiveVisible({ type: "modf_custom" }), true)
	const definitions = { modf_custom: { is_visible: false }, modf_graceDecline: { is_visible: true } }
	assert.equal(isPrimitiveVisible({ type: "modf_custom" }, definitions), false)
	assert.equal(isPrimitiveVisible({ type: "modf_graceDecline" }, definitions), true)
})

test("валидаторы принимают только boolean, проверяя также скрытые ветви", () => {
	for (const invalid of [null, 0, "false", undefined]) {
		assert.throws(() => validateEffect({ type: "effct_if", is_visible: false,
			condition: { type: "cond_moneyAtLeast", amount: 0 },
			then: [{ type: "effct_setFlag", flag: "x", value: true, is_visible: invalid }],
		}), /is_visible/)
		assert.throws(() => validateConditionTree({ type: "cond_all", is_visible: false,
			conditions: [{ type: "cond_hasFlag", flag: "x", is_visible: invalid }],
		}), /is_visible/)
		assert.throws(() => validateModifier({ type: "modf_graceDecline", mode: "add", amount: 1, is_visible: invalid }), /is_visible/)
	}
	for (const is_visible of [true, false]) {
		validateModifier({ type: "modf_graceDecline", mode: "add", amount: 1, is_visible })
		validateEffect({ type: "effct_setFlag", flag: "x", value: true, is_visible })
		validateConditionTree({ type: "cond_hasFlag", flag: "x", is_visible })
	}
})

test("скрытые эффекты и условия продолжают работать", () => {
	const state = { flags: [], data: {} }
	validateAndApplyEffects(state, [{ type: "effct_setFlag", flag: "hidden", value: true, is_visible: false }])
	assert.equal(isMet(state, { type: "cond_hasFlag", flag: "hidden", is_visible: false }), true)
})
