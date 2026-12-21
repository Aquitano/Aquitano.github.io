type Paint = (x: number, y: number, color: string) => void;

const LATEX = ['#8f2a1f', '#c23d1c', '#f0581f', '#ff7f3f', '#ffad70', '#ffe0bf'];

const CANOPY = { warm: ['#d9481f', '#ff7a3d', '#ffa368'], pale: ['#b9c4e6', '#e8eeff', '#ffffff'] };

const BAYER = [
    [0, 8, 2, 10],
    [12, 4, 14, 6],
    [3, 11, 1, 9],
    [15, 7, 13, 5],
];

/** Picks from a ramp of colours, dithering between the two nearest. */
const dither = (ramp: string[], value: number, x: number, y: number) => {
    const level = Math.min(0.999, Math.max(0, value)) * (ramp.length - 1);
    const threshold = (BAYER[((y % 4) + 4) % 4][((x % 4) + 4) % 4] + 0.5) / 16;

    return ramp[Math.floor(level) + (level % 1 > threshold ? 1 : 0)];
};

const BELLY = 1.16;

/** The envelope's height below its widest point, which is longer than the half above it. */
export const envelopeDrop = (radius: number) => Math.round(radius * BELLY) + 2;

const sprites = new Map<number, HTMLCanvasElement>();

/** The balloon at a radius in cells, lit by a sun to the upper right. */
export function envelope(radius: number) {
    const ready = sprites.get(radius);

    if (ready) return ready;

    const canvas = document.createElement('canvas');
    canvas.width = radius * 2 + 1;
    canvas.height = radius + envelopeDrop(radius) + 1;
    const ctx = canvas.getContext('2d');

    if (!ctx) return canvas;

    for (let y = -radius; y <= radius * BELLY; y++) {
        const v = y < 0 ? y / (radius + 0.5) : y / (radius * BELLY);
        const half = Math.sqrt(Math.max(0, 1 - v * v)) * radius * (y > 0 ? 1 - 0.14 * v * v : 1);

        for (let x = -Math.round(half); x <= Math.round(half); x++) {
            const u = x / (radius + 0.5);
            const z = Math.sqrt(Math.max(0, 1 - u * u - v * v));
            const light = u * 0.46 - v * 0.6 + z * 0.62;
            const glint = Math.hypot(u - 0.36, v + 0.46) < 0.13 ? 0.5 : 0;
            ctx.fillStyle = dither(LATEX, 0.24 + light * 0.6 + glint, x, y);
            ctx.fillRect(x + radius, y + radius, 1, 1);
        }
    }

    ctx.fillStyle = LATEX[1];
    ctx.fillRect(radius - 1, canvas.height - 3, 3, 1);
    ctx.fillRect(radius, canvas.height - 2, 1, 1);
    ctx.fillRect(radius - 1, canvas.height - 1, 3, 1);
    sprites.set(radius, canvas);

    return canvas;
}

const CANOPY_RADIUS = 13;

const GORES = 6;

/** The parachute. `open` goes from a folded strip at 0 to the full canopy at 1. */
export function drawCanopy(paint: Paint, x: number, y: number, open = 1) {
    const radius = Math.max(1, Math.round(CANOPY_RADIUS * open));

    for (let i = -radius; i <= radius; i++) {
        const u = i / (radius + 0.5);
        const height = Math.round(Math.sqrt(1 - u * u) * 9);
        const gore = Math.floor(((u + 1) / 2) * GORES);
        const scallop = Math.abs(((((u + 1) / 2) * GORES) % 1) - 0.5) < 0.3 ? 1 : 0;

        for (let j = scallop; j <= height; j++) {
            const ramp = gore % 2 ? CANOPY.pale : CANOPY.warm;
            paint(x + i, y - j, dither(ramp, 0.42 + u * 0.32 + (j / 9) * 0.3, x + i, j));
        }
    }
}

/** The canopy after touchdown, lying on the field. */
export function drawFallenCanopy(paint: Paint, x: number, y: number) {
    for (let i = 0; i < 25; i++) {
        const height = Math.round(1.5 + Math.sin(i * 0.55) * 1.2 + Math.sin(i * 0.21) * 1.6);

        for (let j = 0; j <= height; j++) {
            paint(x + 5 + i, y - j, dither(Math.floor(i / 4) % 2 ? CANOPY.pale : CANOPY.warm, 0.3 + j * 0.2, i, j));
        }
    }
}

export function drawLine(paint: Paint, x0: number, y0: number, x1: number, y1: number, color: string) {
    const steps = Math.max(1, Math.abs(Math.round(x1 - x0)), Math.abs(Math.round(y1 - y0)));

    for (let i = 0; i <= steps; i++) paint(x0 + ((x1 - x0) * i) / steps, y0 + ((y1 - y0) * i) / steps, color);
}

const SPRITE_COLORS = new Map([
    ['w', '#ffffff'],
    ['g', '#aeb9d6'],
    ['d', '#26365f'],
    ['o', '#ff7a3d'],
    ['s', '#f0bf9a'],
    ['h', '#4b3328'],
    ['b', '#2a5bb8'],
    ['y', '#ffd76a'],
    ['r', '#c8452f'],
    ['t', '#2f7d6c'],
]);

const drawSprite = (paint: Paint, rows: string[], x: number, bottom: number) => {
    for (const [j, row] of rows.entries()) {
        for (const [i, key] of row.split('').entries()) {
            const color = SPRITE_COLORS.get(key);

            if (color) paint(x + i, bottom - rows.length + 1 + j, color);
        }
    }
};

/** The probe: a foam box with an orange band and its antenna. */
export const drawProbe = (paint: Paint, x: number, bottom: number) =>
    drawSprite(
        paint,
        ['wwwwwg', 'oooooo', 'wwdwwg', 'wwwwgg', '..d...', '..d...'],
        Math.round(x) - 3,
        Math.round(bottom),
    );

const CREW = [
    { x: -15, rows: ['.hh.', '.ss.', 'bbbb', 'bbbs', 'sbb.', '.dd.', '.dd.', '.d.d'] },
    { x: -23, rows: ['s..s', 'shhs', 'sssr', '.rr.', '.rr.', '.gg.', '.gg.', '.g.g'] },
    { x: 9, rows: ['.yy.', '.ss.', 'tttt', 'stts', '.tt.', '.dd.', '.dd.', '.d.d'] },
    { x: 18, rows: ['g.g.g', '.ggg.', '..g..', '..g..', '..g..', '..g..', '.g.g.', 'g...g'] },
];

/** The people and the receiver standing around a place. `hop` lifts them off the ground one after the other, in cells. */
export const drawCrew = (paint: Paint, x: number, bottom: number, hop?: (member: number) => number) => {
    for (const [i, { x: offset, rows }] of CREW.entries()) {
        drawSprite(paint, rows, Math.round(x) + offset, Math.round(bottom) - (hop?.(i) ?? 0));
    }
};

type Shard = { angle: number; reach: number; size: number; color: string };

export const makeShards = (count: number): Shard[] =>
    Array.from({ length: count }, () => ({
        angle: Math.random() * Math.PI * 2,
        reach: 0.35 + Math.random() ** 0.6 * 1.9,
        size: 1 + Math.floor(Math.random() ** 2 * 7),
        color: LATEX[1 + Math.floor(Math.random() * 5)],
    }));

export const SHARD_SECONDS = 2.2;

/** The torn envelope `age` seconds after the burst. */
export function drawShards(
    ctx: CanvasRenderingContext2D,
    shards: Shard[],
    centre: { x: number; y: number; radius: number },
    age: number,
) {
    const spread = 1 - Math.exp(-age * 5);

    for (const { angle, reach, size, color } of shards) {
        const left = size * (1 - age / SHARD_SECONDS);

        if (left <= 0) continue;

        ctx.fillStyle = color;
        ctx.fillRect(
            Math.round(centre.x + Math.cos(angle) * reach * centre.radius * (0.55 + spread * 0.75)),
            Math.round(centre.y + Math.sin(angle) * reach * centre.radius * (0.55 + spread * 0.75) + age * age * 26),
            Math.ceil(left),
            Math.ceil(left * 0.7),
        );
    }
}

const FLASH_SECONDS = 0.55;

/** The first moment of the burst: the envelope as a white disc, then one ring of light that runs outwards. */
export function drawFlash(paint: Paint, centre: { x: number; y: number; radius: number }, age: number) {
    if (age > FLASH_SECONDS) return;

    const whole = age < 0.08;
    const outer = centre.radius * (1.06 + (age / FLASH_SECONDS) * 1.9);
    const inner = whole ? 0 : outer - 5 * (1 - age / FLASH_SECONDS);

    for (let y = -Math.ceil(outer); y <= outer; y++) {
        for (let x = -Math.ceil(outer); x <= outer; x++) {
            const distance = Math.hypot(x, y);

            if (distance > outer || distance < inner) continue;

            if (whole || (x + y) % 2 === 0) paint(centre.x + x, centre.y + y, whole ? '#ffffff' : '#ffe0bf');
        }
    }
}
