/** A pixel of the page that the burst knocks loose. Places are in cells of the balloon's canvas. */
export type Piece = {
    x: number;
    y: number;
    size: number;
    color: string;
    /** Seconds after the burst at which the shock reaches it. */
    hitAt: number;
    vx: number;
    vy: number;
};

export const DEBRIS_SECONDS = 2.6;

/** Cells per second. The text that comes out from under the pieces is uncovered at the same speed. */
const SHOCK = 600;

const GRAVITY = 150;

const DRAG = 1.3;

/** Breaks what a canvas shows into pieces of `size` cells, thrown away from the middle of the burst. */
export function crumble(source: HTMLCanvasElement, cell: number, size: number, from: { x: number; y: number }) {
    const { left, top, width, height } = source.getBoundingClientRect();
    const sample = document.createElement('canvas');
    sample.width = Math.round(width / cell / size);
    sample.height = Math.round(height / cell / size);
    const ctx = sample.getContext('2d');
    const pieces: Piece[] = [];

    if (!ctx || !sample.width || !sample.height) return pieces;

    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(source, 0, 0, sample.width, sample.height);
    const { data } = ctx.getImageData(0, 0, sample.width, sample.height);

    for (let i = 0; i < data.length; i += 4) {
        const [red, green, blue, alpha] = data.subarray(i, i + 4);

        if (alpha < 60) continue;

        const x = left / cell + ((i / 4) % sample.width) * size;
        const y = top / cell + Math.floor(i / 4 / sample.width) * size;
        const distance = Math.hypot(x - from.x, y - from.y) || 1;
        const speed = (40 + Math.random() ** 2 * 170) * (1 + 60 / distance);

        pieces.push({
            x,
            y,
            size,
            color: `rgb(${red} ${green} ${blue} / ${alpha / 255})`,
            hitAt: distance / SHOCK + Math.random() * 0.05,
            vx: ((x - from.x) / distance) * speed + (Math.random() - 0.5) * 50,
            vy: ((y - from.y) / distance) * speed + (Math.random() - 0.7) * 70,
        });
    }

    return pieces;
}

type Fill = (x: number, y: number, width: number, height: number, color: string) => void;

/** The pieces `age` seconds after the burst. Those the shock has not reached yet are still where they belong. */
export function drawDebris(fill: Fill, pieces: Piece[], age: number) {
    for (const { x, y, size, color, hitAt, vx, vy } of pieces) {
        const flown = Math.max(0, age - hitAt);
        const glide = (1 - Math.exp(-flown * DRAG)) / DRAG;
        fill(x + vx * glide, y + vy * glide + (GRAVITY / 2) * flown * flown, size, size, color);
    }
}
