/** Определения событий и ответов. У каждого события обязателен хотя бы один видимый доступный ответ без условий. */

/** Каталог defined-событий по ID; пример не участвует в случайной выборке. */
export const Events = {}

/** Пример отрицательного события; вес, потери и изменение благодати иллюстративны. Благодать меняют сами эффекты. */
export const EventExample = {
	id: "evnt_crop_failure",
	icon: [],
	name: "Crop Failure",
	description: "Part of the crop has been lost.",
	tags: ["field", "negative"],
	weight: 10,
	base_cooldown: 12,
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
			effects: [
				{ type: "effct_changeMoney", mode: "add", amount: -100 },
				{ type: "effct_changeGrace", mode: "add", amount: 10 },
			],
		},
	],
}
