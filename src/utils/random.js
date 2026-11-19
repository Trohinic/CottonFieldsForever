// генерация случайных чисел, взвешенный выбор.

const Random = {
	randint(max, min = 0) {
		return Math.floor(Math.random() * (max - min) + min)
	},

	choose(list) {
		return list[randint(list.length)]
	},

	throwD100(treshold) {
		return treshold <= getRandomInt(100) // treshold = chance (0 - 100)
	},
}
