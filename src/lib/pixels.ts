export type Paint = (x: number, y: number, color: string) => void;

export type Fill = (x: number, y: number, width: number, height: number, color: string) => void;

export type Print = (image: HTMLCanvasElement, x: number, y: number) => void;

export type Rgb = [number, number, number];

export const toRgb = (hex: string): Rgb => [
    parseInt(hex.slice(1, 3), 16),
    parseInt(hex.slice(3, 5), 16),
    parseInt(hex.slice(5, 7), 16),
];

const BAYER = [
    [0, 8, 2, 10],
    [12, 4, 14, 6],
    [3, 11, 1, 9],
    [15, 7, 13, 5],
];

/** The dither threshold of a pixel, from 0 to 1. */
export const bayer = (x: number, y: number) => (BAYER[((y % 4) + 4) % 4][((x % 4) + 4) % 4] + 0.5) / 16;

/** Picks from a ramp of colours, dithering between the two nearest. */
export const dither = <Color>(ramp: Color[], value: number, x: number, y: number) => {
    const level = Math.min(0.999, Math.max(0, value)) * (ramp.length - 1);

    return ramp[Math.floor(level) + (level % 1 > bayer(x, y) ? 1 : 0)];
};

/** A number from 0 to 1 that always belongs to the same two numbers. */
export const chanceOf = (x: number, y = 0) => Math.abs((Math.sin(x * 12.9898 + y * 78.233) * 43758.5453) % 1);

export function drawLine(paint: Paint, x0: number, y0: number, x1: number, y1: number, color: string) {
    const steps = Math.max(1, Math.abs(Math.round(x1 - x0)), Math.abs(Math.round(y1 - y0)));

    for (let i = 0; i <= steps; i++) paint(x0 + ((x1 - x0) * i) / steps, y0 + ((y1 - y0) * i) / steps, color);
}

/** Draws rows of keys, each of which stands for a colour. A key without one leaves its pixel as it is. */
export const drawRows = (paint: Paint, rows: string[], colors: Map<string, string>, left: number, top: number) => {
    for (const [y, row] of rows.entries()) {
        for (const [x, key] of Array.from(row).entries()) {
            const color = colors.get(key);

            if (color) paint(Math.round(left) + x, Math.round(top) + y, color);
        }
    }
};

export const paintOn =
    (ctx: CanvasRenderingContext2D | null): Paint =>
    (x, y, color) => {
        if (!ctx) return;

        ctx.fillStyle = color;
        ctx.fillRect(Math.round(x), Math.round(y), 1, 1);
    };

const read = new WeakMap<HTMLImageElement, ImageData>();

/** The pixels of an image that has been decoded. Several things happen on one drawing, and it is only read once. */
export const pixelsOf = (image: HTMLImageElement) => {
    const known = read.get(image);

    if (known) return known;

    const { naturalWidth: width, naturalHeight: height } = image;
    const ctx = new OffscreenCanvas(width, height).getContext('2d', { willReadFrequently: true });
    ctx?.drawImage(image, 0, 0);
    const pixels = ctx?.getImageData(0, 0, width, height);

    if (pixels) read.set(image, pixels);

    return pixels;
};
