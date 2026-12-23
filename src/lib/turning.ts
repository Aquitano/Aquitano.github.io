import type { Pixel } from './cargo';
import { gsap } from './gsap';

/** A block of one of the pictures, which turns into a block of the next one. */
export type Block = { index: number; pixel: Pixel };

/** The way of one block. On a side without a picture it has no place of its own. */
export type Way = { from?: Block; to?: Block; lag: number; colors: string[] };

type Point = { x: number; y: number };

const { clamp, interpolate, mapRange } = gsap.utils;

const clamp01 = clamp(0, 1);

const smooth = gsap.parseEase('power2.inOut');

/** The share of the whole change that lies between the first block that sets off and the last one. */
const WAVE = 0.42;

/** How many colours a block has from one picture to the other, with both of theirs. */
const SHADES = 6;

/** How much of its way a block has behind it that sets off `lag` after the first one, all of them from 0 to 1. */
export const movedAt = (share: number, lag: number) => smooth(clamp01((share - lag * WAVE) / (1 - WAVE)));

const mixed = (own: string, next: string) =>
    Array.from({ length: SHADES }, (_, i) => interpolate(own, next, i / (SHADES - 1)));

/**
 * Gives every block of both sides a way to the other side. Both are read from left to right, and each block goes to the
 * place that has as much of its picture to the left of it. So none has to cross the whole picture, and the change runs
 * over it from left to right. Several blocks become one where the other side has fewer, and one becomes several where it
 * has more, so that nothing is left over.
 */
export function pairUp(from: Block[], to: Block[], placeOf: (block: Block) => Point): Way[] {
    const places = new Map([...from, ...to].map((block) => [block, placeOf(block)]));
    const at = (block: Block) => places.get(block) ?? { x: 0, y: 0 };
    const inOrder = (blocks: Block[]) => blocks.toSorted((a, b) => at(a).x - at(b).x || at(a).y - at(b).y);
    const starts = inOrder(from);
    const ends = inOrder(to);
    // A picture that comes out of the end of the rope unrolls from there.
    const side = from.length && to.length ? 'x' : 'y';
    const all = [...places.values()].map((place) => place[side]);
    const lagAt = mapRange(Math.min(...all), Math.max(...all), 0, 1);
    const count = Math.max(from.length, to.length);
    const shades = new Map<string, string[]>();

    return Array.from({ length: count }, (_, i) => {
        const start = starts.at(Math.floor((i * from.length) / count));
        const end = ends.at(Math.floor((i * to.length) / count));
        const [own, next] = [start ?? end, end ?? start].map((block) => block?.pixel.color ?? '');
        const key = `${own} ${next}`;
        const colors = shades.get(key) ?? mixed(own, next);
        shades.set(key, colors);

        const [a, b] = [start ?? end, end ?? start].map((block) => lagAt(block ? at(block)[side] : 0));
        const lag = (a + b) / 2;

        return { from: start, to: end, lag: to.length ? lag : 1 - lag, colors };
    });
}
