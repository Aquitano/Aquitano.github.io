import { WORDS_EDGE, type Word } from './skyWords';

/** A word of cloud where it is right now, in cells. */
type Hangs = { word: Word; x: number; y: number; scale: number; scatter: number };

/** From this much of a letter in a cell on it can be seen there, out of 255. */
const SEEN = 70;

/** A word that the wind has taken apart further than this hides nothing. */
const APART = 0.6;

let words: Hangs[] = [];

/** Sky.astro says in every frame which words the clouds spell. */
export const spellOut = (now: Hangs[]) => (words = now.filter(({ scatter }) => scatter < APART));

/** Whether a cell is behind a letter of cloud. Whatever flies there passes behind it. */
export const isBehindLetter = (x: number, y: number) =>
    words.some(({ word, x: left, y: top, scale }) => {
        const column = Math.round((x - left) / scale) + WORDS_EDGE;
        const row = Math.round((y - top) / scale) + WORDS_EDGE;

        return (
            column >= 0 &&
            row >= 0 &&
            column < word.columns &&
            row < word.rows &&
            word.texels[(row * word.columns + column) * 2] > SEEN
        );
    });

/** The last row in cells that a word takes up, or 0 without any. */
export const lettersEnd = () => Math.max(0, ...words.map(({ word, y, scale }) => y + word.ink.bottom * scale));
