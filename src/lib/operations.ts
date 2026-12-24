import { chartOf, shaded, CHANGED, INK, type Act } from './acts';
import type { Art, Pixel } from './picture';
import { gsap } from './gsap';

type Place = { x: number; y: number };

/**
 * What a visitor can do with a picture. It is a function of the time in seconds, and whatever happens, the picture ends
 * up complete again.
 */
export type Operation = {
    /** Starts it, at a place in the picture's own pixels if somebody has pointed at one. */
    press: (now: number, at?: Place) => void;
    /** What the picture draws for one of its pixels, like an `Act`. */
    show: (pixel: Pixel, now: number) => Pixel[];
    isBusy: (now: number) => boolean;
    /** Whoever drags across the picture does it all along the way. */
    sweeps?: boolean;
};

/** `calm` leaves out everything that flies, for visitors who have asked for less motion. */
type Operate = (art: Art, calm: boolean) => Operation;

const { clamp, interpolate } = gsap.utils;

const clamp01 = clamp(0, 1);

const smooth = gsap.parseEase('power2.inOut');

/** A number from 0 to 1 that always belongs to the same pixel. */
const chanceOf = ({ x, y }: Place) => Math.abs((Math.sin(x * 12.9898 + y * 78.233) * 43758.5453) % 1);

/** 510 pixels, one for each event in a thousand that is left without compaction. */
const WITHOUT = [
    '.....#############................###........#####...........###.....',
    '.....#############...............####.......#######..........##......',
    '.....############...............#####......###...###........###......',
    '.....####......................######......##.....##.......###.......',
    '.....####....................####.###.....###.....###......###.......',
    '.....####...................####..###.....###......##.....###........',
    '.....####..................####...###.....###......##.....###........',
    '.....####..................###...####.....###......##....###.........',
    '.....####.####..............#....####......##.....###....###.........',
    '.....###########.................####......###...###....###..........',
    '.....#############...............####.......########....###..........',
    '.....###......####...............####.......#######....###...........',
    '...............####..............####..........##......###...........',
    '................###..............####.................###......##....',
    '................###..............####.................###....######..',
    '................###..............####................###....########.',
    '................###..............####................##....###....###',
    '................###..............####...............###....##......##',
    '...............####..............####...............##.....##......##',
    '..............####...............####..............###.....##......##',
    '.............####................####..............##......##......##',
    '............#####................####.............###......##......##',
    '..........######.................####.............##.......###....###',
    '......########................###########........###........###..####',
    '.....#######.................############........##.........########.',
    '......###....................############.......###...........#####..',
];

/** When each part of the outage begins, in seconds: the loss, what is left of the number, and the way back. */
const OUTAGE = { closes: 0.3, returns: 3.1, refills: 0.3, over: 1.2 };

/** From left to right, so that no pixel has to cross the whole number on its way into another one. */
const along = (a: Pixel, b: Pixel) => a.x - b.x || a.y - b.y;

/** Without compaction 260 of the 770 events are lost, and the other 510 only make up 51%. */
const outage: Operate = (art, calm) => {
    const kept = art.pixels.filter(({ color }) => color !== CHANGED).toSorted(along);

    const left = shaded({
        ...art,
        pixels: WITHOUT.flatMap((row, y) =>
            Array.from(row).flatMap((cell, x) => (cell === '#' ? [{ x: x - art.width / 2, y, color: INK }] : [])),
        ),
    }).pixels.toSorted(along);

    const goals = new Map(kept.map((pixel, i) => [pixel, left[i]]));
    let began = -Infinity;
    let returns = 0;

    return {
        press: (now) => {
            const age = now - began;

            if (age > returns + OUTAGE.over) {
                began = now;
                returns = OUTAGE.returns;
            } else if (age > OUTAGE.closes + 0.8) {
                returns = Math.min(returns, age);
            }
        },
        isBusy: (now) => now - began < returns + OUTAGE.over,
        show: (pixel, now) => {
            const age = now - began;
            const back = age - returns;

            if (age < 0 || back >= OUTAGE.over) return [pixel];

            const chance = chanceOf(pixel);
            const goal = goals.get(pixel);

            if (goal) {
                const lag = ((pixel.x + art.width / 2) / art.width) * 0.2;

                const share = calm
                    ? Number(back < 0)
                    : smooth(clamp01((age - OUTAGE.closes - lag) / 0.55)) - smooth(clamp01((back - lag) / 0.55));

                return [
                    {
                        x: interpolate(pixel.x, goal.x, share),
                        y: interpolate(pixel.y, goal.y, share),
                        color: share > 0.5 ? goal.color : pixel.color,
                    },
                ];
            }

            if (calm) return back < 0 ? [] : [pixel];

            if (back > 0) {
                const landed = (back - OUTAGE.refills - chance * 0.35) / 0.5;

                return landed > 0 ? [{ ...pixel, y: pixel.y - (1 - Math.min(1, landed) ** 2) * 26 }] : [];
            }

            const fallen = (age - chance * 0.25) / 0.7;

            if (fallen > 0.5 && (fallen - 0.5) * 2 > chanceOf({ x: pixel.y, y: pixel.x })) return [];

            return [{ ...pixel, y: pixel.y + Math.max(0, fallen) ** 2 * 34 }];
        },
    };
};

/** How long an answer takes, which is the number itself, and how long the other calls take one after the other. */
const QUEUE = { answers: 0.15, joins: 0.3, serves: 0.75, leaves: 0.25, below: 3 };

/** Every request is answered within 150 ms, while its other call waits for its turn in a queue below. */
const queue: Operate = (art, calm) => {
    const order = new Map(art.pixels.toSorted(along).map((pixel, i) => [pixel, i / art.pixels.length]));

    const last = art.pixels.at(-1);
    let calls: { asked: number; served: number }[] = [];

    const waiting = (now: number) =>
        calls.flatMap(({ asked, served }, i): Pixel[] => {
            const joined = clamp01((now - asked - QUEUE.answers) / QUEUE.joins);
            const leaves = clamp01((now - served) / QUEUE.leaves);

            if (joined === 0 || leaves === 1) return [];

            const ahead = calls
                .slice(0, i)
                .reduce((sum, call) => sum + 1 - smooth(clamp01((now - call.served) / QUEUE.leaves)), 0);

            const slot = {
                x: (ahead % art.width) - art.width / 2,
                y: art.height + QUEUE.below + Math.floor(ahead / art.width) * 1.5,
            };

            const share = calm ? 1 : smooth(joined);

            return [
                {
                    x: interpolate(art.width / 2 - 1, slot.x, share),
                    y: interpolate(art.height - 1, slot.y, share) + (calm ? 0 : leaves ** 2 * 3),
                    color: CHANGED,
                },
            ];
        });

    return {
        press: (now) => {
            calls = calls.filter(({ served }) => now - served < QUEUE.leaves);
            const free = now + QUEUE.answers + QUEUE.joins + 0.35;
            calls.push({ asked: now, served: Math.max(free, (calls.at(-1)?.served ?? 0) + QUEUE.serves) });
        },
        isBusy: (now) => calls.some(({ served }) => now - served < QUEUE.leaves),
        show: (pixel, now) => {
            const age = (now - (calls.at(-1)?.asked ?? -Infinity)) / QUEUE.answers - (order.get(pixel) ?? 0);

            const own = age > 0 && age < 0.25 ? { ...pixel, color: CHANGED } : pixel;

            return pixel === last ? [own, ...waiting(now)] : [own];
        },
    };
};

/** The colour of the line that checks, which is that of the signs. */
const CHECKS = 'rgb(255 207 64)';

/** How far wrong edits scatter, how many of them there are at once, and how long one check of all 5,000 edits takes. */
const EDITS = { reach: 17, count: 70, lands: 0.2, check: 1, drops: 0.55 };

/** Wrong edits land on the number. One check of all 5,000 takes a second and throws out every one of them. */
const spoil: Operate = (art, calm) => {
    let wrong: { pixel: Pixel; from: Place; thrown: number; caught: number }[] = [];

    let began = -Infinity;
    let ends = -Infinity;
    const last = art.pixels.at(-1);
    const across = ({ x }: Place) => (x + art.width / 2) / art.width;

    const seen = (now: number) =>
        wrong.flatMap(({ pixel, from, thrown, caught }): Pixel[] => {
            const landed = calm ? 1 : clamp01((now - thrown) / EDITS.lands);
            const dropped = (now - caught) / EDITS.drops;

            if (dropped >= 1 || (calm && dropped > 0)) return [];

            return [
                {
                    x: interpolate(from.x, pixel.x, landed),
                    y: interpolate(from.y, pixel.y, landed) + Math.max(0, dropped) ** 2 * art.height * 0.8,
                    color: CHANGED,
                },
            ];
        });

    return {
        press: (now, at = { x: (Math.random() - 0.5) * art.width * 0.8, y: art.height / 2 }) => {
            const away = (pixel: Pixel) => Math.hypot(pixel.x - at.x, pixel.y - at.y) * (0.4 + Math.random());

            const hit = art.pixels
                .map((pixel) => ({ pixel, off: away(pixel) }))
                .toSorted((a, b) => a.off - b.off)
                .slice(0, EDITS.count)
                .map(({ pixel }) => pixel);

            if (now >= ends) [began, wrong] = [now + EDITS.lands, []];

            for (const pixel of hit) {
                const passes = began + across(pixel) * EDITS.check;

                const late = Math.max(0, Math.ceil((now + EDITS.lands - passes) / EDITS.check));

                wrong.push({ pixel, from: at, thrown: now, caught: passes + late * EDITS.check });
                ends = Math.max(ends, began + (late + 1) * EDITS.check + EDITS.drops);
            }
        },
        isBusy: (now) => now < ends,
        show: (pixel, now) => {
            if (now >= ends) return [pixel];

            const checked = now < ends - EDITS.drops && now > began ? ((now - began) % EDITS.check) / EDITS.check : -1;

            const off = (checked - across(pixel)) * art.width;
            const own = off >= 0 && off < 3 ? { ...pixel, color: CHECKS } : pixel;

            return pixel === last ? [own, ...seen(now)] : [own];
        },
    };
};

/** The logo is six tiles wide and six tall, and a tile takes nine pixels with the gap beside it. */
const TILE = 9;

/** How long the tiles stay away after the last hit, how one after the other comes back, and the look at all of them after that. */
const RESTORE = { waits: 0.8, each: 0.08, flies: 0.4, compares: 0.6, lost: 5 };

/** Tiles that somebody has knocked out come back to exactly where they were, and then every tile is compared. */
const restore: Operate = (art, calm) => {
    const tileOf = ({ x, y }: Place) => Math.floor(y / TILE) * 6 + Math.floor((x + art.width / 2) / TILE);

    const tiles = [...new Set(art.pixels.map(tileOf))];
    const gone = new Map<number, { left: number; back: number }>();
    let whole = -Infinity;

    const isIn = (tile: number, now: number) => now >= (gone.get(tile)?.back ?? -Infinity) + RESTORE.flies;

    return {
        sweeps: true,
        press: (now, at) => {
            const there = tiles.filter((tile) => isIn(tile, now));

            const hit = at
                ? there.filter((tile) => tile === tileOf(at))
                : gsap.utils.shuffle([...there]).slice(0, RESTORE.lost);

            if (!hit.length) return;

            for (const tile of hit) gone.set(tile, { left: now, back: Infinity });

            const missing = tiles.filter((tile) => (gone.get(tile)?.back ?? -Infinity) > now);

            for (const [i, tile] of missing.entries()) {
                const { left } = gone.get(tile) ?? { left: now };
                gone.set(tile, { left, back: now + RESTORE.waits + i * RESTORE.each });
            }

            whole = now + RESTORE.waits + (missing.length - 1) * RESTORE.each + RESTORE.flies;
        },
        isBusy: (now) => now < whole + RESTORE.compares,
        show: (pixel, now) => {
            const tile = tileOf(pixel);
            const times = gone.get(tile);
            const compared = ((now - whole) / RESTORE.compares) * 1.15 - tile / 36;

            if (compared > 0 && compared < 0.15 && now < whole + RESTORE.compares) return [{ ...pixel, color: INK }];

            if (!times || isIn(tile, now)) return [pixel];

            const back = (now - times.back) / RESTORE.flies;

            if (calm) return back > 0 ? [pixel] : [];

            const side = chanceOf({ x: tile, y: times.left % 7 }) - 0.5;

            if (back > 0) {
                const away = (1 - back) ** 2;

                return [{ x: pixel.x + side * away * 40, y: pixel.y - away * 46, color: pixel.color }];
            }

            const age = now - times.left;

            if (age > 0.75) return [];

            return [{ ...pixel, x: pixel.x + side * age * 60, y: pixel.y + age * -18 + age ** 2 * 150 }];
        },
    };
};

/** How the probe follows a hand, and how long after that it goes back to where it hangs in the drawing. */
const FLIGHT = { follows: 0.12, stays: 2.4, returns: 0.9 };

/** The probe goes to any moment of its flight. */
const fly: Operate = (art, calm) => {
    const chart = chartOf(art);
    let from = chart.hangs;
    let to = chart.hangs;
    let moved = -Infinity;

    const columnAt = (now: number) => {
        const age = now - moved;
        const goes = calm ? Number(age >= 0) : clamp01(age / FLIGHT.follows);

        const returns = calm ? Number(age > FLIGHT.stays) : smooth(clamp01((age - FLIGHT.stays) / FLIGHT.returns));

        return interpolate(interpolate(from, to, goes), chart.hangs, returns);
    };

    return {
        press: (now, at) => {
            from = columnAt(now);
            to = clamp(0, art.width - 1, (at?.x ?? 0) + art.width / 2);
            moved = now;
        },
        isBusy: (now) => now - moved < FLIGHT.stays + FLIGHT.returns,
        show: (pixel, now) =>
            now - moved < FLIGHT.stays + FLIGHT.returns ? chart.showAt(pixel, Math.round(columnAt(now))) : [pixel],
    };
};

/** Lets the act of a picture play once more. */
const replay =
    (act: Act, lasts: number): Operate =>
    (_, calm) => {
        let began = -Infinity;

        return {
            press: (now) => (began = now),
            isBusy: (now) => !calm && now - began < lasts,
            show: (pixel, now) => act(pixel, Math.min(1, (now - began) / lasts)),
        };
    };

const COIN = { turns: 3, lasts: 1.5 };

/** The coin spins on its edge and comes to rest the way it was. */
const spin: Operate = (_, calm) => {
    let began = -Infinity;

    return {
        press: (now) => (began = now),
        isBusy: (now) => !calm && now - began < COIN.lasts,
        show: (pixel, now) => {
            const share = clamp01((now - began) / COIN.lasts);
            const width = Math.cos((1 - (1 - share) ** 2) * COIN.turns * Math.PI * 2);
            const isBack = width < 0;

            return [
                {
                    x: Math.round(pixel.x * Math.abs(width)) * (isBack ? -1 : 1),
                    y: pixel.y - Math.round(Math.sin(share * Math.PI) * 5),
                    color: Math.abs(width) < 0.25 ? INK : pixel.color,
                },
            ];
        },
    };
};

const FIZZ = { shakes: 0.7, lasts: 2.4, drops: 90, colors: ['rgb(255 226 122)', INK, 'rgb(94 233 181)'] };

/** What has come out of the can so many seconds after somebody took it. */
const spray = (age: number) =>
    Array.from({ length: FIZZ.drops }, (_, i): Pixel[] => {
        const chance = chanceOf({ x: i, y: 7 });
        const flown = age - FIZZ.shakes - (i / FIZZ.drops) * 0.7;

        if (flown <= 0 || flown > 0.9) return [];

        return [
            {
                x: Math.round((chance - 0.5) * 50 * flown),
                y: Math.round(2 - (52 + chanceOf({ x: 3, y: i }) * 34) * flown + 88 * flown ** 2),
                color: FIZZ.colors[i % FIZZ.colors.length],
            },
        ];
    }).flat();

/** Whoever shakes the can has to live with what comes out of it. */
const fizz: Operate = (art, calm) => {
    let began = -Infinity;
    const last = art.pixels.at(-1);

    return {
        press: (now) => (began = now),
        isBusy: (now) => !calm && now - began < FIZZ.lasts,
        show: (pixel, now) => {
            const age = now - began;
            const shaken = age < FIZZ.shakes ? Math.round(Math.sin(age * 55) * 2.4) : 0;
            const own = { ...pixel, x: pixel.x + shaken, y: pixel.y + (shaken > 1 ? -1 : 0) };

            return pixel === last ? [own, ...spray(age)] : [own];
        },
    };
};

const OPERATIONS = new Map([
    ['cloudflare', outage],
    ['check24', queue],
    ['4process', spoil],
    ['aqt-sync', restore],
    ['bettergaming', spin],
    ['griffin-energy', fizz],
    ['frontiers-to-space', fly],
]);

/** Seconds that the acts take which a visitor can only play once more. */
const REPLAYS = 2.4;

/** What a visitor can do with a job's number or a project's picture. */
export const operationFor = (id: string, art: Art, act: Act, calm = false) =>
    (OPERATIONS.get(id) ?? replay(act, REPLAYS))(art, calm);
