/** Каталог общих постоянных работ. Работы открываются зданиями; места дают modf_jobCapacity. */

/** Восемь работ плантации; общие работы открываются зданиями. */
export const Jobs = {
    job_cotton_field: {
        id: "job_cotton_field",
        icon: [
            "cotton",
        ],
        name: "Хлопковые поля",
        description: "Зное солнце... пора собирать хлопок. \n",
        tags: [
            "field",
            "cotton",
            "permanent",
        ],
        mode: "permanent",
        base_capacity: 0,
        per_slave_effects: [
            {
                type: "effct_changeMoney",
                mode: "add",
                amount: 100,
            },
        ],
        per_slave_modifiers: [],
        on_complete_effects: [],
    },
    job_corn_field: {
        id: "job_corn_field",
        icon: [
            "corn",
        ],
        name: "Кукурузные поля",
        description: "Кукуруза всему голова",
        tags: [
            "field",
            "corn",
            "permanent",
        ],
        mode: "permanent",
        base_capacity: 0,
        per_slave_effects: [
            {
                type: "effct_changeMoney",
                mode: "add",
                amount: 100,
            },
        ],
        per_slave_modifiers: [],
        on_complete_effects: [],
    },
    job_coffee_field: {
        id: "job_coffee_field",
        icon: [
            "coffee",
        ],
        name: "Кофейные поля",
        description: "Просто чёрного кофе мне! ",
        tags: [
            "field",
            "coffee",
            "permanent",
        ],
        mode: "permanent",
        base_capacity: 0,
        per_slave_effects: [],
        per_slave_modifiers: [
            {
                type: "modf_constructionSpeed",
                mode: "add_procent",
                amount: 1,
            },
        ],
        on_complete_effects: [],
    },
    job_tobacco_field: {
        id: "job_tobacco_field",
        icon: [
            "tobacco",
        ],
        name: "Табачные поля",
        description: "Ничто так не расслабляет, как старый добрый табак ",
        tags: [
            "field",
            "tobacco",
            "permanent",
        ],
        mode: "permanent",
        base_capacity: 0,
        per_slave_effects: [
            {
                type: "effct_changeStress",
                mode: "add",
                amount: -1,
            },
        ],
        per_slave_modifiers: [],
        on_complete_effects: [],
    },
    job_watermelon_field: {
        id: "job_watermelon_field",
        icon: [
            "watermelon",
        ],
        name: "Арбузные поля",
        description: "Вкусные и сочные арбузы, утоляют голод и жажду \n",
        tags: [
            "field",
            "watermelon",
            "permanent",
        ],
        mode: "permanent",
        base_capacity: 0,
        per_slave_effects: [],
        per_slave_modifiers: [
            {
                type: "modf_slaveUpkeep",
                mode: "add_procent",
                amount: -1,
            },
        ],
        on_complete_effects: [],
    },
    job_stables: {
        id: "job_stables",
        icon: [
            "horse",
        ],
        name: "Конюшни",
        description: "Тпру! Игого! Фрр! \n",
        tags: [
            "stables",
            "permanent",
        ],
        mode: "permanent",
        base_capacity: 0,
        per_slave_effects: [],
        per_slave_modifiers: [
            {
                type: "modf_jobEfficiency",
                tag: "all",
                mode: "add_procent",
                amount: 10,
            },
        ],
        on_complete_effects: [],
    },
    job_forge: {
        id: "job_forge",
        icon: [
            "anvil",
        ],
        name: "Кузня",
        description: "Куй железо пока горячо! ",
        tags: [
            "forge",
            "permanent",
        ],
        mode: "permanent",
        base_capacity: 0,
        per_slave_effects: [],
        per_slave_modifiers: [
            {
                type: "modf_jobEfficiency",
                tag: "all",
                mode: "add_procent",
                amount: 20,
            },
        ],
        on_complete_effects: [],
    },
    job_overseer: {
        id: "job_overseer",
        icon: [
            "servant",
        ],
        name: "Надсмотрщики",
        description: "Пристально и жестоко следят за выполнением работ ",
        tags: [
            "overseer",
            "permanent",
        ],
        mode: "permanent",
        base_capacity: 0,
        per_slave_effects: [
            {
                type: "effct_changeStress",
                mode: "add",
                amount: 3,
            },
        ],
        per_slave_modifiers: [
            {
                type: "modf_jobEfficiency",
                tag: "all",
                mode: "add_procent",
                amount: 10,
            },
        ],
        on_complete_effects: [],
    },
}
