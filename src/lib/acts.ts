import { bayer } from './balloon';
import type { Art, Pixel } from './picture';

/**
 * What a picture does once when it is reached: what it draws for one of its pixels when `share` of the act is over. 0
 * and 1 are how it looks before and after. A job's number stays in place and bright throughout, because it may fly past
 * at any moment of its act.
 */
export type Act = (pixel: Pixel, share: number) => Pixel[];

export const INK = 'rgb(250 246 236)';

/** The one colour in a job's number that stands for what changed: `--accent`, as `readArt` reports it. */
export const CHANGED = 'rgb(255 138 76)';

const isSame = (pixel: Pixel, other: Pixel | undefined) => pixel.x === other?.x && pixel.y === other.y;

/** What is left of a drawing while nothing happens: the lines that itestra got rid of are only part of the act. */
export const restOf = (id: string, art: Art): Art => {
    if (id !== 'itestra') return art;

    const pixels = art.pixels.filter(({ color }) => color !== CHANGED);

    return { ...art, pixels, height: Math.max(...pixels.map(({ y }) => y)) + 1 };
};

/** 77% of the events: the ones that used to be lost rain into their part of the number, which lights up under them. */
const recover = (): Act => (pixel, share) => {
    if (pixel.color !== CHANGED) return [pixel];

    const fallen = share * 2 - 0.1 - ((pixel.x * 7.3 + pixel.y * 3.1 + 900) % 1) * 0.6;

    if (fallen <= 0 || fallen > 1.2) return [pixel];

    return fallen < 1 ? [pixel, { ...pixel, y: pixel.y - (1 - fallen ** 2) * 26 }] : [{ ...pixel, color: INK }];
};

/** 40% of the lines: they come out from under the number, and then they drop. */
const shed = ({ pixels }: Art): Act => {
    const lines = pixels.filter(({ color }) => color === CHANGED);
    const top = Math.min(...lines.map(({ y }) => y));
    const first = pixels.find(({ color }) => color !== CHANGED);

    return (pixel, share) => {
        if (!isSame(pixel, first) || share === 0 || share === 1) return [pixel];

        const out = 1 - (1 - Math.min(1, share / 0.22)) ** 3;

        // With the first pixel, so that they are behind all others.
        return [
            pixel,
            ...lines.map(({ x, y, color }) => {
                const own = Math.max(0, share * 1.5 - 0.5 - Math.abs(x) * 0.012);

                return { x: x * (1 + own * 0.25), y: y - (1 - out) * (y - top + 2) + own * own * 90, color };
            }),
        ];
    };
};

/** 150 pixels are counted from left to right, one for each millisecond. */
const count = (art: Art): Act => {
    const order = new Map(art.pixels.toSorted((a, b) => a.x - b.x || a.y - b.y).map(({ x, y }, i) => [`${x},${y}`, i]));

    return (pixel, share) => {
        const age = share * 1.12 - (order.get(`${pixel.x},${pixel.y}`) ?? 0) / art.pixels.length;

        return [age > 0 && age < 0.12 ? { ...pixel, color: CHANGED } : pixel];
    };
};

/** 5,000 edits, all of them checked within the second. */
const check = (art: Art): Act => {
    const turns = new Map(art.pixels.map((pixel) => [pixel, (pixel.x / art.width + 0.5) * 0.7 + Math.random() * 0.3]));

    return (pixel, share) => {
        const age = share * 1.1 - (turns.get(pixel) ?? 0);

        return [age > 0 && age < 0.08 ? { ...pixel, color: CHANGED } : pixel];
    };
};

/** The logo is six tiles wide and six tall, and a tile takes nine pixels with the gap beside it. */
const TILE = 9;

/** The logo's tiles light up one after the other, like the chunks of a file that arrive. */
const fillTiles =
    ({ width }: Art): Act =>
    (pixel, share) => {
        const turn = (Math.floor(pixel.y / TILE) * 6 + Math.floor((pixel.x + width / 2) / TILE)) / 36;
        const age = share * 1.15 - turn;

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
    ['cloudflare', recover],
    ['itestra', shed],
    ['check24', count],
    ['4process', check],
    ['aqt-sync', fillTiles],
    ['aqt-health', beat],
    ['chill-flow', playBars],
    ['frontiers-to-space', climb],
]);

/** The act of a job's number or a project's picture. */
export const actFor = (id: string, art: Art) => (ACTS.get(id) ?? glint)(art);

/** From lit to shaded, as the skyline and the balloon are painted. */
const WHITE = ['rgb(255 255 255)', 'rgb(233 240 255)', 'rgb(202 220 253)', 'rgb(163 194 248)'];

/** Shades the white of a job's number towards its foot. */
export const shaded = (art: Art): Art => ({
    ...art,
    pixels: art.pixels.map((pixel) => {
        if (pixel.color === CHANGED) return pixel;

        const level = (pixel.y / art.height) ** 1.6 * 2.6;
        const step = Math.floor(level) + (level % 1 > bayer(Math.round(pixel.x), pixel.y) ? 1 : 0);

        return { ...pixel, color: WHITE[step] };
    }),
});
