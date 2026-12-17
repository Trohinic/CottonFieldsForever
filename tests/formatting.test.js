import "./setup.js"
import test from "node:test"
import assert from "node:assert/strict"
import { formatNumber, formatMoney } from "../src/utils/formatting.js"

test("числа имеют три значащие цифры, суффиксы и перенос округления через тысячу", () => {
    for (const [value, expected] of [[0,"0"], [12.34,"12,3"], [123.45,"123"], [1224.77,"1,22k"], [1234567,"1,23m"], [-1224.77,"-1,22k"], [999.9,"1k"], [0.01234,"0,0123"]])
        assert.equal(formatNumber(value), expected)
    assert.equal(formatMoney(122477), "1,22k @money")
    assert.equal(formatMoney(122477, { icon: false }), "1,22k")
})

test("доход имеет один дополнительный десятичный знак, максимум два", () => {
    for (const [value, expected] of [[123.45,"123,5"], [12.34,"12,34"], [1.234,"1,23"], [12345,"12,35k"], [123456,"123,5k"], [0.01234,"0,01"]])
        assert.equal(formatNumber(value, { income: true }), expected)
    assert.equal(formatMoney(-12345, { income: true }), "-123,5 @money")
})
