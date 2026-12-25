import { bayer } from './balloon';
import { gsap } from './gsap';
import { whenCalm } from './opening';
import type { Box } from './places';

type Paint = (x: number, y: number, color: string) => void;

/** One line of marked words. `front` is how far across the screen it is golden, in cells, from the side the plane comes from. */
type Line = { y: number; way: 1 | -1; front: number };

/** Seconds after the page has opened, when the clouds have formed the words. */
const COMES_AFTER = 1.1;

const SECONDS_PER_PASS = 1.15;

const BETWEEN_PASSES = 0.15;

/** From the upper edge of a line down to the middle of its letters, in font sizes. */
const MIDDLE = 0.68;

/** How many cells behind the plane what it sprays hangs in the air. */
const SPRAY = { long: 52, colors: ['#fff3c4', '#ffe27a', '#ffc35c'] };

const PLANE = [
    '....wwwwww.......',
    '.....g..g........',
    'o....g..g.ss.....',
    'oo..oooooooooo..p',
    'ooooooooooooooggp',
    '..wwoooooooooo..p',
    '.....g..g........',
    '....wwwwww.d.....',
    '...........d.....',
];

const COLORS = new Map([
    ['w', '#ffffff'],
    ['g', '#7f8ec2'],
    ['o', '#f0581f'],
    ['s', '#26365f'],
    ['d', '#26365f'],
]);

const PLANE_LENGTH = PLANE[0].length;

/** Further than any screen is wide, in cells. */
const FAR = 9999;

const clamp01 = gsap.utils.clamp(0, 1);

/** The lines that the plane has been to, or nothing once all of them are golden. */
let painted: Line[] | undefined = [];

/** From where to where a marked word is golden by now, in cells from its corner. */
export const goldenPart = ({ x, y, height }: Box): [number, number] => {
    if (!painted) return [-FAR, FAR];

    const line = painted.find((other) => other.y > y && other.y < y + height);

    if (!line) return [FAR, FAR];

    return line.way > 0 ? [-FAR, line.front - x] : [line.front - x, FAR];
};

const drawPlane = (paint: Paint, nose: number, y: number, way: 1 | -1, seconds: number) => {
    const blurred = Math.floor(seconds * 24) % 2 === 0;

    for (const [row, cells] of PLANE.entries()) {
        for (const [column, key] of Array.from(cells).entries()) {
            const color = key === 'p' ? (blurred || row === 4 ? '#c9d4f5' : undefined) : COLORS.get(key);

            if (color) paint(nose - way * (PLANE_LENGTH - 1 - column), y - 4 + row, color);
        }
    }
};

/** A cloud of gold behind the plane that gets wider and thinner. */
const drawSpray = (paint: Paint, { y, way, front }: Line) => {
    for (let i = 0; i < SPRAY.long; i++) {
        const age = i / SPRAY.long;
        const half = Math.round(1 + age * 7);

        for (let row = -half; row <= half; row++) {
            const x = front - way * i;
            const cover = (1 - age) ** 1.6 * (1 - (Math.abs(row) / (half + 1)) * 0.7);

            if (bayer(x, y + row) < cover) paint(x, y + row, SPRAY.colors[Math.min(2, Math.floor(age * 4))]);
        }
    }
};

/** A small plane that flies through the marked words once and paints them golden, there and back again, line after line. */
export function createSkywriter(marks: HTMLElement[], isWritten: boolean) {
    let began: number | undefined;
    let passes = marks.length;

    if (isWritten) painted = undefined;
    else whenCalm(() => (began = gsap.ticker.time + COMES_AFTER));

    const passed = (seconds: number) =>
        began === undefined ? 0 : (seconds - began) / (SECONDS_PER_PASS + BETWEEN_PASSES);

    return {
        isFlying: (seconds: number) => painted !== undefined && passed(seconds) > 0 && passed(seconds) < passes,

        draw(paint: Paint, cell: number, columns: number, seconds: number) {
            if (!painted || passed(seconds) <= 0) return;

            const tops = marks.flatMap((mark) => {
                const size = parseFloat(getComputedStyle(mark).fontSize);

                return [...mark.getClientRects()].map(({ top }) => Math.round((top + size * MIDDLE) / cell));
            });

            passes = tops.length;

            if (passed(seconds) >= passes) {
                painted = undefined;

                return;
            }

            painted = tops.flatMap((y, i) => {
                const share = clamp01((passed(seconds) - i) * (1 + BETWEEN_PASSES / SECONDS_PER_PASS));

                if (!share) return [];

                const way = i % 2 ? -1 : 1;
                const flown = share * (columns + PLANE_LENGTH + SPRAY.long) - PLANE_LENGTH;
                const front = Math.round(way > 0 ? flown : columns - flown);
                const line: Line = { y, way, front };

                if (share < 1) {
                    drawSpray(paint, line);
                    drawPlane(paint, front + way * PLANE_LENGTH, y, way, seconds);
                }

                return [line];
            });
        },
    };
}
