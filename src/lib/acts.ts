import type { Art, Pixel } from './swarm';

/** Where a pixel is `share` of the way through its picture's act. Undefined leaves it out of the frame. */
export type Act = (pixel: Pixel, share: number) => Pixel | undefined;

const INK = 'rgb(250 246 236)';

const DIM = 'rgb(38 54 95)';

/** Turns a pixel's distance from the picture's centre back into its row and column in the file. */
const inFile = (art: Art) => {
    const left = Math.min(...art.map(({ x }) => x));
    const top = Math.min(...art.map(({ y }) => y));

    return ({ x, y }: Pixel) => ({ column: x - left, row: y - top });
};

/** The logo's tiles arrive one after the other, like the chunks of a file. */
const fillTiles = (art: Art): Act => {
    const place = inFile(art);

    return (pixel, share) => {
        const { column, row } = place(pixel);
        const turn = (Math.floor(row / 9) * 6 + Math.floor(column / 9)) / 36;
        const age = share * 1.15 - turn;

        if (age < 0) return { ...pixel, color: DIM };

        return age < 0.06 ? { ...pixel, color: INK } : pixel;
    };
};

/** A pulse runs along the trace, and the heart beats twice while it passes the spike. */
const beat = (art: Art): Act => {
    const place = inFile(art);

    return (pixel, share) => {
        const ahead = place(pixel).column / 64 > share * 1.1;
        const strength = Math.max(0, Math.sin((share - 0.42) * 24)) * (share > 0.42 && share < 0.81 ? 0.055 : 0);

        return {
            x: pixel.x * (1 + strength),
            y: pixel.y * (1 + strength),
            color: ahead && pixel.color === INK ? 'rgb(172 74 95)' : pixel.color,
        };
    };
};

const BARS = { left: 7, right: 55, top: 18, bottom: 37, pitch: 5, width: 3 };

/** The equaliser plays. A bar never grows past the height it was drawn at. */
const playBars = (art: Art): Act => {
    const place = inFile(art);

    const barOf = (pixel: Pixel) => {
        const { column, row } = place(pixel);
        const inside = column >= BARS.left && column < BARS.right && row >= BARS.top && row < BARS.bottom;

        return inside && (column - BARS.left) % BARS.pitch < BARS.width
            ? Math.floor((column - BARS.left) / BARS.pitch)
            : undefined;
    };

    const heights = new Map<number, number>();

    for (const pixel of art) {
        const bar = barOf(pixel);

        if (bar !== undefined) heights.set(bar, Math.max(heights.get(bar) ?? 0, BARS.bottom - place(pixel).row));
    }

    return (pixel, share) => {
        const bar = barOf(pixel);

        if (bar === undefined) return pixel;

        const full = heights.get(bar) ?? 1;
        const loud = Math.abs(Math.sin(share * (17 + (bar % 4) * 5) + bar * 1.9));
        const settle = Math.min(1, share * 8, (1 - share) * 8);
        const height = Math.max(2, Math.round(full * (1 - settle * (1 - loud) * 0.85)));
        const rank = BARS.bottom - place(pixel).row;

        if (rank === full) return { ...pixel, y: pixel.y + full - height };

        return rank < height ? pixel : undefined;
    };
};

/** The probe flies its curve again, from the launch to the place it hangs in the drawing. */
const climb = (art: Art): Act => {
    const place = inFile(art);

    const inkAt = new Map<string, Pixel>(
        art.flatMap((pixel) => {
            const { column, row } = place(pixel);

            return pixel.color === INK ? [[`${column},${row}`, pixel] satisfies [string, Pixel]] : [];
        }),
    );

    // The curve is the ink that hangs together from the lower left corner. The rest of the ink is stars.
    const curve = new Set<Pixel>();
    const tops = new Map<number, number>();
    const start = [...inkAt.keys()].findLast((key) => key.startsWith('0,'));
    const open = start ? [start] : [];

    while (open.length) {
        const key = open.pop() ?? '';
        const pixel = inkAt.get(key);

        if (!pixel || curve.has(pixel)) continue;

        curve.add(pixel);
        const [column, row] = key.split(',').map(Number);
        tops.set(column, Math.min(row, tops.get(column) ?? row));

        for (const dx of [-1, 0, 1]) for (const dy of [-1, 0, 1]) open.push(`${column + dx},${row + dy}`);
    }

    const HANGS_AT = 53;
    const height = (column: number) => tops.get(column) ?? 0;

    return (pixel, share) => {
        const { column, row } = place(pixel);
        const flown = Math.round(Math.min(1, share / 0.75) * HANGS_AT);

        if (column >= 49 && column <= 57 && row <= height(HANGS_AT) - 1) {
            return { ...pixel, x: pixel.x + flown - HANGS_AT, y: pixel.y + height(flown) - height(HANGS_AT) };
        }

        const drawn = share < 0.75 ? flown : HANGS_AT + ((share - 0.75) / 0.25) * 19;

        return curve.has(pixel) && column > drawn ? { ...pixel, color: 'rgb(106 96 172)' } : pixel;
    };
};

const towardsWhite = (color: string) =>
    color.replace(/\d+/g, (channel) => String(Math.round(Number(channel) + (255 - Number(channel)) * 0.45)));

/** A band of light crosses the picture, as if it turned towards the sun. */
const glint = (art: Art): Act => {
    const place = inFile(art);
    const lighter = new Map(art.map(({ color }) => [color, towardsWhite(color)]));

    return (pixel, share) => {
        const { column, row } = place(pixel);
        const distance = Math.abs(column + row * 0.35 - share * 110 + 12);

        if (distance > 7) return pixel;

        return { ...pixel, color: distance < 3 ? INK : (lighter.get(pixel.color) ?? INK) };
    };
};

const ACTS = new Map([
    ['aqt-sync', fillTiles],
    ['aqt-health', beat],
    ['chill-flow', playBars],
    ['frontiers-to-space', climb],
]);

/** What a project's picture does when someone points at it. Every pixel stays part of the picture throughout. */
export const actFor = (slug: string, art: Art) => (ACTS.get(slug) ?? glint)(art);
