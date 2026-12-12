/** Демонстрационный контент по concepts; числа служат для просмотра, не задают баланс игры. */

import { Jobs as JobDefinitions } from "../src/content/jobs.js"

/** Вместимость и локальные назначения для демонстрации каталога. */
const JobPreviews = {
	job_cotton_field: { assigned_slaves: 4, capacity: 10 },
	job_coffee_field: { assigned_slaves: 1, capacity: 10 },
	job_tobacco_field: { assigned_slaves: 0, capacity: 5 },
	job_watermelon_field: {
		assigned_slaves: 0,
		capacity: 10,
	},
	job_stables: { assigned_slaves: 0, capacity: 1 },
	job_forge: { assigned_slaves: 0, capacity: 1 },
	job_overseer: { assigned_slaves: 1, capacity: 1 },
}

/** Все работы каталога с исходными названиями и описаниями, плюс пример временной стройки. @type {Object[]} */
export const Jobs = [
	...Object.values(JobDefinitions).map((job) => ({
		...job,
		assigned_slaves: 0,
		capacity: 10,
		...JobPreviews[job.id],
	})),
	{
		id: "job_construction_cotton_field_2",
		name: "Строительство полей",
		icon: ["construction"],
		description:
			" После завершения добавляет хлопковые поля. Требуется 100 @cog производства. Уплачено 10,00 @money. При отмене <construction;стройки> возвращается половина уплаченного.",
		assigned_slaves: 2,
		capacity: 10,
		production_gained: 35,
		production_required: 100,
	},
]

/** Видимые постройки с примерами доступности. @type {Object[]} */
export const Buildings = [
	{
		id: "bld_cotton_field",
		name: "Хлопковые поля",
		icon: ["cotton_field"],
		group: "farm",
		amount: 1,
		state: "building",
		description:
			"Добавляет десять мест к общей работе на хлопковых полях.\nСтоимость: 10,00 @money · Производство: 100 @cog\nПостроено: 1 · Строится: 1 (35%).\n<upkeep>: 0,10 @money в месяц за поле.",
	},
	{
		id: "bld_coffee_field",
		name: "Кофейные поля",
		icon: ["coffee_field"],
		group: "farm",
		amount: 1,
		description:
			"Даёт 10 мест на кофейных полях. Рабочие увеличивают скорость <construction;строительства>.\nПостроено: 1.",
	},
	{
		id: "bld_tobacco_field",
		name: "Табачные поля",
		icon: ["tobacco_field"],
		group: "farm",
		amount: 0,
		unavailable: true,
		description:
			"Даёт 5 рабочих мест. Каждый рабочий уменьшает @stress <stress> на 1 за месяц до масштабирования.\nНедоступно: достигнут общий лимит построек (5 / 5).",
	},
	{
		id: "bld_corn_field",
		name: "Кукурузные поля",
		icon: ["corn_field"],
		group: "farm",
		amount: 0,
		unavailable: true,
		description:
			"Даёт 10 рабочих мест. Каждый рабочий уменьшает <upkeep;содержание рабов> на 1 доллар до масштабирования.\nНедоступно: достигнут общий лимит построек (5 / 5).",
	},
	{
		id: "bld_slave_shack",
		name: "Хижина раба",
		icon: ["slave_shack"],
		amount: 1,
		description:
			"Увеличивает вместимость <housing;жилья> на 10.\nПостроено: 1.",
	},
	{
		id: "bld_overseer",
		name: "Хижина надсмотрщика",
		icon: ["barn"],
		amount: 1,
		description:
			"Даёт одно место надсмотрщика. Назначение увеличивает @stress <stress> и <efficiency> остальных работ.\nПостроено: 1. Иконка амбара используется в скетче как временная.",
	},
	{
		id: "bld_church",
		name: "Церковь",
		icon: ["church"],
		amount: 0,
		unavailable: true,
		description:
			"Уменьшает прирост стресса и вероятность бунта на 50%. Не требует <upkeep;содержания>. Максимум: 1.\nНедоступно: достигнут общий лимит построек (5 / 5).",
	},
	{
		id: "bld_stables",
		name: "Конюшни",
		icon: ["stables"],
		amount: 0,
		unavailable: true,
		description:
			"Даёт одно рабочее место. Каждый рабочий увеличивает <efficiency> на 10 процентных пунктов до масштабирования по стрессу.\nНедоступно: достигнут общий лимит построек (5 / 5).",
	},
]

/** Решения: доступное, на перезарядке и с невыполненным условием. @type {Object[]} */
export const Decisions = [
	{
		id: "dcsn_inspect_fields",
		icon: [],
		name: "Осмотреть поля",
		note: "Доступно · раз в 12 месяцев",
		description:
			"Осмотреть поля плантации. Отмечает, что поля осмотрены. После применения: <cooldown> 12 месяцев.",
	},
	{
		id: "dcsn_inspect_after_storm",
		icon: [],
		name: "Осмотреть поля после бури",
		note: "Перезарядка: 3 месяца",
		unavailable: true,
		description:
			"Осмотреть поля плантации после бури.\nНедоступно: <cooldown> закончится через 3 месяца.",
	},
	{
		id: "dcsn_repair",
		icon: [],
		name: "Восстановить постройки",
		note: "Недостаточно денег · нужно 15,00 $",
		unavailable: true,
		description:
			"Организовать восстановление построек после непогоды. Демонстрационный пример решения с условием.\nСтоимость: 15,00 @money. В казне: 12,00 @money.\nНедоступно: недостаточно денег.",
	},
]

/** Примеры временного и бессрочного статусов. @type {Object[]} */
export const Statuses = [
	{
		id: "sts_drought",
		name: "Засуха",
		icon: ["cotton", "arrow_down"],
		duration: "3 мес.",
		description:
			"Снижает <efficiency;эффективность> хлопковых полей в течение срока действия.\nОсталось: 3 месяца.",
	},
	{
		id: "sts_order",
		name: "Установленный порядок",
		icon: ["servant"],
		duration: "∞",
		description:
			"Пример бессрочного статуса для просмотра интерфейса. Действует до удаления игровым эффектом.",
	},
]

/** Демонстрационное событие на основе примера из concepts/content/Events.md. @type {Object} */
export const DemoEvent = {
	id: "evnt_crop_failure",
	icon: [],
	name: "Неурожай",
	description:
		"Часть урожая потеряна. На <cotton;хлопковых полях> собрали меньше ожидаемого, и доход плантации оказался под угрозой. Управляющий ждёт вашего решения.",
	options: [
		{
			id: "opt_accept_loss",
			icon: [],
			name: "Смириться с потерями",
			description:
				"Потерять часть @money дохода и получить божью благодать. Поля продолжат работать в обычном порядке.",
		},
		{
			id: "opt_inspect_fields",
			icon: [],
			name: "Осмотреть пострадавшие поля",
			description:
				"Выяснить причину неурожая и оценить состояние посевов <cotton;хлопка>. Осмотр поможет определить, что мешает работе плантации.",
		},
		{
			id: "opt_reduce_workload",
			icon: [],
			name: "Снизить нагрузку на рабочих",
			description:
				"Дать рабочим передышку. Уменьшение нагрузки снизит @stress <stress>, но также сократит ближайший доход. <efficiency> зависит от текущего состояния рабочих.",
		},
	],
}
