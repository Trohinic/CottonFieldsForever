/** Определения событий и ответов. У каждого события обязателен хотя бы один видимый доступный ответ без условий. */

/** Каталог defined-событий по ID; пример не участвует в случайной выборке. */
export const Events = {
    evnt_tutorial_1: {
        id: "evnt_tutorial_1",
        icon: [],
        name: "Туториал",
        description: "Cotton Fields Forever - это браузерная пошаговая стратегия в сеттинге южной плантации чернокожих 1800х годов. \n\nХотите пройти обучения?",
        tags: [
            "tutorial",
        ],
        weight: -1000,
        base_cooldown: 0,
        grace_change: 0,
        max_uses: 1,
        conditions: [],
        options: [
            {
                id: "opt_yes_tutorial",
                icon: [],
                name: "Да, конечно (туториал)",
                description: "",
                conditions: [],
                is_visible_conditions: [],
                effects: [],
                no_tooltip: true,
            },
            {
                id: "opt_no_tutorial",
                name: "Мне не нужен туториал, приятель",
                description: "",
                icon: [],
                no_tooltip: true,
                conditions: [],
                is_visible_conditions: [],
                effects: [],
            },
        ],
    },
    evnt_early_development: {
        id: "evnt_early_development",
        name: "Игра всё ещё в разработке",
        description: "Приветствую! Меня зовут Trohinic и я только начал делать эту игру, так что если возникнут какие-либо баги, пиши мне в тгк c прикреплённым файлом сохранения\n\n@CottonFieldsForever\n\nУдачной игры!",
        tags: [
            "system",
        ],
        icon: [],
        weight: -1000,
        base_cooldown: 0,
        grace_change: 0,
        max_uses: 1,
        conditions: [],
        options: [
            {
                id: "opt_1",
                name: "Всё, понял, спасибо за прекрасную игру!",
                description: "",
                icon: [
                    "summer",
                ],
                no_tooltip: true,
                conditions: [],
                is_visible_conditions: [],
                effects: [],
            },
        ],
    },
    evnt_unusual_big_cotton: {
        id: "evnt_unusual_big_cotton",
        name: "Необычайно большой хлопок",
        description: "Управляющий приносит вам хлопок размером с кулак! Урожай выдался удивительно хорошим",
        tags: [
            "good",
            "cotton",
            "harvest",
            "random",
        ],
        icon: [
            "cotton",
        ],
        weight: 10,
        base_cooldown: 6,
        grace_change: -1,
        max_uses: -1,
        conditions: [
            {
                type: "cond_hasJob",
                tag: "cotton",
            },
        ],
        options: [
            {
                id: "opt_1",
                name: "Отлично! ",
                description: "",
                icon: [
                    "money",
                ],
                no_tooltip: false,
                conditions: [],
                is_visible_conditions: [],
                effects: [
                    {
                        type: "effct_changeMoney",
                        mode: "add",
                        amount: 10000,
                    },
                ],
            },
        ],
    },
    evnt_insects_parasite_cotton: {
        id: "evnt_insects_parasite_cotton",
        name: "Насекомые вредители",
        description: "Вы прибываете на поля и видите ужасающую картину: сотни пустых коробочек хлопка, а вокруг гусеницы - Хлопковые Совки. Они выедают бутоны оставляя вас ни с чем.\n\nЕсли не избавиться от насекомых, то они перейдут на другие поля!",
        tags: [
            "negative",
            "random",
            "harvest",
            "insects",
        ],
        icon: [],
        weight: 10,
        base_cooldown: 12,
        grace_change: 10,
        max_uses: -1,
        conditions: [
            {
                type: "cond_hasBuilding",
                tag: "cotton",
            },
        ],
        options: [
            {
                id: "opt_pick_cotton",
                name: "Пройтись по полям и избавиться от зараженных коробочек",
                description: "",
                icon: [
                    "stress",
                ],
                no_tooltip: false,
                conditions: [],
                is_visible_conditions: [],
                effects: [
                    {
                        type: "effct_changeStress",
                        mode: "add",
                        amount: 5,
                    },
                    {
                        type: "effct_addStatus",
                        definition_id: "sts_event_cotton_owlets",
                    },
                ],
            },
            {
                id: "opt_burn_field",
                name: "Поле уже не спасти, придётся его сжечь",
                description: "",
                icon: [],
                no_tooltip: false,
                conditions: [],
                is_visible_conditions: [],
                effects: [
                    {
                        type: "effct_removeBuilding",
                        definition_id: "bld_cotton_field",
                        amount: 1,
                    },
                ],
            },
        ],
    },
    evnt_giant_pumpkin: {
        id: "evnt_giant_pumpkin",
        name: "Гигантская тыква",
        description: "80.. нет, целых 100 фунтов! Этот гигант вырос на огороде: огромная оранжевая тыква, размером с упитанную свинью. \n\nРабы обступили её, они бы тоже не отказались от частички гигантской тыквы.\n\nЧто делать?",
        tags: [
            "good",
            "garden",
            "random",
            "giant",
        ],
        icon: [],
        weight: 5,
        base_cooldown: 24,
        grace_change: -1,
        max_uses: -1,
        conditions: [],
        options: [
            {
                id: "opt_eat_pumpkin_myself",
                name: "Съесть тыкву самому",
                description: "После всего, почему бы не отведать тыкву самому?",
                icon: [
                    "feeding",
                ],
                no_tooltip: true,
                conditions: [],
                is_visible_conditions: [],
                effects: [
                    {
                        type: "effct_changeData",
                        key: "obesity",
                        mode: "add",
                        amount: 1,
                    },
                ],
            },
            {
                id: "opt_sell_pumpkin_at_city",
                name: "Продать тыкву на городской выставке",
                description: "",
                icon: [
                    "money",
                ],
                no_tooltip: false,
                conditions: [],
                is_visible_conditions: [],
                effects: [
                    {
                        type: "effct_changeMoney",
                        mode: "add",
                        amount: 10000,
                    },
                ],
            },
            {
                id: "opt_give_it_to_slaves",
                name: "Дать рабам",
                description: "",
                icon: [
                    "slave",
                ],
                no_tooltip: false,
                conditions: [],
                is_visible_conditions: [],
                effects: [
                    {
                        type: "effct_changeStress",
                        mode: "add",
                        amount: -20,
                    },
                    {
                        type: "effct_changeGrace",
                        mode: "add",
                        amount: 10,
                    },
                ],
            },
        ],
    },
    evnt_giant_pumpkin_bad: {
        id: "evnt_giant_pumpkin_bad",
        name: "Гигантская тыква",
        description: "Раб отводит вас в огород, где посреди чернокожей толпы лежит огромная тыква бледно-оранжвого цвета, на все 90, нет, 100 фунтов!\n\nЧто с ней делать?",
        tags: [
            "giant",
            "garden",
            "random",
        ],
        icon: [],
        weight: 4,
        base_cooldown: 50,
        grace_change: 1,
        max_uses: -1,
        conditions: [],
        options: [
            {
                id: "opt_eat_it_myself",
                name: "Съесть тыкву самому",
                description: "Я заслужил",
                icon: [
                    "feeding",
                ],
                no_tooltip: true,
                conditions: [],
                is_visible_conditions: [],
                effects: [
                    {
                        type: "effct_changeData",
                        key: "obesity",
                        mode: "add",
                        amount: 1,
                    },
                    {
                        type: "effct_randomChance",
                        chance: 50,
                        success: [
                            {
                                type: "effct_addEventToQueue",
                                definition_id: "evnt_giant_pumpkin_bad_poisoning",
                            },
                        ],
                        failure: [],
                    },
                ],
            },
            {
                id: "opt_give_to_slaves",
                name: "Отдать рабам",
                description: "",
                icon: [
                    "slave",
                ],
                no_tooltip: true,
                conditions: [],
                is_visible_conditions: [],
                effects: [],
            },
            {
                id: "opt_sell_on_market",
                name: "Продать на выставке",
                description: "Она будет под 50 долларов!",
                icon: [
                    "money",
                ],
                no_tooltip: true,
                conditions: [],
                is_visible_conditions: [],
                effects: [
                    {
                        type: "effct_randomChance",
                        chance: 50,
                        success: [
                            {
                                type: "effct_changeMoney",
                                mode: "add",
                                amount: 5000,
                            },
                        ],
                        failure: [
                            {
                                type: "effct_addEventToQueue",
                                definition_id: "evnt_giant_pumpkin_bad_market",
                            },
                        ],
                    },
                ],
            },
        ],
    },
    evnt_giant_pumpkin_bad_poisoning: {
        id: "evnt_giant_pumpkin_bad_poisoning",
        name: "Вы отравились!",
        description: "Тыква оказалась нехорошей, вас рвало и дристало весь день, пришлось позвать врача",
        tags: [
            "system",
        ],
        icon: [],
        weight: -1000,
        base_cooldown: 0,
        grace_change: 0,
        max_uses: -1,
        conditions: [],
        options: [
            {
                id: "opt_pay_doctor",
                name: "Я ненавижу тебя, тыква...",
                description: "",
                icon: [],
                no_tooltip: false,
                conditions: [],
                is_visible_conditions: [],
                effects: [
                    {
                        type: "effct_changeMoney",
                        mode: "add",
                        amount: -1500,
                    },
                ],
            },
        ],
    },
    evnt_giant_pumpkin_bad_slaves_poisoning: {
        id: "evnt_giant_pumpkin_bad_slaves_poisoning",
        name: "Рабы отравились!",
        description: "После сытного ужина тыквой рабы один за другим начали тошнить и дристать. Они были *очень* благодарны вашему подарку",
        tags: [
            "system",
        ],
        icon: [],
        weight: -1000,
        base_cooldown: 0,
        grace_change: -5,
        max_uses: -1,
        conditions: [],
        options: [
            {
                id: "opt_call_doctor",
                name: "Позовите врача!",
                description: "",
                icon: [],
                no_tooltip: false,
                conditions: [
                    {
                        type: "cond_moneyAtLeast",
                        amount: 10000,
                    },
                ],
                is_visible_conditions: [],
                effects: [
                    {
                        type: "effct_changeMoney",
                        mode: "add",
                        amount: -10000,
                    },
                    {
                        type: "effct_changeGrace",
                        mode: "add",
                        amount: 20,
                    },
                ],
            },
            {
                id: "opt_they_be_fine",
                name: "Никто ещё не умирал от небольшого поноса",
                description: "Откуда мне было знать?",
                icon: [],
                no_tooltip: false,
                conditions: [],
                is_visible_conditions: [],
                effects: [
                    {
                        type: "effct_changeStress",
                        mode: "add",
                        amount: 10,
                    },
                    {
                        type: "effct_changeGrace",
                        mode: "add",
                        amount: -5,
                    },
                    {
                        type: "effct_addStatus",
                        definition_id: "sts_giant_pumpkin_bad_slaves_poisoning",
                    },
                ],
            },
        ],
    },
    evnt_giant_pumpkin_bad_market: {
        id: "evnt_giant_pumpkin_bad_market",
        name: "Зараженная тыква!",
        description: "Покупатели выстроились в большую очередь перед вашей тыквой, пока один из них пристально не посмотрел на вашу тыкву и не выкрикнул:\n\n\"Ты нас всех отравить захотел!? Вся тыква в грибке!\"\n\nПришлось вернуть всем деньги и заплатить штраф, чтоб их побрало!",
        tags: [
            "system",
        ],
        icon: [],
        weight: -1000,
        base_cooldown: 0,
        grace_change: 0,
        max_uses: -1,
        conditions: [],
        options: [
            {
                id: "opt_pay_fine",
                name: "Я не знал, честно!",
                description: "",
                icon: [
                    "money",
                    "double_arrow_down",
                ],
                no_tooltip: false,
                conditions: [],
                is_visible_conditions: [],
                effects: [
                    {
                        type: "effct_changeMoney",
                        mode: "add",
                        amount: -10000,
                    },
                ],
            },
        ],
    },
    evnt_annual_slave_market: {
        id: "evnt_annual_slave_market",
        name: "Ежегодный аукцион рабов",
        description: "В городе собрались самые уважаемые и богатые работорговцы штата, чтобы купить и продать рабов по выгодным ценам",
        tags: [
            "random",
            "market",
        ],
        icon: [
            "market",
            "slave",
        ],
        weight: 20,
        base_cooldown: 24,
        grace_change: 0,
        max_uses: -1,
        conditions: [
            {
                type: "cond_seasonIs",
                season: "Autumn",
            },
        ],
        options: [
            {
                id: "opt_buy_a_couple",
                name: "Куплю парочку (5)",
                description: "",
                icon: [],
                no_tooltip: false,
                conditions: [
                    {
                        type: "cond_moneyAtLeast",
                        amount: 10000,
                    },
                ],
                is_visible_conditions: [],
                effects: [
                    {
                        type: "effct_changeMoney",
                        mode: "add",
                        amount: -10000,
                    },
                    {
                        type: "effct_changeSlaves",
                        mode: "add",
                        amount: 5,
                    },
                ],
            },
            {
                id: "opt_buy_a_bunch",
                name: "Куплю дюжину (20)",
                description: "",
                icon: [],
                no_tooltip: false,
                conditions: [
                    {
                        type: "cond_moneyAtLeast",
                        amount: 40000,
                    },
                ],
                is_visible_conditions: [],
                effects: [
                    {
                        type: "effct_changeMoney",
                        mode: "add",
                        amount: -40000,
                    },
                    {
                        type: "effct_changeSlaves",
                        mode: "add",
                        amount: 20,
                    },
                ],
            },
            {
                id: "opt_buy_a_lot",
                name: "Куплю много (50)",
                description: "",
                icon: [],
                no_tooltip: false,
                conditions: [
                    {
                        type: "cond_moneyAtLeast",
                        amount: 100000,
                    },
                ],
                is_visible_conditions: [],
                effects: [
                    {
                        type: "effct_changeMoney",
                        mode: "add",
                        amount: -100000,
                    },
                    {
                        type: "effct_changeSlaves",
                        mode: "add",
                        amount: 50,
                    },
                ],
            },
            {
                id: "opt_no",
                name: "Пожалуй, откажусь",
                description: "",
                icon: [],
                no_tooltip: true,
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
