function abs(arg) {
	return Math.abs(arg)
}

function print(arg) {
	console.log(arg)
}

function lerp(set, x) {
	let x0 = 0
	let x1 = 0
	let y0 = 0
	let y1 = 0

	for (let i = 0; i < set.length - 1; i++) {
		x0 = set[i][0]
		y0 = set[i][1]
		x1 = set[i + 1][0]
		y1 = set[i + 1][1]
		if (x0 <= x && x <= x1) {
			break
		}
	}
	if (x1 == x0) {
		x1 += 0.001
	}
	y = (y0 * (x1 - x) + y1 * (x - x0)) / (x1 - x0)
	return Math.floor(y)
}
