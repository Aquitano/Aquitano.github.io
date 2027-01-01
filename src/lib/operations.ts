import { chartOf, INK, TILE, tileOf, type Act } from './acts';
import { clamp01, gsap } from './gsap';
import type { Art, Pixel } from './picture';
import { chanceOf } from './pixels';
import type { Point } from './world';

/**
 * What a visitor can do with a picture. It is a function of the time in seconds, and whatever happens, the picture ends
 * up complete again.
 */
export type Operation = {
    /** Starts it, at a place in the picture's own pixels if somebody has pointed at one, and says whether anything comes
     *  of it. */
    press: (now: number, at?: Point) => boolean;
    /** What the picture draws for one of its pixels, like an `Act`. */
    show: (pixel: Pixel, now: number) => Pixel[];
    isBusy: (now: number) => boolean;
    /** Whoever drags across the picture does it all along the way. */
    sweeps?: boolean;
};

/** `calm` leaves out everything that flies, for visitors who have asked for less motion. */
type Operate = (art: Art, calm: boolean) => Operation;

const { clamp, interpolate } = gsap.utils;

const smooth = gsap.parseEase('power2.inOut');

/** How long the tiles stay away after the last hit, how one after the other comes back, and the look at all of them after that. */
const RESTORE = { waits: 0.8, each: 0.08, flies: 0.4, compares: 0.6, lost: 5 };

/** Tiles that somebody has knocked out come back to exactly where they were, and then every tile is compared. */
const restore: Operate = (art, calm) => {
    const tiles = [...new Set(art.pixels.map((pixel) => tileOf(art.width, pixel)))];
    const gone = new Map<number, { left: number; back: number }>();
    let whole = -Infinity;

    /** The logo has gaps, and whoever clicks on one of them means the tile beside it. */
    const nearest = ({ x, y }: Point) => {
        const distanceTo = (tile: number) =>
            Math.hypot(((tile % 6) + 0.5) * TILE - art.width / 2 - x, (Math.floor(tile / 6) + 0.5) * TILE - y);

        return tiles.toSorted((a, b) => distanceTo(a) - distanceTo(b))[0];
    };

    const isIn = (tile: number, now: number) => now >= (gone.get(tile)?.back ?? -Infinity) + RESTORE.flies;

    return {
        sweeps: true,
        press: (now, at) => {
            const there = tiles.filter((tile) => isIn(tile, now));

            const hit = at
                ? there.filter((tile) => tile === nearest(at))
                : gsap.utils.shuffle([...there]).slice(0, RESTORE.lost);

            if (!hit.length) return false;

            for (const tile of hit) gone.set(tile, { left: now, back: Infinity });

            const missing = tiles.filter((tile) => (gone.get(tile)?.back ?? -Infinity) > now);

            for (const [i, tile] of missing.entries()) {
                const { left } = gone.get(tile) ?? { left: now };
                gone.set(tile, { left, back: now + RESTORE.waits + i * RESTORE.each });
            }

            whole = now + RESTORE.waits + (missing.length - 1) * RESTORE.each + RESTORE.flies;

            return true;
        },
        isBusy: (now) => now < whole + RESTORE.compares,
        show: (pixel, now) => {
            const tile = tileOf(art.width, pixel);
            const times = gone.get(tile);
            const compared = ((now - whole) / RESTORE.compares) * 1.15 - tile / 36;

            if (compared > 0 && compared < 0.15 && now < whole + RESTORE.compares) return [{ ...pixel, color: INK }];

            if (!times || isIn(tile, now)) return [pixel];

            const back = (now - times.back) / RESTORE.flies;

            if (calm) return back > 0 ? [pixel] : [];

            const side = chanceOf(tile, times.left % 7) - 0.5;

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

            return true;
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
            press: (now) => {
                began = now;

                return true;
            },
            isBusy: (now) => !calm && now - began < lasts,
            show: (pixel, now) => act(pixel, Math.min(1, (now - began) / lasts)),
        };
    };

const COIN = { turns: 3, lasts: 1.5 };

/** The coin spins on its edge and comes to rest the way it was. */
const spin: Operate = (_, calm) => {
    let began = -Infinity;

    return {
        press: (now) => {
            began = now;

            return true;
        },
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
        const chance = chanceOf(i, 7);
        const flown = age - FIZZ.shakes - (i / FIZZ.drops) * 0.7;

        if (flown <= 0 || flown > 0.9) return [];

        return [
            {
                x: Math.round((chance - 0.5) * 50 * flown),
                y: Math.round(2 - (52 + chanceOf(3, i) * 34) * flown + 88 * flown ** 2),
                color: FIZZ.colors[i % FIZZ.colors.length],
            },
        ];
    }).flat();

/** Whoever shakes the can has to live with what comes out of it. */
const fizz: Operate = (art, calm) => {
    let began = -Infinity;
    const last = art.pixels.at(-1);

    return {
        press: (now) => {
            began = now;

            return true;
        },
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
    ['aqt-sync', restore],
    ['bettergaming', spin],
    ['griffin-energy', fizz],
    ['frontiers-to-space', fly],
]);

/** Seconds that the acts take which a visitor can only play once more. */
const REPLAYS = 2.4;

/** What a visitor can do with a project's picture. */
export const operationFor = (id: string, art: Art, act: Act, calm = false) =>
    (OPERATIONS.get(id) ?? replay(act, REPLAYS))(art, calm);
