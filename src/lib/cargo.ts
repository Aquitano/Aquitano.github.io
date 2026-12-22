import type { Act } from './acts';
import { gsap } from './gsap';
import { isInside, type Box } from './quiet';

export type Pixel = { x: number; y: number; color: string };

/** The coloured pixels of an image. `x` counts from its middle and `y` from its top edge. */
export type Art = { pixels: Pixel[]; width: number; height: number };

export async function readArt(image: HTMLImageElement): Promise<Art> {
    await image.decode();
    const canvas = document.createElement('canvas');
    const width = (canvas.width = image.naturalWidth);
    const height = (canvas.height = image.naturalHeight);
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    const pixels: Pixel[] = [];

    if (!ctx) return { pixels, width, height };

    ctx.drawImage(image, 0, 0);
    const { data } = ctx.getImageData(0, 0, width, height);

    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            const [red, green, blue, alpha] = data.subarray((y * width + x) * 4);

            if (alpha >= 128) pixels.push({ x: x - width / 2, y, color: `rgb(${red} ${green} ${blue})` });
        }
    }

    return { pixels, width, height };
}

const STAR = '#cfdcfb';

/** How much of a crossing separates the first pixel to move from the last. */
const STRAGGLE = 0.5;

const ACT_SECONDS = 1.8;

/** Loose pixels stay this far away from texts, in CSS pixels. */
const CLEARANCE = 10;

const clamp01 = gsap.utils.clamp(0, 1);

/**
 * The column that a rope from above holds a picture by. It meets the picture near its middle and near its top, and on
 * an edge that goes on to both sides, so that it never ends on a single loose pixel.
 */
const ropeColumn = ({ pixels }: Art) => {
    const filled = new Set(pixels.map(({ x, y }) => `${x},${y}`));
    const tops = new Map<number, Pixel>();

    for (const pixel of pixels) {
        const { x, y } = pixel;
        const isEdge = filled.has(`${x - 1},${y}`) && filled.has(`${x + 1},${y}`);

        if (isEdge && y < (tops.get(x)?.y ?? Infinity)) tops.set(x, pixel);
    }

    const depth = ({ x, y }: Pixel) => Math.abs(x + 0.5) + y;
    const hook = [...tops.values()].toSorted((a, b) => depth(a) - depth(b)).at(0);
    const x = hook?.x ?? 0;
    const top = hook?.y ?? 0;

    return { x, top, pixels: pixels.filter((pixel) => pixel.x === x && pixel.y >= top) };
};

export type Cast = {
    art: Art;
    act: Act;
    /** Starts a picture off the way its act leaves it. */
    played?: boolean;
    /** Its pixels are stars before and after. Otherwise they fall in from above and out below. */
    fromStars?: boolean;
    /** What has to fit in its place, for pictures that should all have pixels of one size. */
    fits?: { width: number; height: number };
};

/** Where a picture hangs, in CSS pixels: the middle of its top edge and the room below it. */
export type Frame = { x: number; top: number; width: number; height: number };

/** Draws the pictures the balloon carries. A picture comes together out of loose pixels and falls apart into them again. */
export function createCargo(canvas: HTMLCanvasElement, cast: Cast[]) {
    const ctx = canvas.getContext('2d');

    if (!ctx) return undefined;

    const pictures = cast.map(({ art, act, played = false, fromStars = false, fits = art }) => ({
        ...art,
        act,
        fits,
        fromStars,
        rope: ropeColumn(art),
        first: Math.min(...art.pixels.map(({ y }) => y)),
        last: Math.max(...art.pixels.map(({ y }) => y)),
        loose: art.pixels.map(({ y }) => ({
            lag: fromStars ? Math.random() : (1 - y / art.height) * 0.55 + Math.random() * 0.45,
            reach: 0.55 + Math.random() * 0.75,
            drift: Math.random() - 0.5,
            star: { x: Math.random(), y: Math.random() },
        })),
        played,
        /** When its act began. It may be out of sight by the time the act is over. */
        began: -Infinity,
    }));

    let scale = 1;

    const resize = () => {
        scale = Math.min(2, window.devicePixelRatio || 1);
        canvas.width = Math.round(canvas.clientWidth * scale);
        canvas.height = Math.round(canvas.clientHeight * scale);
    };

    /** The largest whole number of screen pixels per pixel of a picture that fits its place. */
    const sizeIn = ({ width, height }: Frame, index: number) => {
        const { fits } = pictures[index];

        return Math.max(1, Math.floor(Math.min(width / fits.width, height / fits.height) * scale)) / scale;
    };

    const rowsOf = (index: number) => pictures[index].last - pictures[index].first + 1;

    /** Moves a frame so that the picture hangs from a rope that ends at the frame's `x`, with nothing above its `top`. */
    const hang = (index: number, room: Frame): Frame => {
        const { rope, first } = pictures[index];
        const size = sizeIn(room, index);

        return { ...room, x: room.x - (rope.x + 0.5) * size, top: room.top - first * size };
    };

    const actedFor = (index: number) => (performance.now() / 1000 - pictures[index].began) / ACT_SECONDS;

    const isActing = (index: number) => actedFor(index) < 1;

    resize();

    return {
        resize,
        clear: () => ctx.clearRect(0, 0, canvas.width, canvas.height),
        /** `away` is 0 where a picture hangs, down to -1 while it is still to come and up to 1 once it is gone. */
        draw: (index: number, away: number, frame: Frame, clearOf: Box[] = []) => {
            const { pixels, loose, act, fromStars, played } = pictures[index];
            const size = sizeIn(frame, index);
            const share = played ? Math.min(1, actedFor(index)) : 0;
            const passed = away < 0 ? 1 + away : away;
            const travel = canvas.clientHeight * 0.62;
            // An odd number of pixels has half of one on each side of its middle.
            const half = ((pixels[0]?.x ?? 0) % 1) * size;
            const left = Math.round((frame.x + half) * scale) / scale - half;
            const top = Math.round(frame.top * scale) / scale;
            const gap = size >= 5 ? 1 : 0;
            let color = '';

            ctx.setTransform(scale, 0, 0, scale, 0, 0);

            for (const [i, pixel] of pixels.entries()) {
                const seen = act(pixel, share);

                if (!seen) continue;

                const { lag, reach, drift, star } = loose[i];
                const moved = away ? clamp01(passed * (1 + STRAGGLE) - lag * STRAGGLE) : 0;
                const leaves = away < 0 ? 1 - moved : moved;
                const off = fromStars ? leaves * leaves * (3 - 2 * leaves) : leaves ** 2;

                if (off > 0.98) continue;

                const home = { x: left + seen.x * size, y: top + seen.y * size };

                const out = fromStars
                    ? {
                          x: (star.x * canvas.clientWidth - home.x) * off,
                          y: (star.y * canvas.clientHeight - home.y) * off + Math.sin(off * Math.PI) * drift * 90,
                      }
                    : { x: drift * off * frame.width * 1.1, y: Math.sign(away) * off * reach * travel };

                const x = home.x + out.x;
                const y = home.y + out.y;

                const isLoose = off > 0 || seen.y !== pixel.y;

                if (isLoose && clearOf.some((box) => isInside(box, x, y, CLEARANCE))) continue;

                const flying = Math.min(1, off * 5);
                const side = size - gap + (2 - size + gap) * flying;
                const next = off > 0.3 ? STAR : seen.color;

                if (next !== color) ctx.fillStyle = color = next;

                ctx.globalAlpha = 1 - off;
                ctx.fillRect(x, y, side, side);
            }

            ctx.globalAlpha = 1;
        },
        play: (index: number) => {
            if (!isActing(index)) Object.assign(pictures[index], { played: true, began: performance.now() / 1000 });
        },
        isActing: () => pictures.some((_, index) => isActing(index)),
        hasPlayed: (index: number) => pictures[index].played,
        hang,
        /** The places for pictures that hang one below the other, as large as all of them fit into `room`, if they do. */
        stack: (indices: number[], room: Frame, gap: number): Frame[] => {
            const rows = indices.reduce((sum, index) => sum + rowsOf(index), 0);
            const largest = (room.height - gap * (indices.length - 1)) / rows;
            let { top } = room;

            const frames = indices.map((index) => {
                const frame = hang(index, { ...room, top, height: pictures[index].fits.height * largest });
                top += rowsOf(index) * sizeIn(frame, index) + gap;

                return frame;
            });

            return top - gap > room.top + room.height ? [] : frames;
        },
        /** What can be seen of a picture in its frame, and where a rope from above meets it and goes on below it. */
        placeOf: (index: number, frame: Frame) => {
            const { act, played, rope, first, width: across } = pictures[index];
            const size = sizeIn(frame, index);
            const width = across * size;
            const share = played ? Math.min(1, actedFor(index)) : 0;

            // Pixels that are still on their way hold nothing.
            const holds = rope.pixels.filter((pixel) => {
                const seen = act(pixel, share);

                return seen && Math.hypot(seen.x - pixel.x, seen.y - pixel.y) < 1;
            });

            const box: Box = {
                x: frame.x - width / 2,
                y: frame.top + first * size,
                width,
                height: rowsOf(index) * size,
            };

            return {
                box,
                rope: {
                    x: frame.x + (rope.x + 0.5) * size,
                    top: frame.top + Math.min(...holds.map(({ y }) => y), ...(holds.length ? [] : [rope.top])) * size,
                    bottom: frame.top + (Math.max(rope.top, ...rope.pixels.map(({ y }) => y)) + 1) * size,
                },
            };
        },
        /** Paints below whatever is drawn after it, in CSS pixels. */
        fill: (x: number, y: number, width: number, height: number, color: string) => {
            ctx.setTransform(scale, 0, 0, scale, 0, 0);
            ctx.fillStyle = color;
            ctx.fillRect(x, y, width, height);
        },
    };
}

export type Cargo = NonNullable<ReturnType<typeof createCargo>>;
