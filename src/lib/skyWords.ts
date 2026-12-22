/** Empty cells kept around the words, so drifting edges are not cut off. */
export const WORDS_EDGE = 20;

type Letter = { char: string; x: number; baseline: number; top: number };

/** Where the browser laid out each letter, in cells from the heading's corner, as one list for each word. */
function lettersOf(heading: HTMLElement, cell: number, ctx: CanvasRenderingContext2D) {
    const box = heading.getBoundingClientRect();
    const range = document.createRange();
    const texts = document.createTreeWalker(heading, NodeFilter.SHOW_TEXT);
    const words: Letter[][] = [];

    while (texts.nextNode()) {
        const node = texts.currentNode;

        if (!(node instanceof Text) || node.parentElement?.closest('.sr-only')) continue;

        let word: Letter[] | undefined;

        for (let i = 0; i < node.data.length; i++) {
            const char = node.data[i];

            if (!char.trim()) {
                word = undefined;
                continue;
            }

            if (!word) words.push((word = []));

            range.setStart(node, i);
            range.setEnd(node, i + 1);
            const { left, top, bottom } = range.getBoundingClientRect();
            const { fontBoundingBoxAscent: ascent, fontBoundingBoxDescent: descent } = ctx.measureText(char);
            const middle = ((top + bottom) / 2 - box.top) / cell;
            word.push({
                char,
                x: (left - box.left) / cell,
                baseline: middle + (ascent - descent) / 2,
                top: (top - box.top) / cell,
            });
        }
    }

    return words;
}

const sizeIn = (heading: HTMLElement, cell: number) => parseFloat(getComputedStyle(heading).fontSize) / cell;

/** A drawing surface in cells with the heading's type set up on it. */
const surfaceFor = (heading: HTMLElement, cell: number) => {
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
        ctx.lineWidth = size * 0.03;
    };

    const write = (letters: Letter[], left: number, top: number) => {
        for (const { char, x, baseline } of letters) {
            ctx?.strokeText(char, x - left, baseline - top);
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

    const words = lettersOf(heading, cell, ctx);
    const box = heading.getBoundingClientRect();
    resize(Math.ceil(box.width / cell) + WORDS_EDGE * 2, Math.ceil(box.height / cell) + WORDS_EDGE * 2);

    for (const word of words) write(word, -WORDS_EDGE, -WORDS_EDGE);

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

            for (let i = -reach; i < length; i++) {
                if (i + reach < length) sum += from[start + (i + reach) * step];

                if (i - reach > 0) sum -= from[start + (i - reach - 1) * step];

                if (i >= 0) to[start + i * step] = sum / (reach * 2 + 1);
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
    /** The font size in cells. */
    size: number;
};

const inkOf = (ctx: CanvasRenderingContext2D, columns: number, rows: number) => {
    const { data } = ctx.getImageData(0, 0, columns, rows);

    return Float32Array.from({ length: columns * rows }, (_, i) => data[i * 4 + 3] / 255);
};

/** Draws each word of a heading on its own, so that words can move apart. */
export function drawWords(heading: HTMLElement, cell: number): Word[] {
    const { ctx, resize, write } = surfaceFor(heading, cell);

    if (!ctx) return [];

    const size = sizeIn(heading, cell);

    return lettersOf(heading, cell, ctx).map((letters) => {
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

        for (let i = 0; i < ink.length; i++) {
            texels[i * 2] = (ink[i] * 0.55 + soft[i] * 0.45) * 255;
            texels[i * 2 + 1] = (near[i] * 0.5 + wide[i] * 0.5) * 255;
        }

        return { texels, columns, rows, x, y, width, height, size };
    });
}

/** A repeatable stream of numbers from 0 to 1. */
const numbersFrom = (seed: number) => {
    let state = seed;

    return () => (state = (state * 16807) % 2147483647) / 2147483647;
};

type Head = { x: number; y: number; radius: number };

/** Smaller heads around the upper side of a larger one, as a cloud grows them. */
const sprout = ({ x, y, radius }: Head, count: number, next: () => number): Head[] =>
    Array.from({ length: count }, (_, i) => {
        const turn = Math.PI * (1.08 + (0.84 * (i + next() * 0.8)) / count);

        return {
            x: x + Math.cos(turn) * radius * 0.86,
            y: y + Math.sin(turn) * radius * 0.86,
            radius: radius * (0.34 + next() * 0.22),
        };
    });

/** A cloud that spells nothing: heads upon heads over a flat base, `width` cells wide. */
export function drawCloud(seed: number, width: number): Word {
    const next = numbersFrom(seed);
    const height = Math.round(width * 0.5);
    const columns = width + WORDS_EDGE * 2;
    const rows = height + WORDS_EDGE * 2;
    const base = WORDS_EDGE + height;
    const summit = 0.34 + next() * 0.3;

    const large = Array.from({ length: 7 }, (_, i) => {
        const along = (i + 0.5) / 7;
        const radius = height * (0.13 + 0.25 * Math.exp(-(((along - summit) / 0.24) ** 2)) + next() * 0.05);

        return { x: WORDS_EDGE + width * (0.1 + along * 0.8), y: base - radius * (0.75 + next() * 0.3), radius };
    });

    const middle = large.flatMap((head) => sprout(head, 5, next));
    const heads = [...large, ...middle, ...middle.flatMap((head) => sprout(head, 3, next))];

    const ink = new Float32Array(columns * rows);
    const thick = new Float32Array(columns * rows);

    for (const { x, y, radius } of heads) {
        for (let row = Math.max(0, Math.floor(y - radius)); row <= Math.min(base, y + radius); row++) {
            for (
                let column = Math.max(0, Math.floor(x - radius));
                column <= Math.min(columns - 1, x + radius);
                column++
            ) {
                const off = Math.hypot(column - x, row - y) / radius;

                if (off >= 1) continue;

                const i = row * columns + column;
                ink[i] = 1;
                thick[i] = Math.max(thick[i], 0.2 + 0.8 * Math.sqrt(1 - off * off));
            }
        }
    }

    const soft = blur(ink, columns, rows, 1, 2);
    const round = blur(thick, columns, rows, 1, 2);
    const texels = new Uint8Array(columns * rows * 2);

    for (let i = 0; i < ink.length; i++) {
        texels[i * 2] = soft[i] * 255;
        texels[i * 2 + 1] = round[i] * 255;
    }

    return { texels, columns, rows, x: 0, y: 0, width, height, size: 80 };
}
