import { ConditionHandler } from "./Conditions.js"
import { checkCondition } from "./Conditions.js"

console.log("Running ConditionsTest.js...")

function test1() {
	const context = {
		state: {
			money: 100,
			slaves: 5,
			stress: 10,
			grace: 20,
			date: { year: 1805, month: 5 },
			buildings: [
				{ type: "farm", amount: 10 },
				{ type: "mill", amount: 5 },
			],
			jobs: [{ type: "construction" }, { type: "cotton_picker" }],
			flags: { flag1: true, flag2: false },
			event_history: { lucky_pearl: true, wandering_trader: 2 },
		},
	}

	const conditionTrue = [
		{ type: "cond_moneyAtLeast", amount: 50 },
		{ type: "cond_slavesAtLeast", amount: 5 },
		{ type: "cond_stressBelow", amount: 25 },
		{ type: "cond_graceAtLeast", amount: 5 },
		{
			type: "cond_any",
			conditions: [
				{ type: "cond_moneyAtLeast", amount: 50 },
				{ type: "cond_slavesAtLeast", amount: 100 },
			],
		},
		{
			type: "cond_not",
			condition: { type: "cond_moneyBelow", amount: 50 },
		},
		{ type: "cond_yearAtLeast", amount: 1800 },
		{ type: "cond_yearBelow", amount: 1900 },
		{ type: "cond_yearIs", amount: 1805 },
		{ type: "cond_monthIs", month: "May" },
		{ type: "cond_seasonIs", season: "Spring" },
		{ type: "cond_hasBuilding", building: "farm" },
		{ type: "cond_hasBuildingAtLeast", building: "mill", amount: 5 },
		{ type: "cond_hasFlag", flag: "flag1" },
		{ type: "cond_eventStageIs", event: "wandering_trader", stage: 2 },
		{ type: "cond_jobExists", job: "construction" },
		{ type: "cond_eventOccurred", event: "lucky_pearl" },
	]

	const conditionFalse = {
		type: "cond_any",
		conditions: [
			{ type: "cond_moneyAtLeast", amount: 200 },
			{ type: "cond_slavesAtLeast", amount: 100 },
			{ type: "cond_stressBelow", amount: 5 },
			{ type: "cond_graceAtLeast", amount: 25 },
			{
				type: "cond_all",
				conditions: [
					{ type: "cond_moneyAtLeast", amount: 200 },
					{ type: "cond_slavesAtLeast", amount: 100 },
				],
			},
			{
				type: "cond_not",
				condition: { type: "cond_moneyAtLeast", amount: 50 },
			},
			{ type: "cond_yearAtLeast", amount: 1830 },
			{ type: "cond_yearBelow", amount: 1800 },
			{ type: "cond_yearIs", amount: 1804 },
			{ type: "cond_monthIs", month: "April" },
			{ type: "cond_seasonIs", season: "Winter" },
			{ type: "cond_hasBuilding", building: "mines" },
			{ type: "cond_hasBuildingAtLeast", building: "mill", amount: 50 },
			{ type: "cond_hasFlag", flag: "flag2" },
			{ type: "cond_eventStageIs", event: "wandering_trader", stage: 1 },
			{ type: "cond_jobExists", job: "torture" },
			{ type: "cond_eventOccurred", event: "earthquake" },
		],
	}

	console.log(
		"Test 1: conditionTrue should be true:",
		checkCondition(conditionTrue, context),
	) // Expected: true
	console.log(
		"Test 2: conditionFalse should be false:",
		checkCondition(conditionFalse, context),
	) // Expected: false
}
test1()
