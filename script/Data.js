const gameState = {
	date: {
		year: 1800,
		month: 1
	},

	money: 1200,
	slaves: 10,
	stress: 20,
	grace: -20,
	buildings: {}, // amount of any building
	jobs: {}, // amount of assigned slaves
	decisions: {}, // decisions, their cooldowns etc
	flags: {}, 
	event_history: {}, // things that happened
	active_statuses: {},
	event_queue: [],

}