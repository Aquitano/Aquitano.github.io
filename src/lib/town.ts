import { gsap } from './gsap';
import { OPENS_IN, whenCalm } from './opening';
import { pixelsOf, toRgb, type Rgb } from './pixels';
import { boxOf } from './places';
import { tinted, TINTS, type Tint } from './tint';
import type { Point } from './world';

/** The colour of every window pane in src/assets/land/land-town.png. */
const PANE: Rgb = [51, 70, 124];

const LIT = ['#fff0ae', '#ffd76a', '#ffb84d'].map(toRgb);

type Sheet = { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D };

/** A canvas that lies over a drawing, pixel for pixel. */
export const sheetOver = (image: HTMLImageElement): Sheet | undefined => {
    const canvas = document.createElement('canvas');
    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;
    canvas.className = 'land-sheet pixels';
    canvas.setAttribute('aria-hidden', 'true');
    const ctx = canvas.getContext('2d');

    if (!ctx) return undefined;

    image.parentElement?.append(canvas);

    return { canvas, ctx };
};

/** The same drawing in the evening. What the page opens with comes with it, and Evening.astro has painted that. */
const eveningOf = (image: HTMLImageElement, pixels: ImageData) => {
    const ready = image.parentElement?.querySelector<HTMLImageElement>('[data-evening]');

    if (ready) return ready;

    const sheet = sheetOver(image);

    if (sheet) repaint(sheet, pixels, TINTS.dusk);

    return sheet?.canvas;
};

/** Copies the drawing with every colour changed. */
const repaint = ({ ctx }: Sheet, pixels: ImageData, tint: Tint) => {
    const { width, height } = pixels;
    const copy = ctx.createImageData(width, height);
    // One number for each pixel
    const from = new Uint32Array(pixels.data.buffer);
    const to = new Uint32Array(copy.data.buffer);
    const known = new Map<number, number>();

    for (let i = 0; i < from.length; i++) {
        // Most pixels have the colour of the one before.
        const color = i && from[i] === from[i - 1] ? to[i - 1] : known.get(from[i]);

        if (color === undefined) {
            const [red, green, blue, alpha] = pixels.data.subarray(i * 4, i * 4 + 4);
            copy.data.set([...tinted([red, green, blue], tint), alpha], i * 4);
            known.set(from[i], to[i]);
        } else {
            to[i] = color;
        }
    }

    ctx.putImageData(copy, 0, 0);
};

/**
 * `from` is how dark it gets before its light goes on, `isLit` what somebody has made of it since then, and `shines` what
 * has been painted.
 */
type Pane = { cells: Point[]; from: number; wall: number; isLit?: boolean; shines?: boolean };

/** How far apart the windows of one house are at most, in pixels of the drawing. */
const NEXT_WINDOW = { x: 7, y: 8 };

/** Pixels of the drawing between a click and the windows of the house that it is meant for. */
const KNOCKS = 9;

/** The bell wakes everybody that it reaches, and it gets this many pixels further in a second. */
const RINGS = 210;

/** The windows of the town, each a patch of pane-coloured pixels that touch, and the colour of the wall that it is in. */
const findPanes = ({ data, width, height }: ImageData): Pane[] => {
    const left = new Set<number>();
    const [red, green, blue] = PANE;

    for (let i = 0; i < width * height; i++) {
        if (data[i * 4] === red && data[i * 4 + 1] === green && data[i * 4 + 2] === blue) left.add(i);
    }

    const panes: Pane[] = [];

    for (const start of left) {
        const open = [start];
        const cells: Pane['cells'] = [];
        left.delete(start);

        while (open.length) {
            const i = open.pop() ?? 0;
            cells.push({ x: i % width, y: Math.floor(i / width) });

            for (const next of [i - 1, i + 1, i - width, i + width]) {
                if (left.delete(next)) open.push(next);
            }
        }

        // One in eight stays dark. Nobody is home.
        const from = Math.random() < 0.13 ? Infinity : 0.3 + Math.random() * 0.62;
        panes.push({ cells, from, wall: new DataView(data.buffer).getUint32((start - 1) * 4) });
    }

    return panes;
};

const awayFrom = ({ x, y }: Point, { cells }: Pane) =>
    Math.min(...cells.map((own) => Math.hypot(own.x - x, own.y - y)));

/** Seconds between two drawings that are painted for the night. */
const NEXT_NIGHT = 0.15;

let nightAfter = OPENS_IN;

/** Paints a strip of landscape for the evening and the night. The returned function shows as much of both as it is told. */
export async function createLand(image: HTMLImageElement) {
    await image.decode();
    const pixels = pixelsOf(image);
    const dusk = pixels && eveningOf(image, pixels);
    const night = sheetOver(image);
    const windows = sheetOver(image);

    if (!dusk || !night || !windows) return undefined;

    night.canvas.style.opacity = '0';
    let hasNight = false;

    const paintNight = () => {
        if (!hasNight) repaint(night, pixels, TINTS.night);

        hasNight = true;
    };

    // The page opens in the evening, and this would keep the opening waiting.
    const after = (nightAfter += NEXT_NIGHT);
    whenCalm(() => gsap.delayedCall(after, paintNight));
    const panes = findPanes(pixels);
    let evening = 0;
    let awake = 1;

    const isOn = ({ from, isLit }: Pane) => isLit ?? evening * awake > from;

    const showLamps = () => {
        for (const pane of panes) {
            const { cells } = pane;
            const shines = isOn(pane);

            if (shines === (pane.shines ?? false)) continue;

            pane.shines = shines;
            const top = Math.min(...cells.map(({ y }) => y));

            for (const { x, y } of cells) {
                if (!shines) {
                    windows.ctx.clearRect(x, y, 1, 1);
                    continue;
                }

                const [red, green, blue] = LIT[Math.min(LIT.length - 1, y - top)];
                windows.ctx.fillStyle = `rgb(${red} ${green} ${blue})`;
                windows.ctx.fillRect(x, y, 1, 1);
            }
        }
    };

    /** All windows of the house that this one belongs to: those in a wall of the same colour, from one to the next. */
    const houseOf = (first: Pane) => {
        const house = new Set([first]);

        for (const { cells, wall } of house) {
            const [{ x, y }] = cells;

            for (const other of panes) {
                const [next] = other.cells;
                const isNext = Math.abs(next.x - x) <= NEXT_WINDOW.x && Math.abs(next.y - y) <= NEXT_WINDOW.y;

                if (isNext && other.wall === wall) house.add(other);
            }
        }

        return [...house];
    };

    return {
        show: (light: { dusk: number; night: number }) => {
            // Where the sun rests low there is a trace of night all the time, which nobody sees.
            if (light.night >= 0.005) paintNight();

            dusk.style.opacity = light.dusk.toFixed(3);
            night.canvas.style.opacity = light.night.toFixed(3);
            evening = Math.max(light.dusk * 0.8, light.night * 1.1);
            showLamps();
        },
        /** How much of the evening has reached the houses, from 0 to 1. While it grows, one lamp goes on after another. */
        wake: (share: number) => {
            awake = share;
            showLamps();
        },
        /** Somebody knocks at a place in the drawing. The lamps of that house go on, or out, and stay like that. */
        knock: (at: Point) => {
            const [nearest] = panes.toSorted((a, b) => awayFrom(at, a) - awayFrom(at, b));

            if (!nearest || awayFrom(at, nearest) > KNOCKS) return false;

            const house = houseOf(nearest);
            const goesOn = !house.some(isOn);

            for (const pane of house) pane.isLit = goesOn;

            showLamps();

            return true;
        },
        /**
         * A bell rings there, and house after house wakes up. Where most are awake, they go to sleep. Says which of the
         * two it is.
         */
        ring: (at: Point, goesOn = panes.filter(isOn).length < panes.length / 2) => {
            const sound = { reaches: 0 };
            const waiting = new Set(panes);
            const widest = Math.max(...panes.map((pane) => awayFrom(at, pane)));

            gsap.to(sound, {
                reaches: widest + 1,
                duration: widest / RINGS,
                ease: 'none',
                snap: { reaches: 6 },
                onUpdate: () => {
                    for (const pane of waiting) {
                        if (awayFrom(at, pane) > sound.reaches) continue;

                        waiting.delete(pane);
                        // Once they do what the hour would have made them do, they follow the sun again.
                        pane.isLit = goesOn === evening > pane.from ? undefined : goesOn;
                    }

                    showLamps();
                },
            });

            return goesOn;
        },
    };
}

export type Land = NonNullable<Awaited<ReturnType<typeof createLand>>>;

/** Blue enough to be the river in src/assets/land/land-near.png, or one of the reflections on it, which are above the bank. */
export const isWater = (red: number, green: number, blue: number) => blue > green && blue > red + 40;

type Shine = {
    /** Where the light is, in CSS pixels from the left of the screen. */
    x: number;
    /** How bright its path on the water is, from 0 to 1. */
    strength: number;
    colors: string[];
    seconds: number;
};

/** Lays the path of the sun or the moon on the river. It glitters, and it gets wider towards the viewer. */
export async function createShine(image: HTMLImageElement) {
    await image.decode();
    const data = pixelsOf(image)?.data;
    const sheet = sheetOver(image);

    if (!data || !sheet) return undefined;

    const { canvas, ctx } = sheet;
    const { width, height } = canvas;

    /** The last row of water in each column. */
    const depth = Array.from({ length: width }, (_, x) => {
        let deepest = 0;

        for (let y = 0; y < height; y++) {
            const i = (y * width + x) * 4;

            if (isWater(data[i], data[i + 1], data[i + 2])) deepest = y;
        }

        return deepest;
    });

    return ({ x, strength, colors, seconds }: Shine) => {
        ctx.clearRect(0, 0, width, height);

        if (strength < 0.02) return;

        const box = boxOf(canvas);
        const middle = ((x - box.x) / box.width) * width;
        const beat = Math.floor(seconds * 7);

        for (let row = 0; row < height; row++) {
            const half = 7 + row * 1.5;

            for (let column = Math.floor(middle - half * 2); column < middle + half * 2; column++) {
                if (row > (depth[column] ?? -1)) continue;

                // Each glint is a dash of three cells that lights up for a beat and then lets another one shine.
                const dash = Math.floor((column + (row % 3)) / 3);

                const chance =
                    Math.abs(Math.sin(dash * 127.1 + row * 311.7 + Math.floor((beat + dash) / 2) * 74.7) * 43758.5453) %
                    1;

                const off = Math.abs(column - middle) / half;

                if (chance > strength * Math.exp(-off * off * 1.5)) continue;

                ctx.fillStyle = colors[Math.min(colors.length - 1, Math.floor(off * colors.length * 0.7))];
                ctx.fillRect(column, row, 1, 1);
            }
        }
    };
}
