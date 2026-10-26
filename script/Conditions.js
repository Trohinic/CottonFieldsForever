
const conditionHandler = {
	/*  
	{
		type: "_",
		amount:  %number%
	}
	*/
	moneyAtLeast(condition, contex) {
		return contex.state.money >= condition.amount
	},
	moneyBelow(condition, contex) {
		return contex.state.money < condition.amount
	},

	slavesAtLeast(condition, contex) {
		return contex.state.slaves >= condition.amount
	},
	slavesBelow(condition, contex) {
		return contex.state.slaves < condition.amount
	},

	stressAtLeast(condition, contex) {
		return contex.state.stress >= condition.amount
	},
	stressBelow(condition, contex) {
		return contex.state.stress < condition.amount
	},

	graceAtLeast(condition, contex) {
		return contex.state.grace >= condition.amount
	},
	graceBelow(condition, contex) {
		return contex.state.grace < condition.amount
	},

	yearAtLeast(condition, contex) {
		return contex.state.date.year >= condition.amount
	},
	yearBelow(condition, contex) {
		return contex.state.date.year < condition.amount
	},
	yearIs(condition, contex) {
		return contex.state.date.year === condition.amount
	},

	/*
	{
		type: "seasonIs",
		season:  %string%
	}
	*/
	seasonIs(condition, contex) {
		return getSeason(contex.state.date.month) === condition.season
	},
	/*
	{
		type: "monthIs",
		month:  %string%
	}
	*/
	monthIs(condition, contex) {
		return contex.state.date.month == condition.month
	},
	/*
	{
		type: "hasBuilding",
		building:  %string%
	}
	*/
	hasBuilding(condition, contex) {
		if (condition.building in contex.state.buildings) {
			return contex.state.buildings[condition.building] > 0;
		}
	},
	/*
	{
		type: "buildingAmountAtLeast",
		building: %string%,
		amount: %number%
	}
	*/
	buildingAmountAtLeast(condition, contex) {
		if (condition.building in contex.state.buildings) {
			return contex.state.buildings[condition.building] >= condition.amount;
		}
	},
	/*
	{
		type: "hasFlag",
		flag: %string%,
	}
	*/
	hasFlag(condition, contex) {
		if (condition.flag in contex.state.flags) {
			return contex.state.flags[condition.flag];
		}
	},
	/*
	{
		type: "hasStatus",
		status: %string%,
	}
	*/
	hasStatus(condition, contex) {
		if (condition.status in contex.state.activeStatuses) {
			return contex.state.activeStatuses.some(status => status.type === contex.status)
		}
	},
	/*
	{
		type: "eventStageIs",
		event: %string%,
		stage: %string%
	}
	*/
	





}