import { describe, expect, test } from 'bun:test';
import sharp from 'sharp';
import { actFor } from '../src/lib/acts';
import type { Art, Pixel } from '../src/lib/picture';
import { operationFor, type Operation } from '../src/lib/operations';

const CHANGED = 'rgb(255 138 76)';

/** The drawing the way the page reads it. */
const readFigure = async (name: string, folder = 'figures'): Promise<Art> => {
    const file = new URL(`../src/assets/${folder}/${name}.png`, import.meta.url).pathname;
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

/** Whatever a picture draws at one moment. */
const drawnBy = ({ show }: Operation, { pixels }: Art, now: number) => pixels.flatMap((pixel) => show(pixel, now));

const operated = async (name: string, folder?: string) => {
    const art = await readFigure(name, folder);
    const operation = operationFor(name, art, actFor(name, art));

    return { art, operation };
};

describe('operated pictures', () => {
    test.each([
        ['cloudflare', 'figures'],
        ['check24', 'figures'],
        ['4process', 'figures'],
        ['aqt-sync', 'pixel'],
        ['bettergaming', 'pixel'],
        ['griffin-energy', 'pixel'],
        ['frontiers-to-space', 'pixel'],
    ])('%s ends up complete, whatever somebody does with it', async (name, folder) => {
        const { art, operation } = await operated(name, folder);
        let now = 0;

        for (const [i, wait] of [0, 0.05, 0.4, 1.3, 0.02, 2.2, 0.7].entries()) {
            now += wait;
            operation.press(now, i % 2 ? undefined : { x: (i - 3) * 6, y: art.height / 2 });
            expect(operation.isBusy(now)).toBeTrue();
        }

        while (operation.isBusy(now)) now += 0.05;

        expect(now).toBeLessThan(15);
        expect(drawnBy(operation, art, now)).toEqual(art.pixels);
    });

    test('Cloudflare is left with 510 of its 770 events without compaction', async () => {
        const { art, operation } = await operated('cloudflare');
        operation.press(0);
        const left = drawnBy(operation, art, 2);
        expect(new Set(left.map(({ x, y }) => `${x},${y}`)).size).toBe(510);
    });

    test.each(['check24', '4process'])('%s keeps its number while it works', async (name) => {
        const { art, operation } = await operated(name);

        for (let i = 0; i < 8; i++) operation.press(i * 0.2);

        for (let now = 0; operation.isBusy(now); now += 0.05) {
            const drawn = new Set(drawnBy(operation, art, now).map(({ x, y }) => `${x},${y}`));

            expect(art.pixels.filter(({ x, y }) => !drawn.has(`${x},${y}`))).toBeEmpty();
        }
    });
});
