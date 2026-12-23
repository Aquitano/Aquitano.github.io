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

const COLORS = new Map([
    ['w', '#ffffff'],
    ['g', '#a9b8de'],
    ['d', '#56638f'],
    ['o', '#ff9d5c'],
]);

/** Cells from the pointer to a pigeon at which all of them fly up. */
const TOO_CLOSE = 20;

/** Seconds of one round above the roofs, of the whole outing, and of its start and its landing. */
const ROUND = 3.2;

const AWAY = ROUND * 2;

const RISES = 0.9;

/** The round they fly, in pixels of the town's drawing. It leads around the towers and stays below the tagline. */
const CIRCLE = { x: 515, y: 46, across: 44, high: 7 };

const { clamp, interpolate } = gsap.utils;

const smooth = gsap.parseEase('sine.inOut');

const drawBird = (paint: Paint, rows: string[], left: number, top: number) => {
    for (const [j, row] of rows.entries()) {
        for (const [i, key] of row.split('').entries()) {
            const color = COLORS.get(key);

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
 * again once it is left alone.
 */
export function createPigeons(town: HTMLElement, sign: HTMLElement) {
    let flewAt = -Infinity;

    const perches = (cell: number) =>
        [
            { from: cornerOf(town, cell), places: ON_THE_ROOF },
            { from: cornerOf(sign, cell), places: ON_THE_SIGN },
        ].flatMap(({ from, places }) => places.map(({ x, y }) => ({ x: from.x + x, y: from.y + y })));

    /** Whether a place in CSS pixels is so close to one of them that they do not stay. */
    const isClose = (at: Point, cell: number) =>
        perches(cell).some(({ x, y }) => Math.hypot(x - at.x / cell, y - at.y / cell) < TOO_CLOSE);

    const startle = (seconds: number) => {
        if (seconds - flewAt > AWAY) flewAt = seconds;
    };

    const draw = (paint: Paint, cell: number, seconds: number, pointer: Point | undefined) => {
        if (pointer && isClose(pointer, cell)) {
            startle(seconds);

            // They go round once more while somebody is still there.
            if (seconds - flewAt > AWAY - RISES * 2) flewAt += ROUND;
        }

        const corner = cornerOf(town, cell);

        for (const [i, { x, y }] of perches(cell).entries()) {
            const age = seconds - flewAt - i * 0.06;

            if (age <= 0 || age >= AWAY) {
                const looksDown = Math.sin(Math.floor(seconds * 2.5) * 12.9 + i * 78.2) > 0.6;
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
            drawBird(paint, beat, interpolate(x, round.x, share) - 3, interpolate(y, round.y, share) - 2);
        }
    };

    return { draw, startle, isClose };
}
