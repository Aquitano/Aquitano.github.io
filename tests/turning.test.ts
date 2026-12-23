import { describe, expect, test } from 'bun:test';
import { movedAt, pairUp, type Block } from '../src/lib/turning';

const blocks = (index: number, count: number, columns: number): Block[] =>
    Array.from({ length: count }, (_, i) => ({
        index,
        pixel: { x: i % columns, y: Math.floor(i / columns), color: `rgb(${index * 50} 0 0)` },
    }));

const placeOf = ({ index, pixel }: Block) => ({ x: pixel.x * (index + 1), y: pixel.y });

describe('a picture that turns into the next one', () => {
    test.each([
        ['more blocks', 150, 5000],
        ['fewer blocks', 5000, 150],
        ['blocks out of the rope', 0, 770],
        ['blocks back into the rope', 770, 0],
    ])('uses all blocks of both sides with %s', (_, before, after) => {
        const from = blocks(0, before, 40);
        const to = blocks(1, after, 40);
        const ways = pairUp(from, to, placeOf);

        expect(ways).toHaveLength(Math.max(before, after));
        expect(new Set(ways.flatMap((way) => way.from ?? []))).toEqual(new Set(from));
        expect(new Set(ways.flatMap((way) => way.to ?? []))).toEqual(new Set(to));
    });

    test('begins and ends with whole pictures, whichever block sets off first', () => {
        for (const { lag } of pairUp(blocks(0, 310, 33), blocks(1, 150, 33), placeOf)) {
            expect([movedAt(0, lag), movedAt(1, lag)]).toEqual([0, 1]);
        }
    });
});
