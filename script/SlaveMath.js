
const Random = {

    randint(max, min = 0) {
        return Math.floor(Math.random() * (max - min) + min);
    },

    choose(list) {
        return list[randint(list.length)];
    },

    throwD100(treshold) {
        return treshold <= getRandomInt(100); // treshold = chance (0 - 100)
    },


}

function abs(arg) {
    return Math.abs(arg);
}


function print(arg) {
    console.log(arg);
}

// makes numbers more pleasant to read
function formatNumber(value) {
    let abs_value = abs(value)
	// 0-99.99 - 1 decimal places
    if (abs_value < 100) {
        return value.toFixed(1); // 12.34
    }
	// 100 - 999.99 - 1 decimal place
    if (abs_value < 100_000) {
		return `${(value/1_000).toFixed(1)}k`; // 1.4k 10.5k
    }
	// 100_000 - 999_999.99 - no decimal places
    if (abs_value < 1_000_000) {
        return `${value/1_000}k`; // 123k
    }
	// 1_000_000 and beyond - 2 decimal places
    return `${(value/1_000_000).toFixed(2)}m`; // 6.18m
}

// money less that 100 - with ¢, money more than 100 - with $ and formatted
function formatMoney(cents) {
    if (abs(cents) < 100) {
        return `${cents}¢`;
    }
    return `${formatNumber(cents / 100)}$`;
}




function getSeason(num) {
	if ((num == 1) || (num==2) || (num==12)) {
		return "Winter";
	}
	if (3 <= num <= 5) {
		return "Spring";
	}
	if (6 <= num <= 8) {
		return "Summer";
	}
	if (9 <= num <= 11) {
		return "Autumn";
	}
}



function lerp(set, x) {

    let x0 = 0;
    let x1 = 0;
    let y0 = 0;
    let y1 = 0;

    for (let i = 0; i < set.length - 1; i++) {
        x0 = set[i][0];
        y0 = set[i][1];
        x1 = set[i + 1][0];
        y1 = set[i + 1][1];
        if (x0 <= x && x <= x1) {
            break;
        }
    }
    if (x1 == x0) { x1 += 0.001 }
    y = (y0 * (x1 - x) + y1 * (x - x0)) / (x1 - x0)
    return Math.floor(y);
}




