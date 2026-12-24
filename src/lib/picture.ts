import type { Act } from './acts';
import { bayer } from './balloon';
import type { Operation } from './operations';
import { isInside, type Box } from './places';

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

/** The pointer gives white this much of the colour of the sun, within so many CSS pixels. Darker colours take less. */
const SUNSHINE = { color: [255, 206, 92], share: 0.7, reach: 130 };

/** How far from the pointer the pixels of a picture give way, in its own pixels, and how far the closest of them go. */
const STIRS = { reach: 10, away: 9 };

const lit = new Map<string, string>();

const inSunshine = (color: string) => {
    const known = lit.get(color);

    if (known) return known;

    const channels = (color.match(/\d+/g) ?? []).map(Number);
    const brightness = (channels[0] + channels[1] + channels[2]) / 765;

    const sunny = channels
        .slice(0, 3)
        .map((channel, i) => Math.round(channel + (SUNSHINE.color[i] - channel) * SUNSHINE.share * brightness ** 1.5));

    const sunlit = `rgb(${sunny.join(' ')})`;
    lit.set(color, sunlit);

    return sunlit;
};

type Point = { x: number; y: number };

export type Cast = {
    art: Art;
    act: Act;
    /** Seconds that the act takes. */
    lasts?: number;
    operation?: Operation;
    /** Starts a picture off the way its act leaves it. */
    played?: boolean;
    /** Its pixels give way to the pointer. Numbers only shine, because they have to be read. */
    stirs?: boolean;
};

/** Where a picture is, in CSS pixels: the middle of its top edge and the room below it. */
export type Frame = { x: number; top: number; width: number; height: number };

/** The corner that a picture's own pixels are counted from, and the size of one of them, in CSS pixels. */
type Corner = { left: number; top: number; size: number };

const ACT_SECONDS = 1.8;

const secondsNow = () => performance.now() / 1000;

/** What is left between two blocks of a size. */
const gapAt = (size: number) => (size >= 5 ? 1 : 0);

const isSunny = (pointer: Point, { x, y }: Point, pixel: Pixel) =>
    (1 - Math.hypot(pointer.x - x, pointer.y - y) / SUNSHINE.reach) * 1.4 > bayer(Math.floor(pixel.x), pixel.y);

/** How far a pixel gives way to the pointer, in the picture's own pixels. */
const stirred = ({ x, y }: Point, near: Point | undefined, strength: number): Point => {
    const off = near ? { x: x - near.x, y: y - near.y } : undefined;
    const away = off ? Math.hypot(off.x, off.y) : Infinity;

    if (!off || away >= STIRS.reach) return { x: 0, y: 0 };

    const chance = Math.abs((Math.sin(x * 12.9898 + y * 78.233) * 43758.5453) % 1);
    const push = ((1 - away / STIRS.reach) ** 2 * STIRS.away * (0.4 + chance * 1.2) * strength) / Math.max(1, away);

    return { x: Math.round(off.x * push), y: Math.round(off.y * push) };
};

/** Draws one picture in blocks, plays its act and lets a visitor operate it. */
export function createPicture(canvas: HTMLCanvasElement, cast: Cast) {
    const ctx = canvas.getContext('2d');

    if (!ctx) return undefined;

    const { art, act, operation, stirs = false, lasts = ACT_SECONDS } = cast;
    const { pixels } = art;
    /** An odd number of pixels has half of one on each side of its middle. */
    const half = (pixels[0]?.x ?? 0) % 1;
    let played = cast.played ?? false;
    /** When its act began. It may be out of sight by the time the act is over. */
    let began = -Infinity;
    let scale = 1;
    let print: { size: number; image: HTMLCanvasElement } | undefined;

    const resize = () => {
        scale = Math.min(2, window.devicePixelRatio || 1);
        canvas.width = Math.round(canvas.clientWidth * scale);
        canvas.height = Math.round(canvas.clientHeight * scale);
        print = undefined;
    };

    const snap = (value: number) => Math.round(value * scale) / scale;

    const cornerIn = (frame: Frame): Corner => {
        const fits = Math.min(frame.width / art.width, frame.height / art.height);
        // The largest whole number of screen pixels that fits
        const size = Math.max(1, Math.floor(fits * scale + 0.001)) / scale;

        return { size, left: snap(frame.x + half * size) - half * size, top: snap(frame.top) };
    };

    const isOperating = () => operation?.isBusy(secondsNow()) ?? false;

    const isActing = () => (secondsNow() - began) / lasts < 1 || isOperating();

    /** The picture at rest as one image, so that thousands of blocks cost no more than one. */
    const printAt = (size: number) => {
        if (print?.size === size) return print.image;

        const image = document.createElement('canvas');
        const cell = size * scale;
        const side = (size - gapAt(size)) * scale;
        image.width = art.width * cell;
        image.height = art.height * cell;
        const paint = image.getContext('2d');

        for (const { x, y, color } of paint ? pixels : []) {
            if (paint) paint.fillStyle = color;

            paint?.fillRect((x + art.width / 2) * cell, y * cell, side, side);
        }

        print = { size, image };

        return image;
    };

    const boxIn = (frame: Frame): Box => {
        const { left, top, size } = cornerIn(frame);

        return { x: left - (art.width / 2) * size, y: top, width: art.width * size, height: art.height * size };
    };

    resize();

    return {
        resize,
        isActing,
        isOperating,
        boxIn,
        sweeps: operation?.sweeps ?? false,
        /** `strength` says from 0 to 1 how much the pointer stirs. */
        draw: (frame: Frame, pointer?: Point, strength = 1) => {
            const { size, left, top } = cornerIn(frame);
            const box = boxIn(frame);
            const side = size - gapAt(size);
            const now = secondsNow();
            const isBusy = isActing();
            const isNear = pointer !== undefined && isInside(box, pointer.x, pointer.y, SUNSHINE.reach);
            ctx.setTransform(scale, 0, 0, scale, 0, 0);
            ctx.clearRect(0, 0, canvas.width, canvas.height);

            if (!isBusy && !isNear) {
                ctx.drawImage(printAt(size), box.x, box.y, box.width, box.height);

                return;
            }

            const share = played ? Math.min(1, (now - began) / lasts) : 0;
            const near = stirs && pointer ? { x: (pointer.x - left) / size, y: (pointer.y - top) / size } : undefined;
            const isOperated = operation?.isBusy(now) ?? false;
            let color = '';

            for (const pixel of pixels) {
                const drawn = isOperated && operation ? operation.show(pixel, now) : act(pixel, share);

                for (const seen of drawn) {
                    const { x, y } = stirred(seen, near, strength);
                    const at = { x: left + (seen.x + x) * size, y: top + (seen.y + y) * size };
                    const own = pointer && isSunny(pointer, at, pixel) ? inSunshine(seen.color) : seen.color;

                    if (own !== color) ctx.fillStyle = color = own;

                    ctx.fillRect(at.x, at.y, side, side);
                }
            }
        },
        /** Starts the act, unless it has had it: a picture that is back looks the way its act left it. */
        play: () => {
            if (played) return;

            played = true;
            began = secondsNow();
        },
        /** Does with it what there is to do with it, at a place on the canvas if somebody has pointed at one. */
        operate: (frame: Frame, at?: Point) => {
            const { size, left, top } = cornerIn(frame);
            played = true;
            began = -Infinity;
            operation?.press(secondsNow(), at && { x: (at.x - left) / size, y: (at.y - top) / size });
        },
    };
}

export type Picture = NonNullable<ReturnType<typeof createPicture>>;
