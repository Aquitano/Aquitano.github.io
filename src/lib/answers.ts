import { dig } from './holes';
import { cellNow } from './layout';
import { touchScenery } from './scenery';
import { view } from './view';

type Paint = (x: number, y: number, color: string) => void;

type Fill = (x: number, y: number, width: number, height: number, color: string) => void;

/** What flies up where somebody has touched the page, in cells and seconds. */
type Answer = {
    drawn: string[][];
    colors: Record<string, string>;
    count: number;
    /** How fast it sets off, how far it is pulled down, and the share of its speed that the air leaves it each second. */
    speed: number;
    falls: number;
    keeps: number;
    lasts: number;
    /** It only sets off upwards. */
    rises?: boolean;
    /** It leaves a trail and crosses the sky. */
    shoots?: boolean;
};

const ANSWERS = {
    puff: {
        drawn: [['.ww.', 'wwww', 'wwws', '.ss.'], ['.w.', 'wws', '.s.'], ['ws']],
        colors: { w: '#ffffff', s: '#a9b7ea' },
        count: 11,
        speed: 46,
        falls: -6,
        keeps: 0.03,
        lasts: 0.75,
    },
    dust: {
        drawn: [['.w.', 'wws', '.s.'], ['ws'], ['w']],
        colors: { w: '#ffffff', s: '#a9b7ea' },
        count: 6,
        speed: 26,
        falls: 30,
        keeps: 0.05,
        lasts: 0.4,
    },
    ice: {
        drawn: [['ww', 'wi'], ['w'], ['.w', 'wi', 'id']],
        colors: { w: '#ffffff', i: '#9fdcf6', d: '#4d8fc9' },
        count: 14,
        speed: 78,
        falls: 170,
        keeps: 0.4,
        lasts: 0.9,
        rises: true,
    },
    hearts: {
        drawn: [
            ['r.r', 'rrr', '.r.'],
            ['pp.pp', 'pwppp', 'ppppp', '.ppp.', '..p..'],
        ],
        colors: { r: '#ffffff', p: '#ff3f6e', w: '#ffffff' },
        count: 9,
        speed: 40,
        falls: -34,
        keeps: 0.12,
        lasts: 1.5,
        rises: true,
    },
    notes: {
        drawn: [
            ['..mm', '..m.', '..m.', 'mmm.', 'mmm.'],
            ['.mmmm', '.m..m', '.m..m', 'mm.mm', 'mm.mm'],
        ],
        colors: { m: '#7ff0dc' },
        count: 7,
        speed: 44,
        falls: -30,
        keeps: 0.12,
        lasts: 1.6,
        rises: true,
    },
    coins: {
        drawn: [
            ['.yy.', 'ywyo', 'ywyo', 'yyyo', '.oo.'],
            ['.y.', 'ywo', 'yyo', '.o.'],
        ],
        colors: { y: '#ffd75e', w: '#fff6cf', o: '#c98f3a' },
        count: 9,
        speed: 96,
        falls: 190,
        keeps: 0.5,
        lasts: 1.1,
        rises: true,
    },
    sparks: {
        drawn: [['y'], ['w'], ['.y.', 'ywy', '.y.']],
        colors: { y: '#ffb84d', w: '#fff6cf' },
        count: 16,
        speed: 88,
        falls: 90,
        keeps: 0.12,
        lasts: 0.8,
    },
    star: {
        drawn: [['w']],
        colors: { w: '#ffffff' },
        count: 1,
        speed: 210,
        falls: 0,
        keeps: 1,
        lasts: 0.8,
        shoots: true,
    },
} satisfies Record<string, Answer>;

export type AnswerName = keyof typeof ANSWERS;

const isAnswer = (name: string | undefined): name is AnswerName => name !== undefined && name in ANSWERS;

type Flying = { answer: Answer; bits: Bit[]; at: number; x: number; y: number; scrolled: number };

type Bit = { drawn: string[]; vx: number; vy: number; late: number };

/** Whatever is operated answers in its own way. */
const OPERATED =
    'a, button, summary, input, dialog, [role="slider"], [popover], [data-toy], [data-demo], [data-heading]';

const TRAIL = 26;

const now = () => performance.now() / 1000;

let flying: Flying[] = [];

/** Lets something fly up at a place on the screen. */
export const sendAnswer = (name: AnswerName, x: number, y: number) => {
    const answer: Answer = ANSWERS[name];

    const bits = Array.from({ length: answer.count }, (_, i): Bit => {
        const turn = answer.rises ? Math.PI * (1.15 + Math.random() * 0.7) : (i / answer.count) * Math.PI * 2;
        const angle = answer.shoots ? Math.PI * (0.12 + Math.random() * 0.1) : turn;
        const speed = answer.speed * (answer.shoots ? 1 : 0.45 + Math.random() * 0.75);

        return {
            drawn: answer.drawn[i % answer.drawn.length],
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed,
            late: answer.shoots ? 0 : Math.random() * 0.08,
        };
    });

    const cell = cellNow();
    flying = [...flying.slice(-5), { answer, bits, at: now(), x: x / cell, y: y / cell, scrolled: view.y }];
};

/** Several clicks on a text select it. */
const isOnText = (target: Element, { x, y }: { x: number; y: number }) =>
    [...target.childNodes].some((node) => {
        if (!(node instanceof Text)) return false;

        const range = document.createRange();
        range.selectNodeContents(node);

        return [...range.getClientRects()].some(
            ({ left, right, top, bottom }) => x > left && x < right && y > top && y < bottom,
        );
    });

/** Small things that fly up wherever somebody touches the page. */
export function createAnswers() {
    document.addEventListener('pointerup', (e) => {
        const { target, clientX: x, clientY: y, button } = e;

        if (button || !(target instanceof Element) || target.closest(OPERATED)) return;

        if (getSelection()?.isCollapsed === false) return;

        if (touchScenery(target, { x, y })) return;

        const place = target.closest<HTMLElement>('[data-answers]');
        const name = place?.dataset.answers;

        if (isAnswer(name)) sendAnswer(name, x, y);

        if (place?.hasAttribute('data-cloud') && !isOnText(target, { x, y })) dig(place, { x, y });
    });

    return {
        isFlying: () => flying.length > 0,
        draw: (paint: Paint, fill: Fill, cell: number) => {
            const seconds = now();
            flying = flying.filter(({ at, answer }) => seconds - at < answer.lasts + 0.1);

            for (const { answer, bits, at, x, y, scrolled } of flying) {
                const moved = (scrolled - view.y) / cell;

                for (const { drawn, vx, vy, late } of bits) {
                    const age = seconds - at - late;
                    const left = 1 - age / answer.lasts;

                    if (age < 0 || left <= 0) continue;

                    const flown = answer.keeps === 1 ? age : (answer.keeps ** age - 1) / Math.log(answer.keeps);
                    const px = x + vx * flown;
                    const py = y + vy * flown + (answer.falls * age * age) / 2 + moved;

                    if (answer.shoots) {
                        for (let i = 0; i < TRAIL * left; i++) {
                            const back = i / answer.speed;
                            fill(
                                px - vx * back,
                                py - vy * back,
                                1,
                                1,
                                i < 3 ? '#ffffff' : i < 11 ? '#c9c2ff' : '#6a5fc4',
                            );
                        }

                        continue;
                    }

                    // It gets smaller by whole drawings and never fades.
                    const rows = left < 0.25 ? [drawn[0].replace(/\./g, '').slice(0, 1)] : drawn;

                    for (const [row, cells] of rows.entries()) {
                        for (const [column, key] of Array.from(cells).entries()) {
                            const color = answer.colors[key];

                            if (color) paint(px + column - 1, py + row - 1, color);
                        }
                    }
                }
            }
        },
    };
}
