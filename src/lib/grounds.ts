import { bayer } from './balloon';
import { gsap, prefersReducedMotion } from './gsap';
import { isWater, sheetOver } from './town';
import type { Point } from './world';

type Paint = (x: number, y: number, color: string) => void;

/** Something that happens on a drawing for some seconds. */
type Scene = { began: number; lasts: number; draw: (paint: Paint, age: number) => void };

const still = prefersReducedMotion();

const FLOWERS = [
    ['#fff8dc', '#ffd76a'],
    ['#ff9d6c', '#ffd76a'],
    ['#ffd76a', '#ff8a4c'],
    ['#d9c8ff', '#ffd76a'],
];

/** How a flower grows, from the first shoot to the last. */
const GROWS = [
    ['.', 's'],
    ['s', 's'],
    ['l', 's', 's'],
    ['.p.', 'pmp', '.p.', '.s.', '.s.'],
];

const STEM = '#1c5f4e';

/** As many flowers can stand in one meadow, before the first of them make way for others. */
const MOST_FLOWERS = 40;

const SPRAY = ['#ffffff', '#deecff', '#bbd6fe'];

/** Seconds until a pebble hits the water, and until the last ring is gone. */
const PEBBLE = { falls: 0.2, from: 26, rings: 1.3 };

const FISH_UP = ['......aaa.', '....aaaea.', '...aaabba.', '..aaabba..', 'a.aabb....', 'aaaa......', '.aaa......'];

/** A fish that leaps to the right: on its way up, level, and back down. */
const FISH = [FISH_UP, ['a...aaaa..', 'aa.aaaaea.', '.aaabbbbaa', 'aa.abbbba.', 'a...aaaa..'], FISH_UP.toReversed()];

const FISH_COLORS = new Map([
    ['a', '#2b67e4'],
    ['b', '#ffffff'],
    ['e', '#1b2140'],
]);

/** How wide the wave is that the wind makes in the wheat. */
const CREST = 20;

/** As many gusts at one place leave a circle in the wheat, and how close to each other they have to be. */
const CIRCLE = { gusts: 3, within: 14 };

/** Its rings, each from its middle to its edge in pixels of the drawing, and the small ones beside it. */
const RINGS = [
    { x: 0, from: 0, to: 6 },
    { x: 0, from: 11, to: 15 },
    { x: 0, from: 21, to: 24 },
    { x: -34, from: 0, to: 5 },
    { x: 34, from: 0, to: 5 },
    { x: -44, from: 0, to: 2.5 },
    { x: 44, from: 0, to: 2.5 },
];

/** Every fourth pebble hits one. */
const FISH_EVERY = 4;

const LEAPS = { after: 0.55, seconds: 1, far: 34, high: 24 };

/** Rows above a drawing that something can fly up to from it. */
const HEADROOM = 40;

/** A canvas that lies over a drawing for whatever happens on it, and is only drawn on while something does. */
const createStage = (image: HTMLImageElement) => {
    const sheet = sheetOver(image);
    let scenes: Scene[] = [];

    if (sheet) {
        const { canvas } = sheet;
        const own = canvas.height;
        canvas.height += HEADROOM;
        canvas.style.top = `${(-HEADROOM / own) * 100}%`;
        canvas.style.height = `${(canvas.height / own) * 100}%`;
    }

    const paint: Paint = (x, y, color) => {
        if (!sheet) return;

        sheet.ctx.fillStyle = color;
        sheet.ctx.fillRect(Math.round(x), Math.round(y) + HEADROOM, 1, 1);
    };

    const draw = (time: number) => {
        sheet?.ctx.clearRect(0, 0, sheet.canvas.width, sheet.canvas.height);
        scenes = scenes.filter(({ began, lasts }) => time - began < lasts);

        for (const { began, draw: drawScene } of scenes) drawScene(paint, time - began);

        if (!scenes.length) gsap.ticker.remove(draw);
    };

    return {
        canvas: sheet?.canvas,
        play: (lasts: number, drawScene: Scene['draw']) => {
            if (still) return;

            if (!scenes.length) gsap.ticker.add(draw);

            scenes.push({ began: gsap.ticker.time, lasts, draw: drawScene });
        },
    };
};

/** The place of a point on the screen in a drawing, in pixels of that. */
export const placeIn = (image: HTMLImageElement, { x, y }: Point): Point => {
    const box = image.getBoundingClientRect();

    return {
        x: Math.floor(((x - box.left) / box.width) * image.naturalWidth),
        y: Math.floor(((y - box.top) / box.height) * image.naturalHeight),
    };
};

/** The place of a pixel of a drawing on the screen, in CSS pixels. */
export const placeOf = (image: HTMLImageElement, { x, y }: Point): Point => {
    const box = image.getBoundingClientRect();

    return {
        x: box.left + ((x + 0.5) / image.naturalWidth) * box.width,
        y: box.top + ((y + 0.5) / image.naturalHeight) * box.height,
    };
};

/** A landscape that somebody can touch: what is at a place in it, and what grows and moves there. */
export async function createGround(image: HTMLImageElement) {
    await image.decode();
    const { naturalWidth: width, naturalHeight: height } = image;
    const copy = new OffscreenCanvas(width, height).getContext('2d', { willReadFrequently: true });
    copy?.drawImage(image, 0, 0);
    const data = copy?.getImageData(0, 0, width, height).data;
    const meadow = sheetOver(image);
    const { canvas: stage, play } = createStage(image);
    let flowers: Point[] = [];
    let pebbles = 0;
    let gusts: Point[] = [];

    if (!data || !meadow) return undefined;

    const colorAt = ({ x, y }: Point) => {
        const i = (Math.floor(y) * width + Math.floor(x)) * 4;
        const isIn = x >= 0 && y >= 0 && x < width && y < height && data[i + 3] > 0;

        return isIn ? { red: data[i], green: data[i + 1], blue: data[i + 2] } : undefined;
    };

    const isRiver = (at: Point) => {
        const color = colorAt(at);

        return color !== undefined && isWater(color.red, color.green, color.blue);
    };

    /** The reflections on the river are not blue, but there is blue close below them. */
    const isWet = ({ x, y }: Point) => [0, 1, 2, 3, 4, 5].some((down) => isRiver({ x, y: y + down }));

    const isWheat = (at: Point) => {
        const color = colorAt(at);

        return color !== undefined && color.red > 185 && color.red > color.green && color.blue < 150;
    };

    const isMeadow = (at: Point) => {
        const color = colorAt(at);

        return color !== undefined && color.green > color.red && color.green >= color.blue;
    };

    const plant = (at: Point, rows: string[], [petal, middle]: string[]) => {
        const { ctx } = meadow;
        ctx.clearRect(at.x - 1, at.y - 4, 3, 5);

        for (const [j, row] of rows.entries()) {
            for (const [i, key] of Array.from(row).entries()) {
                if (key === '.') continue;

                ctx.fillStyle = key === 'p' ? petal : key === 'm' ? middle : key === 'l' ? '#8fd068' : STEM;
                ctx.fillRect(at.x + i - Math.floor(row.length / 2), at.y - rows.length + 1 + j, 1, 1);
            }
        }
    };

    /** Lays the wheat down in rings, which nobody has seen anybody do. */
    const layCircle = (at: Point) => {
        for (let y = at.y - 10; y <= at.y + 10; y++) {
            for (let x = at.x - 50; x <= at.x + 50; x++) {
                const isDown = RINGS.some((ring) => {
                    const far = Math.hypot(x - at.x - ring.x, (y - at.y) * 2.7);

                    return far >= ring.from && far <= ring.to;
                });

                if (!isDown || !isWheat({ x, y })) continue;

                meadow.ctx.fillStyle = bayer(x, y) < 0.4 ? '#8f5a24' : '#a96f2b';
                meadow.ctx.fillRect(x, y, 1, 1);
            }
        }
    };

    return {
        isSolid: (at: Point) => colorAt(at) !== undefined,
        isWet,
        isWheat,
        isMeadow,
        /** The meadow in this light, for what has grown in it. */
        shade: (light: number) => (meadow.canvas.style.filter = `brightness(${light.toFixed(2)})`),
        /** A flower comes up there and stays. */
        grow: (at: Point) => {
            if (flowers.some(({ x, y }) => Math.abs(x - at.x) < 3 && Math.abs(y - at.y) < 5)) return;

            flowers.push(at);

            if (flowers.length > MOST_FLOWERS) {
                const [first] = flowers;
                meadow.ctx.clearRect(first.x - 1, first.y - 4, 3, 5);
                flowers = flowers.slice(1);
            }

            const colors = gsap.utils.random(FLOWERS);
            const shown = { step: still ? GROWS.length - 1 : 0 };
            plant(at, GROWS[shown.step], colors);

            if (still) return;

            gsap.to(shown, {
                step: GROWS.length - 1,
                duration: 0.8,
                delay: 0.5,
                ease: 'none',
                snap: 'step',
                onUpdate: () => plant(at, GROWS[shown.step], colors),
            });
        },
        /** Seeds fall there. */
        sow: (at: Point) =>
            play(0.7, (paint, age) => {
                for (let i = 0; i < 9; i++) {
                    const own = age * 2.4 - (i % 3) * 0.12;
                    const lands = { x: at.x + ((i * 7) % 15) - 7, y: at.y + ((i * 5) % 6) - 3 };

                    if (own < 0) continue;

                    paint(lands.x * own + at.x * (1 - own), lands.y - (own < 1 ? (1 - own ** 2) * 14 : 0), '#ffe9a8');
                }
            }),
        /** A pebble drops into the river there. The rings get as far as the banks. */
        throwPebble: (at: Point) => {
            const hasFish = ++pebbles % FISH_EVERY === 0;
            const way = at.x > width / 2 ? -1 : 1;

            const drawRings: Scene['draw'] = (paint, age) => {
                for (const [ring, late] of [0, 0.16, 0.34].entries()) {
                    const own = (age - late) / PEBBLE.rings;

                    if (own <= 0 || own >= 1) continue;

                    const reach = 3 + (1 - (1 - own) ** 2) * (30 - ring * 5);
                    const steps = Math.ceil(reach * 7);

                    for (let i = 0; i < steps; i++) {
                        const turn = (i / steps) * Math.PI * 2;
                        const spot = { x: at.x + Math.cos(turn) * reach, y: at.y + Math.sin(turn) * reach * 0.3 };

                        if (bayer(Math.round(spot.x), Math.round(spot.y)) > (1 - own) * 0.95) continue;

                        if (isWet(spot)) paint(spot.x, spot.y, Math.sin(turn) < 0 ? '#ffffff' : '#93bdfb');
                    }
                }
            };

            const drawSpray: Scene['draw'] = (paint, age) => {
                for (let i = 0; i < 12; i++) {
                    const aside = ((i * 0.618) % 1) - 0.5;
                    const high = age * (62 + ((i * 7) % 26)) - age ** 2 * 170;

                    if (high > 0) paint(at.x + aside * age * 44, at.y - high, SPRAY[i % SPRAY.length]);
                }
            };

            play(PEBBLE.falls + PEBBLE.rings + 0.4, (paint, age) => {
                const falls = age / PEBBLE.falls;

                if (falls < 1) {
                    const high = (1 - falls ** 2) * PEBBLE.from;

                    for (const [x, y] of [
                        [0, 0],
                        [1, 0],
                        [0, 1],
                        [1, 1],
                    ])
                        paint(at.x + x, at.y - high + y, y ? '#7d88a8' : '#e4eaf6');

                    return;
                }

                drawRings(paint, age - PEBBLE.falls);
                drawSpray(paint, age - PEBBLE.falls);
            });

            if (!hasFish) return;

            play(LEAPS.after + LEAPS.seconds + PEBBLE.rings, (paint, age) => {
                const share = (age - LEAPS.after) / LEAPS.seconds;

                if (share < 0) return;

                if (share > 1) {
                    drawRings((x, y, color) => paint(x + way * LEAPS.far, y, color), age - LEAPS.after - LEAPS.seconds);

                    return;
                }

                const rows = FISH[share < 0.36 ? 0 : share < 0.64 ? 1 : 2];
                const high = (1 - (share * 2 - 1) ** 2) * LEAPS.high;

                for (const [j, row] of rows.entries()) {
                    for (const [i, key] of Array.from(row).entries()) {
                        const color = FISH_COLORS.get(key);
                        const across = way > 0 ? i : row.length - 1 - i;

                        if (color) paint(at.x + way * share * LEAPS.far + across - 5, at.y - high + j - 3, color);
                    }
                }
            });
        },
        /** The wind goes through the wheat in a ring that gets wider. */
        ripple: (at: Point) => {
            const near = gusts.filter(({ x, y }) => Math.hypot(x - at.x, y - at.y) < CIRCLE.within);
            gusts = near.length + 1 < CIRCLE.gusts ? [...gusts, at] : [];

            if (!gusts.length) layCircle(near[0]);

            // Water glitters at night, and wheat does not.
            if (stage) stage.style.filter = meadow.canvas.style.filter;

            play(1.5, (paint, age) => {
                const reach = age * 95;
                const left = 1 - age / 1.5;

                for (let y = Math.max(0, at.y - 34); y < Math.min(height, at.y + 34); y++) {
                    const half = Math.sqrt(Math.max(0, reach ** 2 - ((y - at.y) * 3.2) ** 2));

                    for (const side of [-1, 1]) {
                        for (let i = 0; i < CREST; i++) {
                            const spot = { x: Math.round(at.x + side * (half - i)), y };
                            const crest = Math.sin((i / CREST) * Math.PI) * left * 0.85;

                            if (half > i && bayer(spot.x, y) < crest && isWheat(spot))
                                paint(spot.x, y, i < CREST * 0.6 ? '#fff6cf' : '#c98a2e');
                        }
                    }
                }
            });
        },
    };
}

export type Ground = NonNullable<Awaited<ReturnType<typeof createGround>>>;
