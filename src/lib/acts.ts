import type { Art, Pixel } from './picture';
import type { Point } from './world';

/**
 * What a picture does once when it is reached: what it draws for one of its pixels when `share` of the act is over. 0
 * and 1 are how it looks before and after.
 */
export type Act = (pixel: Pixel, share: number) => Pixel[];

export const INK = 'rgb(250 246 236)';

/** The logo is six tiles wide and six tall, and a tile takes nine pixels with the gap beside it. */
export const TILE = 9;

/** Which of the logo's tiles a pixel belongs to, counted row by row. */
export const tileOf = (width: number, { x, y }: Point) => Math.floor(y / TILE) * 6 + Math.floor((x + width / 2) / TILE);

/** The logo's tiles light up one after the other, like the chunks of a file that arrive. */
const fillTiles =
    ({ width }: Art): Act =>
    (pixel, share) => {
        const age = share * 1.15 - tileOf(width, pixel) / 36;

        return [age > 0 && age < 0.06 ? { ...pixel, color: INK } : pixel];
    };

/** A pulse runs along the trace, and the heart beats twice while it passes the spike. */
const beat =
    ({ width, height }: Art): Act =>
    (pixel, share) => {
        const behind = share * 1.1 - (pixel.x + width / 2) / width;
        const strength = share > 0.42 && share < 0.81 ? Math.max(0, Math.sin((share - 0.42) * 24)) * 0.055 : 0;

        const beating = {
            x: pixel.x * (1 + strength),
            y: pixel.y + (pixel.y - height / 2) * strength,
            color: pixel.color,
        };

        if (pixel.color !== INK || behind <= 0 || behind > 0.09) return [beating];

        return [beating, { ...beating, y: beating.y - 1 }, { ...beating, y: beating.y - 2 }];
    };

const BARS = { left: 8, right: 56, top: 20, bottom: 37, pitch: 5, width: 3 };

/** The equaliser plays. A bar never grows past the height it was drawn at. */
const playBars = ({ pixels, width }: Art): Act => {
    const barOf = ({ x, y }: Pixel) => {
        const column = x + width / 2;
        const inside = column >= BARS.left && column < BARS.right && y >= BARS.top && y < BARS.bottom;

        return inside && (column - BARS.left) % BARS.pitch < BARS.width
            ? Math.floor((column - BARS.left) / BARS.pitch)
            : undefined;
    };

    const heights = new Map<number, number>();

    for (const pixel of pixels) {
        const bar = barOf(pixel);

        if (bar !== undefined) heights.set(bar, Math.max(heights.get(bar) ?? 0, BARS.bottom - pixel.y));
    }

    return (pixel, share) => {
        const bar = barOf(pixel);

        if (bar === undefined) return [pixel];

        const full = heights.get(bar) ?? 1;
        const loud = Math.abs(Math.sin(share * (17 + (bar % 4) * 5) + bar * 1.9));
        const settle = Math.min(1, share * 8, (1 - share) * 8);
        const height = Math.max(2, Math.round(full * (1 - settle * (1 - loud) * 0.85)));
        const rank = BARS.bottom - pixel.y;

        if (rank === full) return [{ ...pixel, y: pixel.y + full - height }];

        return rank < height ? [pixel] : [];
    };
};

/** The frame around the chart, and the dark of the sky in it. */
const CHART = new Set(['rgb(106 96 172)', 'rgb(42 39 65)']);

/** The columns in which the probe is launched and in which it hangs in the drawing. */
const PROBE = { launches: 6, hangs: 53, reach: 4, top: 2 };

/** The curve of the flight and the probe above it, which can be shown over any column of the chart. */
export const chartOf = ({ pixels, width }: Art) => {
    const columnOf = ({ x }: Pixel) => x + width / 2;

    const inkAt = new Map<string, Pixel>(
        pixels.flatMap((pixel) =>
            pixel.color === INK ? [[`${columnOf(pixel)},${pixel.y}`, pixel] satisfies [string, Pixel]] : [],
        ),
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

    const height = (column: number) => tops.get(column) ?? 0;

    const probe = pixels.filter((pixel) => {
        const aside = Math.abs(columnOf(pixel) - PROBE.hangs);
        const isAboveCurve = pixel.y < height(PROBE.hangs) && aside <= (pixel.y > PROBE.top ? PROBE.reach : 0);

        return isAboveCurve && !CHART.has(pixel.color);
    });

    const parts = new Set(probe);
    const last = pixels.at(-1);

    return {
        hangs: PROBE.hangs,
        showAt: (pixel: Pixel, column: number): Pixel[] => {
            if (parts.has(pixel)) return [];

            if (pixel !== last) return [pixel];

            const moved = { x: column - PROBE.hangs, y: height(column) - height(PROBE.hangs) };

            // It flies in front of the chart, so all of it is painted along with the pixel that is painted last.
            return [pixel, ...probe.map(({ x, y, color }) => ({ x: x + moved.x, y: y + moved.y, color }))];
        },
    };
};

/** The probe goes down its curve to the launch and climbs back to the place it hangs in the drawing. */
const climb = (art: Art): Act => {
    const chart = chartOf(art);

    return (pixel, share) => {
        if (share === 0 || share === 1) return [pixel];

        const descended = 0.5 - Math.cos(share * Math.PI * 2) / 2;

        return chart.showAt(pixel, Math.round(PROBE.hangs - (PROBE.hangs - PROBE.launches) * descended));
    };
};

const towardsWhite = (color: string) =>
    color.replace(/\d+/g, (channel) => String(Math.round(Number(channel) + (255 - Number(channel)) * 0.45)));

/** A band of light crosses the picture, as if it turned towards the sun. */
const glint = ({ pixels, width }: Art): Act => {
    const lighter = new Map(pixels.map(({ color }) => [color, towardsWhite(color)]));

    return (pixel, share) => {
        const distance = Math.abs(pixel.x + width / 2 + pixel.y * 0.35 - share * 110 + 12);

        if (share === 0 || distance > 7) return [pixel];

        return [{ ...pixel, color: distance < 3 ? INK : (lighter.get(pixel.color) ?? INK) }];
    };
};

const ACTS = new Map([
    ['aqt-sync', fillTiles],
    ['aqt-health', beat],
    ['chill-flow', playBars],
    ['frontiers-to-space', climb],
]);

/** The act of a project's picture. */
export const actFor = (id: string, art: Art) => (ACTS.get(id) ?? glint)(art);
