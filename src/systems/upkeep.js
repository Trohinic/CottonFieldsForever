// Общая формула для расчёта хода и прогноза.
import { Balance } from "../core/constants.js"
import * as Modifiers from "./modifiers/modifiers.js"
/** @typedef {import("../core/session/game_state.js").GameStateData} GameStateData */
/**
 * Точка формулы содержания рабов с modf_slaveUpkeep; жильё не ограничивает численность.
 * В месячном расчёте передавать frame. Коэффициент ограничен снизу нулём;
 * округляется вниз общая сумма после умножения на численность и базовую стоимость.
 * @param {GameStateData} state Состояние для расчёта.
 * @returns {number} Результат расчёта.
 */
export function calculateSlaveUpkeep(state)
{
	const factor = Math.max(0, Modifiers.calculateModifiedValue(state, "modf_slaveUpkeep"))
	const upkeep = Math.floor(state.slaves * Balance.SLAVE_UPKEEP * factor)
	if (!Number.isSafeInteger(upkeep) || upkeep < 0)
	{
		throw new Error("Некорректная сумма содержания рабов")
	}
	return upkeep
}
