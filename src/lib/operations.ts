import { shaded, CHANGED, INK } from './acts';
import type { Art, Pixel } from './cargo';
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

const OPERATIONS = new Map([['cloudflare', outage]]);

/** What a visitor can do with a job's number or a project's picture, where there is something to do. */
export const operationFor = (id: string, art: Art, calm = false) => OPERATIONS.get(id)?.(art, calm);
