/** Словарь имён иконок. Пути вычисляются относительно модуля, независимо от адреса страницы. */

/** Изображения для вставок @имя в игровом тексте. @type {Object<string, string>} */
export const Icons = Object.fromEntries(Object.entries({
    money: "money.png", slave: "slave.png", power: "power.png", stress: "stress.png",
    cog: "cog.png", crate: "crate.png", feeding: "feeding.png", dog: "dog.png",
    servant: "servant.png", market: "market.png", logo: "logo.png",
    arrow_down: "arrow_down.png", arrow_up: "arrow_up.png",
    double_arrow_down: "double_arrow_down.png", double_arrow_up: "double_arrow_up.png",
    escape: "escape.png", steal: "steal.png", torture: "torture.png", dumbell: "dumbell.png",
    cotton: "products/cotton.png", corn: "products/corn.png", coffee: "products/coffee.png",
    tobacco: "products/tobacco.png", sugarcane: "products/sugarcane.png",
    meat: "products/meat.png", fish: "products/fish.png",
    winter: "seasons/winter.png", spring: "seasons/spring.png",
    summer: "seasons/summer.png", autumn: "seasons/autumn.png",
    weak: "work_power/weak.png", average: "work_power/average.png",
    strong: "work_power/strong.png", frail: "work_power/frail.png",
    cotton_field: "buildings/fields/cotton.png", corn_field: "buildings/fields/corn.png",
    coffee_field: "buildings/fields/coffee.png", tobacco_field: "buildings/fields/tobacco.png",
    sugarcane_field: "buildings/fields/sugarcane.png", cattle_field: "buildings/fields/cattle.png",
    church: "buildings/church.png", slave_shack: "buildings/slave_shack.png",
    stables: "buildings/stables.png", barn: "buildings/barn.png", smokehouse: "buildings/smokehouse.png"
}).map(([name, path]) => [name, new URL(`../../public/icons/${path}`, import.meta.url).href]))
