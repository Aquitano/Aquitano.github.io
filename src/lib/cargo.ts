import type { Act } from './acts';
import { gsap } from './gsap';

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

const clamp01 = gsap.utils.clamp(0, 1);

/** `played` starts a picture off the way its act leaves it. */
type Cast = { art: Art; act: Act; played?: boolean };

/** Where a picture hangs, in CSS pixels: the middle of its top edge and the room below it. */
export type Frame = { x: number; top: number; width: number; height: number };

/**
 * Draws the pictures the balloon carries. A picture comes together out of loose pixels that sink in from above, bottom
 * rows first, and falls apart the same way when it is let go.
 */
export function createCargo(canvas: HTMLCanvasElement, cast: Cast[]) {
    const ctx = canvas.getContext('2d');

    if (!ctx) return undefined;

    const pictures = cast.map(({ art, act, played = false }) => ({
        ...art,
        act,
        loose: art.pixels.map(({ y }) => ({
            lag: (1 - y / art.height) * 0.55 + Math.random() * 0.45,
            reach: 0.55 + Math.random() * 0.75,
            drift: Math.random() - 0.5,
        })),
        played,
    }));

    let scale = 1;
    let acting: { index: number; began: number } | undefined;

    const resize = () => {
        scale = Math.min(2, window.devicePixelRatio || 1);
        canvas.width = Math.round(canvas.clientWidth * scale);
        canvas.height = Math.round(canvas.clientHeight * scale);
    };

    /** The largest whole number of screen pixels per pixel of a picture that fits its place. */
    const sizeIn = ({ width, height }: Frame, index: number) => {
        const picture = pictures[index];

        return Math.max(1, Math.floor(Math.min(width / picture.width, height / picture.height) * scale)) / scale;
    };

    const progress = (index: number) => {
        if (acting?.index !== index) return pictures[index].played ? 1 : 0;

        return clamp01((performance.now() / 1000 - acting.began) / ACT_SECONDS);
    };

    resize();

    return {
        resize,
        clear: () => ctx.clearRect(0, 0, canvas.width, canvas.height),
        /** `away` is 0 where a picture hangs, down to -1 while it is still to come and up to 1 once it is gone. */
        draw: (index: number, away: number, frame: Frame) => {
            const { pixels, loose, act } = pictures[index];
            const size = sizeIn(frame, index);
            const share = progress(index);
            const passed = away < 0 ? 1 + away : away;
            const travel = canvas.clientHeight * 0.62;
            const left = Math.round(frame.x * scale) / scale;
            const top = Math.round(frame.top * scale) / scale;
            const gap = size >= 5 ? 1 : 0;
            let color = '';

            if (share === 1) pictures[index].played = true;

            if (share === 1 && acting?.index === index) acting = undefined;

            ctx.setTransform(scale, 0, 0, scale, 0, 0);

            for (const [i, pixel] of pixels.entries()) {
                const seen = act(pixel, share);

                if (!seen) continue;

                const { lag, reach, drift } = loose[i];
                const moved = away ? clamp01(passed * (1 + STRAGGLE) - lag * STRAGGLE) : 0;
                const off = (away < 0 ? 1 - moved : moved) ** 2;

                if (off > 0.98) continue;

                const flying = Math.min(1, off * 5);
                const side = size - gap + (2 - size + gap) * flying;
                const next = off > 0.3 ? STAR : seen.color;

                if (next !== color) ctx.fillStyle = color = next;

                ctx.globalAlpha = 1 - off;
                ctx.fillRect(
                    left + seen.x * size + drift * off * frame.width * 1.1,
                    top + seen.y * size + Math.sign(away) * off * reach * travel,
                    side,
                    side,
                );
            }

            ctx.globalAlpha = 1;
        },
        play: (index: number) => {
            acting ??= { index, began: performance.now() / 1000 };
        },
        isActing: () => acting !== undefined,
        hasPlayed: (index: number) => pictures[index].played || acting?.index === index,
        sizeOf: (index: number, frame: Frame) => {
            const size = sizeIn(frame, index);

            return { width: pictures[index].width * size, height: pictures[index].height * size };
        },
    };
}

export type Cargo = NonNullable<ReturnType<typeof createCargo>>;
