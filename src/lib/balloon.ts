type Paint = (x: number, y: number, color: string) => void;

type Fill = (x: number, y: number, width: number, height: number, color: string) => void;

/** The colours of the balloon, from its shaded side to its glint. */
export const LATEX = ['#8f2a1f', '#c23d1c', '#f0581f', '#ff7f3f', '#ffad70', '#ffe0bf'];

const CANOPY = { warm: ['#d9481f', '#ff7a3d', '#ffa368'], pale: ['#b9c4e6', '#e8eeff', '#ffffff'] };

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

const LATEX_BYTES = LATEX.map((hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)));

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

    // The balloon swells by a cell at a time while the page scrolls, so each size has to be drawn within a frame.
    const image = ctx.createImageData(canvas.width, canvas.height);

    for (let y = -radius; y <= radius * BELLY; y++) {
        const v = y < 0 ? y / (radius + 0.5) : y / (radius * BELLY);
        const half = Math.sqrt(Math.max(0, 1 - v * v)) * radius * (y > 0 ? 1 - 0.14 * v * v : 1);

        for (let x = -Math.round(half); x <= Math.round(half); x++) {
            const u = x / (radius + 0.5);
            const z = Math.sqrt(Math.max(0, 1 - u * u - v * v));
            const light = u * 0.46 - v * 0.6 + z * 0.62;
            const glint = Math.hypot(u - 0.36, v + 0.46) < 0.13 ? 0.5 : 0;
            const [red, green, blue] = dither(LATEX_BYTES, 0.24 + light * 0.6 + glint, x, y);
            image.data.set([red, green, blue, 255], ((y + radius) * canvas.width + x + radius) * 4);
        }
    }

    ctx.putImageData(image, 0, 0);

    ctx.fillStyle = LATEX[1];
    ctx.fillRect(radius - 1, canvas.height - 3, 3, 1);
    ctx.fillRect(radius, canvas.height - 2, 1, 1);
    ctx.fillRect(radius - 1, canvas.height - 1, 3, 1);
    sprites.set(radius, canvas);

    return canvas;
}

export const CANOPY_RADIUS = 13;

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
    ['c', '#f0c98a'],
    ['l', '#c98f4e'],
    ['k', '#8f5f32'],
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

/** The probe from close up. The drawing starts at the knot of its rope. */
const PROBE_CLOSE = [
    '.............gg.............',
    '............g..g............',
    '...........g....g...........',
    '.........gg......gg.........',
    '.......gg..........gg.......',
    '.....gg..............gg.....',
    '..wwwwwwwwwwwwwwwwwwwwwwww..',
    '.wwwwwwwwwwwwwwwwwwwwwwwwwg.',
    '.wwwwwwwwwwwwwwwwwwwwwwwwgg.',
    '.wwwwwwwwwwwwwwwwwwwwwwwggg.',
    '.oooooooooooooooooooooooorr.',
    '.oooooooooooooooooooooooorr.',
    '.oooooooooooooooooooooooorr.',
    '.oooooooooooooooooooooooorr.',
    '.wwwwwwwwwwwwwwwwwwwwwwwggg.',
    '.wwwdddddwwwwwwwwwwwwwwwggg.',
    '.wwddbbbddwwwwwwdddddwwwggg.',
    '.wwdbwbbbdwwwwwwdLdddwwwggg.',
    '.wwdbbbbbdwwwwwwdddddwwwggg.',
    '.wwddbbbddwwwwwwwwwwwwwwggg.',
    '.wwwdddddwwwwwwwwwwwwwwgggg.',
    '.wwwwwwwwwwwwwwwwwwwwwggggg.',
    '..gggggggggggggggggggggggg..',
    '.............d..............',
    '.............d..............',
    '.............d..............',
    '.............d..............',
    '.............d..............',
    '.............d..............',
    '...........ddddd............',
];

export const PROBE_CLOSE_SIZE = { width: PROBE_CLOSE[0].length, height: PROBE_CLOSE.length };

export const drawProbeClose = (paint: Paint, x: number, top: number, sends: boolean) =>
    drawSprite(
        paint,
        PROBE_CLOSE.map((row) => row.replace('L', sends ? 'y' : 'r')),
        Math.round(x) - PROBE_CLOSE_SIZE.width / 2,
        Math.round(top) + PROBE_CLOSE_SIZE.height - 1,
    );

const LAUNCH_CREW = [
    { x: -15, aside: -15, rows: ['.hh.', '.ss.', 'bbbb', 'bbbs', 'sbb.', '.dd.', '.dd.', '.d.d'] },
    { x: -23, aside: -23, rows: ['s..s', 'shhs', 'sssr', '.rr.', '.rr.', '.gg.', '.gg.', '.g.g'] },
    { x: 9, aside: -31, rows: ['.yy.', '.ss.', 'tttt', 'stts', '.tt.', '.dd.', '.dd.', '.d.d'] },
    { x: 18, aside: -42, rows: ['g.g.g', '.ggg.', '..g..', '..g..', '..g..', '..g..', '.g.g.', 'g...g'] },
];

/** The people and the receiver around the launch site, or all of them to its left where the right is taken. */
export const drawLaunchCrew = (paint: Paint, x: number, bottom: number, toTheLeft: boolean) => {
    for (const { x: offset, aside, rows } of LAUNCH_CREW) {
        drawSprite(paint, rows, Math.round(x) + (toTheLeft ? aside : offset), Math.round(bottom));
    }
};

/** Someone waiting for the probe, and the same person with both arms up. `x` stands for the colour of the jacket. */
const PERSON = {
    waits: [
        '...hhhh...',
        '..hhhhhh..',
        '..hssssh..',
        '..sdssds..',
        '..ssssss..',
        '...ssss...',
        '..xxxxxx..',
        '.xxxxxxxx.',
        '.xxxxxxxx.',
        '.xxxxxxxx.',
        '.s.xxxx.s.',
        '...dddd...',
        '...dddd...',
        '...dddd...',
        '...d..d...',
        '...d..d...',
        '..kk..kk..',
    ],
    cheers: [
        's..hhhh..s',
        's.hhhhhh.s',
        'x.hssssh.x',
        'x.sdssds.x',
        'xxssssssxx',
        '.xxssssxx.',
        '..xxxxxx..',
        '..xxxxxx..',
        '..xxxxxx..',
        '..xxxxxx..',
        '...xxxx...',
        '...dddd...',
        '...dddd...',
        '..dd..dd..',
        '..d....d..',
        '.kk....kk.',
    ],
};

/** The antenna that has followed the probe all the way. */
const RECEIVER = [
    '.........w.w.',
    '..w......w.w.',
    '..w.w..w.w.w.',
    '..w.w..w.w.w.',
    'gggggggggggg.',
    '..w.w..w.w.w.',
    '..w.w.gw.w.w.',
    '..w...g..w.w.',
    '......g..w.w.',
    '......g......',
    '.....ggg.....',
    '.....ggg.....',
    '....g.g.g....',
    '...g..g..g...',
    '..g...g...g..',
    '.g....g....g.',
];

const JACKETS = ['r', 'b', 't'];

export const CREW_SIZE = JACKETS.length;

/** One of the crew, `hop` cells off the ground. */
export const drawPerson = (paint: Paint, member: number, x: number, bottom: number, hop: number, cheers: boolean) =>
    drawSprite(
        paint,
        (cheers ? PERSON.cheers : PERSON.waits).map((row) => row.replaceAll('x', JACKETS[member])),
        Math.round(x) - 5,
        Math.round(bottom) - hop,
    );

export const drawReceiver = (paint: Paint, x: number, bottom: number) =>
    drawSprite(paint, RECEIVER, Math.round(x) - 6, Math.round(bottom));

const PLANE = [
    'oo........................',
    'ooo.......................',
    '.ooo......................',
    '.wwwwwwwwwwwwwwwwwwwww....',
    'wwwdwdwdwdwdwdwdwdwwddw...',
    'gwwwwwwwwwwwwwwwwwwwwwwww.',
    '.ggggwwwdddddgggggggggg...',
    '.......dddd...............',
    '......ddd.................',
];

export const PLANE_LENGTH = PLANE[0].length;

/** An airliner on its way to the right, and the trail it leaves from where it came in. */
export function drawPlane(paint: Paint, nose: number, y: number, columns: number, fade: number) {
    const tail = Math.round(nose) - PLANE_LENGTH;

    for (let x = 0; x < Math.min(tail, columns); x++) {
        const age = (tail - x) / columns;
        // It breaks into lumps and spreads as it gets older.
        const lumps = (Math.sin(x * 0.19) + Math.sin(x * 0.071 + 2)) * age * 0.3;

        for (const row of [-1, 0, 1, 2]) {
            const core = row === 0 || row === 1;
            const left = ((core ? 1 - age * 0.85 : age * 0.8 - age * age * 0.6) + lumps) * fade;

            if (bayer(x, y + row) < left) paint(x, y - row, core ? '#ffffff' : '#bbd6fe');
        }
    }

    drawSprite(paint, PLANE, tail, y + 3);
}

type Shard = { angle: number; reach: number; size: number; spin: number; color: string };

export const makeShards = (count: number): Shard[] =>
    Array.from({ length: count }, () => ({
        angle: Math.random() * Math.PI * 2,
        reach: 0.3 + Math.random() ** 0.7 * 1.9,
        size: 1 + Math.floor(Math.random() ** 2 * 9),
        spin: 2 + Math.random() * 6,
        color: LATEX[1 + Math.floor(Math.random() * 5)],
    }));

export const SHARD_SECONDS = 2.4;

const FLASH_SECONDS = 0.09;

const RING_SECONDS = 0.7;

/** The burst `age` seconds in: a flash the size of the balloon, a ring of torn edge, then the scraps that fall. */
export function drawShards(
    fill: Fill,
    shards: Shard[],
    { x, y, radius }: { x: number; y: number; radius: number },
    age: number,
) {
    if (age < FLASH_SECONDS) {
        for (let row = -radius; row <= radius; row++) {
            const half = Math.round(Math.sqrt(radius * radius - row * row) * 1.08);
            fill(x - half, y + row, half * 2, 1, '#ffffff');
        }

        return;
    }

    const spread = 1 - Math.exp(-(age - FLASH_SECONDS) * 4.2);
    const ring = radius * (1.05 + spread * 1.5);
    const ringLeft = 1 - age / RING_SECONDS;
    const steps = ringLeft > 0 ? Math.round(ring * 6) : 0;

    for (let i = 0; i < steps; i++) {
        if (bayer(i, i >> 2) > ringLeft) continue;

        const angle = i / ring / 6;
        const turn = angle * Math.PI * 2;
        fill(x + Math.cos(turn) * ring, y + Math.sin(turn) * ring, 1, 1, i % 3 ? '#ffe0bf' : '#ffffff');
    }

    for (const { angle, reach, size, spin, color } of shards) {
        const left = size * (1 - age / SHARD_SECONDS);

        if (left <= 0) continue;

        const out = reach * radius * (0.5 + spread * 0.95);

        fill(
            x + Math.cos(angle) * out,
            y + Math.sin(angle) * out + age * age * 30,
            Math.ceil(left),
            Math.max(1, Math.ceil(left * Math.abs(Math.cos(age * spin)))),
            color,
        );
    }
}

const CONFETTI = ['#ff7a3d', '#ffffff', '#ffd76a', '#93bdfb', '#ffa368'];

const CONFETTI_SECONDS = 3.2;

/** What the crew throws into the air when it catches the probe, `age` seconds after the catch. */
export function drawConfetti(paint: Paint, x: number, ground: number, age: number) {
    if (age > CONFETTI_SECONDS) return;

    for (let i = 0; i < 110; i++) {
        // Spread by the golden angle, so that every catch looks alike and no two pieces fly together.
        const turn = (i * 0.618) % 1;
        const lift = 46 + ((i * 7) % 40);
        const height = 18 + lift * age - 26 * age * age;

        if (height < 0) continue;

        const drift = (turn - 0.5) * 92 * (1 - Math.exp(-age * 1.6)) + Math.sin(age * 5 + i) * 2;
        const color = CONFETTI[i % CONFETTI.length];
        paint(x + drift, ground - height, color);

        if (Math.sin(age * 9 + i) > 0) paint(x + drift + 1, ground - height, color);
    }
}
