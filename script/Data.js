const GameState = {
	date: {
		year: 1800,
		month: 1
	},

	money: 1200, // в центах
	slaves: 10,
	stress: 20,
	grace: -20,
	buildings: [], 
	active_statuses: [],
	jobs: [], 
	
	decisions: [], 
	flags: {}, 
	event_history: {}, 

	event_queue: [],
}