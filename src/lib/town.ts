import { DUSK, RAMP } from './sky';
import { boxOf } from './places';

type Rgb = [number, number, number];

const toRgb = (hex: string): Rgb => [
    parseInt(hex.slice(1, 3), 16),
    parseInt(hex.slice(3, 5), 16),
    parseInt(hex.slice(5, 7), 16),
];

/** The colour of every window pane in src/assets/land/land-town.png. */
const PANE: Rgb = [51, 70, 124];

const LIT = ['#fff0ae', '#ffd76a', '#ffb84d'].map(toRgb);

/** Each step of the light pulls the drawing's own colours towards the sky's, by how bright they are. */
const TINTS = {
    dusk: { ramp: DUSK.map(toRgb), keeps: 0.5, dims: 0.86, brightest: 14 },
    night: { ramp: RAMP.map(toRgb), keeps: 0.34, dims: 0.4, brightest: 6 },
};

type Tint = (typeof TINTS)[keyof typeof TINTS];

const tinted = ([red, green, blue]: Rgb, { ramp, keeps, dims, brightest }: Tint): Rgb => {
    const light = (red * 0.3 + green * 0.59 + blue * 0.11) / 255;
    const sky = ramp[Math.round(light * brightest)];
    const channel = (own: number, i: number) => own * dims * keeps + sky[i] * (1 - keeps);

    return [channel(red, 0), channel(green, 1), channel(blue, 2)];
};

const mixed = (from: Rgb, to: Rgb, share: number): Rgb => [
    from[0] + (to[0] - from[0]) * share,
    from[1] + (to[1] - from[1]) * share,
    from[2] + (to[2] - from[2]) * share,
];

/** One colour of the land in the light of the evening and the night, like the drawings that `createLand` paints. */
export const landColor = (hex: string, { dusk, night }: { dusk: number; night: number }) => {
    const own = toRgb(hex);
    const evening = mixed(own, tinted(own, TINTS.dusk), dusk);

    return `rgb(${mixed(evening, tinted(own, TINTS.night), night).map(Math.round).join(' ')})`;
};

type Sheet = { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D };

/** A canvas that lies over a drawing, pixel for pixel. */
const sheetOver = (image: HTMLImageElement): Sheet | undefined => {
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

/** Copies the drawing with every colour changed. */
const repaint = ({ ctx }: Sheet, pixels: ImageData, tint: Tint) => {
    const { width, height } = pixels;
    const copy = ctx.createImageData(width, height);
    // One number for each pixel
    const from = new Uint32Array(pixels.data.buffer);
    const to = new Uint32Array(copy.data.buffer);
    const known = new Map<number, number>();

    for (let i = 0; i < from.length; i++) {
        const color = known.get(from[i]);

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

type Pane = { cells: { x: number; y: number }[]; from: number };

/** The windows of the town, each a patch of pane-coloured pixels that touch, and how dark it gets before its light goes on. */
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
        panes.push({ cells, from: Math.random() < 0.13 ? Infinity : 0.3 + Math.random() * 0.62 });
    }

    return panes;
};

/** Paints a strip of landscape for the evening and the night. The returned function shows as much of both as it is told. */
export async function createLand(image: HTMLImageElement) {
    await image.decode();
    const dusk = sheetOver(image);
    const night = sheetOver(image);
    const windows = sheetOver(image);

    if (!dusk || !night || !windows) return undefined;

    dusk.ctx.drawImage(image, 0, 0);
    const pixels = dusk.ctx.getImageData(0, 0, image.naturalWidth, image.naturalHeight);
    repaint(dusk, pixels, TINTS.dusk);
    repaint(night, pixels, TINTS.night);
    const panes = findPanes(pixels);
    let lit = '';

    return (light: { dusk: number; night: number }) => {
        dusk.canvas.style.opacity = light.dusk.toFixed(3);
        night.canvas.style.opacity = light.night.toFixed(3);

        const evening = Math.max(light.dusk * 0.8, light.night * 1.1);
        const on = panes.filter(({ from }) => evening > from);
        const key = String(on.length);

        if (key === lit) return;

        lit = key;
        windows.ctx.clearRect(0, 0, windows.canvas.width, windows.canvas.height);

        for (const { cells } of on) {
            const top = Math.min(...cells.map(({ y }) => y));

            for (const { x, y } of cells) {
                const [red, green, blue] = LIT[Math.min(LIT.length - 1, y - top)];
                windows.ctx.fillStyle = `rgb(${red} ${green} ${blue})`;
                windows.ctx.fillRect(x, y, 1, 1);
            }
        }
    };
}

/** Blue enough to be the river in src/assets/land/land-near.png, or one of the reflections on it, which are above the bank. */
const isWater = (red: number, green: number, blue: number) => blue > green && blue > red + 40;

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
    const sheet = sheetOver(image);

    if (!sheet) return undefined;

    const { canvas, ctx } = sheet;
    const { width, height } = canvas;
    ctx.drawImage(image, 0, 0);
    const { data } = ctx.getImageData(0, 0, width, height);
    ctx.clearRect(0, 0, width, height);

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
