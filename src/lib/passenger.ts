import { gsap } from './gsap';
import { isBehindLetter } from './letters';
import type { Point } from './world';

type Paint = (x: number, y: number, color: string) => void;

const COLORS = new Map([
    ['w', '#ffffff'],
    ['g', '#a9b8de'],
    ['d', '#56638f'],
    ['n', '#58b09a'],
    ['e', '#1b2140'],
    ['o', '#ff9d5c'],
    ['a', 'rgb(214 232 255 / 0.9)'],
    ['s', '#ffffff'],
    ['m', '#7d88a8'],
]);

const SITS = {
    ahead: [
        '.....ww..',
        '....wwew.',
        '....wwwwo',
        '....nnw..',
        'g.wwwwww.',
        'ggwwwwww.',
        '.dgwwww..',
        '...gww...',
        '...o.o...',
    ],
    down: [
        '.........',
        '.........',
        '.........',
        '.........',
        'g.wwww...',
        'ggwwwwnw.',
        '.dgwwwwew',
        '...gww.ww',
        '...o.o..o',
    ],
    back: [
        '...ww....',
        '..weww...',
        '.owwww...',
        '...wnn...',
        'g.wwwwww.',
        'ggwwwwww.',
        '.dgwwww..',
        '...gww...',
        '...o.o...',
    ],
};

const FLIES = [
    ['.w.....w.', '.ww...ww.', '..ww.wwew', '...wwwwwo', '.ggwwww..', '....ww...'],
    ['.........', '.......w.', 'wwwwwwwew', '.wwwwwwwo', '.ggwwww..', '....ww...'],
    ['.........', '.......w.', '....wwwew', '..wwwwwwo', '.wwwwwww.', 'ww.....ww'],
];

/** What it wears where there is no air: a glass around its head, with a glint in it. */
const HELMET = ['..aaaa..', '.a....a.', 'a..s...a', 'a......a', 'a......a', '.a....a.', '..mmmm..'];

/** The pull that brings it to its place, and the drag that keeps it from flying past. */
const HOMING = { pull: 26, drag: 8.5, fastest: 260 };

/** Cells from its place at which it still flies. */
const LANDS = 2.5;

const STEP = 1 / 120;

/** Seconds that it flutters for after a fright, and that it stays with seeds on the ground. */
const FLUTTERS = 1.1;

const EATS = 4;

/** Whether a pigeon has got on the balloon. */
let isAboard = false;

const drawRows = (paint: Paint, rows: string[], x: number, y: number) => {
    for (const [j, row] of rows.entries()) {
        for (const [i, key] of Array.from(row).entries()) {
            const color = COLORS.get(key);

            if (color) paint(x + i, y + j, color);
        }
    }
};

/** The pigeon on the balloon where the sky shows through the cloud, if somebody has fed one. Its feet are there. */
export const drawAboard = (paint: Paint, { x, y }: Point) => {
    if (isAboard) drawRows(paint, SITS.ahead, Math.round(x) - 4, Math.round(y) - SITS.ahead.length + 1);
};

/**
 * A pigeon that somebody has fed. It leaves on the balloon, and it comes back from space on the parachute.
 */
export function createPassenger() {
    let bird: (Point & { vx: number; vy: number; rest: number }) | undefined;
    let frightAt = -Infinity;
    let isAway = true;
    let isHidden = false;
    let meal = { at: -Infinity, x: 0, y: 0 };

    return {
        isThere: () => bird !== undefined,
        isFlying: () => bird !== undefined && isAway,
        /** It gets on from there. */
        join: ({ x, y }: Point) => {
            isAboard = true;
            bird ??= { x, y, vx: 0, vy: 0, rest: 0 };
        },
        /** It goes on out of sight, and is wherever it belongs once somebody sees it again. */
        hide: () => (isHidden = true),
        fright: () => (frightAt = gsap.ticker.time),
        /** Seeds have fallen there, in cells. */
        feed: ({ x, y }: Point) => (meal = { at: gsap.ticker.time, x, y }),
        /** Its feet are at `sits` as long as nothing takes it away from there. It wears its helmet until it
         * is on the ground. */
        draw: (paint: Paint, sits: Point, comesFrom: 'town' | 'space' | 'ground', delta: number) => {
            if (!bird) return;

            const { time } = gsap.ticker;
            const isEating = time - meal.at < EATS;
            const perch = isEating ? meal : sits;
            const scared = time - frightAt < FLUTTERS;

            const goal = scared
                ? { x: perch.x + Math.sin(time * 7) * 14, y: perch.y - 13 - Math.sin(time * 5) * 5 }
                : perch;

            if (isHidden) Object.assign(bird, goal, { vx: 0, vy: 0 });

            isHidden = false;

            bird.rest += Math.min(delta, 0.1);

            for (; bird.rest >= STEP; bird.rest -= STEP) {
                bird.vx += ((goal.x - bird.x) * HOMING.pull - bird.vx * HOMING.drag) * STEP;
                bird.vy += ((goal.y - bird.y) * HOMING.pull - bird.vy * HOMING.drag) * STEP;
                bird.x += bird.vx * STEP;
                bird.y += bird.vy * STEP;
            }

            const far = Math.hypot(perch.x - bird.x, perch.y - bird.y);
            isAway = scared || far > (isAway ? LANDS : LANDS * 4);

            const looksBack = Math.sin(Math.floor(time * 0.8) * 12.9) > 0.5;
            const pecks = isEating && Math.floor(time * 5) % 2 === 0;
            const sitting = pecks ? SITS.down : looksBack ? SITS.back : SITS.ahead;
            const rows = isAway ? FLIES[Math.floor(time * 13) % 3] : sitting;
            const at = isAway ? bird : perch;
            const corner = { x: Math.round(at.x) - 4, y: Math.round(at.y) - rows.length + 1 };

            // The letters make way for the parachute, and so for whoever sits on it.
            const paintBehindLetters: Paint = (x, y, color) =>
                (comesFrom !== 'space' && isBehindLetter(x, y)) || paint(x, y, color);

            drawRows(paintBehindLetters, rows, corner.x, corner.y);

            if (comesFrom === 'town') return;

            // It has put it down next to where it has landed.
            if (comesFrom === 'ground') {
                drawRows(paintBehindLetters, HELMET, Math.round(sits.x) - 14, Math.round(sits.y) - HELMET.length + 1);

                return;
            }

            const head = isAway ? { x: 3, y: -1 } : { x: looksBack ? -1 : 2, y: -2 };
            drawRows(paintBehindLetters, HELMET, corner.x + head.x, corner.y + head.y);
        },
    };
}
