import { describe, expect, test } from 'bun:test';
import sharp from 'sharp';
import packets from '../src/data/flight.json';

const CHANGED = 'ff8a4c';

/** How many pixels a drawing is made of, and how many of them are in the colour of what changed. */
const count = async (name: string) => {
    const file = new URL(`../src/assets/figures/${name}.png`, import.meta.url).pathname;
    const pixels = (await sharp(file).ensureAlpha().raw().toBuffer()).toString('hex').match(/.{8}/g) ?? [];

    return {
        drawn: pixels.filter((pixel) => pixel.endsWith('ff')).length,
        changed: pixels.filter((pixel) => pixel === `${CHANGED}ff`).length,
    };
};

describe('home page figures', () => {
    test('are made of as many pixels as they claim', async () => {
        // One event in a thousand: 51% became 77%.
        expect((await count('cloudflare-before')).drawn).toBe(510);
        expect(await count('cloudflare')).toEqual({ drawn: 770, changed: 260 });
        // 100 lines each: 31K, 40% of them gone.
        expect((await count('itestra-before')).drawn).toBe(310);
        expect(await count('itestra')).toEqual({ drawn: 310, changed: 124 });
        // One millisecond, one edit, one packet.
        expect((await count('check24')).drawn).toBe(150);
        expect((await count('4process')).drawn).toBe(5000);
        expect((await count('flight')).drawn).toBe(packets.length);
    });
});
