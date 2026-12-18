import { readFile } from 'node:fs/promises'
import { loadGameContent } from "../src/core/content/loader.js"
import { StartingSetup } from "../src/core/content/catalogs.js"
await loadGameContent({ readJSON: async url => JSON.parse(await readFile(url, 'utf8')) })
// Системные сценарии начинают в фазе player; вступление проверяется отдельно.
StartingSetup.events = []
