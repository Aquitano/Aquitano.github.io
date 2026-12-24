import { gsap } from './gsap';

type Paint = (x: number, y: number, color: string) => void;

type Point = { x: number; y: number };

/** The two ridges of the cathedral's roof in src/assets/land/land-town.png, in pixels of that drawing. */
const ON_THE_ROOF: Point[] = [
    { x: 479, y: 66 },
    { x: 484, y: 66 },
    { x: 487, y: 66 },
    { x: 492, y: 66 },
    { x: 516, y: 63 },
    { x: 519, y: 63 },
    { x: 524, y: 63 },
    { x: 528, y: 63 },
    { x: 531, y: 63 },
];

/** On the upper edge of the sign in the meadow, in cells from its corner. */
const ON_THE_SIGN: Point[] = [
    { x: 22, y: -1 },
    { x: 27, y: -1 },
];

const SITS = { ahead: ['..wo', 'www.', 'gww.', '.d..'], down: ['....', 'www.', 'gwwo', '.d..'] };

const FLIES = [
    ['w.....w', 'ww...ww', '.gwwwg.', '...w...'],
    ['.......', 'wwwwwww', '.gwwwg.', '...w...'],
    ['.......', '..www..', '.wwwww.', 'gg...gg'],
    ['.......', 'wwwwwww', '.gwwwg.', '...w...'],
];

export const BIRD_COLORS = new Map([
    ['w', '#ffffff'],
    ['g', '#a9b8de'],
    ['d', '#56638f'],
    ['o', '#ff9d5c'],
    ['b', '#8d9dcb'],
    ['l', '#d5def6'],
    ['n', '#58b09a'],
    ['e', '#1b2140'],
    ['p', '#ff8a4c'],
    ['k', '#6b2c12'],
]);

/** Cells from the pointer to a pigeon at which all of them fly up. */
const TOO_CLOSE = 20;

/** Seconds of one round above the roofs, of the whole outing, and of its start and its landing. */
const ROUND = 3.2;

const AWAY = ROUND * 2;

const RISES = 0.9;

/** How many of them come for seeds, and the seconds they take to get there or back and to eat them. */
const MEAL = { guests: 6, flies: 1.1, eats: 3.6 };

const MEAL_LASTS = MEAL.flies * 2 + MEAL.eats;

/** The round they fly, in pixels of the town's drawing. It leads around the towers and stays below the tagline. */
const CIRCLE = { x: 515, y: 46, across: 44, high: 7 };

/** The middle of the upper edge of every letter of a heading, in CSS pixels. */
const topsOf = (heading: HTMLElement) => {
    const ctx = document.createElement('canvas').getContext('2d');
    const texts = document.createTreeWalker(heading, NodeFilter.SHOW_TEXT);
    const range = document.createRange();
    const tops: Point[] = [];

    if (!ctx) return tops;

    const { fontFamily, fontSize, fontWeight } = getComputedStyle(heading);
    ctx.font = `${fontWeight} ${fontSize} ${fontFamily}`;

    while (texts.nextNode()) {
        const node = texts.currentNode;

        if (!(node instanceof Text)) continue;

        for (const [i, char] of Array.from(node.data).entries()) {
            if (!/\p{L}/u.test(char)) continue;

            range.setStart(node, i);
            range.setEnd(node, i + 1);
            const { left, right, top, bottom } = range.getBoundingClientRect();
            const { actualBoundingBoxAscent, fontBoundingBoxAscent, fontBoundingBoxDescent } = ctx.measureText(char);
            const baseline = (top + bottom + fontBoundingBoxAscent - fontBoundingBoxDescent) / 2;
            tops.push({ x: (left + right) / 2, y: baseline - actualBoundingBoxAscent });
        }
    }

    return tops;
};

const { clamp, interpolate } = gsap.utils;

const smooth = gsap.parseEase('sine.inOut');

const drawBird = (paint: Paint, rows: string[], left: number, top: number) => {
    for (const [j, row] of rows.entries()) {
        for (const [i, key] of row.split('').entries()) {
            const color = BIRD_COLORS.get(key);

            if (color) paint(Math.round(left) + i, Math.round(top) + j, color);
        }
    }
};

/** The upper left corner of something on the screen, in cells. */
const cornerOf = (element: HTMLElement, cell: number) => {
    const { left, top } = element.getBoundingClientRect();

    return { x: Math.round(left / cell), y: Math.round(top / cell) };
};

/**
 * A flock on the cathedral and on the sign in the meadow. All of it flies up when somebody comes too close, and settles
 * again once it is left alone. While nobody looks some of them move to the letters of `greeting`. For seeds they come
 * down to the meadow, and one of those that have eaten `follows` whoever has fed it.
 */
export function createPigeons(
    town: HTMLElement,
    sign: HTMLElement,
    greeting: HTMLElement,
    follows: (from: Point) => void,
) {
    let flewAt = -Infinity;
    let meal = { at: -Infinity, x: 0, y: 0 };
    let hasLeft = false;
    /** Where each of them is, and where it was when it had to fly. */
    let now: Point[] = [];
    let before: Point[] = [];
    /** Places on the letters for the first few of them, until they have flown home from there. */
    let letters: Point[] = [];

    const homes = (cell: number) =>
        [
            { from: cornerOf(town, cell), places: ON_THE_ROOF },
            { from: cornerOf(sign, cell), places: ON_THE_SIGN },
        ].flatMap(({ from, places }) => places.map(({ x, y }) => ({ x: from.x + x, y: from.y + y })));

    const perches = (cell: number) =>
        homes(cell).map((home, i) => {
            const letter = letters.at(i);

            return letter ? { x: Math.round(letter.x / cell), y: Math.round(letter.y / cell) } : home;
        });

    /** Whether a place in CSS pixels is so close to one of them that they do not stay. */
    const isClose = (at: Point, cell: number) =>
        perches(cell).some(({ x, y }) => Math.hypot(x - at.x / cell, y - at.y / cell) < TOO_CLOSE);

    const startle = (seconds: number) => {
        if (seconds - flewAt <= AWAY) return;

        flewAt = seconds;
        before = now;
        meal.at = -Infinity;
    };

    /** Seeds have fallen there, in cells. Those that are up in the air come once they are back. */
    const feed = ({ x, y }: Point, seconds: number) => {
        if (seconds - meal.at < MEAL_LASTS) return;

        letters = [];
        meal = { at: Math.max(seconds + 0.5, flewAt + AWAY + 0.2), x, y };
    };

    const moveToLetters = () => {
        flewAt = -Infinity;
        letters = topsOf(greeting);
    };

    const draw = (paint: Paint, cell: number, seconds: number, pointer: Point | undefined) => {
        // Halfway through the outing all of them are up in the air, and from there they fly home.
        if (seconds - flewAt > AWAY / 2 && seconds - flewAt < AWAY) letters = [];

        if (pointer && isClose(pointer, cell)) {
            startle(seconds);

            // They go round once more while somebody is still there.
            if (seconds - flewAt > AWAY - RISES * 2) flewAt += ROUND;
        }

        const corner = cornerOf(town, cell);

        const places = perches(cell);
        const guests = places.length - 1 - MEAL.guests;
        const eaten = seconds - meal.at;

        if (eaten > MEAL.flies + MEAL.eats && eaten < MEAL_LASTS && !hasLeft) {
            hasLeft = true;
            follows(now[guests + 1]);
        }

        for (const [i, { x, y }] of places.entries()) {
            const age = seconds - flewAt - i * 0.06;

            if (hasLeft && i === guests + 1) continue;

            const isGuest = i > guests && i <= guests + MEAL.guests;
            const own = eaten - (i - guests) * 0.09;

            if (isGuest && own > 0 && own < MEAL_LASTS && seconds - flewAt > AWAY) {
                const seat = i - guests;
                const eats = { x: meal.x + ((seat * 9) % 23) - 11, y: meal.y + ((seat * 5) % 7) - 3 };
                const share = smooth(clamp(0, 1, Math.min(own, MEAL_LASTS - own) / MEAL.flies));
                const at = { x: interpolate(x, eats.x, share), y: interpolate(y, eats.y, share) };
                const pecks = Math.sin(Math.floor(seconds * 6) * 12.9 + i * 78.2) > -0.2;
                const beats = FLIES[Math.floor(seconds * 11 + i) % FLIES.length];
                now[i] = at;
                drawBird(paint, share < 1 ? beats : pecks ? SITS.down : SITS.ahead, at.x - 1, at.y - 2);

                continue;
            }

            if (age <= 0 || age >= AWAY) {
                const looksDown = Math.sin(Math.floor(seconds * 2.5) * 12.9 + i * 78.2) > 0.6;
                now[i] = { x, y };
                drawBird(paint, looksDown ? SITS.down : SITS.ahead, x - 1, y - 2);

                continue;
            }

            const turn = (age / ROUND) * Math.PI * 2 + i * 0.21;

            const round = {
                x: corner.x + CIRCLE.x - Math.cos(turn) * (CIRCLE.across + (i % 3) * 7),
                y: corner.y + CIRCLE.y - Math.sin(turn * 1.5 + i) * CIRCLE.high - (i % 4) * 3,
            };

            const share = smooth(clamp(0, 1, Math.min(age, AWAY - age) / RISES));
            const beat = FLIES[Math.floor(seconds * 11 + i) % FLIES.length];
            const from = age < AWAY / 2 ? (before.at(i) ?? { x, y }) : { x, y };
            const at = { x: interpolate(from.x, round.x, share), y: interpolate(from.y, round.y, share) };
            now[i] = at;
            drawBird(paint, beat, at.x - 3, at.y - 2);
        }
    };

    return { draw, startle, feed, isClose, moveToLetters };
}

/** A pigeon seen from close by, with its wings up, level and down. Its paper has the colour of a marked text. */
export const CARRIER = {
    wings: [
        [
            '.......dll...........',
            '.......dlll..........',
            '........dllll........',
            '........dlllll..ll...',
            '.........dlllllbbeb..',
            '..........lllllbnnbo.',
            'dd.bbbbbbbllllbnnn...',
            'ddbbbbbbbbllbbbnb....',
            '.dbbbwwwwwwwwwbb.....',
            '....bwwwwwwwwb.......',
            '......bwwwwb.........',
        ],
        [
            '',
            '',
            '',
            '................ll...',
            '...............bbeb..',
            '.....llllllll..bnnbo.',
            'dd.bblllllllllbnnn...',
            'ddbbbbllllllbbbnb....',
            '.dbbbwwwwwwwwwbb.....',
            '....bwwwwwwwwb.......',
            '......bwwwwb.........',
        ],
        [
            '',
            '',
            '',
            '................ll...',
            '...............bbeb..',
            '...............bnnbo.',
            'dd.bbbbbbbbbbbbnnn...',
            'ddbbbbllllllbbbnb....',
            '.dbbbwllllllwwbb.....',
            '....bwwlllllwb.......',
            '......blllll.........',
            '.......dlll..........',
            '.......dll...........',
        ],
    ],
    paper: ['pppppppp', 'pkkkkkkp', 'pppppppp', 'pkkkkppp', 'pppppppp'],
    /** From the corner of the bird to that of the paper in its feet. */
    holds: { x: 6, y: 12 },
};

/** Seconds until the pigeon is there, until it is out of sight again, and how far it stays above the text, in cells. */
const TRIP = { comes: 1, goes: 2.8, above: 18 };

/** A pigeon that comes for a copied text and carries it away on a piece of paper. */
export function createCarrier() {
    let sent = { at: -Infinity, x: 0, y: 0 };

    const isOut = (seconds: number) => seconds - sent.at < TRIP.goes;

    return {
        isOut,
        /** `from` is the middle of the upper edge of the text, in cells. */
        send: (from: Point, seconds: number) => {
            if (!isOut(seconds)) sent = { at: seconds, x: Math.round(from.x), y: Math.round(from.y) };
        },
        draw: (paint: Paint, columns: number, seconds: number) => {
            if (!isOut(seconds)) return;

            const age = seconds - sent.at;
            const comes = clamp(0, 1, age / TRIP.comes);
            const goes = clamp(0, 1, (age - TRIP.comes) / (TRIP.goes - TRIP.comes));

            const { wings, paper, holds } = CARRIER;

            const at = {
                x: interpolate(-24, sent.x - 10, comes) + goes ** 1.4 * (columns - sent.x + 34),
                y: sent.y - TRIP.above - (1 - comes) ** 2 * 26 - goes ** 1.6 * 50,
            };

            // The paper gets up from the text and waits until the pigeon has it.
            const lying = { x: sent.x - 4, y: sent.y - smooth(comes) * (TRIP.above - holds.y) };
            const place = goes > 0 ? { x: at.x + holds.x, y: at.y + holds.y } : lying;
            drawBird(paint, paper, place.x, place.y);
            drawBird(paint, wings[[0, 1, 2, 1][Math.floor(seconds * 12) % 4]], at.x, at.y);
        },
    };
}
