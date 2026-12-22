import { bayer } from './balloon';
import type { Art, Pixel } from './cargo';

/**
 * What a picture does once when it is reached, and again when someone points at it. `share` says how far it is, and 0
 * and 1 are how the picture looks before and after. Undefined leaves a pixel out of the frame.
 */
export type Act = (pixel: Pixel, share: number) => Pixel | undefined;

const INK = 'rgb(250 246 236)';

const DIM = 'rgb(38 54 95)';

/** The one colour in a job's number that stands for what changed: `--accent`, as `readArt` reports it. */
const CHANGED = 'rgb(255 138 76)';

const bounce = (share: number) =>
    share < 0.7 ? (share / 0.7) ** 2 : 1 - Math.sin(((share - 0.7) / 0.3) * Math.PI) * 0.06;

/** 77% of the events: the ones that used to be lost rain into the number. */
const recover = (): Act => (pixel, share) => {
    if (pixel.color !== CHANGED) return pixel;

    const own = Math.min(1, Math.max(0, share * 1.7 - ((pixel.x * 7.3 + pixel.y * 3.1 + 900) % 1) * 0.3 - 0.4));

    return own > 0 ? { ...pixel, y: pixel.y - (1 - bounce(own)) * 26 } : undefined;
};

/** 40% of the lines: they drop out from under the number. */
const shed = (): Act => (pixel, share) => {
    if (pixel.color !== CHANGED) return pixel;

    const own = Math.max(0, share * 1.5 - 0.3 - Math.abs(pixel.x) * 0.012);

    return share < 1 ? { ...pixel, y: pixel.y + own * own * 60, x: pixel.x * (1 + own * 0.25) } : undefined;
};

/** 150 pixels come on from left to right, one for each millisecond. */
const count = (art: Art): Act => {
    const order = new Map(art.pixels.toSorted((a, b) => a.x - b.x || a.y - b.y).map(({ x, y }, i) => [`${x},${y}`, i]));

    return (pixel, share) => {
        const turn = (order.get(`${pixel.x},${pixel.y}`) ?? 0) / art.pixels.length;

        return turn < share ? pixel : { ...pixel, color: 'rgb(52 88 178)' };
    };
};

/** 5,000 edits, all of them checked within the second. */
const check = (art: Art): Act => {
    const turns = new Map(art.pixels.map((pixel) => [pixel, (pixel.x / art.width + 0.5) * 0.7 + Math.random() * 0.3]));

    return (pixel, share) => {
        const age = share * 1.1 - (turns.get(pixel) ?? 0);

        if (age < 0) return { ...pixel, color: 'rgb(48 74 150)' };

        return age < 0.05 ? { ...pixel, color: CHANGED } : pixel;
    };
};

/** The logo is six tiles wide and six tall, and a tile takes nine pixels with the gap beside it. */
const TILE = 9;

/** The logo's tiles arrive one after the other, like the chunks of a file. */
const fillTiles =
    ({ width }: Art): Act =>
    (pixel, share) => {
        if (share === 0) return pixel;

        const turn = (Math.floor(pixel.y / TILE) * 6 + Math.floor((pixel.x + width / 2) / TILE)) / 36;
        const age = share * 1.15 - turn;

        if (age < 0) return { ...pixel, color: DIM };

        return age < 0.06 ? { ...pixel, color: INK } : pixel;
    };

/** A pulse runs along the trace, and the heart beats twice while it passes the spike. */
const beat =
    ({ width, height }: Art): Act =>
    (pixel, share) => {
        const ahead = share > 0 && share < 1 && (pixel.x + width / 2) / width > share * 1.1;
        const strength = share > 0.42 && share < 0.81 ? Math.max(0, Math.sin((share - 0.42) * 24)) * 0.055 : 0;

        return {
            x: pixel.x * (1 + strength),
            y: pixel.y + (pixel.y - height / 2) * strength,
            color: ahead && pixel.color === INK ? 'rgb(172 74 95)' : pixel.color,
        };
    };

const BARS = { left: 7, right: 55, top: 18, bottom: 37, pitch: 5, width: 3 };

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

        if (bar === undefined) return pixel;

        const full = heights.get(bar) ?? 1;
        const loud = Math.abs(Math.sin(share * (17 + (bar % 4) * 5) + bar * 1.9));
        const settle = Math.min(1, share * 8, (1 - share) * 8);
        const height = Math.max(2, Math.round(full * (1 - settle * (1 - loud) * 0.85)));
        const rank = BARS.bottom - pixel.y;

        if (rank === full) return { ...pixel, y: pixel.y + full - height };

        return rank < height ? pixel : undefined;
    };
};

/** The frame around the chart, and its curve before the balloon has drawn it. */
const FRAME = 'rgb(106 96 172)';

/** The probe flies its curve again, from the launch to the place it hangs in the drawing. */
const climb = ({ pixels, width }: Art): Act => {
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

    const HANGS_AT = 53;
    const height = (column: number) => tops.get(column) ?? 0;

    return (pixel, share) => {
        const column = columnOf(pixel);
        const flown = share === 0 ? HANGS_AT : Math.round(Math.min(1, share / 0.75) * HANGS_AT);

        const isAboveCurve = column >= 49 && column <= 57 && pixel.y < height(HANGS_AT);

        if (isAboveCurve && pixel.color !== FRAME) {
            return { ...pixel, x: pixel.x + flown - HANGS_AT, y: pixel.y + height(flown) - height(HANGS_AT) };
        }

        const drawn = share < 0.75 ? flown : HANGS_AT + ((share - 0.75) / 0.25) * 19;

        return share > 0 && curve.has(pixel) && column > drawn ? { ...pixel, color: FRAME } : pixel;
    };
};

const towardsWhite = (color: string) =>
    color.replace(/\d+/g, (channel) => String(Math.round(Number(channel) + (255 - Number(channel)) * 0.45)));

/** A band of light crosses the picture, as if it turned towards the sun. */
const glint = ({ pixels, width }: Art): Act => {
    const lighter = new Map(pixels.map(({ color }) => [color, towardsWhite(color)]));

    return (pixel, share) => {
        const distance = Math.abs(pixel.x + width / 2 + pixel.y * 0.35 - share * 110 + 12);

        if (share === 0 || distance > 7) return pixel;

        return { ...pixel, color: distance < 3 ? INK : (lighter.get(pixel.color) ?? INK) };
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

/** The act of a job's number or a project's picture. Every pixel stays part of the picture throughout. */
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
