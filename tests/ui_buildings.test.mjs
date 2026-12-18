import test from "node:test"
import assert from "node:assert/strict"
import { withBrowser } from "./browser.mjs"

test("подтверждение стройки, назначение и отмена через интерфейс", async () =>
{
	await withBrowser(async ({ navigate, evaluate, click }) =>
	{
		await navigate("index.html?debug=1")
		await evaluate(`(async () => {
			const { StartingSetup } = await import("/src/core/content/catalogs.js")
			const game = await import("/src/core/game.js")
			const { refreshGame } = await import("/src/ui/actions.js")
			StartingSetup.events = []
			game.initializeGame(7, { debug: true })
			game.executeDebugEffects({type: "effct_changeMoney", mode: "add", amount: 15000})
			refreshGame(document.querySelector("#App"))
		})()`)
		const getJobs = () => evaluate(`(async () => {
			const game = await import("/src/core/game.js")
			return game.getDebugState().jobs.filter(job => job.mode === "temporary")
		})()`)
		await click('[data-action="build"][data-id="bld_cotton_field"]')
		assert.equal(await evaluate('document.querySelector("#Confirm-Overlay").hidden'), false)
		assert.equal((await getJobs()).length, 0)
		await click('[data-action="accept-confirm"]')
		assert.equal((await getJobs())[0].building_id, "bld_cotton_field")
		await evaluate(`(() => {
			const slider = document.querySelector("#Temporary-Work input[data-job]")
			slider.value = 1
			slider.dispatchEvent(new Event("input", { bubbles: true }))
			slider.dispatchEvent(new Event("change", { bubbles: true }))
		})()`)
		assert.equal((await getJobs())[0].assigned_slaves, 1)
		await click('[data-action="cancel-job"]')
		await click('[data-action="accept-confirm"]')
		assert.equal((await getJobs()).length, 0)
		assert.equal(await evaluate('document.querySelector("#Error-Overlay").hidden'), true)
	})
})

test("кнопка хода вызывает nextTurn и сохраняет незавершённую стройку", async () => {
	await withBrowser(async ({ navigate, evaluate, click }) => {
		await navigate("index.html?debug=1")
		await evaluate(`(async () => {
			const { StartingSetup } = await import("/src/core/content/catalogs.js")
			const game = await import("/src/core/game.js")
			const { refreshGame } = await import("/src/ui/actions.js")
			StartingSetup.events = []
			game.initializeGame(7, { debug: true })
			game.executeDebugEffects({
				type: "effct_startConctruction", id: "bld_cotton_field", production_cost: 500
			})
			refreshGame(document.querySelector("#App"))
		})()`)
		await click("#next-month-button")
		const state = await evaluate(`(async () => (await import("/src/core/game.js")).getDebugState())()`)
		assert.equal(state.turn, 1)
		assert.equal(state.jobs.find(job => job.building_id === "bld_cotton_field").production_required, 500)
		assert.equal(await evaluate('document.querySelector("#Error-Overlay").hidden'), true)
	})
})
