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
    // The same for every letter
    const { fontBoundingBoxAscent: ascent, fontBoundingBoxDescent: descent } = ctx.measureText('x');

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
        ctx.lineWidth = size * CLOUDS_SWELL;
    };

    const write = (letters: Letter[], left: number, top: number) => {
        ctx?.clearRect(0, 0, canvas.width, canvas.height);

        for (const { char, x, baseline } of letters) {
            ctx?.strokeText(char, x - left, baseline - top);
            ctx?.fillText(char, x - left, baseline - top);
        }
    };

    resize(1, 1);

    return { ctx, resize, write };
};

/** One round of the blur below along lines whose values are `step` apart. */
const average = (from: Float32Array, reach: number, lines: number, length: number, step: number, next: number) => {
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

    return to;
};

/** Averages every value with its neighbours along rows and columns. Three rounds come close to a Gaussian. */
function blur(values: Float32Array, columns: number, rows: number, reach: number, rounds = 3) {
    let blurred = values;

    for (let round = 0; round < rounds; round++) {
        blurred = average(blurred, reach, rows, columns, 1, columns);
        blurred = average(blurred, reach, columns, rows, columns, 1);
    }

    return blurred;
}

/**
 * One word of a heading for the sky to turn into a cloud. `texels` holds two bytes for each cell: how much of it the
 * letters cover, with soft edges the wind can eat into, and how thick the cloud is there.
 */
export type Word = {
    /** Empty until `thicken` has filled them. */
    texels: Uint8Array;
    /** How much of each cell the letters cover, from 0 to 1. */
    cover: Float32Array;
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
    const cover = new Float32Array(columns * rows);

    for (let i = 0; i < cover.length; i++) cover[i] = data[i * 4 + 3] / 255;

    return cover;
};

/** Makes a cloud of the letters of a word. That takes longer than drawing them, and the sky can be seen without it. */
export function thicken(word: Word) {
    const { cover, columns, rows, size, texels } = word;
    const soft = blur(cover, columns, rows, Math.max(1, Math.round(size / 28)), size > 40 ? 2 : 1);
    const near = blur(cover, columns, rows, Math.max(1, Math.round(size * 0.03)));
    const wide = blur(cover, columns, rows, Math.max(1, Math.round(size * 0.07)));

    for (let i = 0; i < cover.length; i++) {
        texels[i * 2] = (cover[i] * 0.55 + soft[i] * 0.45) * 255;
        texels[i * 2 + 1] = (near[i] * 0.5 + wide[i] * 0.5) * 255;
    }

    word.shows = showsOf(texels, columns, rows);
}

/** Draws each word of a heading on its own, so that words can move apart. */
export function drawWords(heading: HTMLElement, cell: number): Word[] {
    const { ctx, resize, write } = surfaceFor(heading, cell);

    if (!ctx) return [];

    const size = sizeIn(heading, cell);
    const height = size * 1.3;
    const rows = Math.ceil(height) + WORDS_EDGE * 2;

    const words = wordsOf(heading, cell, ctx).map(({ letters, marked, loose }) => {
        const [{ x, top: y }] = letters;
        const last = letters[letters.length - 1];
        const width = last.x + ctx.measureText(last.char).width - x;

        return { letters, marked, loose, x, y, width, columns: Math.ceil(width) + WORDS_EDGE * 2 };
    });

    // One surface for all of them, because a new size takes longer than the letters.
    resize(Math.max(1, ...words.map(({ columns }) => columns)), rows);

    return words.map(({ letters, marked, loose, x, y, width, columns }) => {
        write(letters, x - WORDS_EDGE, y - WORDS_EDGE);

        const cover = inkOf(ctx, columns, rows);

        /** How many cells of each row the letters cover. */
        const covered = Array.from(
            { length: rows },
            (_, row) => cover.subarray(row * columns, (row + 1) * columns).filter((share) => share > 0.5).length,
        );

        return {
            texels: new Uint8Array(columns * rows * 2),
            cover,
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
            shows: [0, 0, 0, 0],
            size,
            marked,
            loose,
        };
    });
}
