/** Авторский стартовый набор. intro_event_id можно заменить ID подготовленного события. */
export const StartingSetup = {
    resources: {
        money: 1200,
        slaves: 10,
        stress: 20,
        grace: -20,
    },
    buildings: [
        {
            definition_id: "bld_cotton_field",
            amount: 1,
        },
        {
            definition_id: "bld_slave_shack",
            amount: 1,
        },
    ],
    statuses: [
        {
            definition_id: "sts_starting_housing",
        },
    ],
    intro_event_id: "evnt_tutorial_1",
}
