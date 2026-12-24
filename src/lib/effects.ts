import { bayer } from './balloon';
import { gsap } from './gsap';
import { isBehindLetter } from './letters';
import type { Point } from './world';

type Paint = (x: number, y: number, color: string) => void;

type Print = (image: HTMLCanvasElement, x: number, y: number) => void;

/** Something that somebody has set off. `follows` is what it stays with when the page scrolls. */
type Effect = {
    began: number;
    lasts: number;
    follows?: { el: Element; top: number };
    draw: (paint: Paint, age: number, print: Print) => void;
};

const AIR = 'rgb(255 255 255 / 0.8)';

const PUFF = { seconds: 0.6, curls: 4, wide: 1.05 };

const { clamp } = gsap.utils;

const clamp01 = clamp(0, 1);

const settles = gsap.parseEase('power3.out');

/** Curls of air that fly apart where somebody has let the wind blow. */
const drawPuff = (at: Point): Effect['draw'] => {
    const turned = Math.random() * Math.PI;

    return (paint, age) => {
        const share = age / PUFF.seconds;
        const reach = 5 + settles(clamp01(share)) * 24;

        for (let curl = 0; curl < PUFF.curls; curl++) {
            const middle = turned + (curl / PUFF.curls) * Math.PI * 2;
            const own = reach * (0.8 + ((curl * 0.37) % 0.45));
            const steps = Math.ceil(own * PUFF.wide * 1.5);

            for (let i = 0; i <= steps; i++) {
                const along = i / steps;
                const turn = middle + along * PUFF.wide + share * 0.5;
                const out = own * (0.72 + along * 0.42);

                // It dissolves from its tail on, and its middle is two cells thick.
                if (share > 0.35 && along < (share - 0.35) * 1.7) continue;

                const spot = { x: at.x + Math.cos(turn) * out, y: at.y + Math.sin(turn) * out * 0.84 };
                paint(spot.x, spot.y, AIR);

                if (along > 0.35 && along < 0.85) paint(spot.x, spot.y + 1, AIR);
            }
        }
    };
};

const WAVES = { count: 3, apart: 0.24, crosses: 0.95 };

/** Arcs that leave a bell or an antenna to both sides, one after the other, up to `reach` cells away. */
const drawWaves =
    (at: Point, reach: number, color: string): Effect['draw'] =>
    (paint, age) => {
        for (let wave = 0; wave < WAVES.count; wave++) {
            const share = (age - wave * WAVES.apart) / WAVES.crosses;

            if (share <= 0 || share >= 1) continue;

            const own = 4 + share * reach;
            const steps = Math.ceil(own * 1.1);

            for (let i = 0; i <= steps; i++) {
                const turn = (i / steps - 0.5) * 1.15;

                if (bayer(i, wave) > (1 - share) * 1.5) continue;

                for (const side of [-1, 1])
                    paint(at.x + side * Math.cos(turn) * own, at.y + Math.sin(turn) * own, color);
            }
        }
    };

const ROCKET = { climbs: 0.75, high: 40, opens: 1.6, rays: 18, fuse: ['#fff3c4', '#ffb84d', '#ff7a3d'] };

const COLORS = [
    ['#ffffff', '#ffe48f', '#ffb84d'],
    ['#ffffff', '#ffd0c2', '#ff8a6c'],
    ['#ffffff', '#d5f7e4', '#8fe0b8'],
];

/** It climbs from there, and opens behind the letters if there are any. */
const drawRocket = (at: Point, high: number): Effect['draw'] => {
    const colors = gsap.utils.random(COLORS);

    return (paint, age) => {
        const climbed = settles(clamp01(age / ROCKET.climbs)) * high;

        if (age < ROCKET.climbs) {
            for (let i = 0; i < 9; i++) {
                const sways = i > 2 ? ((i * 7 + Math.floor(age * 24)) % 3) - 1 : 0;
                paint(at.x + sways, at.y - climbed + i, ROCKET.fuse[Math.min(2, Math.floor(i / 3))]);
            }

            return;
        }

        const own = age - ROCKET.climbs;
        const share = own / ROCKET.opens;
        const reach = (1 - Math.exp(-own * 4.2)) * 28;

        for (let ray = 0; ray < ROCKET.rays; ray++) {
            const turn = (ray / ROCKET.rays) * Math.PI * 2;
            const long = reach * (ray % 2 ? 0.74 : 1);
            const from = long * clamp01(share * 1.5 - 0.15);

            for (let out = Math.max(2, from); out <= long; out += 1) {
                const tip = (out - from) / Math.max(1, long - from);

                const spot = {
                    x: at.x + Math.cos(turn) * out,
                    y: at.y - high + Math.sin(turn) * out + (own * (out / 28)) ** 2 * 9,
                };

                if (bayer(Math.round(out), ray) > (1 - share) * 2.4 - (1 - tip) * 0.5) continue;

                if (!isBehindLetter(spot.x, spot.y))
                    paint(spot.x, spot.y, colors[tip > 0.85 ? 0 : share > 0.45 || tip < 0.35 ? 2 : 1]);
            }
        }
    };
};

const WINGS = [
    ['w...w', '.w.w.', '..w..'],
    ['.....', 'wwwww', '..w..'],
    ['.....', '.www.', 'w...w'],
];

/** Birds that come out of a tree and leave over the edge of the screen. */
const drawBirds = (at: Point): Effect['draw'] => {
    const way = Math.random() < 0.5 ? -1 : 1;

    return (paint, age) => {
        for (let i = 0; i < 5; i++) {
            const own = age - i * 0.09;

            if (own <= 0) continue;

            const spot = {
                x: at.x + way * (own * (22 + i * 5) + own ** 2 * 11),
                y: at.y - own * (24 + ((i * 11) % 13)) + Math.sin(own * 5 + i) * 2,
            };

            for (const [j, row] of WINGS[Math.floor(own * 11 + i) % 3].entries()) {
                for (const [k, key] of Array.from(row).entries()) {
                    const cell = { x: Math.round(spot.x) + k, y: Math.round(spot.y) + j };

                    if (key === 'w' && !isBehindLetter(cell.x, cell.y)) paint(cell.x, cell.y, '#26365f');
                }
            }
        }
    };
};

/** Steam from the whistle of the boat. */
const drawSteam =
    (at: Point): Effect['draw'] =>
    (paint, age) => {
        for (let puff = 0; puff < 4; puff++) {
            const own = (age - puff * 0.13) / 1.1;

            if (own <= 0 || own >= 1) continue;

            const radius = 1.5 + own * 3.5;
            const middle = { x: at.x - own * 8 + puff, y: at.y - settles(own) * 17 };

            for (let y = -radius; y <= radius; y++) {
                for (let x = -radius; x <= radius; x++) {
                    const spot = { x: Math.round(middle.x + x), y: Math.round(middle.y + y) };

                    if (Math.hypot(x, y) <= radius && bayer(spot.x, spot.y) < (1 - own) * 1.5)
                        paint(spot.x, spot.y, y > radius * 0.3 ? '#bbd6fe' : '#ffffff');
                }
            }
        }
    };

const RAIN = { lasts: 1.3, drops: 64, wide: 46, falls: 150, long: 5, color: '#dbe8ff' };

/** A shower from the lower side of the cloud. */
const drawRain =
    (at: Point): Effect['draw'] =>
    (paint, age) => {
        for (let drop = 0; drop < RAIN.drops; drop++) {
            const own = age - (drop / RAIN.drops) * RAIN.lasts;

            if (own <= 0) continue;

            const x = at.x + (((drop * 0.618) % 1) - 0.5) * RAIN.wide;
            const y = at.y + ((drop * 7) % 9) + RAIN.falls * own + 60 * own ** 2;

            for (let i = 0; i < RAIN.long; i++) if (!isBehindLetter(x, y - i)) paint(x, y - i, RAIN.color);
        }
    };

const RAINBOW = {
    colors: ['#ff6b6b', '#ffa552', '#ffe066', '#63d69a', '#5fb4ff', '#a98bff'],
    wide: 4,
    grows: 0.9,
    stays: 2.6,
    /** How thick it is while it stays, and in the steps in which it goes. */
    thick: [0.56, 0.38, 0.2, 0.08],
    goes: 0.14,
};

const RAINBOW_LASTS = RAINBOW.grows + RAINBOW.stays + RAINBOW.goes * 3;

/** The upper half of a ring from its left end on, whose feet dissolve, behind the letters that hang there right now. */
const dotsOf = (middle: Point, radius: number) =>
    Array.from({ length: (radius * 2 + 1) * radius }, (_, i) => {
        const [x, y] = [i % (radius * 2 + 1), Math.floor(i / (radius * 2 + 1))];
        const band = Math.floor((radius - Math.hypot(x - radius, radius - y)) / RAINBOW.wide);

        return { x, y, color: RAINBOW.colors[band], along: Math.atan2(radius - y, radius - x) / Math.PI };
    })
        .filter(({ x, y, color, along }) => color && bayer(x, y) < RAINBOW.thick[0] * Math.sin(along * Math.PI) * 3)
        .filter(({ x, y }) => bayer(x, y) < RAINBOW.thick[0])
        .filter(({ x, y }) => !isBehindLetter(middle.x - radius + x, middle.y - radius + y))
        .toSorted((a, b) => a.along - b.along);

const drawRainbow = (middle: Point, radius: number, grows: boolean): Effect['draw'] => {
    const dots = dotsOf(middle, radius);
    const canvas = Object.assign(document.createElement('canvas'), { width: radius * 2 + 1, height: radius });
    const ctx = canvas.getContext('2d');
    let drawn = 0;
    let gone = 0;

    const add = ({ x, y, color }: (typeof dots)[number]) => {
        if (!ctx) return;

        ctx.fillStyle = color;
        ctx.fillRect(x, y, 1, 1);
    };

    return (_, age, print) => {
        const share = grows ? age / RAINBOW.grows : 1;
        const step = Math.min(3, Math.max(0, Math.ceil((age - RAINBOW.grows - RAINBOW.stays) / RAINBOW.goes)));

        for (; drawn < dots.length && dots[drawn].along <= share; drawn++) add(dots[drawn]);

        if (step !== gone) {
            gone = step;
            ctx?.clearRect(0, 0, canvas.width, canvas.height);

            for (const dot of dots) if (bayer(dot.x, dot.y) < RAINBOW.thick[step]) add(dot);
        }

        print(canvas, middle.x - radius, middle.y - radius);
    };
};

/** Everything that somebody sets off and that is over by itself. All places are in cells. */
export function createEffects() {
    let effects: Effect[] = [];

    const add = (lasts: number, draw: Effect['draw'], el?: Element | null) => {
        const follows = el ? { el, top: el.getBoundingClientRect().top } : undefined;
        effects.push({ began: gsap.ticker.time, lasts, follows, draw });
    };

    return {
        isBusy: () => effects.length > 0,
        puff: (at: Point) => add(PUFF.seconds, drawPuff(at)),
        waves: (at: Point, reach: number, color: string, el?: Element | null) =>
            add(WAVES.crosses + WAVES.count * WAVES.apart, drawWaves(at, reach, color), el),
        /** The bang comes when it is up there. */
        rocket: (at: Point, room: number, el: Element | null, bang: () => void) => {
            add(ROCKET.climbs + ROCKET.opens, drawRocket(at, Math.min(ROCKET.high, room)), el);
            gsap.delayedCall(ROCKET.climbs, bang);
        },
        birds: (at: Point, el?: Element | null) => add(3.2, drawBirds(at), el),
        steam: (at: Point) => add(1.7, drawSteam(at)),
        rain: (at: Point, el?: Element | null) => add(RAIN.lasts + 1.2, drawRain(at), el),
        rainbow: (middle: Point, radius: number, grows: boolean, el?: Element | null) =>
            add(RAINBOW_LASTS, drawRainbow(middle, radius, grows), el),
        draw: (paint: Paint, cell: number, print: Print) => {
            const { time } = gsap.ticker;
            effects = effects.filter(({ began, lasts }) => time - began < lasts);

            for (const { began, follows, draw } of effects) {
                const moved = follows ? (follows.el.getBoundingClientRect().top - follows.top) / cell : 0;
                draw(
                    (x, y, color) => paint(x, y + moved, color),
                    time - began,
                    (image, x, y) => print(image, x, y + moved),
                );
            }
        },
    };
}
