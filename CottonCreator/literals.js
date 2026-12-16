/** Parses data literals, never executes author input. Supports JS comments and trailing commas. */
export function parseLiteral(source, start = 0, partial = false) {
    let position = start
    const fail = message => {
        const before = source.slice(0, position)
        throw new SyntaxError(`${message} (${before.split('\n').length}:${position - before.lastIndexOf('\n')})`)
    }
    function skip() {
        while (position < source.length) {
            if (/\s/.test(source[position])) { position++; continue }
            if (source.startsWith('//', position)) {
                const end = source.indexOf('\n', position)
                position = end < 0 ? source.length : end
                continue
            }
            if (source.startsWith('/*', position)) {
                const end = source.indexOf('*/', position + 2)
                if (end < 0) fail('Не закрыт комментарий')
                position = end + 2
                continue
            }
            break
        }
    }
    function string() {
        const quote = source[position++]
        let value = ''
        while (position < source.length) {
            let char = source[position++]
            if (char === quote) return value
            if (char === '\n' || char === '\r') fail('Перенос строки внутри строки: используйте \\n')
            if (char !== '\\') { value += char; continue }
            char = source[position++]
            const escapes = { n: '\n', r: '\r', t: '\t', b: '\b', f: '\f', v: '\v', '0': '\0' }
            if (char === '\n') continue
            if (char === '\r') { if (source[position] === '\n') position++; continue }
            if (char === 'u' || char === 'x') {
                const count = char === 'u' ? 4 : 2
                const digits = source.slice(position, position + count)
                if (!new RegExp(`^[0-9a-f]{${count}}$`, 'i').test(digits)) fail('Некорректная escape-последовательность')
                value += String.fromCharCode(parseInt(digits, 16)); position += count
            } else if (char === undefined) fail('Не закрыта строка')
            else value += escapes[char] ?? char
        }
        fail('Не закрыта строка')
    }
    function value(depth = 0) {
        if (depth > 100) fail('Слишком большая вложенность')
        skip()
        const char = source[position]
        if (char === '"' || char === "'") return string()
        if (char === '[' || char === '{') {
            const object = char === '{', end = object ? '}' : ']'
            const result = object ? {} : []
            position++; skip()
            while (source[position] !== end) {
                let key
                if (object) {
                    if (source[position] === '"' || source[position] === "'") key = string()
                    else {
                        const match = /^[\p{L}_$][\p{L}\p{N}_$]*/u.exec(source.slice(position))
                        if (!match) fail('Ожидалось имя поля')
                        key = match[0]; position += key.length
                    }
                    skip()
                    if (source[position++] !== ':') fail('Ожидалось :')
                    if (Object.hasOwn(result, key)) fail(`Повторное поле ${key}`)
                }
                const entry = value(depth + 1)
                if (object) Object.defineProperty(result, key, { value: entry, enumerable: true, writable: true, configurable: true })
                else result.push(entry)
                skip()
                if (source[position] === end) break
                if (source[position++] !== ',') fail('Ожидалась запятая')
                skip()
            }
            position++
            return result
        }
        const match = /^(?:true\b|false\b|null\b|-?(?:0[xX][\da-fA-F]+|(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?))/.exec(source.slice(position))
        if (!match) fail('Ожидалось значение: объект, массив, строка, число, true, false или null')
        position += match[0].length
        if (match[0] === 'true') return true
        if (match[0] === 'false') return false
        if (match[0] === 'null') return null
        const number = Number(match[0])
        if (!Number.isFinite(number)) fail('Число должно быть конечным')
        return number
    }
    const result = value()
    const end = position
    if (!partial) { skip(); if (position !== source.length) fail('Лишний текст после значения') }
    return { value: result, end }
}

export function printLiteral(value) {
    return JSON.stringify(value, null, 4)
        .replace(/^(\s*)"([A-Za-z_$][\w$]*)":/gm, '$1$2:')
        .replace(/(?=\n\s*[}\]])/g, ',')
}

export function readCatalog(source, exportName) {
    const match = new RegExp(`export\\s+const\\s+${exportName}\\s*=\\s*`).exec(source)
    if (!match) throw new Error(`Не найден export const ${exportName}`)
    const start = match.index + match[0].length
    const parsed = parseLiteral(source, start, true)
    return { ...parsed, start }
}
