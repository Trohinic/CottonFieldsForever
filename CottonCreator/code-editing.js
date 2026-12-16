/** Indentation edits keep the selection on the same text after adding/removing prefixes. */
export function indentCode(input, outdent = false) {
    const text = input.value, start = input.selectionStart, end = input.selectionEnd
    if (!outdent && !text.slice(start, end).includes('\n')) {
        input.setRangeText('    ', start, end, 'end')
    } else {
        const lineStart = start === 0 ? 0 : text.lastIndexOf('\n', start - 1) + 1
        const lastPosition = end > start && text[end - 1] === '\n' ? end - 1 : end
        const nextNewline = text.indexOf('\n', lastPosition)
        const lineEnd = nextNewline < 0 ? text.length : nextNewline
        const edits = []
        let offset = lineStart
        const replacement = text.slice(lineStart, lineEnd).split('\n').map(line => {
            const removed = outdent ? /^(?: {1,4}|\t)/.exec(line)?.[0].length ?? 0 : 0
            const inserted = outdent ? '' : '    '
            edits.push({ offset, removed, added: inserted.length })
            offset += line.length + 1
            return inserted + line.slice(removed)
        }).join('\n')
        const move = position => edits.reduce((mapped, edit) => {
            if (position < edit.offset) return mapped
            return mapped + edit.added - Math.min(edit.removed, position - edit.offset)
        }, position)
        input.setRangeText(replacement, lineStart, lineEnd, 'preserve')
        input.setSelectionRange(move(start), move(end))
    }
    input.dispatchEvent(new Event('input', { bubbles: true }))
}

/** Native textarea resizing writes an inline height; preserve it once the user sets it. */
export function expandCodeOnFocus(input) {
    let manual = false, expandedHeight = null, previousHeight = ''
    input.addEventListener('focus', () => {
        if (manual || input.style.height) { manual = true; return }
        previousHeight = input.style.height
        input.style.height = `${input.getBoundingClientRect().height * 3}px`
        expandedHeight = input.style.height
    })
    input.addEventListener('blur', () => {
        if (expandedHeight === null) return
        if (input.style.height === expandedHeight) input.style.height = previousHeight
        else manual = true
        expandedHeight = null
    })
}
