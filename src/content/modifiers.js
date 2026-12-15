/** Каталог типов модификаторов. Их базы независимы от баз игровых формул и Balance. */

/**
 * Редактируемые базы бонусов и правила отбора целей. Базы готовых множителей равны 1, остальных бонусов — 0.
 * target_kind позволяет разрешать runtime-ссылки через registry; готовые определения также допустимы.
 */
export const ModifierDefinitions = {
	modf_jobCapacity: {
		default_base: 0,
		requires_tag: true,
		target_kind: "job",
	},
	modf_jobEfficiency: {
		default_base: 1,
		requires_tag: true,
		target_kind: "job",
	},
	modf_maxSlaves: { default_base: 0, requires_tag: false },
	modf_slavePurchaseCost: { default_base: 0, requires_tag: false },
	modf_slaveUpkeep: { default_base: 1, requires_tag: false },
	modf_slaveBirthRate: { default_base: 0, requires_tag: false },
	modf_constructionSpeed: { default_base: 1, requires_tag: false },
	modf_constructionSlots: { default_base: 0, requires_tag: false },
	modf_farmSize: { default_base: 0, requires_tag: false },
	modf_maxBuildings: {
		default_base: 0,
		requires_tag: true,
		target_kind: "building",
	},
	modf_buildingUpkeep: {
		default_base: 1,
		requires_tag: true,
		target_kind: "building",
	},
	modf_eventWeight: {
		default_base: 1,
		requires_tag: true,
		target_kind: "event",
	},
	modf_eventWeightBonus: {
		default_base: 0,
		requires_tag: true,
		target_kind: "event",
	},
	modf_stressGain: { default_base: 1, requires_tag: false },
	modf_stressReduction: { default_base: 1, requires_tag: false },
	modf_graceDecline: { default_base: 1, requires_tag: false },
}
