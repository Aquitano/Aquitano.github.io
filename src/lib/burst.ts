import { LATEX, dither, envelope } from './balloon';
import { gsap } from './gsap';
import { WORDS_EDGE, drawLetters } from './skyWords';

type Fill = (x: number, y: number, width: number, height: number, color: string) => void;

/** One pixel of the balloon: where it was, where the burst throws it, and its place in the sentence. */
type Scrap = {
    from: { x: number; y: number };
    thrown: { x: number; y: number };
    to: { x: number; y: number };
    lag: number;
};

/** How much of the way into the sentence separates its first pixel from its last. */
const STRAGGLE = 0.55;

const clamp01 = gsap.utils.clamp(0, 1);

const gather = gsap.parseEase('power3.inOut');

const read = (canvas: HTMLCanvasElement) => canvas.getContext('2d')?.getImageData(0, 0, canvas.width, canvas.height);

/**
 * Takes the balloon apart and writes a sentence with its pixels. Each keeps the colour it had on the balloon, so the
 * letters are lit the way the balloon was.
 */
export function scrapsFor(words: HTMLElement, balloon: { x: number; y: number; radius: number }, cell: number) {
    const box = words.getBoundingClientRect();
    const letters = drawLetters(words, cell);
    const sprite = envelope(balloon.radius);
    const inBalloon = new Map<string, { x: number; y: number }[]>(LATEX.map((color) => [color, []]));
    const scraps = new Map<string, Scrap[]>(LATEX.map((color) => [color, []]));
    const whole = read(sprite);
    const text = read(letters);

    if (!whole || !text) return { scraps, top: box.top };

    for (let i = 0; i < whole.data.length; i += 4) {
        const [red, green, blue, alpha] = whole.data.subarray(i, i + 4);

        if (!alpha) continue;

        const color = `#${((red << 16) | (green << 8) | blue).toString(16).padStart(6, '0')}`;
        const x = balloon.x - balloon.radius + ((i / 4) % whole.width);
        const y = balloon.y - balloon.radius + Math.floor(i / 4 / whole.width);
        inBalloon.get(color)?.push({ x, y });
    }

    const lineHeight = parseFloat(getComputedStyle(words).lineHeight) / cell;

    for (let i = 0; i < text.width * text.height; i++) {
        if (text.data[i * 4 + 3] < 120) continue;

        const column = i % text.width;
        const row = Math.floor(i / text.width);
        const depth = ((row - WORDS_EDGE) % lineHeight) / lineHeight;
        const color = dither(LATEX, 1.02 - depth * 0.52, column, row);
        const places = inBalloon.get(color) ?? [];
        const from = places[Math.floor(Math.random() * places.length)] ?? balloon;
        const angle = Math.atan2(from.y - balloon.y, from.x - balloon.x) + (Math.random() - 0.5) * 0.9;
        const reach = balloon.radius * (0.5 + Math.random() ** 0.6 * 1.9);

        scraps.get(color)?.push({
            from,
            thrown: { x: from.x + Math.cos(angle) * reach, y: from.y + Math.sin(angle) * reach },
            to: { x: box.left / cell + column - WORDS_EDGE, y: box.top / cell + row - WORDS_EDGE },
            lag: (column / text.width) * 0.75 + Math.random() * 0.25,
        });
    }

    return { scraps, top: box.top };
}

export type Scraps = ReturnType<typeof scrapsFor>;

/** Draws the pixels `blown` of the way out of the balloon and `written` of the way into the sentence, `sunk` cells lower. */
export function drawScraps(fill: Fill, { scraps }: Scraps, blown: number, written: number, sunk: number) {
    for (const [color, group] of scraps) {
        for (const { from, thrown, to, lag } of group) {
            const share = gather(clamp01(written * (1 + STRAGGLE) - lag * STRAGGLE));
            const x = from.x + (thrown.x - from.x) * blown;
            const y = from.y + (thrown.y - from.y) * blown + blown * written * 12;

            fill(x + (to.x - x) * share, y + (to.y + sunk - y) * share, 1, 1, color);
        }
    }
}
