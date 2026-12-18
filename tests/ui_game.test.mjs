import test from "node:test"
import assert from "node:assert/strict"
import { readFile, writeFile, readdir } from "node:fs/promises"
import { join } from "node:path"
import { setTimeout as delay } from "node:timers/promises"
import { withBrowser } from "./browser.mjs"

test("запуск загружает последнее локальное сохранение", async () => withBrowser(async ({ navigate, evaluate }) => {
    await navigate("index.html?debug=1")
    await evaluate(`(async () => {
        const game = await import('/src/core/game.js');
        const { saveToStorage } = await import('/src/core/saves/storage.js');
        const { GameRules } = await import('/src/core/constants.js');
        const state = game.getDebugState();
        const write = (name, money, saved_at) => {
            saveToStorage({ ...state, money }, name);
            const key = name === GameRules.AUTOSAVE_KEY ? name : GameRules.SAVE_KEY + ':' + name;
            const save = JSON.parse(localStorage.getItem(key));
            save.saved_at = saved_at;
            localStorage.setItem(key, JSON.stringify(save));
        };
        write('newest', 123, '2026-12-15T12:00:00Z');
        write(GameRules.AUTOSAVE_KEY, 456, '2026-12-14T12:00:00Z');
        write('older', 789, '2026-12-13T12:00:00Z');
        localStorage.setItem(GameRules.SAVE_KEY + ':broken', '{invalid');
    })()`)
    await navigate("index.html?debug=1&reload=manual")
    assert.equal(await evaluate("(async () => (await import('/src/core/game.js')).getDebugState().money)()"), 123)
    await evaluate(`(async () => {
        const { GameRules } = await import('/src/core/constants.js');
        localStorage.removeItem(GameRules.SAVE_KEY + ':newest');
    })()`)
    await navigate("index.html?debug=1&reload=auto")
    assert.equal(await evaluate("(async () => (await import('/src/core/game.js')).getDebugState().money)()"), 456)
}))

test("no_tooltip управляет только тултипом кнопки ответа", async () => withBrowser(async ({ navigate, evaluate }) => {
    await navigate("index.html")
    await evaluate(`(async () => {
        const { renderEvent } = await import('/src/ui/render.js');
        const option = { icon: [], name: 'Ответ', description: '[bld_cotton_field]', is_available: true };
        renderEvent(document.querySelector('#App'), { id: 'test', definition_id: 'test', icon: [], name: 'Событие', description: '', options: [
            { ...option, id: 'default' }, { ...option, id: 'hidden', no_tooltip: true }, { ...option, id: 'shown', no_tooltip: false },
        ] });
    })()`)
    assert.deepEqual(await evaluate('Array.from(document.querySelectorAll(".event-option"), button => button.hasAttribute("data-tooltip"))'), [false, false, true])
    assert.equal(await evaluate('document.querySelectorAll(".event-option-description [data-tooltip]").length'), 3)
}))

test("игровой интерфейс: действия, файлы, перетаскивание, блокировки, тултипы и debug", { timeout: 60000 }, async () => withBrowser(async ({ command, evaluate, ready, navigate, hover, click, key, screenshot, profile, send }) => {
    const view = expression => evaluate(`(async () => { const game = await import('/src/core/game.js'); return ${expression}; })()`)
    const refresh = () => evaluate(`(async () => { const {refreshGame} = await import('/src/ui/actions.js'); refreshGame(document.querySelector('#App')); })()`)
    const effects = async input => {
        await evaluate(`document.querySelector('#Debug-Effect').value = ${JSON.stringify(typeof input === "string" ? input : JSON.stringify(input))}`)
        await evaluate("document.querySelector('#Debug-Form').requestSubmit()")
    }
    await command('Page.enable')
    await command('Page.addScriptToEvaluateOnNewDocument', { source: `{
        const original = window.fetch;
        window.fetch = async (url, options) => {
            const response = await original(url, options);
            if (new URL(url, location.href).pathname !== '/src/content/starting_setup.json') return response;
            const data = await response.json(); data.starting_setup.events = [];
            return new Response(JSON.stringify(data), {headers:{'Content-Type':'application/json'}});
        };
    }` })
    await navigate("index.html")
    assert.equal(await view("game.getGameView().debug"), false)
    await key("~", "Backquote")
    assert.equal(await evaluate("document.querySelector('#Debug-Overlay').hidden"), true)
    assert.equal(await evaluate("document.querySelector('#money-stat .value').textContent.trim()"), "12")
    assert.equal(await evaluate("document.querySelectorAll('#money-stat > img:not(.stat-warning)').length"), 1)
    assert.equal(await evaluate("document.querySelectorAll('#money-stat .value img').length"), 0)
    assert.equal(await evaluate("document.querySelector('#Free-Slaves').closest('.window-head') !== null"), true)
    assert.equal(await evaluate("document.querySelector('#Game-Note').hidden"), true)
    assert.equal(await evaluate("document.body.textContent.includes('Удерживайте курсор секунду')"), false)
    assert.equal(await evaluate("document.querySelector('#building .window-body').firstElementChild.className"), "building-legend")
    assert.equal(await evaluate("document.body.textContent.includes('$')"), false)
    await key("Escape")
    assert.equal(await evaluate("document.querySelector('#Menu-Overlay').hidden"), false)
    await evaluate(`(async()=>{const {GameRules}=await import('/src/core/constants.js');document.querySelector('#Save-Name').value=GameRules.AUTOSAVE_KEY;document.querySelector('#Save-Form').requestSubmit();})()`)
    assert.equal(await evaluate("document.querySelector('#Error-Overlay').hidden"), false)
    assert.equal(await view("game.getGameError()"), null)
    await send("Browser.setDownloadBehavior", { behavior: "allow", downloadPath: profile })
    await click('#Error-Overlay [data-action="download-log"]')
    let logName
    for (let i=0;i<50;i++) {
        logName=(await readdir(profile)).find(name=>name.startsWith('cotton-fields-error-') && name.endsWith('.json'))
        if(logName) break
        await delay(50)
    }
    assert.ok(logName)
    const log=JSON.parse(await readFile(join(profile,logName),'utf8'))
    assert.equal(log.state.money,1200)
    assert.equal(log.session.debug,false)
    assert.equal(log.command.name,'saveGame')
    assert.ok(log.error.stack)
    assert.ok(log.browser.user_agent)
    await click('[data-action="close-error"]')
    assert.equal(await evaluate("document.querySelector('#Menu-Overlay').hidden"), false)
    const invalidPath=join(profile,'invalid-save.json')
    await writeFile(invalidPath,'{invalid')
    const {root:invalidDom}=await command('DOM.getDocument')
    const {nodeId:invalidInput}=await command('DOM.querySelector',{nodeId:invalidDom.nodeId,selector:'#Import-File'})
    await command('DOM.setFileInputFiles',{nodeId:invalidInput,files:[invalidPath]})
    await ready("!document.querySelector('#Error-Overlay').hidden")
    assert.equal(await view("game.getGameError()"),null)
    const importLog=await evaluate(`(async()=>{const {getUiState}=await import('/src/ui/state.js');return getUiState(document.querySelector('#App')).error_report;})()`)
    assert.equal(importLog.command.name,'importSave')
    assert.equal(importLog.error.code,'SAVE_FAILED')
    assert.equal(importLog.command.arguments[0],'{invalid')
    assert.equal(importLog.state.money,1200)
    await key('Escape')
    assert.equal(await evaluate("document.querySelector('#Menu-Overlay').hidden"),false)
    await key("Escape")

    await navigate("index.html?debug=1")
    await key("ё", "Backquote")
    await click('[data-action="debug-money"]')
    assert.equal(await view("game.getDebugState().money"), 101200)
    for (const pref of ["hidden_content", "extra_stats", "entity_metadata"]) await click(`[data-preference="${pref}"]`)
    await key("Escape")
    assert.equal(await evaluate("document.querySelector('#debug-stats').hidden"), false)
    assert.equal(await evaluate("document.querySelectorAll('#Statuses .is-hidden-status').length"), 1)
    await evaluate(`(() => { const slider = document.querySelector('input[data-job]'); slider.value = 3; slider.dispatchEvent(new Event('input',{bubbles:true})); slider.dispatchEvent(new Event('change',{bubbles:true})); })()`)
    assert.equal(await view("game.getGameView().jobs[0].assigned_slaves"), 3)
    await key("~", "Backquote")
    await click('[data-action="debug-slaves"]')
    await effects({ type: "effct_addJob", job: { id: "job_slider_budget", name: "Другая работа", description: "", tags: [], mode: "temporary", base_capacity: -1 } })
    await view("game.assignSlaves(game.getGameView().jobs.find(job=>job.definition_id==='job_slider_budget').id,12)")
    await refresh()
    await key("Escape")
    assert.equal(await evaluate("document.querySelector('input[data-job]').max"), "10")
    assert.equal(await evaluate("document.querySelectorAll('input[data-job]')[1].max"), "20")
    await evaluate(`(()=>{const slider=document.querySelector('input[data-job]');slider.value=20;slider.dispatchEvent(new Event('input',{bubbles:true}));})()`)
    assert.equal(await evaluate("document.querySelector('input[data-job]').value"), "8")
    await evaluate("document.querySelector('input[data-job]').dispatchEvent(new Event('change',{bubbles:true}))")
    assert.equal(await view("game.getGameView().summary.free_slaves"), 0)
    await key("~", "Backquote")
    await effects([{type:'effct_removeJob',definition_id:'job_slider_budget'},{type:'effct_changeSlaves',mode:'add',amount:-10}])
    await key("Escape")
    await evaluate(`(()=>{const slider=document.querySelector('input[data-job]');slider.value=3;slider.dispatchEvent(new Event('change',{bubbles:true}));})()`)
    await click('[data-action="build"][data-id="bld_coffee_field"]')
    assert.equal(await evaluate("document.querySelector('#Confirm-Overlay').hidden"), false)
    await click('[data-action="accept-confirm"]')
    assert.equal(await view("game.getGameView().jobs.some(job => job.mode === 'temporary')"), true)
    assert.equal(await evaluate("document.querySelector('#Temporary-Work .job-name').firstElementChild.dataset.action"), 'cancel-job')
    assert.equal(await evaluate("document.querySelector('#Temporary-Work .job-duration').textContent"), '—')
    const progressWidth=await evaluate("document.querySelector('#Temporary-Work progress').getBoundingClientRect().width")
    await evaluate(`(()=>{const slider=document.querySelector('#Temporary-Work input[data-job]');slider.value=1;slider.dispatchEvent(new Event('change',{bubbles:true}));})()`)
    assert.notEqual(await evaluate("document.querySelector('#Temporary-Work .job-duration').textContent"), '—')
    assert.equal(await evaluate("document.querySelector('#Temporary-Work progress').getBoundingClientRect().width"),progressWidth)
    await click('[data-action="cancel-job"]')
    await click('[data-action="accept-confirm"]')
    assert.equal(await view("game.getGameView().jobs.some(job => job.mode === 'temporary')"), false)

    // Слоты, перезапись, настоящий экспорт и импорт через файловый input.
    await key("Escape")
    await evaluate("document.querySelector('#Save-Name').value = 'Проверка UI'; document.querySelector('#Save-Form').requestSubmit()")
    assert.equal(await view("game.getSaveSlots().length"), 1)
    await evaluate("document.querySelector('#Save-Form').requestSubmit()")
    assert.equal(await evaluate("document.querySelector('#Confirm-Overlay').hidden"), false)
    await click('[data-action="accept-confirm"]')
    await send("Browser.setDownloadBehavior", { behavior: "allow", downloadPath: profile })
    await click('[data-action="export"]')
    let exported
    for (let i = 0; i < 50; i++) {
        exported = (await readdir(profile)).find(name => name.endsWith('.json') && name.startsWith('cotton-fields-') && !name.startsWith('cotton-fields-error-'))
        if (exported) break
        await delay(50)
    }
    assert.ok(exported, "JSON file downloaded")
    const file = JSON.parse(await readFile(join(profile, exported), "utf8"))
    const savedMoney = file.state.money
    assert.equal(file.state.jobs[0].assigned_slaves, 3)
    assert.equal(Object.hasOwn(file.state, "preferences"), false)
    const importPath = join(profile, "import.json")
    file.state.money = 122477
    await writeFile(importPath, JSON.stringify(file))
    const { root: dom } = await command("DOM.getDocument")
    const { nodeId } = await command("DOM.querySelector", { nodeId: dom.nodeId, selector: "#Import-File" })
    await command("DOM.setFileInputFiles", { nodeId, files: [importPath] })
    await ready("document.querySelector('#Menu-Overlay').hidden")
    assert.equal(await view("game.getDebugState().money"), 122477)
    assert.equal(await evaluate("document.querySelector('#money-stat .value').textContent.trim()"), "1,22k")
    await key("Escape")
    await click('[data-action="load"]')
    assert.equal(await view("game.getDebugState().money"), savedMoney)
    await click('[data-action="demolish"][data-id="bld_cotton_field"]')
    await click('[data-action="accept-confirm"]')
    assert.equal(await view("game.getGameView().jobs.length"), 0)
    await key("Escape")
    await click('[data-action="load"]')
    assert.equal(await view("game.getGameView().jobs[0].assigned_slaves"), 3)
    await evaluate("for(let i=0;i<12;i++) document.querySelector('#next-month-button').click()")
    assert.equal(await view("game.getSaveSlots().some(slot=>slot.is_autosave)"), true)
    await key("Escape")
    assert.equal(await evaluate("document.querySelector('#Save-Slots').textContent.includes('Автосохранение')"), true)
    await click('#Save-Slots [data-action="load"][data-id="Проверка UI"]')

    // Каталог решений пуст в авторском контенте; тест добавляет своё определение.
    await evaluate(`(async () => { const { Registry } = await import('/src/core/entities/registry.js'); Registry.decision.dcsn_browser = { id:'dcsn_browser', name:'Проверить поля', description:'Осмотреть [bld_cotton_field;поля].', tags:['inspection'], base_cooldown:3, max_uses:-1, take_conditions:[{type:'cond_moneyAtLeast',amount:100}], take_effects:[{type:'effct_changeMoney',mode:'add',amount:100}] }; })()`)
    await refresh()
    await click('[data-action="decision"]')
    assert.equal(await view("game.getGameView().decisions[0].cooldown"), 3)
    assert.equal(await evaluate("document.querySelector('.decision-cooldown img').alt"), "@unknown")
    await hover('[data-action="decision"]')
    assert.equal(await evaluate("document.querySelectorAll('.game-tooltip .condition-met').length > 0"), true)
    assert.equal(await evaluate("document.querySelector('.tooltip-metadata').textContent.includes('dcsn_browser')"), true)
    assert.equal(await evaluate("[...document.querySelectorAll('.tooltip-section > strong')].some(node=>node.textContent==='Сейчас')"), false)
    await hover('[data-action="build"][data-id="bld_cotton_field"]')
    assert.equal(await evaluate("document.querySelector('.game-tooltip').textContent.includes('Постройка:')"), true)
    assert.equal(await evaluate("document.querySelector('.game-tooltip img[alt=\"@cog\"]') !== null"), true)

    await key("~", "Backquote")
    const status = { id: "sts_browser", name: "Засуха", description: "Меньше урожая. [bld_cotton_field]", tags: ["weather"], is_visible: false, modifiers: [{ type: "modf_stressGain", mode: "multiply", amount: 0.5 }] }
    const event = { id: "evnt_browser", name: "Проверка события", description: "Пришла [sts_browser;засуха].", tags: [], weight: 10, base_cooldown: 0, max_uses: -1, conditions: [], options: [
        { id: "expensive", name: "Дорогой ответ", description: "Недоступен", no_tooltip: false, conditions: [{ type: "cond_moneyAtLeast", amount: 99999999 }], effects: [] },
        { id: "accept", name: "Продолжить", description: "Завершить событие", effects: [] },
    ] }
    await effects([{ type: "effct_addStatus", status }, { type: "effct_addEventToQueue", event }])
    assert.equal(await view("game.getGameView().phase"), "events")
    const eventID = await view("game.getGameView().current_event.id")
    assert.equal(await evaluate('document.querySelector(\'.event-option[data-id="accept"]\').hasAttribute("data-tooltip")'), false)
    assert.equal(await evaluate('document.querySelector(\'.event-option[data-id="expensive"]\').dataset.tooltip'), "entity:option:evnt_browser:expensive")
    const stress = await view("game.getDebugState().stress")
    await click('[data-action="debug-stress-up"]')
    assert.equal(await view("game.getDebugState().stress"), stress + 20)
    await click('[data-action="debug-stress-down"]')
    assert.equal(await view("game.getDebugState().stress"), stress)
    await click('[data-action="debug-slaves"]')
    assert.equal(await view("game.getDebugState().slaves"), 20)
    await effects("{invalid")
    assert.equal(await view("game.getGameError()"), null)
    assert.equal(await evaluate("document.querySelector('#Debug-Message').textContent.length > 0"), true)
    await key("Escape")
    await key("Escape")
    assert.equal(await evaluate("document.querySelector('#Menu-Overlay').hidden"), true)
    assert.equal(await evaluate("document.querySelector('#Game-App').inert"), false)
    const before = await view("JSON.stringify(game.getDebugState())")
    await click('#next-month-button')
    await click('[data-action="build"]')
    await click('[data-action="decision"]')
    await click('[data-id="expensive"]')
    assert.equal(await view("JSON.stringify(game.getDebugState())"), before)
    await hover('#money-stat')
    assert.equal(await evaluate("document.querySelectorAll('.game-tooltip').length"), 1)
    await command("Input.dispatchMouseEvent", { type: "mouseMoved", x: 1, y: 1 })

    // Реальное перетаскивание мышью; окно остаётся в пределах экрана.
    const box = await evaluate("(() => { const b=document.querySelector('#Event-Title').getBoundingClientRect(); return {x:b.left+10,y:b.top+10}; })()")
    await command("Input.dispatchMouseEvent", { type: "mouseMoved", ...box })
    assert.equal(await evaluate(`document.elementFromPoint(${box.x},${box.y}).closest('#Event-Title') !== null`), true, "Drag begins on event heading")
    await command("Input.dispatchMouseEvent", { type: "mousePressed", button: "left", clickCount: 1, ...box })
    await command("Input.dispatchMouseEvent", { type: "mouseMoved", x: box.x + 180, y: box.y + 120, buttons: 1 })
    await command("Input.dispatchMouseEvent", { type: "mouseReleased", button: "left", x: box.x + 180, y: box.y + 120 })
    assert.equal(await evaluate("document.querySelector('.event-window').style.position"), "fixed")
    assert.equal(await evaluate("(() => { const b=document.querySelector('.event-window').getBoundingClientRect(); return b.left>=8 && b.right<=innerWidth-7 && b.top>=8 && b.bottom<=innerHeight-7; })()"), true)
    await hover('#Event-Description .concept-link')
    assert.equal(await evaluate("document.querySelector('.tooltip-heading').textContent"), "Засуха")
    await delay(1100)
    await hover('.game-tooltip .concept-link')
    assert.equal(await evaluate("document.querySelectorAll('.game-tooltip').length"), 2)
    assert.equal(await view("game.getGameView().current_event.id"), eventID)
    await screenshot("cotton-game-event.png")

    // Только definition ID: runtime ID и HTML остаются обычным текстом.
    const refs = await evaluate(`(async () => { const {createRichText}=await import('/src/ui/tooltips/rich_text.js'); const {getUiState}=await import('/src/ui/state.js'); const ui=getUiState(document.querySelector('#App')); const runtime=ui.view.hidden_statuses[0].id; const box=document.createElement('div'); box.append(createRichText('[sts_browser] [sts_browser;погода] ['+runtime+'] [missing] <img src=x onerror=alert(1)>', id=>ui.view.entities[id])); return {links:[...box.querySelectorAll('button')].map(n=>n.textContent),literal:box.textContent.includes('['+runtime+']') && box.textContent.includes('[missing]'),images:box.querySelectorAll('img').length}; })()`)
    assert.deepEqual(refs, { links: ["Засуха", "погода"], literal: true, images: 0 })
    await click('[data-id="accept"]')
    assert.equal(await view("game.getGameView().phase"), "player")

    // Сбой исполнения открывает восстановление; загрузка доступна даже при блокировке.
    await key("~", "Backquote")
    const lastHeader = await evaluate("document.querySelector('#money-stat .value').textContent")
    await effects([{ type: "effct_changeMoney", mode: "add", amount: 100 }, { type: "effct_changeMoney", mode: "multiply", amount: 1e308 }])
    assert.equal(await view("game.getGameError() !== null"), true)
    assert.equal(await evaluate("document.querySelector('#money-stat .value').textContent"), lastHeader)
    assert.equal(await evaluate("document.querySelector('#Recovery-Overlay').hidden"), false)
    await key("Escape")
    await click('#Recovery-Slots [data-action="load"]')
    assert.equal(await view("game.getGameError()"), null)
    assert.equal(await evaluate("document.querySelector('#Recovery-Overlay').hidden"), true)

    const autosaveState=await evaluate(`(async()=>{const {GameRules}=await import('/src/core/constants.js');return JSON.parse(localStorage.getItem(GameRules.AUTOSAVE_KEY)).state;})()`)
    await navigate("index.html?debug=1")
    assert.equal(await evaluate("document.querySelector('[data-preference=extra_stats]').checked"), true)
    assert.equal(await evaluate("document.querySelector('#debug-stats').hidden"), false)
    assert.equal(await view("game.getGameView().summary.money"), autosaveState.money)
    assert.equal(await view("game.getGameView().summary.turn"), autosaveState.turn)
    assert.equal(await view("game.getGameView().debug"), true)
    await screenshot("cotton-game-desktop.png")
    // Debug из обычного меню может создать событие: меню сразу закрывается.
    await key("Escape")
    await key("~", "Backquote")
    await effects({ type: "effct_addEventToQueue", event })
    assert.equal(await evaluate("document.querySelector('#Menu-Overlay').hidden"), true)
    assert.equal(await evaluate("Number(getComputedStyle(document.querySelector('#Debug-Overlay')).zIndex) > Number(getComputedStyle(document.querySelector('#Event-Overlay')).zIndex)"), true)
    await evaluate("document.querySelector('#Debug-Effect').focus()")
    await key("ё", "Backquote")
    assert.equal(await evaluate("document.querySelector('#Debug-Overlay').hidden"), true)
    await evaluate("document.querySelector('#money-stat').focus()")
    await key("Tab")
    assert.equal(await evaluate("document.activeElement.closest('#Event-Overlay') !== null"), true)
    await click('[data-id="accept"]')
    await command("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: false })
    assert.equal(await evaluate("document.documentElement.scrollWidth <= innerWidth"), true)
    await screenshot("cotton-game-mobile.png")
    // Восстановление нужно, когда не осталось ни одного корректного слота.
    await evaluate(`(async()=>{const {GameRules}=await import('/src/core/constants.js');localStorage.setItem(GameRules.AUTOSAVE_KEY,'{broken');localStorage.setItem(GameRules.SAVE_KEY+':Проверка UI','{broken');})()`)
    await command("Page.reload")
    await ready("document.querySelector('#Recovery-Overlay') && !document.querySelector('#Recovery-Overlay').hidden")
    assert.equal(await evaluate("document.querySelector('#Recovery-Slots').textContent.includes('Проверка UI')"), true)
    assert.equal(await evaluate(`(async()=>{const {GameRules}=await import('/src/core/constants.js');return localStorage.getItem(GameRules.AUTOSAVE_KEY);})()`),'{broken')
    await click('#Recovery-Slots [data-action="delete-save"]')
    await click('[data-action="cancel-confirm"]')
    assert.equal(await evaluate("document.querySelectorAll('#Recovery-Slots .save-slot').length"),2)
    await click('#Recovery-Slots [data-action="delete-save"]')
    await click('[data-action="accept-confirm"]')
    assert.equal(await evaluate("document.querySelectorAll('#Recovery-Slots .save-slot').length"),1)
    await click('#Recovery-Slots [data-action="delete-save"]')
    await click('[data-action="accept-confirm"]')
    assert.equal(await evaluate("document.querySelectorAll('#Recovery-Slots .save-slot').length"),0)
    await navigate('index.html')
    assert.equal(await view('game.getGameView().summary.turn'),0)
    assert.deepEqual(await view('game.getSaveSlots()'),[])
    await key('Escape')
    await evaluate("document.querySelector('#Save-Name').value='Удалить';document.querySelector('#Save-Form').requestSubmit()")
    await click('#Save-Slots [data-action="delete-save"]')
    await click('[data-action="accept-confirm"]')
    assert.deepEqual(await view('game.getSaveSlots()'),[])
}))
