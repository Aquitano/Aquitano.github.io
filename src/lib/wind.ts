import { gsap } from './gsap';
import type { Point } from './world';

/** Seconds in which a gust gets up, how long it keeps on, and until it has died down. */
const GUST = { rises: 0.09, holds: 0.16, falls: 1.25 };

/** As many gusts can blow at once. */
export const GUSTS = 3;

/** How far a gust reaches, as a share of the screen's longer side. */
const REACHES = 0.34;

const { clamp } = gsap.utils;

const clamp01 = clamp(0, 1);

const smooth = gsap.parseEase('sine.inOut');

let gusts: (Point & { began: number })[] = [];

const strengthAt = (age: number) =>
    clamp01(age / GUST.rises) * (1 - smooth(clamp01((age - GUST.rises - GUST.holds) / GUST.falls)));

const lasts = GUST.rises + GUST.holds + GUST.falls;

let parted: (Point & { strength: number }) | undefined;

/** Something flies through the clouds there, in CSS pixels, and holds them apart until it is somewhere else. */
export const part = (at: typeof parted) => (parted = at);

export const letBlow = ({ x, y }: Point) => {
    gusts = [{ x, y, began: gsap.ticker.time }, ...gusts].slice(0, GUSTS);
};

/** Every gust there is right now, in CSS pixels, and how strong it is, from 0 to 1. */
export const gustsNow = () => {
    const { time } = gsap.ticker;

    if (gusts.length) gusts = gusts.filter(({ began }) => time - began < lasts);

    const blowing = gusts.map(({ x, y, began }) => ({ x, y, strength: strengthAt(time - began) }));

    return parted ? [parted, ...blowing].slice(0, GUSTS) : blowing;
};

/** Whether a gust blows that changes from one frame to the next. */
export const isGusty = () => gusts.some(({ began }) => gsap.ticker.time - began < lasts);

/** Which way a gust pushes what is there, and how hard, at most one unit long. */
export const pushedBy = (gust: Point, { x, y }: Point): Point => {
    const away = { x: x - gust.x, y: y - gust.y };
    const far = Math.max(1, Math.hypot(away.x, away.y));
    const reach = Math.max(window.innerWidth, window.innerHeight) * REACHES;
    const push = clamp01(1 - far / reach) ** 0.7;

    return { x: (away.x / far) * push, y: (away.y / far) * push };
};
