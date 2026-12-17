/** Headless Chrome + CDP без npm-зависимостей; браузер закрывается и при ошибке теста. */
import assert from "node:assert/strict"
import { createServer } from "node:http"
import { readFile, writeFile, mkdtemp, rm } from "node:fs/promises"
import { resolve, extname, join, relative, isAbsolute } from "node:path"
import { tmpdir } from "node:os"
import { spawn } from "node:child_process"
import { setTimeout as delay } from "node:timers/promises"

export async function withBrowser(run) {
    const root = resolve(import.meta.dirname, "..")
    const profile = await mkdtemp(join(tmpdir(), "cotton-game-ui-"))
    const missing = [], errors = []
    const server = createServer(async (request, response) => {
        const path = resolve(root, `.${decodeURIComponent(new URL(request.url, "http://localhost").pathname)}`)
        try {
            const rel = relative(root, path)
            assert.ok(!rel.startsWith("..") && !isAbsolute(rel))
            const data = await readFile(path)
            response.setHeader("Content-Type", ({ ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".png": "image/png" })[extname(path)] || "text/plain")
            response.end(data)
        } catch { missing.push(request.url); response.writeHead(404).end() }
    })
    await new Promise(done => server.listen(0, "127.0.0.1", done))
    const chrome = spawn(process.env.CHROME_PATH || "C:/Program Files/Google/Chrome/Application/chrome.exe", [
        "--headless=new", "--disable-gpu", "--no-first-run", "--no-default-browser-check",
        "--remote-debugging-port=0", `--user-data-dir=${profile}`, "about:blank",
    ], { windowsHide: true, stdio: ["ignore", "ignore", "pipe"] })
    let socket
    try {
        const endpoint = await new Promise((done, fail) => {
            let output = ""
            const timer = setTimeout(() => fail(new Error("Chrome startup timeout")), 12000)
            chrome.on("error", error => { clearTimeout(timer); fail(error) })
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
        const ready = async predicate => {
            for (let attempt = 0; attempt < 80; attempt++) {
                if (await evaluate(predicate)) return
                await delay(50)
            }
            assert.fail(`Browser condition timed out: ${predicate}`)
        }
        const navigate = async (path, { readyWhen } = {}) => {
            await command("Page.navigate", { url: `http://127.0.0.1:${server.address().port}/${path}` })
            await ready(readyWhen ?? `location.pathname + location.search === ${JSON.stringify('/' + path)} && document.readyState === 'complete' && document.querySelectorAll('.work-assigment').length > 0`)
        }
        const hover = async selector => {
            const point = await evaluate(`(() => { const node = document.querySelector(${JSON.stringify(selector)}); node.scrollIntoView({block:'nearest'}); const box = node.getBoundingClientRect(); return { x: box.x + box.width / 2, y: box.y + box.height / 2 } })()`)
            await command("Input.dispatchMouseEvent", { type: "mouseMoved", ...point })
        }
        const click = selector => evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`)
        const key = (key, code = key) => command("Input.dispatchKeyEvent", { type: "keyDown", key, code })
        const screenshot = async name => {
            const capture = await command("Page.captureScreenshot", { format: "png", captureBeyondViewport: true })
            const path = join(tmpdir(), name)
            await writeFile(path, Buffer.from(capture.data, "base64"))
            return path
        }
        await command("Runtime.enable")
        await command("Emulation.setDeviceMetricsOverride", { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false })
        try { await run({ command, evaluate, ready, navigate, hover, click, key, screenshot, profile, send }) }
        catch (error) {
            await screenshot("cotton-game-failure.png")
            error.message += `\nBrowser exceptions: ${JSON.stringify(errors)}`
            throw error
        }
        assert.deepEqual(missing, [], "No missing assets")
        assert.deepEqual(errors, [], "No browser exceptions")
    } finally {
        socket?.close()
        chrome.kill()
        server.closeAllConnections()
        await new Promise(done => server.close(done))
        await delay(300)
        assert.ok(profile.startsWith(join(tmpdir(), "cotton-game-ui-")))
        await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
    }
}
