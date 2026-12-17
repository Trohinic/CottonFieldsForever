import { readFile } from 'node:fs/promises'
import { loadGameContent } from '../src/core/content_loader.js'
import { StartingSetup } from '../src/core/content.js'
await loadGameContent({ readJSON: async url => JSON.parse(await readFile(url, 'utf8')) })
// Системные сценарии начинают в фазе player; вступление проверяется отдельно.
StartingSetup.intro_event_id = null
