/** Разрешённые URL изображений для UI; имена и пути объявлены в общем каталоге. */
import { IconPaths } from "../content/icons.js"

/** Изображения для вставок @имя и массивов icon. @type {Object<string, string>} */
export const Icons = Object.fromEntries(
	Object.entries(IconPaths).map(([name, path]) => [
		name,
		new URL(`../../public/icons/${path}`, import.meta.url).href,
	]),
)
