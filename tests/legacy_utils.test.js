import test from "node:test"
import assert from "node:assert/strict"
import { Random } from "../src/utils/random.js"
import { lerp } from "../src/utils/other.js"

test("старый Random выбирает элемент и проверяет процентный порог", (t) =>
{
	t.mock.method(Math, "random", () => 0.5)
	assert.equal(Random.choose(["a", "b"]), "b")
	assert.equal(Random.throwD100(50), false)
	assert.equal(Random.throwD100(51), true)
	assert.equal(Random.throwD100(0), false)
	assert.equal(Random.throwD100(100), true)
})

test("интерполяция выбирает отрезок и округляет вниз", () =>
{
	assert.equal(lerp([[0, 1], [2, 5], [4, 8]], 3), 6)
})
