import { bayer } from './balloon';
import { gsap } from './gsap';

type Paint = (x: number, y: number, color: string) => void;

/** One stretch below a marked word, in cells, and what of it a letter that reaches below the line keeps free. */
type Stroke = { from: number; to: number; y: number; gaps: { from: number; to: number }[] };

/** Seconds after the first frame, when the clouds have formed the words. */
const COMES_AFTER = 1.5;

const SECONDS_PER_PASS = 1.5;

const BETWEEN_PASSES = 0.25;

/** From the corner of a word down to its line, in font sizes. */
const BELOW = 1.085;

/** Letters that reach below the line they stand on. */
const REACHES_BELOW = /[gjpqy]/;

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

const clamp01 = gsap.utils.clamp(0, 1);

const strokesOf = (marks: HTMLElement[], cell: number): Stroke[] =>
    marks.flatMap((mark) => {
        const text = mark.firstChild;
        const range = document.createRange();
        const size = parseFloat(getComputedStyle(mark).fontSize);

        const low = !(text instanceof Text)
            ? []
            : Array.from(text.data).flatMap((char, i) => {
                  if (!REACHES_BELOW.test(char)) return [];

                  range.setStart(text, i);
                  range.setEnd(text, i + 1);

                  return [range.getBoundingClientRect()];
              });

        return [...mark.getClientRects()].map(({ left, right, top }) => ({
            from: Math.round(left / cell),
            to: Math.round(right / cell),
            y: Math.round((top + size * BELOW) / cell),
            gaps: low
                .filter((box) => Math.abs(box.top - top) < size / 2)
                .map((box) => ({ from: box.left / cell - 1, to: box.right / cell })),
        }));
    });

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
const drawTrail = (paint: Paint, { y, gaps }: Stroke, from: number, to: number, left: number) => {
    for (let x = from; x <= to; x++) {
        if (gaps.some((gap) => x >= gap.from && x <= gap.to)) continue;

        const lump = Math.sin(x * 0.7) * 0.25 + Math.sin(x * 0.23 + y) * 0.35;

        for (const [row, cover] of [0.35 + lump, 1.1, 1.1, 0.5 + lump].entries()) {
            if (bayer(x, y + row) < cover * left) paint(x, y - 1 + row, row > 1 ? '#c9d9ff' : '#ffffff');
        }
    }
};

/**
 * A small plane that underlines the marked words once, there and back again for one line after the other. The trails stay
 * until the page leaves.
 */
export function createSkywriter(marks: HTMLElement[], isWritten: boolean) {
    let began: number | undefined = isWritten ? -Infinity : undefined;
    let passes = marks.length;

    const passed = (seconds: number) => (seconds - (began ?? seconds)) / (SECONDS_PER_PASS + BETWEEN_PASSES);

    return {
        isFlying: (seconds: number) => began !== undefined && passed(seconds) > 0 && passed(seconds) < passes,

        /** `left` goes from 1 to 0 as the page leaves. */
        draw(paint: Paint, cell: number, columns: number, seconds: number, left: number) {
            began ??= seconds + COMES_AFTER;

            const strokes = strokesOf(marks, cell);
            passes = strokes.length;

            for (const [i, stroke] of strokes.entries()) {
                const share = clamp01((passed(seconds) - i) * (1 + BETWEEN_PASSES / SECONDS_PER_PASS));

                if (share === 0) return;

                const way = i % 2 ? -1 : 1;
                const flown = share * (columns + PLANE_LENGTH * 2);
                const nose = Math.round(way > 0 ? flown : columns - flown);
                const tail = nose - way * PLANE_LENGTH;

                if (share === 1) drawTrail(paint, stroke, stroke.from, stroke.to, left);
                else if (way > 0) drawTrail(paint, stroke, stroke.from, Math.min(stroke.to, tail), left);
                else drawTrail(paint, stroke, Math.max(stroke.from, tail), stroke.to, left);

                if (share < 1) drawPlane(paint, nose, stroke.y, way, seconds);
            }
        },
    };
}
