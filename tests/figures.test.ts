import { describe, expect, test } from 'bun:test';
import sharp from 'sharp';
import { actFor } from '../src/lib/acts';
import type { Art, Pixel } from '../src/lib/cargo';

const CHANGED = 'rgb(255 138 76)';

/** The drawing the way the page reads it. */
const readFigure = async (name: string): Promise<Art> => {
    const file = new URL(`../src/assets/figures/${name}.png`, import.meta.url).pathname;
    const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const { width, height } = info;

    const pixels = Array.from({ length: width * height }, (_, i): Pixel[] => {
        const [red, green, blue, alpha] = data.subarray(i * 4);

        return alpha
            ? [{ x: (i % width) - width / 2, y: Math.floor(i / width), color: `rgb(${red} ${green} ${blue})` }]
            : [];
    }).flat();

    return { pixels, width, height };
};

/** How many pixels a drawing is made of, and how many of them are in the colour of what changed. */
const count = async (name: string) => {
    const { pixels } = await readFigure(name);

    return { drawn: pixels.length, changed: pixels.filter(({ color }) => color === CHANGED).length };
};

const brightness = (color: string) => {
    const [red, green, blue] = (color.match(/\d+/g) ?? []).map(Number);

    return red * 0.2126 + green * 0.7152 + blue * 0.0722;
};

describe('home page figures', () => {
    test('are made of as many pixels as they claim', async () => {
        // One event in a thousand: 51% became 77%.
        expect(await count('cloudflare')).toEqual({ drawn: 770, changed: 260 });
        // 100 lines each: 31K, 40% of them gone.
        expect(await count('itestra')).toEqual({ drawn: 310, changed: 124 });
        // One millisecond, one edit.
        expect((await count('check24')).drawn).toBe(150);
        expect((await count('4process')).drawn).toBe(5000);
    });

    test.each(['cloudflare', 'itestra', 'check24', '4process'])('%s can be read throughout its act', async (name) => {
        const art = await readFigure(name);
        const act = actFor(name, art);
        // The lines that drop out from under the 40% are not part of the number.
        const number = art.pixels.filter(({ color }) => name !== 'itestra' || color !== CHANGED);

        const isBright = (pixel: Pixel, share: number) =>
            act(pixel, share).some(
                ({ x, y, color }) => x === pixel.x && y === pixel.y && brightness(color) >= brightness(CHANGED),
            );

        for (let step = 0; step <= 100; step++) {
            expect(number.filter((pixel) => !isBright(pixel, step / 100))).toBeEmpty();
        }
    });
});
