type Point = { x: number; y: number };

/** The upper left corner of a word and its font size. */
export type Place = Point & { size: number };

type Stretch = { from: number; to: number };

/**
 * Shares of the way from the small tagline to the large one. Its lines move apart first, then the words slide along them
 * to where the large one breaks, and at last all of it grows as one block.
 */
const PARTS: Stretch = { from: 0, to: 0.4 };

const SLIDES: Stretch = { from: 0.32, to: 0.84 };

const GROWS: Stretch = { from: 0.46, to: 1 };

/** How much wider than at rest the lines are apart while the words slide, so that a "g" gets past the "h" below it. */
const LOOSE = 0.14;

const TIGHTENS: Stretch = { from: 0.66, to: 1 };

const shareOf = ({ from, to }: Stretch, at: number) => {
    const share = Math.min(1, Math.max(0, (at - from) / (to - from)));

    return share * share * (3 - 2 * share);
};

const between = (from: number, to: number, share: number) => from + (to - from) * share;

/**
 * Where a word is `grown` of the way, from 0 to 1, from its place in the small tagline to that in the large one, which it
 * has counted from that one's `corner`. No word ever has to pass through another.
 */
export const growTo = (small: Place, corner: Point, large: Place, grown: number): Place => {
    const size = between(small.size, large.size, shareOf(GROWS, grown));
    const scale = size / large.size;
    const down = large.y * scale * between(1 + LOOSE, 1, shareOf(TIGHTENS, grown));

    return {
        x: between(small.x, corner.x + large.x * scale, shareOf(SLIDES, grown)),
        y: between(small.y, corner.y + down, shareOf(PARTS, grown)),
        size,
    };
};
