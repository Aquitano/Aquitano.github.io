/** Empty cells kept around the words, so drifting edges are not cut off. */
export const WORDS_EDGE = 20;

/** A word shows nothing where less of it than this is covered, whatever the noise adds to it. */
export const SHOWS_FROM = 0.17;

type Letter = { char: string; x: number; baseline: number; top: number };

/** A letter of a word that can come apart: which one it is, and how far it is from the first one in cells. */
type Loose = { letter: number; left: number };

type Written = { letters: Letter[]; marked: boolean; loose?: Loose };

/**
 * Where the browser laid out each letter, in cells from the heading's corner, as one list for each word. Every letter of
 * a word that can come apart is a word of its own.
 */
function wordsOf(heading: HTMLElement, cell: number, ctx: CanvasRenderingContext2D) {
    const box = heading.getBoundingClientRect();
    const range = document.createRange();
    const texts = document.createTreeWalker(heading, NodeFilter.SHOW_TEXT);
    const words: Written[] = [];

    while (texts.nextNode()) {
        const node = texts.currentNode;

        if (!(node instanceof Text) || node.parentElement?.closest('.sr-only')) continue;

        const marked = node.parentElement?.closest('mark') !== null;
        const comesApart = node.parentElement?.closest('[data-breaks]') !== null;
        let word: Written | undefined;
        let first = 0;

        for (let i = 0; i < node.data.length; i++) {
            const char = node.data[i];

            if (!char.trim()) {
                word = undefined;
                continue;
            }

            range.setStart(node, i);
            range.setEnd(node, i + 1);
            const { left, top, bottom } = range.getBoundingClientRect();
            const x = (left - box.left) / cell;

            if (!word) {
                first = x;
                words.push((word = { letters: [], marked, loose: comesApart ? { letter: 0, left: 0 } : undefined }));
            } else if (word.loose) {
                const loose = { letter: word.loose.letter + 1, left: x - first };
                words.push((word = { letters: [], marked, loose }));
            }

            const { fontBoundingBoxAscent: ascent, fontBoundingBoxDescent: descent } = ctx.measureText(char);
            const middle = ((top + bottom) / 2 - box.top) / cell;
            word.letters.push({
                char,
                x,
                baseline: middle + (ascent - descent) / 2,
                top: (top - box.top) / cell,
            });
        }
    }

    return words;
}

const sizeIn = (heading: HTMLElement, cell: number) => parseFloat(getComputedStyle(heading).fontSize) / cell;

/** How much a cloud is thicker than the letter it is made of, in font sizes. */
const CLOUDS_SWELL = 0.03;

/** A drawing surface in cells with the heading's type set up on it. `swell` thickens every letter, in font sizes. */
const surfaceFor = (heading: HTMLElement, cell: number, swell = 0) => {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d', { willReadFrequently: true });

    const resize = (columns: number, rows: number) => {
        canvas.width = columns;
        canvas.height = rows;

        if (!ctx) return;

        const { fontFamily, fontWeight } = getComputedStyle(heading);
        const size = sizeIn(heading, cell);
        ctx.font = `${fontWeight} ${size}px ${fontFamily}`;
        ctx.fillStyle = ctx.strokeStyle = '#fff';
        ctx.lineJoin = 'round';
        ctx.lineWidth = size * swell;
    };

    const write = (letters: Letter[], left: number, top: number) => {
        for (const { char, x, baseline } of letters) {
            if (swell) ctx?.strokeText(char, x - left, baseline - top);

            ctx?.fillText(char, x - left, baseline - top);
        }
    };

    resize(1, 1);

    return { canvas, ctx, resize, write };
};

/**
 * Draws a heading's words at one pixel per cell. Each letter goes exactly where the browser laid it out, so the drawing
 * keeps the heading's size, line breaks and kerning at any width.
 */
export function drawLetters(heading: HTMLElement, cell: number) {
    const { canvas, ctx, resize, write } = surfaceFor(heading, cell);

    if (!ctx) return canvas;

    const words = wordsOf(heading, cell, ctx);
    const box = heading.getBoundingClientRect();
    resize(Math.ceil(box.width / cell) + WORDS_EDGE * 2, Math.ceil(box.height / cell) + WORDS_EDGE * 2);

    for (const { letters } of words) write(letters, -WORDS_EDGE, -WORDS_EDGE);

    return canvas;
}

/** Averages every value with its neighbours along rows and columns. Three rounds come close to a Gaussian. */
function blur(values: Float32Array, columns: number, rows: number, reach: number, rounds = 3) {
    let from = values;

    const along = (lines: number, length: number, step: number, next: number) => {
        const to = new Float32Array(from.length);

        for (let line = 0; line < lines; line++) {
            const start = line * next;
            let sum = 0;

            for (let i = 0; i < reach && i < length; i++) sum += from[start + i * step];

            for (let i = 0; i < length; i++) {
                if (i + reach < length) sum += from[start + (i + reach) * step];

                if (i > reach) sum -= from[start + (i - reach - 1) * step];

                to[start + i * step] = sum / (reach * 2 + 1);
            }
        }

        from = to;
    };

    for (let round = 0; round < rounds; round++) {
        along(rows, columns, 1, columns);
        along(columns, rows, columns, 1);
    }

    return from;
}

/**
 * One word of a heading for the sky to turn into a cloud. `texels` holds two bytes for each cell: how much of it the
 * letters cover, with soft edges the wind can eat into, and how thick the cloud is there.
 */
export type Word = {
    texels: Uint8Array;
    columns: number;
    rows: number;
    /** The word's corner in cells from the heading's corner, without the empty edge around it. */
    x: number;
    y: number;
    width: number;
    height: number;
    /**
     * The first row that its letters take up and the last one before the line they stand on, in cells from its corner. The
     * foot of a "g" is below that.
     */
    ink: { top: number; bottom: number };
    /** The left, top, right and bottom of all that can ever show, in cells from its corner. */
    shows: number[];
    /** The font size in cells. */
    size: number;
    /** It catches the light of the sun more than the words around it. */
    marked: boolean;
    loose?: Loose;
};

const showsOf = (texels: Uint8Array, columns: number, rows: number) => {
    let [left, top, right, bottom] = [columns, rows, 0, 0];

    for (let i = 0; i < columns * rows; i++) {
        if (texels[i * 2] < SHOWS_FROM * 255) continue;

        const [x, y] = [i % columns, Math.floor(i / columns)];
        left = Math.min(left, x);
        top = Math.min(top, y);
        right = Math.max(right, x + 1);
        bottom = Math.max(bottom, y + 1);
    }

    return [left, top, right, bottom].map((side) => side - WORDS_EDGE);
};

/** The share of a word's width that is inked at least in every row down to the line that its letters stand on. */
const STANDS = 0.2;

const inkOf = (ctx: CanvasRenderingContext2D, columns: number, rows: number) => {
    const { data } = ctx.getImageData(0, 0, columns, rows);

    return Float32Array.from({ length: columns * rows }, (_, i) => data[i * 4 + 3] / 255);
};

/** Draws each word of a heading on its own, so that words can move apart. */
export function drawWords(heading: HTMLElement, cell: number): Word[] {
    const { ctx, resize, write } = surfaceFor(heading, cell, CLOUDS_SWELL);

    if (!ctx) return [];

    const size = sizeIn(heading, cell);

    return wordsOf(heading, cell, ctx).map(({ letters, marked, loose }) => {
        const { x, top: y } = letters[0];
        const last = letters[letters.length - 1];
        const width = last.x + ctx.measureText(last.char).width - x;
        const height = size * 1.3;
        const columns = Math.ceil(width) + WORDS_EDGE * 2;
        const rows = Math.ceil(height) + WORDS_EDGE * 2;
        resize(columns, rows);
        write(letters, x - WORDS_EDGE, y - WORDS_EDGE);

        const ink = inkOf(ctx, columns, rows);
        const soft = blur(ink, columns, rows, Math.max(1, Math.round(size / 28)), size > 40 ? 2 : 1);
        const near = blur(ink, columns, rows, Math.max(1, Math.round(size * 0.03)));
        const wide = blur(ink, columns, rows, Math.max(1, Math.round(size * 0.07)));
        const texels = new Uint8Array(columns * rows * 2);

        /** How many cells of each row the letters cover. */
        const covered = Array.from(
            { length: rows },
            (_, row) => ink.subarray(row * columns, (row + 1) * columns).filter((cover) => cover > 0.5).length,
        );

        for (let i = 0; i < ink.length; i++) {
            texels[i * 2] = (ink[i] * 0.55 + soft[i] * 0.45) * 255;
            texels[i * 2 + 1] = (near[i] * 0.5 + wide[i] * 0.5) * 255;
        }

        return {
            texels,
            columns,
            rows,
            x,
            y,
            width,
            height,
            ink: {
                top: covered.findIndex((cells) => cells > 0) - WORDS_EDGE,
                bottom: covered.findLastIndex((cells) => cells > width * STANDS) + 1 - WORDS_EDGE,
            },
            shows: showsOf(texels, columns, rows),
            size,
            marked,
            loose,
        };
    });
}

/** A repeatable stream of numbers from 0 to 1. */
const numbersFrom = (seed: number) => {
    let state = seed;

    return () => (state = (state * 16807) % 2147483647) / 2147483647;
};

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));

const smoothed = (share: number) => share * share * (3 - 2 * share);

/** The noise that the clouds of the sky are made of in src/lib/sky.ts, from 0 to 1. */
const cloudsFrom = (seed: number) => {
    const next = numbersFrom(seed);
    const side = 64;
    const lattice = Array.from({ length: side * side }, next);
    const at = (x: number, y: number) => lattice[(y % side) * side + (x % side)];

    const noise = (x: number, y: number) => {
        const left = Math.floor(x);
        const top = Math.floor(y);
        const across = smoothed(x - left);
        const down = smoothed(y - top);
        const upper = at(left, top) * (1 - across) + at(left + 1, top) * across;
        const lower = at(left, top + 1) * (1 - across) + at(left + 1, top + 1) * across;

        return upper * (1 - down) + lower * down;
    };

    const layers = (x: number, y: number) => {
        let sum = 0;

        for (let i = 0; i < 4; i++) sum += noise(x * 2 ** i + i * 17, y * 2 ** i + i * 17) / 2 ** (i + 1);

        return sum;
    };

    return (x: number, y: number) => {
        const warp = layers(x * 1.7, y * 1.7) * 0.35;

        return layers(x + warp, y + warp);
    };
};

type Head = { x: number; y: number; radius: number };

/** Smaller heads around the upper side of a larger one, as a cloud grows them. */
const sprout = ({ x, y, radius }: Head, count: number, next: () => number): Head[] =>
    Array.from({ length: count }, (_, i) => {
        const turn = Math.PI * (1.08 + (0.84 * (i + next() * 0.8)) / count);

        return {
            x: x + Math.cos(turn) * radius * 0.8,
            y: y + Math.sin(turn) * radius * 0.7,
            radius: radius * (0.42 + next() * 0.22),
        };
    });

/**
 * A cloud that spells nothing, `width` cells wide: a few heads that grow from each other over a base that thins out into
 * the air. Its edges and its surface are those of the clouds that the wind drives across the sky.
 */
export function drawCloud(seed: number, width: number): Word {
    const next = numbersFrom(seed);
    const clouds = cloudsFrom(seed);
    const height = Math.round(width * 0.42);
    const columns = width + WORDS_EDGE * 2;
    const rows = height + WORDS_EDGE * 2;
    const summit = 0.36 + next() * 0.28;

    const large = Array.from({ length: 5 }, (_, i) => {
        const along = (i + 0.5) / 5;
        const radius = height * (0.2 + 0.25 * Math.exp(-(((along - summit) / 0.26) ** 2)) + next() * 0.05);

        return { x: width * (0.13 + along * 0.74), y: height * 0.94 - radius, radius };
    });

    const heads = [...large, ...large.flatMap((head) => sprout(head, 3, next))];
    const texels = new Uint8Array(columns * rows * 2);

    for (let i = 0; i < columns * rows; i++) {
        const x = (i % columns) - WORDS_EDGE;
        const y = Math.floor(i / columns) - WORDS_EDGE;
        let dome = 0;

        for (const head of heads) {
            dome = Math.max(dome, 1 - ((x - head.x) ** 2 + (y - head.y) ** 2) / head.radius ** 2);
        }

        if (dome === 0) continue;

        dome = Math.sqrt(dome);
        const cloud = clouds(1 + (x / width) * 3, 1 + (y / height) * 2.6) - 0.47;
        const base = clamp01((y / height - 0.55) / 0.45);
        const body = dome + cloud * 1.5 - base * 0.7;

        texels[i * 2] = clamp01((body - 0.12) / (0.4 + base * 0.5)) * 255;
        texels[i * 2 + 1] = clamp01(0.25 + dome * 0.5 + cloud * 1.3 - base * 0.4) * 255;
    }

    return {
        texels,
        columns,
        rows,
        x: 0,
        y: 0,
        width,
        height,
        ink: { top: 0, bottom: height },
        shows: showsOf(texels, columns, rows),
        size: 80,
        marked: false,
    };
}
