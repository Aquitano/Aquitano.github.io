import { UPPER_RIGHT } from './balloon';
import { courseAt } from './course';
import { currentReading, flight } from './flight';
import { gsap, prefersReducedMotion } from './gsap';
import { whenCalm } from './opening';
import { boxOf, type Box } from './places';
import { view } from './view';

type Point = { x: number; y: number };

const { clamp, interpolate } = gsap.utils;

const clamp01 = clamp(0, 1);

const eased = (share: number) => share * share * (3 - 2 * share);

const between = ({ from, to }: { from: number; to: number }, at: number) => clamp01((at - from) / (to - from));

/** Seconds the sun takes to catch up with the pointer. */
const FOLLOWS = 0.35;

/**
 * The light of the sky and the moon follow the sun at an even speed, in heights of the screen per second, so that a quick
 * move does not turn day into night. An even speed also arrives, where slowing down all the way would look like a lag.
 */
const TRAILS = 0.6;

/** How far down the screen the sun is when dusk begins and when it is complete, and the same for the night. */
const SETS = { from: 0.34, to: 0.6 };

const DARKENS = { from: 0.66, to: 0.92 };

/** The radius of the sun as a share of the screen's width, and the least and the most of it in cells. */
const DISK = { share: 0.042, least: 14, most: 27 };

/** It never climbs into the header, whose links have to be read against the sky. */
const HIGHEST = 0.14;

/** How much of a screen a sun that nobody holds sinks into the fog, and after how much of the way to the page's cloud. */
const SINKS = { by: 0.16, until: 0.5 };

/** How much further the sun goes down at night, so that it is gone where there is no town in front of it. */
const DIPS = 0.3;

/** The moon waits until it is this dark. */
const DARK_ENOUGH = 0.3;

/** How high the moon stands at night, as a share of the screen. */
const MOON = { rises: 0.72, stands: 0.545 };

/** Share of the screen's width within which a word beside the sun already takes some of its light. */
const TOUCHES = 0.07;

/** How far the letters are from the middle of the sun when it begins to turn red and when it is all red, in its radius. */
const REDDENS = { from: 1.35, to: 1.1 };

/** The share of that distance for a sun that nobody holds. It can rest right below words without turning red. */
const ALONE = 0.76;

/** A word of cloud in CSS pixels, the rows of it that its letters take up, and how much of it the wind has left standing. */
type Veil = Box & { ink: Pick<Box, 'y' | 'height'>; holds: number };

/** Seconds the sky takes to follow when the sun goes behind a word or comes out again. */
const WARMS_IN = 0.7;

/** Seconds that the disk takes to turn red there. */
const REDDENS_IN = 0.12;

/** Seconds that the page has to stand still until that counts. Words fly past the sun, and its colour must not flicker. */
const STANDS = 0.12;

let behind = 0;

let reddened = 0;

/** How much of the disk and of the space around it is behind a word, as of when the page last stood still. */
const veiled = { near: 0, disk: 0 };

const page = { y: view.y, stands: 0 };

/** How far the sun was behind a word when the visitor left the first screen. */
let evening = 0;

/** How far the sun is behind one of the words, from 0 to 1. It counts from where a word is `from` pixels away. */
const covered = (sun: Point, words: Veil[], within: { from: number; to: number }) =>
    Math.max(
        0,
        ...words.map(({ x, y, width, height, holds }) => {
            const away = Math.hypot(
                Math.max(x - sun.x, 0, sun.x - x - width),
                Math.max(y - sun.y, 0, sun.y - y - height),
            );

            return eased(between(within, away)) * holds;
        }),
    );

const root = document.documentElement;

const hero = document.querySelector<HTMLElement>('[data-hero]');

const restingPlace = document.querySelector<HTMLElement>('[data-sun-rests]');

const lastPlace = document.querySelector<HTMLElement>('[data-sun-ends]');

const still = prefersReducedMotion();

/** Where the sun stands over the town when nobody holds it: below the words, where Hero.astro leaves room for it. */
const overTheTown = (): Point => {
    if (!restingPlace) return { x: view.width * 0.875, y: view.height * 0.25 };

    const { x, y } = boxOf(restingPlace);

    return { x, y };
};

/** Above the hills at the end, where SiteFooter.astro leaves room for it. The page brings it there. */
const overTheField = (): Point => {
    if (!lastPlace) return overTheTown();

    const { x, y } = boxOf(lastPlace);

    return { x, y };
};

const measureRadius = () => {
    const cell = parseFloat(getComputedStyle(root).getPropertyValue('--cell')) || 3;

    return clamp(DISK.least * cell, DISK.most * cell, view.width * DISK.share);
};

let radius = measureRadius();

/** This file hears of a new size before Sky.astro has measured the page again, so it waits for the frame that follows. */
const onceResized = (react: () => void) => window.addEventListener('resize', () => gsap.ticker.add(react, true, true));

onceResized(() => (radius = measureRadius()));

const header = document.querySelector<HTMLElement>('[data-header]');

const headerHeight = () => (header ? boxOf(header).height : 64);

/** How much of the disk can show, from 0 to 1, before the header would cut it. */
const shownAt = ({ y }: Point) => between({ from: 0.15, to: 0.95 }, (y - headerHeight()) / radius);

/** How much of its light a sun that the page brings or takes has on the screen, from 0 to 1. */
const litAt = ({ y }: Point) =>
    Math.min(clamp01((y - headerHeight()) / radius), clamp01((view.height + radius - y) / (2 * radius)));

const at = overTheTown();

/** The sun's place as the sky has noticed it so far, and how firmly the moon thinks that the visitor holds it. */
const trail = { ...at, time: gsap.ticker.time, share: 0 };

/** Puts the sun back to its rest at once, because every other place belonged to a screen of another size. */
const settle = () => {
    Object.assign(at, overTheTown());
    Object.assign(trail, at);
};

const season = { night: 0 };

/** How firmly the visitor holds the sun, from 0 to 1. */
const hold = { share: 0 };

const readLight = () => {
    const course = courseAt(view.y);
    const falls = currentReading().time >= flight.burst;
    const held = still ? 0 : falls ? hold.share : 1;
    const rest = falls ? overTheField() : overTheTown();
    const sunk = falls || still ? 0 : view.height * SINKS.by * eased(clamp01(course / SINKS.until));
    const low = trail.y / view.height;
    const night = eased(between(DARKENS, low)) * held;

    const sun = {
        x: interpolate(rest.x, at.x, held),
        y: interpolate(rest.y, at.y, held) + sunk * (1 - hold.share) + night * view.height * DIPS,
    };

    // The visitor's moon stands across from the sun, and never higher than where the sun rests, which is below the words.
    // By itself it takes the place that the sun has left.
    // When it is let go it stays there until the last of its light is gone.
    trail.share = night > DARK_ENOUGH ? Math.max(trail.share, hold.share) : hold.share;
    const moonrise = view.height * interpolate(MOON.rises, MOON.stands, night);

    const risen = {
        x: interpolate(rest.x, view.width - trail.x, trail.share),
        y: interpolate(rest.y, Math.max(rest.y, moonrise), trail.share),
    };

    const seen = falls ? interpolate(litAt(rest), 1, held) : 1;

    // Some seasons play at night, and then the pointer has the moon instead of the sun.
    const moon = { x: interpolate(risen.x, sun.x, season.night), y: interpolate(risen.y, sun.y, season.night) };

    return {
        ...sun,
        radius,
        shown: shownAt(sun),
        strength: hero ? seen * (1 - season.night) : 0,
        behind,
        reddened,
        dusk: eased(between(SETS, low)) * (1 - Math.max(night, season.night) * 0.85) * held,
        night: Math.max(night, season.night),
        moon: {
            ...moon,
            strength: hero
                ? Math.max(between({ from: DARK_ENOUGH, to: 1 }, night), season.night * seen) * shownAt(moon)
                : 0,
        },
    };
};

/** Goes the rest of the way in about so many seconds. It arrives at last, so that a sky at rest has nothing to draw. */
const comeTo = (value: number, goal: number, within: number, seconds: number) => {
    const rest = still ? 0 : (value - goal) * Math.exp(-seconds / within);

    return Math.abs(rest) < 0.002 ? goal : goal + rest;
};

/** Whether the visitor has taken the sun. Until then the light is never behind it. */
let isTaken = false;

const follow = (value: number, goal: number, most: number) =>
    isTaken ? value + clamp(-most, most, goal - value) : goal;

let known: { frame: number; light: ReturnType<typeof readLight> } | undefined;

/** The sun and the moon in CSS pixels, and everything else the light depends on, from 0 to 1. Read once for each frame. */
export function sunlight() {
    const { frame } = gsap.ticker;

    if (known?.frame !== frame) {
        const { time } = gsap.ticker;
        const seconds = time - trail.time;
        trail.time = time;
        const most = view.height * TRAILS * seconds;
        trail.x = follow(trail.x, at.x, most);
        trail.y = follow(trail.y, at.y, most);
        known = { frame, light: readLight() };
    }

    return known.light;
}

/** The direction in which the light is from a place in CSS pixels, at most one unit long: the sun, or the moon at night. */
export function lightFrom({ x, y }: Point) {
    const { strength, moon, x: sunX, y: sunY } = sunlight();

    const towards = (body: Point) => {
        const away = Math.hypot(body.x - x, body.y - y, view.width * 0.08);

        return { x: ((body.x - x) / away) * 0.8, y: ((body.y - y) / away) * 0.8 };
    };

    const bySun = towards({ x: sunX, y: sunY });
    const byMoon = towards(moon);

    const from = (axis: 'x' | 'y') =>
        interpolate(interpolate(UPPER_RIGHT[axis], bySun[axis], strength), byMoon[axis], moon.strength);

    return { x: from('x'), y: from('y') };
}

/** Takes note of the words that hang in the sky right now. */
export function hangBefore(words: Veil[], seconds: number) {
    const light = sunlight();
    page.stands = page.y === view.y ? page.stands + seconds : 0;
    page.y = view.y;
    const stands = still || page.stands > STANDS;
    const falls = currentReading().time >= flight.burst;
    // At the end the sun rests right below the closing words. It makes an evening of them only for whoever holds it there.
    const counts = falls ? hold.share : 1;

    if (stands) {
        // A word can be read until the wind has taken about half of it.
        const letters = words.map((word) => ({ ...word, ...word.ink, holds: clamp01(word.holds * 2) }));
        const reach = radius * interpolate(ALONE, 1, hold.share);
        veiled.near = covered(light, words, { from: view.width * TOUCHES, to: 0 });
        veiled.disk = covered(light, letters, { from: reach * REDDENS.from, to: reach * REDDENS.to });
    }

    const near = veiled.near * counts;
    reddened = comeTo(reddened, veiled.disk, REDDENS_IN, seconds);

    // The evening that the sun has made behind the words lasts for as long as somebody can see the town.
    if (falls || view.y < 1) evening = near;

    behind = comeTo(behind, Math.max(near, evening), WARMS_IN, seconds);

    known = undefined;
}

/** Seconds in which the sun comes up from behind the hills when the page opens. */
const OPENS_IN = 2;

/** How far somebody has to move the pointer until it takes the sun, in CSS pixels. Where it lies when the page opens says nothing. */
const TAKES_AFTER = 24;

/** How slowly the sun begins to follow a pointer that has just taken it, and how many seconds it stays slower than usual. */
const FIRST_TAKE = { speed: 0.5, lasts: 0.6 };

/** A height that has changed by less, as a share of the screen, is the toolbar of a phone. */
const TOOLBAR = 0.2;

/** From behind the hills up to its place below the words. */
const rise = (seconds: number) =>
    gsap
        .timeline({ defaults: { duration: seconds, ease: 'sine.out' } })
        .set(at, { x: () => overTheTown().x - radius * 1.5, y: () => view.height })
        .to(at, { x: () => overTheTown().x, ease: 'sine.inOut' }, 0)
        .to(at, { y: () => overTheTown().y }, 0);

/** The first one of the page. It loses no time behind the hills, where nobody sees it. */
const comeOut = () =>
    gsap.fromTo(
        at,
        { x: overTheTown().x - radius * 1.5, y: view.height },
        { x: () => overTheTown().x, y: () => overTheTown().y, duration: OPENS_IN, ease: 'power1.out' },
    );

/** A whole day in under a minute, for as long as nobody takes the sun. */
const passDays = () =>
    gsap
        .timeline({ repeat: -1, repeatRefresh: true, delay: 5 })
        .to(at, { x: () => view.width * 0.68, duration: 17, ease: 'sine.inOut' }, 0)
        .to(at, { y: () => view.height, duration: 17, ease: 'sine.in' }, 0)
        .add(rise(14), 22)
        .to({}, { duration: 6 });

/** Goes to the end of the opening, and says whether it was still under way. */
let skipOpening = () => false;

if (hero && !still) {
    const pulls = {
        x: gsap.quickTo(at, 'x', { duration: FOLLOWS, ease: 'power2.out' }),
        y: gsap.quickTo(at, 'y', { duration: FOLLOWS, ease: 'power2.out' }),
    };

    const alone = gsap
        .timeline({ paused: true })
        .add(comeOut())
        .call(() => wait())
        .add(passDays());

    const isOpening = () => alone.time() < OPENS_IN;

    /** The day stands still while the visitor is on the way. */
    const wait = () => alone.paused(window.scrollY > window.innerHeight * 0.1 && !isOpening());

    skipOpening = () => {
        const isUnderWay = isOpening();

        if (isUnderWay) alone.time(OPENS_IN);

        return isUnderWay;
    };

    if (window.scrollY > window.innerHeight * 0.5) skipOpening();

    Object.assign(trail, at);

    whenCalm(() => {
        if (isTaken) return;

        wait();
        window.addEventListener('scroll', wait, { passive: true });
    });

    const holdOn = gsap.quickTo(hold, 'share', { duration: FOLLOWS, ease: 'power2.out' });

    const letGo = () => {
        moveTo(overTheTown());
        holdOn(0);
    };

    const take = () => {
        isTaken = true;
        alone.kill();
        // Once it is paused and runs again, even a killed timeline would take the sun back.
        window.removeEventListener('scroll', wait);
        gsap.fromTo(
            [pulls.x.tween, pulls.y.tween, holdOn.tween],
            { timeScale: FIRST_TAKE.speed },
            { timeScale: 1, duration: FIRST_TAKE.lasts, ease: 'power1.in' },
        );
    };

    const moveTo = ({ x, y }: Point) => {
        if (!isTaken) take();

        holdOn(1);
        pulls.x(x, at.x);
        pulls.y(Math.max(y, view.height * HIGHEST, headerHeight() + radius), at.y);
    };

    let lay: Point | undefined;

    window.addEventListener(
        'pointermove',
        ({ clientX: x, clientY: y, pointerType }) => {
            if (pointerType !== 'mouse') return;

            if (isTaken) return moveTo({ x, y });

            if (!lay || isOpening()) lay = { x, y };
            else if (Math.hypot(x - lay.x, y - lay.y) > TAKES_AFTER) moveTo({ x, y });
        },
        { passive: true },
    );
    root.addEventListener('pointerleave', () => isTaken && letGo());

    let screen = { ...view };

    onceResized(() => {
        if (isTaken) return letGo();

        const { width, height } = screen;

        if (view.width === width && Math.abs(view.height - height) < height * TOOLBAR) return;

        screen = { ...view };
        alone.invalidate().time(OPENS_IN);
        settle();
    });
} else onceResized(settle);

// Some seasons need a dark sky, wherever the sun is.
new MutationObserver(() => {
    const night = root.hasAttribute('data-night') ? 1 : 0;
    // The page opens at night, and then it stays like that.
    const isSkipped = night === 1 && skipOpening();
    gsap.to(season, { night, duration: still || isSkipped ? 0 : 1.2 });
}).observe(root, { attributeFilter: ['data-night'] });
