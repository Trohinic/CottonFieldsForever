/** Поиск runtime-работы в тестовых сценариях по исходному определению. */
import { createEmptyState } from "../src/core/session/game_state.js"
import { createEntityIdentity } from "../src/core/entities/entity_ids.js"

/** Явная плантация для существующих системных сценариев, независимая от запуска приложения. */
export const ScenarioState = createEmptyState()
Object.assign(ScenarioState, { money: 1200, slaves: 10, stress: 20, grace: -20 })
ScenarioState.jobs.push({ ...createEntityIdentity(ScenarioState, "job_cotton_field"), mode: "permanent", assigned_slaves: 0 })
ScenarioState.buildings.push({ ...createEntityIdentity(ScenarioState, "bld_cotton_field"), amount: 1 })
ScenarioState.buildings.push({ ...createEntityIdentity(ScenarioState, "bld_slave_shack"), amount: 1 })

/**
 * Находит ID единственной нужной работы; неизвестное значение передаётся системе для проверки ошибки.
 * @param {Object} state Состояние теста.
 * @param {string} definition_id Исходный ID.
 * @returns {string} Runtime ID либо неизвестное значение.
 */
export function jobId(state, definition_id) {
	return state.jobs.find((job) => job.definition_id === definition_id)?.id ?? definition_id
}

/**
 * Возвращает факты записи без сгенерированного ID для проверок игрового поведения.
 * @param {Object} entity Runtime-запись.
 * @returns {Object} Остальные поля.
 */
export function withoutId({ id, ...entity }) {
	return entity
}

/**
 * Находит runtime ID агрегированной записи здания в сценарии.
 * @param {Object} state Состояние.
 * @param {string} definition_id Определение здания.
 * @returns {string} Runtime ID либо неизвестное значение для проверки ошибки.
 */
export function buildingId(state, definition_id) {
	return state.buildings.find((building) => building.definition_id === definition_id)?.id ?? definition_id
}

/** Полное определение события без условий; каталог тестов наполняется отдельно. */
export function eventDefinition(id = "evnt_test", fields = {}) {
	return {
		id, name: "Событие", description: "Описание", tags: [], weight: 10,
		base_cooldown: 0, max_uses: -1, conditions: [],
		options: [{ id: "accept", name: "Принять", description: "Ответ", effects: [] }],
		...fields,
	}
}
