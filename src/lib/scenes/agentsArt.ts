import { dither, drawPerson, LATEX } from '../balloon';
import { BIRD_COLORS, CARRIER } from '../pigeons';
import { COLORS, drawSprite, type Fill, type Point } from './scene';

type Run = { x: number; y: number; width: number; color: string };

/** One pixel of the balloon, counted from the corner of its piece, and its colour if the agent got it wrong. */
export type Pixel = Point & { color: string; wrong: string };

const CREAM = ['#a9b7e0', '#d5def6', '#f4f7ff', '#ffffff'];

const TEAL = ['#14564f', '#1f7a6e', '#35a08f', '#63c9b4'];

/** The balloon is 27 pixels wide, and its stripes run through all three pieces. */
const RADIUS = 13;

const GORES = 6;

/** The rows of the balloon at which each piece begins, from the lowest one to the top, and where all of them end. */
const CUTS = [
    { from: 20, to: 29 },
    { from: 10, to: 20 },
    { from: 0, to: 10 },
];

export const WIDTH = RADIUS * 2 + 1;

export const HEIGHT = 29;

const balloonAt = (x: number, y: number) => {
    const v = y < RADIUS ? (y - RADIUS) / (RADIUS + 0.5) : (y - RADIUS) / (HEIGHT - RADIUS);
    const half = y < RADIUS ? Math.sqrt(1 - v * v) : Math.max(0.24, (1 - v ** 1.9) ** 0.8);
    const u = (x - RADIUS) / (half * (RADIUS + 0.5));

    if (Math.abs(u) > 1) return undefined;

    const gore = Math.floor(((Math.asin(u) / Math.PI + 0.5) * GORES * 0.999 + 0.5) % GORES);
    const light = 0.5 + u * 0.24 - v * 0.26 + Math.sqrt(1 - u * u) * 0.16;

    return { light, isCream: gore % 2 === 1 };
};

/** The three pieces of the balloon, from the lowest one to the top. */
export const PIECES = CUTS.map(({ from, to }) => {
    const pixels: Pixel[] = [];

    for (let y = from; y < to; y++) {
        for (let x = 0; x < WIDTH; x++) {
            const seen = balloonAt(x, y);

            if (!seen) continue;

            const { light, isCream } = seen;
            const cream = dither(CREAM, light, x, y);

            pixels.push({
                x,
                y: y - from,
                color: isCream ? cream : dither(LATEX, light, x, y),
                wrong: isCream ? cream : dither(TEAL, light, x, y),
            });
        }
    }

    return { top: from, rows: to - from, pixels };
});

const WOOD = { light: '#c98f3a', plain: '#a8703c', dark: '#6d4422' };

/** The basket and its ropes, `left` and `top` being the corner of the balloon above it. */
export const drawBasket = (fill: Fill, left: number, top: number) => {
    const middle = left + RADIUS;

    for (const x of [-3, 3]) fill(middle + x, top + HEIGHT, 1, 4, COLORS.pale);

    fill(middle - 4, top + HEIGHT + 3, 9, 6, WOOD.plain);
    fill(middle - 4, top + HEIGHT + 3, 9, 1, WOOD.light);
    fill(middle - 4, top + HEIGHT + 8, 9, 1, WOOD.dark);

    for (const x of [-2, 1]) fill(middle + x, top + HEIGHT + 5, 2, 1, WOOD.dark);
};

/** Dots where the balloon belongs, so that a piece can hang there before the ones below it have come. */
export const OUTLINE: Point[] = Array.from({ length: HEIGHT }, (_, y) => {
    const inside = Array.from({ length: WIDTH }, (__, x) => x).filter((x) => balloonAt(x, y));

    return y % 2 ? [] : [inside.at(0), inside.at(-1)].flatMap((x) => (x === undefined ? [] : [{ x, y }]));
}).flat();

/** The brief on its board: the whole balloon, and where it is cut into pieces. */
export const drawBrief = (fill: Fill, left: number, bottom: number) => {
    const top = bottom - 30;

    for (const x of [4, 21]) fill(left + x, top + 22, 2, 10, WOOD.dark);

    fill(left, top, 27, 24, WOOD.plain);
    fill(left, top, 27, 1, WOOD.light);
    fill(left, top + 23, 27, 1, WOOD.dark);
    fill(left + 2, top + 2, 23, 20, '#fffaf0');

    for (const [piece, { top: from, pixels }] of PIECES.entries()) {
        const gap = 2 - piece;

        for (const { x, y, color } of pixels) {
            if (x % 2 || (y + from) % 2) continue;

            const isCream = CREAM.includes(color);
            fill(left + 7 + x / 2, top + 3 + (y + from) / 2 + gap, 1, 1, isCream ? '#c6d1f7' : color);
        }
    }

    // Where it is cut into pieces
    for (const y of [8, 14]) for (const x of [3, 5, 21, 23]) fill(left + x, top + y, 1, 1, COLORS.dark);
};

/** The colours of the three houses, and the neck of the pigeon that lives there. */
const HOUSES = [
    { roof: ['#8f2f27', '#b8402f', '#d4573c'], wall: ['#d9b877', '#f3dba6'], neck: '#d4573c' },
    { roof: ['#2f6a5f', '#43897a', '#5fab99'], wall: ['#c4cbe6', '#eef1fb'], neck: '#58b09a' },
    { roof: ['#7a4a16', '#a8641f', '#cf8730'], wall: ['#d08f7c', '#f0bba4'], neck: '#e0a13c' },
];

export const HOUSE = { width: 42, ridge: 32, roof: 12, height: 26 };

/** A house with a ridge as long as a piece of the balloon. `x` is its middle. Its lights are on while somebody works. */
export const drawHouse = (fill: Fill, index: number, x: number, ridge: number, isLit: boolean) => {
    const { roof, wall } = HOUSES[index];
    const left = x - HOUSE.width / 2;

    fill(left + 4, ridge + HOUSE.roof, HOUSE.width - 8, HOUSE.height - HOUSE.roof, wall[1]);
    fill(left + 4, ridge + HOUSE.roof, HOUSE.width - 8, 2, wall[0]);
    fill(left + HOUSE.width - 8, ridge + HOUSE.roof, 4, HOUSE.height - HOUSE.roof, wall[0]);

    for (let row = 0; row < HOUSE.roof; row++) {
        const inset = Math.round(((HOUSE.width - HOUSE.ridge) / 2) * (1 - row / (HOUSE.roof - 1)));
        const width = HOUSE.width - inset * 2;
        fill(left + inset, ridge + row, width, 1, roof[row === 0 ? 2 : row % 3 === 0 ? 0 : 1]);

        if (row % 3 === 1)
            for (let i = (row % 2) * 3 + 2; i < width - 1; i += 6) fill(left + inset + i, ridge + row, 2, 1, roof[2]);
    }

    fill(left, ridge + HOUSE.roof - 1, HOUSE.width, 1, roof[0]);

    for (const at of [8, 18, 28]) {
        fill(left + at, ridge + HOUSE.roof + 4, 6, 7, wall[0]);
        fill(left + at + 1, ridge + HOUSE.roof + 5, 4, 5, isLit ? '#ffe27a' : COLORS.dark);
        fill(left + at + 1, ridge + HOUSE.roof + 7, 4, 1, wall[0]);
    }
};

const CLOUD = ['#a9b7ea', '#c6d1f7', '#dce5ff', '#edf2ff', '#ffffff'];

/** A small cloud of round heads that somebody can stand on, lit from the upper right. `x` is its middle. */
export const cloudUnder = (x: number, surface: number, width: number, seed: number): Run[] => {
    const heads: (Point & { radius: number })[] = [];
    const half = width / 2;

    for (let at = -half + 5, i = 0; at <= half - 5; at += 6, i++) {
        const chance = Math.abs((Math.sin((i + seed) * 12.9898) * 43758.5453) % 1);
        const thick = Math.sqrt(1 - (at / half) ** 2);
        const radius = 4 + thick * 2 + chance * 4;
        heads.push({ x: x + at, y: surface + 1 + radius * 0.8 + (1 - thick) * 3, radius });
        heads.push({ x: x + at * 0.84, y: surface + 4 + thick * 5 + chance * 4, radius: radius * 0.8 });
    }

    const nearestFirst = heads.toSorted((a, b) => b.y - a.y);
    const runs: Run[] = [];

    for (let y = surface - 6; y < surface + 24; y++) {
        for (let at = Math.floor(x - half - 6); at < x + half + 6; at++) {
            const over = nearestFirst.find((head) => (at - head.x) ** 2 + (y - head.y) ** 2 < head.radius ** 2);

            if (!over) continue;

            const u = (at - over.x) / over.radius;
            const v = (y - over.y) / over.radius;
            const deep = (y - surface) / 18;
            const color = dither(CLOUD, 0.78 + u * 0.16 - v * 0.3 - deep * 0.45, at, y);
            const last = runs.at(-1);

            if (last && last.y === y && last.color === color && last.x + last.width === at) last.width++;
            else runs.push({ x: at, y, width: 1, color });
        }
    }

    return runs;
};

const OWL = {
    awake: [
        '..b.......b..',
        '..bb.....bb..',
        '..bbbbbbbbb..',
        '.bbwwwbwwwbb.',
        '.bwwwwwwwwwb.',
        '.bwwwwowwwwb.',
        '.bbwwwowwwbb.',
        '.bbbbbbbbbbb.',
        'bbllbllbllbbb',
        'bbblllllllbbb',
        'bbllbllbllbbb',
        'bbblllllllbbb',
        '.bbllbllbbbb.',
        '..bbbbbbbbb..',
        '...oo...oo...',
    ],
    /** The rows that look different while it sleeps. */
    asleep: new Map([
        [3, '.bbbbbbbbbbb.'],
        [4, '.bbbbbbbbbbb.'],
        [5, '.beeebobeeeb.'],
        [6, '.bbbbbobbbbb.'],
    ]),
};

const OWL_COLORS = new Map([
    ['b', '#7b5238'],
    ['l', '#c99e73'],
    ['w', '#fff6df'],
    ['e', '#2a1a12'],
    ['o', '#ff9d3c'],
]);

/** The reviewer on its post. It sleeps until there is something to look at. `looks` turns its eyes to that side. */
export const drawOwl = (
    fill: Fill,
    x: number,
    bottom: number,
    { isAwake, looks }: { isAwake: boolean; looks: number },
) => {
    const top = bottom - 29;
    fill(x - 2, bottom - 14, 5, 17, WOOD.plain);
    fill(x - 2, bottom - 14, 1, 17, WOOD.light);
    fill(x - 5, bottom - 15, 11, 2, WOOD.dark);

    const rows = isAwake ? OWL.awake : OWL.awake.map((row, i) => OWL.asleep.get(i) ?? row);
    drawSprite(fill, rows, x - 6, top, OWL_COLORS);

    if (isAwake) for (const eye of [-3, 3]) fill(x + eye + looks, top + 4, 2, 2, '#2a1a12');
};

/** A pigeon that stands, and one that pecks at what is below it. The rows are as wide as those of the one that flies. */
const STANDS = {
    ahead: [
        '................ll...',
        '...............bbeb..',
        '...............bnnbo.',
        'dd.bbbbbbbbbbbbnnn...',
        'ddbbbbllllllbbbnb....',
        '.dbbblllllllwwbb.....',
        '....bwwllllwwb.......',
        '......bwwwwb.........',
        '.......o..o..........',
        '.......o..o..........',
    ],
    down: [
        '',
        '',
        '',
        'dd.bbbbbbbbbbbb......',
        'ddbbbbllllllbbbbll...',
        '.dbbblllllllwwbbbeb..',
        '....bwwllllwwbbnnbb..',
        '......bwwwwb..nnn.o..',
        '.......o..o.......o..',
        '.......o..o..........',
    ],
};

export const BIRD = { width: 21, stands: 10 };

const mirrored = (rows: string[]) => rows.map((row) => row.padEnd(BIRD.width, '.').split('').toReversed().join(''));

const POSES = {
    ahead: { right: STANDS.ahead, left: mirrored(STANDS.ahead) },
    down: { right: STANDS.down, left: mirrored(STANDS.down) },
    beats: CARRIER.wings.map((rows) => ({ right: rows, left: mirrored(rows) })),
};

const NECKS = HOUSES.map(({ neck }) => new Map([...BIRD_COLORS, ['n', neck]]));

type Pose = { stands?: 'ahead' | 'down'; beat: number; isLeft: boolean };

/** One of the agents. `at` is the corner of its picture, and what it stands on begins ten pixels below that. */
export const drawAgent = (fill: Fill, index: number, { x, y }: Point, { stands, beat, isLeft }: Pose) => {
    const side = isLeft ? 'left' : 'right';
    const rows = stands ? POSES[stands][side] : POSES.beats[[0, 1, 2, 1][beat % 4]][side];
    drawSprite(fill, rows, Math.round(x), Math.round(y), NECKS[index]);
};

/** The part of the brief that an agent carries to its house. */
export const drawPaper = (fill: Fill, { x, y }: Point) => {
    fill(x + 6, y + 11, 9, 7, '#fffaf0');

    for (const row of [2, 4]) fill(x + 8, y + 11 + row, row === 2 ? 5 : 3, 1, COLORS.soft);
};

/** Whoever has written the brief. */
export const drawMe = (fill: Fill, x: number, bottom: number, hop: number, cheers: boolean) =>
    drawPerson((px, py, color) => fill(px, py, 1, 1, color), 0, x, bottom, hop, cheers);
