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

/** The pixel a rope from above holds a picture by: the first one it meets in the filled column nearest the middle. */
const hookOf = ({ pixels }: Art) => {
    const middle = Math.min(...pixels.map(({ x }) => Math.abs(x)));

    return pixels.find(({ x }) => Math.abs(x) === middle) ?? { x: 0, y: 0 };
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
        hook: hookOf(art),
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
            const left = Math.round(frame.x * scale) / scale;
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
        /** The places for pictures that hang one below the other, as large as all of them fit into `room`. */
        stack: (indices: number[], room: Frame, gap: number): Frame[] => {
            const tall = indices.reduce((sum, index) => sum + pictures[index].height, 0);
            const largest = (room.height - gap * (indices.length - 1)) / tall;
            let { top } = room;

            return indices.map((index) => {
                const frame = { ...room, top, height: pictures[index].fits.height * largest };
                top += pictures[index].height * sizeIn(frame, index) + gap;

                return frame;
            });
        },
        /** Where a picture is once it hangs in its frame, and where the rope holds it. */
        placeOf: (index: number, frame: Frame) => {
            const { hook, width: across, height: tall } = pictures[index];
            const size = sizeIn(frame, index);
            const width = across * size;
            const box: Box = { x: frame.x - width / 2, y: frame.top, width, height: tall * size };

            return { box, hook: { x: frame.x + (hook.x + 0.5) * size, y: frame.top + hook.y * size } };
        },
    };
}

export type Cargo = NonNullable<ReturnType<typeof createCargo>>;
