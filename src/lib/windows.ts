import { chanceOf, toRgb, type Rgb } from './pixels';
import type { Point } from './world';

/** The colour of every window pane in src/assets/land/land-town.png. */
const PANE: Rgb = [51, 70, 124];

const LIT = ['#fff0ae', '#ffd76a', '#ffb84d'].map(toRgb);

type Pixels = Pick<ImageData, 'width' | 'height'> & { data: Uint8Array | Uint8ClampedArray };

/** `from` is how dark it gets before its light goes on, and `wall` the colour of the wall that it is in. */
export type Window = { cells: Point[]; from: number; wall: number };

/** The colour of each cell of a window with a light behind it, brighter at the top. */
export const lampsOf = ({ cells }: Window) => {
    const top = Math.min(...cells.map(({ y }) => y));

    return cells.map(({ x, y }) => ({ x, y, color: LIT[Math.min(LIT.length - 1, y - top)] }));
};

/** The windows of a drawing, each a patch of pane-coloured pixels that touch. Every visitor finds the same ones dark. */
export const findWindows = ({ data, width, height }: Pixels): Window[] => {
    const left = new Set<number>();
    const [red, green, blue] = PANE;

    for (let i = 0; i < width * height; i++) {
        if (data[i * 4] === red && data[i * 4 + 1] === green && data[i * 4 + 2] === blue) left.add(i);
    }

    const windows: Window[] = [];

    for (const start of left) {
        const open = [start];
        const cells: Window['cells'] = [];
        left.delete(start);

        while (open.length) {
            const i = open.pop() ?? 0;
            cells.push({ x: i % width, y: Math.floor(i / width) });

            for (const next of [i - 1, i + 1, i - width, i + width]) {
                if (left.delete(next)) open.push(next);
            }
        }

        // One in eight stays dark. Nobody is home.
        const from = chanceOf(start) < 0.13 ? Infinity : 0.3 + chanceOf(start, 1) * 0.62;
        windows.push({ cells, from, wall: new DataView(data.buffer, data.byteOffset).getUint32((start - 1) * 4) });
    }

    return windows;
};
