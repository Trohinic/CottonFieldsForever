function monthNumberToName(num) {
	const MONTHS = ["January", "February", "March", "April", "May", "June",
		"July", "August", "September", "October", "November", "December"];
	return MONTHS[num - 1];
}

function monthNameToNumber(name) {
	const MONTHS = ["January", "February", "March", "April", "May", "June",
		"July", "August", "September", "October", "November", "December"];
	return MONTHS.indexOf(name) + 1;
}



export const ConditionHandler = {
	cond_any(condition, context) {
		return condition.conditions.some(item => checkCondition(item, context))
	},
	cond_all(condition, context) {
		return condition.conditions.every(item => checkCondition(item, context))
	},
	cond_not(condition, context) {
		return !checkCondition(condition.condition, context)
	},

	cond_moneyAtLeast(condition, context) {
		return context.state.money >= condition.amount
	},
	cond_moneyBelow(condition, context) {
		return context.state.money < condition.amount
	},
	cond_slavesAtLeast(condition, context) {
		return context.state.slaves >= condition.amount
	},
	cond_slavesBelow(condition, context) {
		return context.state.slaves < condition.amount
	},
	cond_stressAtLeast(condition, context) {
		return context.state.stress >= condition.amount
	},
	cond_stressBelow(condition, context) {
		return context.state.stress < condition.amount
	},
	cond_graceAtLeast(condition, context) {
		return context.state.grace >= condition.amount
	},
	cond_graceBelow(condition, context) {
		return context.state.grace < condition.amount
	},

	cond_yearAtLeast(condition, context) {
		return context.state.date.year >= condition.amount
	},
	cond_yearBelow(condition, context) {
		return context.state.date.year < condition.amount
	},
	cond_yearIs(condition, context) {
		return context.state.date.year === condition.amount
	},
	cond_monthIs(condition, context) {
		return monthNumberToName(context.state.date.month) === condition.month
	},
	cond_seasonIs(condition, context) {
		const season_names = ["Winter", "Spring", "Summer", "Autumn"]
		return season_names[Math.floor((context.state.date.month % 12) / 3)] === condition.season
	},

	cond_hasBuilding(condition, context) {
		return context.state.buildings.some(building => building.type === condition.building && building.amount > 0)
	},
	cond_hasBuildingAtLeast(condition, context) {
		const building_amount = context.state.buildings
			.filter(building => building.type === condition.building)
			.reduce((amount, building) => amount + building.amount, 0)
		return building_amount >= condition.amount
	},
	cond_hasFlag(condition, context) {
		return context.state.flags[condition.flag] === true
	},
	cond_hasStatus(condition, context) {
		return context.state.active_statuses.some(status => status.type === condition.status)
	},
	cond_jobExists(condition, context) {
		return context.state.jobs.some(job => job.type === condition.job)
	},
	cond_eventStageIs(condition, context) {
		return (context.state.event_history[condition.event] ?? null) === condition.stage
	},
	cond_eventOccurred(condition, context) {
		return condition.event in context.state.event_history
	},
}

export function checkCondition(condition, context) {
	if (Array.isArray(condition)) return condition.every(item => checkCondition(item, context))
	if (!condition || !Object.hasOwn(ConditionHandler, condition.type)) {
		throw new Error(`Unknown condition type: ${condition?.type}. Context state: ${JSON.stringify(context)}`)
	}
	return ConditionHandler[condition.type](condition, context)
}
