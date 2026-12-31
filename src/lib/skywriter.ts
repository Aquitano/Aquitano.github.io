import { clamp01, gsap } from './gsap';
import { lettersIn } from './letters';
import { OPENS_IN, whenCalm } from './opening';
import { bayer, paintOn, type Paint, type Print } from './pixels';
import { boxOf } from './places';
import { view } from './view';

/** One stretch below a marked word, in cells. */
type Stroke = { from: number; to: number; y: number };

/** The line that a marked word stands on, in CSS pixels from the top left of the page. */
type Line = { left: number; right: number; y: number };

const SECONDS_PER_PASS = 1.15;

const BETWEEN_PASSES = 0.15;

/** From the corner of a word down to its line, in font sizes. */
const BELOW = 1.085;

/** How many cells the line keeps away from the foot of a letter, on both sides of it. */
const KEEPS_OFF = 3;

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

const linesOf = (marks: HTMLElement[]): Line[] =>
    marks.flatMap((mark) => {
        const size = parseFloat(getComputedStyle(mark).fontSize);

        return [...mark.getClientRects()].map(({ left, right, top }) => ({
            left,
            right,
            y: top + view.y + size * BELOW,
        }));
    });

/** Follows the page without measuring it again, until the marks have another place on it. */
const createStrokes = (marks: HTMLElement[]) => {
    let lines: Line[] = [];
    let measured = '';

    return (cell: number): Stroke[] => {
        const places = marks
            .map(boxOf)
            .map(({ x, y, width, height }) => [x, Math.round(y + view.y), width, height])
            .join();

        if (places !== measured) {
            measured = places;
            lines = linesOf(marks);
        }

        return lines.map(({ left, right, y }) => ({
            from: Math.round(left / cell),
            to: Math.round(right / cell),
            y: Math.round((y - view.y) / cell),
        }));
    };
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

/** A trail with a full core and a lumpy edge. `left` of it hangs in the air, and the wind has taken the rest. */
const drawTrail = (paint: Paint, { y }: Stroke, from: number, to: number, left: number) => {
    const { hide: isBehindLetter } = lettersIn(y - 1, y + 2);

    /** Row by row, so that the gap follows a slanted foot and is as wide on its left as on its right. */
    const isAtFoot = (x: number, row: number) =>
        isBehindLetter(x - KEEPS_OFF, row) || isBehindLetter(x, row) || isBehindLetter(x + KEEPS_OFF, row);

    for (let x = from; x <= to; x++) {
        const lump = Math.sin(x * 0.7) * 0.25 + Math.sin(x * 0.23 + y) * 0.35;

        for (const [row, cover] of [0.35 + lump, 1.1, 1.1, 0.5 + lump].entries()) {
            if (bayer(x, y + row) < cover * left && !isAtFoot(x, y - 1 + row))
                paint(x, y - 1 + row, row > 1 ? '#c9d9ff' : '#ffffff');
        }
    }
};

/** A trail that hangs still is drawn once and then only printed. */
const createFinished = () => {
    let shown = '';
    let picture: HTMLCanvasElement | undefined;

    return (paint: Paint, print: Print, stroke: Stroke, left: number) => {
        const { from, to, y } = stroke;
        const key = `${from} ${to} ${y} ${left} ${lettersIn(y - 1, y + 2).key}`;

        if (key !== shown) {
            shown = key;
            picture = undefined;
            drawTrail(paint, stroke, from, to, left);

            return;
        }

        if (!picture) {
            picture = Object.assign(document.createElement('canvas'), { width: to - from + 1, height: 4 });
            const own = paintOn(picture.getContext('2d'));
            drawTrail((x, row, color) => own(x - from, row - y + 1, color), stroke, from, to, left);
        }

        print(picture, from, y - 1);
    };
};

/**
 * A small plane that underlines the marked words once, there and back again for one line after the other. The trails stay
 * until the page leaves.
 */
export function createSkywriter(marks: HTMLElement[], isWritten: boolean) {
    let began: number | undefined = isWritten ? -Infinity : undefined;
    let passes = marks.length;
    const strokesNow = createStrokes(marks);
    const finished: ReturnType<typeof createFinished>[] = [];

    if (!isWritten) whenCalm(() => (began = gsap.ticker.time + OPENS_IN));

    const passed = (seconds: number) => (seconds - (began ?? seconds)) / (SECONDS_PER_PASS + BETWEEN_PASSES);

    return {
        isFlying: (seconds: number) => began !== undefined && passed(seconds) > 0 && passed(seconds) < passes,

        /** `left` goes from 1 to 0 as the page leaves. */
        draw(paint: Paint, print: Print, cell: number, columns: number, seconds: number, left: number) {
            if (began === undefined) return;

            const strokes = strokesNow(cell);
            passes = strokes.length;

            for (const [i, stroke] of strokes.entries()) {
                const share = clamp01((passed(seconds) - i) * (1 + BETWEEN_PASSES / SECONDS_PER_PASS));

                if (share === 0) return;

                const way = i % 2 ? -1 : 1;
                const flown = share * (columns + PLANE_LENGTH * 2);
                const nose = Math.round(way > 0 ? flown : columns - flown);
                const tail = nose - way * PLANE_LENGTH;

                if (share === 1) (finished[i] ??= createFinished())(paint, print, stroke, left);
                else if (way > 0) drawTrail(paint, stroke, stroke.from, Math.min(stroke.to, tail), left);
                else drawTrail(paint, stroke, Math.max(stroke.from, tail), stroke.to, left);

                if (share < 1) drawPlane(paint, nose, stroke.y, way, seconds);
            }
        },
    };
}
