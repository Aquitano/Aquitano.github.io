import { describe, expect, test } from 'bun:test';
import { growTo, type Place } from '../src/lib/tagline';

/** The words of the tagline and their widths, as shares of the font size. */
const WORDS = Object.entries({
    I: 0.28,
    build: 2.35,
    backend: 3.77,
    systems: 3.61,
    that: 1.85,
    keep: 2.17,
    working: 3.66,
    when: 2.42,
    things: 2.83,
    'break.': 2.81,
});

const SPACE = 0.33;

/** From the corner of a word down to the top of its ink and to its baseline, and on to its foot if it has one. */
const INK = { top: 0.15, baseline: 0.97, foot: 0.26 };

/** Sets the words in lines of so many words each. */
const set = (lines: number[], size: number, top: number, leading: number): Place[] => {
    let next = 0;

    return lines.flatMap((count, line) => {
        let x = 0;

        return WORDS.slice(next, (next += count)).map(([, width]) => {
            const place = { x, y: top + line * leading * size, size };
            x += (width + SPACE) * size;

            return place;
        });
    });
};

const boxesAt = (small: Place[], corner: { x: number; y: number }, large: Place[], grown: number) =>
    WORDS.map(([word, width], i) => {
        const { x, y, size } = growTo(small[i], corner, large[i], grown);
        const depth = INK.baseline + (/[gpy]/.test(word) ? INK.foot : 0);

        return { word, size, left: x, right: x + width * size, top: y + INK.top * size, bottom: y + depth * size };
    });

/** How far the foot of a word reaches down beside the heads of the next line where the lines rest. */
const TIGHT = 0.12;

/** The stretch in which words slide past each other, where a foot would run into a head. */
const slides = (grown: number) => grown > 0.4 && grown < 0.66;

const layouts = {
    'a wide screen': {
        small: set([5, 5], 29, 84, 0.98),
        corner: { x: 0, y: 30 },
        large: set([3, 2, 2, 2, 1], 43, 0, 1),
    },
    'a phone': {
        small: set([2, 1, 2, 2, 2, 1], 21, 124, 0.98),
        corner: { x: 0, y: 45 },
        large: set([2, 1, 2, 2, 2, 1], 28, 0, 1),
    },
};

describe('the tagline', () => {
    for (const [name, { small, corner, large }] of Object.entries(layouts)) {
        test(`never runs two words into each other on ${name}`, () => {
            const touching = Array.from({ length: 101 }, (_, i) => i / 100).flatMap((grown) => {
                const boxes = boxesAt(small, corner, large, grown);

                return boxes.flatMap((a, i) =>
                    boxes.slice(i + 1).flatMap((b) => {
                        const across = Math.min(a.right, b.right) - Math.max(a.left, b.left);
                        const down = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);

                        return across > 0 && down > (slides(grown) ? 0 : TIGHT * a.size)
                            ? [`${a.word} and ${b.word} at ${grown}`]
                            : [];
                    }),
                );
            });

            expect(touching).toEqual([]);
        });
    }
});
