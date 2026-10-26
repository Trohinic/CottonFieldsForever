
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

function formatNumber(value) {
    let abs_value = abs(value)
    if (abs_value < 1000) {
        return value;
    }
    if (abs_value < 100000) {
        return `${Math.floor(value / 100) / 10}k`; // 1.4k 10.5k
    }
    if (abs_value < 1000000) {
        return `${Math.floor(value / 1000)}k`;// 123k
    }
    return `${Math.floor(value / 10000) / 100}m`; // 6.18m
}

function formatMoney(cents) {
    if (abs(cents) < 100) {
        return `${cents}¢`;
    }
    return `${formatNumber(Math.floor(cents / 100))}$`;
}

function formatIncomeMoney(cents) {
    if (abs(cents) < 100) {
        return `${cents}`;
    }
    if (abs(cents) < 10000) {
        return `${Math.floor(cents / 10) / 10}`;
    }
    return (Math.floor(cents / 100))
}



function getMonth(num) {
    const MONTHS = ["January", "February", "March", "April", "May", "June",
        "July", "August", "September", "October", "November", "December"];
    return MONTHS[num - 1];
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




