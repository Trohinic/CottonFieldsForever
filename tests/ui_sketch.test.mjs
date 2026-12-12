/** Browser integration checks without npm dependencies. Run: node --test tests/ui_sketch.test.mjs */
import { test } from "node:test"
import assert from "node:assert/strict"
import { createServer } from "node:http"
import { readFile, writeFile, mkdtemp, rm } from "node:fs/promises"
import { resolve, extname, join } from "node:path"
import { tmpdir } from "node:os"
import { spawn } from "node:child_process"
import { setTimeout as delay } from "node:timers/promises"

test("sketch assets, assignments, rich text and nested tooltip lifecycle", { timeout: 45000 }, async () => {
    const root = resolve(import.meta.dirname, "..")
    const profile = await mkdtemp(join(tmpdir(), "cotton-ui-"))
    const missing = []
    const server = createServer(async (request, response) => {
        const path = resolve(root, `.${decodeURIComponent(new URL(request.url, "http://localhost").pathname)}`)
        try {
            assert.ok(path.startsWith(root))
            const data = await readFile(path)
            response.setHeader("Content-Type", ({ ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".png": "image/png" })[extname(path)] || "text/plain")
            response.end(data)
        } catch {
            missing.push(request.url)
            response.writeHead(404).end()
        }
    })
    await new Promise(done => server.listen(0, "127.0.0.1", done))
    const chrome = spawn(process.env.CHROME_PATH || "C:/Program Files/Google/Chrome/Application/chrome.exe", [
        "--headless=new", "--disable-gpu", "--no-first-run", "--no-default-browser-check",
        "--remote-debugging-port=0", `--user-data-dir=${profile}`, "about:blank"
    ], { windowsHide: true, stdio: ["ignore", "ignore", "pipe"] })
    let socket
    try {
        const endpoint = await new Promise((done, fail) => {
            let output = ""
            const timer = setTimeout(() => fail(new Error("Chrome startup timeout")), 12000)
            chrome.on("error", fail)
            chrome.stderr.on("data", data => {
                output += data
                const match = output.match(/DevTools listening on (ws:\/\/[^\s]+)/)
                if (match) { clearTimeout(timer); done(match[1]) }
            })
        })
        socket = new WebSocket(endpoint)
        await new Promise(done => socket.addEventListener("open", done, { once: true }))
        let sequence = 0
        const pending = new Map()
        const errors = []
        socket.addEventListener("message", event => {
            const message = JSON.parse(event.data)
            if (message.method === "Runtime.exceptionThrown") errors.push(message.params.exceptionDetails)
            if (!message.id) return
            const request = pending.get(message.id)
            pending.delete(message.id)
            if (message.error) request.reject(new Error(JSON.stringify(message.error)))
            else request.resolve(message.result)
        })
        const send = (method, params = {}, sessionId) => new Promise((resolve, reject) => {
            const id = ++sequence
            pending.set(id, { resolve, reject })
            socket.send(JSON.stringify({ id, method, params, sessionId }))
        })
        const { targetId } = await send("Target.createTarget", { url: "about:blank" })
        const { sessionId } = await send("Target.attachToTarget", { targetId, flatten: true })
        const command = (method, params) => send(method, params, sessionId)
        const evaluate = async expression => {
            const result = await command("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true })
            assert.equal(result.exceptionDetails, undefined, JSON.stringify(result.exceptionDetails))
            return result.result.value
        }
        const hover = async selector => {
            const point = await evaluate(`(() => { const box = document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect(); return { x: box.x + box.width / 2, y: box.y + box.height / 2 } })()`)
            await command("Input.dispatchMouseEvent", { type: "mouseMoved", ...point })
        }
        const count = () => evaluate('document.querySelectorAll(".game-tooltip").length')
        await command("Runtime.enable")
        await command("Emulation.setDeviceMetricsOverride", { width: 1280, height: 1000, deviceScaleFactor: 1, mobile: false })
        await command("Page.navigate", { url: `http://127.0.0.1:${server.address().port}/sketch/index.html` })
        for (let attempt = 0; attempt < 60; attempt++) {
            if (await evaluate('document.querySelectorAll(".work-assigment").length === 9 && [...document.images].every(image => image.complete)')) break
            await delay(100)
        }
        assert.equal(await evaluate('document.querySelectorAll(".work-assigment").length'), 9)
        const job_icons = await evaluate(`(async () => {
            const { Jobs } = await import('../src/content/jobs.js')
            return {
                displayed: [...document.querySelectorAll('#Permanent-Work .name')].map(node => [...node.querySelectorAll('img')].map(image => image.alt.slice(1))),
                expected: Object.values(Jobs).map(job => job.icon ?? [])
            }
        })()`)
        assert.deepEqual(job_icons.displayed, job_icons.expected)
        assert.deepEqual(await evaluate(`(async () => {
            const { createIconGroup } = await import('../src/ui/rich_text.js')
            return [createIconGroup().childElementCount, createIconGroup([]).childElementCount, [...createIconGroup(['cotton', 'arrow_down']).children].map(image => image.alt)]
        })()`), [0, 0, ['@cotton', '@arrow_down']])
        assert.equal(await evaluate('document.querySelector(".decision-name .icon-group").childElementCount'), 0)
        assert.deepEqual(await evaluate(`(async () => {
            const { Jobs } = await import('../src/content/jobs.js')
            return {
                displayed: [...document.querySelectorAll('#Permanent-Work .name')].map(node => node.textContent),
                expected: Object.values(Jobs).map(job => job.name)
            }
        })()`), {
            displayed: ["Хлопковые поля", "Кукурузные поля", "Кофейные поля", "Табачные поля", "Арбузные поля", "Конюшни", "Кузня", "Надсмотрщики"],
            expected: ["Хлопковые поля", "Кукурузные поля", "Кофейные поля", "Табачные поля", "Арбузные поля", "Конюшни", "Кузня", "Надсмотрщики"]
        })
        assert.equal(await evaluate('document.querySelectorAll("header [data-free-count], .window-head [data-free-count]").length'), 0)
        assert.equal(await evaluate('document.querySelectorAll(".decision button .decision-details").length'), 3)
        assert.equal(await evaluate('[...document.images].every(image => image.naturalWidth > 0)'), true)
        await evaluate(`(() => { const input = document.querySelector('input[type="range"]'); input.value = 10; input.dispatchEvent(new Event('input')); })()`)
        assert.equal(await evaluate('document.querySelector("input[type=range]").value'), "6")
        assert.equal(await evaluate('document.querySelector("[data-free-count]").textContent'), "0")
        assert.deepEqual(await evaluate(`(async () => { const {createRichText} = await import('../src/ui/rich_text.js'); const box = document.createElement('div'); box.append(createRichText('<stress> <stress;напряжение> @money <unknown> @missing_icon_key <img src=x onerror=alert(1)>')); return { links: [...box.querySelectorAll('button')].map(x=>x.textContent), icons: box.querySelectorAll('img').length, literal: box.textContent.includes('<img src=x onerror=alert(1)>') }; })()`), { links: ["Стресс", "напряжение"], icons: 1, literal: true })
        await hover('h1[data-tooltip="ui:work"]')
        assert.equal(await count(), 1)
        assert.equal(await evaluate(`(() => {
            const anchor = document.querySelector('h1[data-tooltip="ui:work"]').getBoundingClientRect()
            const panel = document.querySelector('.game-tooltip').getBoundingClientRect()
            return anchor.left + anchor.width / 2 < innerWidth / 2 && panel.left > anchor.right
        })()`), true)
        assert.equal(await evaluate('document.querySelector(".game-tooltip").classList.contains("is-pinned")'), false)
        await command("Input.dispatchMouseEvent", { type: "mouseMoved", x: 1, y: 1 })
        assert.equal(await count(), 0)
        await hover('[data-tooltip="ui:power"]')
        assert.equal(await evaluate(`(() => {
            const anchor = document.querySelector('[data-tooltip="ui:power"]').getBoundingClientRect()
            const panel = document.querySelector('.game-tooltip').getBoundingClientRect()
            return anchor.left + anchor.width / 2 >= innerWidth / 2 && panel.right < anchor.left
        })()`), true)
        await delay(1100)
        assert.equal(await evaluate('document.querySelector(".game-tooltip").classList.contains("is-pinned")'), true)
        assert.equal(await evaluate('document.querySelector(".game-tooltip .tooltip-pin-progress") !== null'), true)
        assert.equal(await evaluate('getComputedStyle(document.querySelector(".game-tooltip")).borderTopWidth'), "2px")
        await hover('.game-tooltip [data-tooltip="concept:efficiency"]')
        assert.equal(await count(), 2)
        await delay(1100)
        await hover('.game-tooltip:last-child [data-tooltip="concept:stress"]')
        // Cyclic glossary references can be followed repeatedly without a depth limit.
        assert.equal(await count(), 3)
        await delay(1100)
        await hover('.game-tooltip:last-child [data-tooltip="concept:efficiency"]')
        assert.equal(await count(), 4)
        await delay(1100)
        await hover('.game-tooltip:last-child .tooltip-heading')
        await delay(600)
        assert.equal(await count(), 4)
        assert.equal(await evaluate(`(() => { const panel = document.querySelector('.game-tooltip:last-child'); const range = document.createRange(); range.selectNodeContents(panel.querySelector('.tooltip-description')); const selection = getSelection(); selection.removeAllRanges(); selection.addRange(range); return selection.toString().length > 0 && getComputedStyle(panel).pointerEvents === 'auto'; })()`), true)
        await command("Input.dispatchMouseEvent", { type: "mouseMoved", x: 1, y: 1 })
        await delay(250)
        assert.equal(await count(), 4)
        await delay(350)
        assert.equal(await count(), 0)
        await hover('h1[data-tooltip="ui:work"]')
        await command("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape", code: "Escape" })
        assert.equal(await count(), 0)
        const screenshot = await command("Page.captureScreenshot", { format: "png" })
        await writeFile(join(tmpdir(), "cotton-sketch-desktop.png"), Buffer.from(screenshot.data, "base64"))
        await command("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: false })
        assert.equal(await evaluate('document.documentElement.scrollWidth <= innerWidth'), true)
        const mobile = await command("Page.captureScreenshot", { format: "png", captureBeyondViewport: true })
        await writeFile(join(tmpdir(), "cotton-sketch-mobile.png"), Buffer.from(mobile.data, "base64"))
        await evaluate(`(async () => {
            const { DemoEvent } = await import('../sketch/data.js')
            DemoEvent.icon = ['cotton', 'arrow_down']
            DemoEvent.options[0].icon = ['money']
            delete DemoEvent.options[1].icon
        })()`)
        await evaluate('document.querySelector("#next-month-button").click()')
        assert.equal(await evaluate('document.querySelector("#Event-Overlay").hidden'), false)
        assert.equal(await evaluate('document.querySelector("#Sketch-App").inert'), true)
        assert.equal(await evaluate('document.querySelector("#Event-Title").textContent'), "Неурожай")
        assert.deepEqual(await evaluate('[...document.querySelectorAll("#Event-Title img")].map(image => image.alt)'), ['@cotton', '@arrow_down'])
        assert.deepEqual(await evaluate('[...document.querySelectorAll("#Event-Options li:first-child img")].map(image => image.alt)'), ['@money'])
        assert.equal(await evaluate('document.querySelectorAll("#Event-Options li:nth-child(2) img").length'), 0)
        assert.equal(await evaluate('document.querySelectorAll("#Event-Options button").length'), 3)
        await hover('#Event-Options button')
        assert.equal(await count(), 1)
        assert.equal(await evaluate('document.querySelector(".tooltip-description").textContent.includes("божью благодать")'), true)
        await evaluate('document.querySelector("#Event-Options button").click()')
        assert.equal(await evaluate('document.querySelector("#Event-Overlay").hidden'), true)
        assert.equal(await evaluate('document.querySelector("#Sketch-App").inert'), false)
        assert.equal(await count(), 0)
        await evaluate('document.querySelector("#next-month-button").click()')
        assert.equal(await evaluate('document.querySelectorAll("#Event-Options button").length'), 3)
        await evaluate('document.querySelector("#Event-Options button").click()')
        await command("Page.navigate", { url: `http://127.0.0.1:${server.address().port}/index.html` })
        for (let attempt = 0; attempt < 30; attempt++) {
            if (await evaluate('document.readyState === "complete"')) break
            await delay(100)
        }
        assert.equal(await evaluate('[...document.images].every(image => image.naturalWidth > 0)'), true)
        assert.deepEqual(missing, [])
        assert.deepEqual(errors, [])
    } finally {
        socket?.close()
        chrome.kill()
        server.closeAllConnections()
        await new Promise(done => server.close(done))
        await delay(300)
        assert.ok(profile.startsWith(join(tmpdir(), "cotton-ui-")))
        await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
    }
})
