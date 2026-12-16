/** Определения событий и ответов. У каждого события обязателен хотя бы один видимый доступный ответ без условий. */

/** Каталог defined-событий по ID; пример не участвует в случайной выборке. */
export const Events = {
	evnt_tutorial: {
		id: "evnt_tutorial",
		icon: [],
		name: "Туториал",
		description: "Привет, это туториал! \n [job_cotton_field]",
		tags: ["tutorial"],
		weight: -1000,
		base_cooldown: 0,
		grace_change: 0,
		max_uses: 1,
		conditions: [],
		options: [
			{
				id: "opt_okay",
				icon: [],
				name: "Хорошо",
				description: "",
				conditions: [],
				is_visible_conditions: [],
				effects: [],
			},
		],
	},
}

/** Пример отрицательного события; вес, потери и grace_change иллюстративны. */
export const EventExample = {
	id: "evnt_crop_failure",
	icon: [],
	name: "Crop Failure",
	description: "Part of the crop has been lost.",
	tags: ["field", "negative"],
	weight: 10,
	base_cooldown: 12,
	grace_change: 10,
	max_uses: -1,
	conditions: [],
	options: [
		{
			id: "opt_accept_loss",
			icon: [],
			name: "Accept the loss",
			description: "Lose part of the income and gain God's Grace.",
			conditions: [],
			is_visible_conditions: [],
			effects: [{ type: "effct_changeMoney", mode: "add", amount: -100 }],
		},
	],
}
