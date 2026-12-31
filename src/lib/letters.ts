import { WORDS_EDGE, type Word } from './skyWords';

/** A word of cloud where it is right now, in cells. */
type Hangs = { word: Word; x: number; y: number; scatter: number };

/** From this much of a letter in a cell on it can be seen there, out of 255. */
const SEEN = 70;

/** A word that the wind has taken apart further than this hides nothing. */
const APART = 0.6;

let spelled: Hangs[] = [];

let words = spelled;

/** Sky.astro says in every frame which words the clouds spell. */
export const spellOut = (now: Hangs[]) => {
    spelled = now;
    words = now.filter(({ scatter }) => scatter < APART);
};

const covers = ({ word, x: left, y: top }: Hangs, x: number, y: number) => {
    const column = Math.round(x - left) + WORDS_EDGE;
    const row = Math.round(y - top) + WORDS_EDGE;

    return (
        column >= 0 &&
        row >= 0 &&
        column < word.columns &&
        row < word.rows &&
        word.texels[(row * word.columns + column) * 2] > SEEN
    );
};

/** Whether a cell is behind a letter of cloud. Whatever flies there passes behind it. */
export const isBehindLetter = (x: number, y: number) => words.some((hangs) => covers(hangs, x, y));

/** The words that reach into some rows: whether a cell is behind one of them, and a key for how they hang there. */
export const lettersIn = (top: number, bottom: number) => {
    const close = words.filter(({ word, y }) => y - WORDS_EDGE - 1 <= bottom && y - WORDS_EDGE + word.rows + 1 >= top);

    return {
        hide: (x: number, y: number) => close.some((hangs) => covers(hangs, x, y)),
        key: close.map(({ word, x, y }) => [word.width, x, y]).join(),
    };
};

/** The word at a place in cells, counted from the last one, whether the wind has already taken that or not. */
export const wordAt = (x: number, y: number) => {
    const hit = words.find(
        ({ word, x: left, y: top }) =>
            x >= left && x <= left + word.width && y >= top + word.ink.top && y <= top + word.ink.bottom,
    );

    return hit && spelled.length - 1 - spelled.indexOf(hit);
};

/** The last row in cells that a word takes up, or 0 without any. */
export const lettersEnd = () => Math.max(0, ...words.map(({ word, y }) => y + word.ink.bottom));
