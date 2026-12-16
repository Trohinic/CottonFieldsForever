/** Каталог общих постоянных работ. Работы открываются зданиями; места дают modf_jobCapacity. */

/** Восемь работ плантации; общие работы открываются зданиями. */
export const Jobs = {
    job_cotton_field: {
        id: "job_cotton_field",
        icon: [
            "cotton"
        ],
        name: "Хлопковые поля",
        description: "Зное солнце... пора собирать хлопок. \n\n Каждый назначенный раб базово производит 1 @money / мес",
        tags: [
            "field",
            "cotton",
            "permanent"
        ],
        mode: "permanent",
        base_capacity: 0,
        per_slave_effects: [
            {
                type: "effct_changeMoney",
                mode: "add",
                amount: 100
            }
        ],
        per_slave_modifiers: [],
        on_complete_effects: []
    },
    job_corn_field: {
        id: "job_corn_field",
        icon: [
            "corn"
        ],
        name: "Кукурузные поля",
        description: "Кукуруза всему голова \n\n Каждый назначенный раб базово производит 1 @money / мес.",
        tags: [
            "field",
            "corn",
            "permanent"
        ],
        mode: "permanent",
        base_capacity: 0,
        per_slave_effects: [
            {
                type: "effct_changeMoney",
                mode: "add",
                amount: 100
            }
        ],
        per_slave_modifiers: [],
        on_complete_effects: []
    },
    job_coffee_field: {
        id: "job_coffee_field",
        icon: [
            "coffee"
        ],
        name: "Кофейные поля",
        description: "Просто чёрного кофе мне! \n\n Каждый назначенный раб увеличивает скорость <construction;строительства> @construction@arrow_up на 1%",
        tags: [
            "field",
            "coffee",
            "permanent"
        ],
        mode: "permanent",
        base_capacity: 0,
        per_slave_effects: [],
        per_slave_modifiers: [
            {
                type: "modf_constructionSpeed",
                mode: "add_procent",
                amount: 1
            }
        ]
    },
    job_tobacco_field: {
        id: "job_tobacco_field",
        icon: [
            "tobacco"
        ],
        name: "Табачные поля",
        description: "Ничто так не расслабляет, как старый добрый табак \n\n Каждый назначенный раб снижает <stress;стресс> @stress@arrow_down на 1 в месяц",
        tags: [
            "field",
            "tobacco",
            "permanent"
        ],
        mode: "permanent",
        base_capacity: 0,
        per_slave_effects: [
            {
                type: "effct_changeStress",
                mode: "add",
                amount: -1
            }
        ],
        per_slave_modifiers: []
    },
    job_watermelon_field: {
        id: "job_watermelon_field",
        icon: [
            "watermelon"
        ],
        name: "Арбузные поля",
        description: "Вкусные и сочные арбузы, утоляют голод и жажду \n\n Каждый назначенный раб уменьшает содержание рабов @feeding@arrow_up на 1%",
        tags: [
            "field",
            "watermelon",
            "permanent"
        ],
        mode: "permanent",
        base_capacity: 0,
        per_slave_effects: [],
        per_slave_modifiers: [
            {
                type: "modf_slaveUpkeep",
                mode: "add_procent",
                amount: -1
            }
        ]
    },
    job_stables: {
        id: "job_stables",
        icon: [
            "horse"
        ],
        name: "Конюшни",
        description: "Тпру! Игого! Фрр! \n\n Каждый назначенный раб увеличивает <efficiency;эффективность> @power@arrow_up других работ на 10%",
        tags: [
            "stables",
            "permanent"
        ],
        mode: "permanent",
        base_capacity: 0,
        per_slave_effects: [],
        per_slave_modifiers: [
            {
                type: "modf_jobEfficiency",
                tag: "all",
                mode: "add_procent",
                amount: 10
            }
        ]
    },
    job_forge: {
        id: "job_forge",
        icon: [
            "anvil"
        ],
        name: "Кузня",
        description: "Куй железо пока горячо! \n\n Каждый назначенный раб увеличивает <efficiency;эффективность> @power@arrow_up других работ на 20%",
        tags: [
            "forge",
            "permanent"
        ],
        mode: "permanent",
        base_capacity: 0,
        per_slave_effects: [],
        per_slave_modifiers: [
            {
                type: "modf_jobEfficiency",
                tag: "all",
                mode: "add_procent",
                amount: 20
            }
        ]
    },
    job_overseer: {
        id: "job_overseer",
        icon: [
            "servant"
        ],
        name: "Надсмотрщики",
        description: "Пристально и жестоко следят за выполнением работ \n\n Каждый назначенный раб добавляет 3 <stress;стресса> @stress@arrow_up в месяц и и увеличивает <efficiency;эффективность> @power@arrow_up других работ на 10%",
        tags: [
            "overseer",
            "permanent"
        ],
        mode: "permanent",
        base_capacity: 0,
        per_slave_effects: [
            {
                type: "effct_changeStress",
                mode: "add",
                amount: 3
            }
        ],
        per_slave_modifiers: [
            {
                type: "modf_jobEfficiency",
                tag: "all",
                mode: "add_procent",
                amount: 10
            }
        ]
    }
}
