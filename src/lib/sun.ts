import { UPPER_RIGHT } from './balloon';
import { courseAt, coursePlaces } from './course';
import { currentReading, flight } from './flight';
import { gsap, prefersReducedMotion } from './gsap';
import { isWide } from './layout';
import { boxOf } from './places';
import { textBoxes, type Box } from './quiet';
import { liftedBy } from './scene';
import { view } from './view';

type Point = { x: number; y: number };

const { clamp, interpolate } = gsap.utils;

const clamp01 = clamp(0, 1);

const eased = (share: number) => share * share * (3 - 2 * share);

const between = ({ from, to }: { from: number; to: number }, at: number) => clamp01((at - from) / (to - from));

/** Seconds the sun takes to catch up with the pointer. */
const FOLLOWS = 0.9;

/** How far down the screen the sun is when dusk begins and when it is complete, and the same for the night. */
const SETS = { from: 0.34, to: 0.6 };

const DARKENS = { from: 0.66, to: 0.92 };

/** The radius of the sun as a share of the screen's width, and the least and the most of it in cells. */
const DISK = { share: 0.042, least: 14, most: 27 };

/** It never climbs into the header, whose links have to be read against the sky. */
const HIGHEST = 0.14;

/** How far from its own edge the sun keeps to texts, as a share of its radius, and the seconds it takes to step aside. */
const KEEPS_OFF = 0.35;

const STEPS_ASIDE = 0.28;

/** Above the clouds there are texts to read. The sun goes up out of the picture before them and comes back after them. */
const LEAVES = { from: 1.1, to: 1.7 };

const FADES = { from: 1.7, to: 2.1 };

const OUT_OF_SIGHT = -0.14;

/**
 * How much of a screen a sun that nobody holds sinks with the hills, and by when, so that the words which leave the first
 * line pass above it.
 */
const SINKS = { by: 0.19, until: 0.45 };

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

/** Seconds in which the evening or the night down here gives way to the day above the clouds. */
const TURNS_TO_DAY = 0.6;

let behind = 0;

let reddened = 0;

/** How much of the disk and of the space around it is behind a word, as of when the page last stood still. */
const veiled = { near: 0, disk: 0 };

const page = { y: view.y, stands: 0 };

/** How far the light above the town, and that above the ground at the end, has given way to the day, from 0 to 1. */
let days: { town: number; ground: number } | undefined;

/** How far the sun was behind a word on the first screen, and how much of that is left on the way up. */
const evening = { began: 0, ends: { from: 1.05, to: 1.45 } };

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

/**
 * On the way down it keeps clear of the texts. The page takes it up with the last of them, and brings it back above the
 * hills, where SiteFooter.astro leaves room for it. So no word ever passes in front of it.
 */
const overTheField = (): Point => {
    const x = view.width * (isWide() ? 0.875 : 0.88);
    const y = view.height * (isWide() ? 0.25 : 0.17) - liftedBy();

    if (!lastPlace || y > headerHeight()) return { x, y };

    const { x: endsAt, y: comes } = boxOf(lastPlace);

    return { x: endsAt, y: comes };
};

const measureRadius = () => {
    const cell = parseFloat(getComputedStyle(root).getPropertyValue('--cell')) || 3;

    return clamp(DISK.least * cell, DISK.most * cell, view.width * DISK.share);
};

let radius = measureRadius();

window.addEventListener('resize', () => (radius = measureRadius()));

const header = document.querySelector<HTMLElement>('[data-header]');

const headerHeight = () => (header ? boxOf(header).height : 64);

/** The nearest place beside the texts and still on the screen for a sun that would be behind one of them. */
const besideTexts = (sun: Point): Point => {
    const reach = radius * (1 + KEEPS_OFF);

    for (const { x, y, width, height } of textBoxes()) {
        const box = { left: x - reach, right: x + width + reach, top: y - reach, bottom: y + height + reach };

        if (sun.x <= box.left || sun.x >= box.right || sun.y <= box.top || sun.y >= box.bottom) continue;

        const ways = [
            { x: box.right, y: sun.y },
            { x: sun.x, y: box.bottom },
            { x: sun.x, y: box.top },
            { x: box.left, y: sun.y },
        ].filter((way) => way.x > 0 && way.x < view.width && way.y > headerHeight() + radius);

        const away = (way: Point) => Math.hypot(way.x - sun.x, way.y - sun.y);

        return ways.toSorted((a, b) => away(a) - away(b)).at(0) ?? sun;
    }

    return sun;
};

/** How far the sun has stepped aside for a text. */
const aside = { x: 0, y: 0 };

/** How much of the disk can show, from 0 to 1, before a text or the header would cut it. */
const shownAt = (sun: Point) => {
    const room = textBoxes().map(({ x, y, width, height }) =>
        Math.hypot(Math.max(x - sun.x, 0, sun.x - x - width), Math.max(y - sun.y, 0, sun.y - y - height)),
    );

    const besideText = between({ from: 0.7, to: 1.15 }, Math.min(...room) / radius);

    return Math.min(besideText, between({ from: 0.15, to: 0.95 }, (sun.y - headerHeight()) / radius));
};

/** How much of its light a sun that the page brings or takes has on the screen, from 0 to 1. */
const litAt = ({ y }: Point) =>
    Math.min(clamp01((y - headerHeight()) / radius), clamp01((view.height + radius - y) / (2 * radius)));

const at = overTheTown();

const season = { night: 0 };

/** How firmly the visitor holds the sun, from 0 to 1. */
const hold = { share: 0 };

const readLight = () => {
    const course = courseAt(view.y);
    const falls = currentReading().time >= flight.burst;
    const cloudStop = coursePlaces().length - 2;

    const gone = eased(
        falls ? 1 - between({ from: cloudStop - 0.6, to: cloudStop - 0.15 }, course) : between(LEAVES, course),
    );

    const holds = still ? 0 : falls ? hold.share : 1;
    const held = (1 - gone) * holds;
    const lasts = 1 - (days?.[falls ? 'ground' : 'town'] ?? gone);
    const rest = falls ? overTheField() : overTheTown();
    const sunk = falls || still ? 0 : view.height * SINKS.by * eased(clamp01(course / SINKS.until));
    const low = at.y / view.height;
    const night = eased(between(DARKENS, low)) * lasts * holds;

    const own = {
        x: interpolate(rest.x, at.x, held),
        y: interpolate(rest.y, at.y, held) + sunk * (1 - hold.share) + night * view.height * DIPS,
    };

    const goal = { x: own.x, y: interpolate(own.y, view.height * OUT_OF_SIGHT, gone) };
    const sun = { x: goal.x + aside.x, y: goal.y + aside.y };

    // The visitor's moon stands across from the sun, and never higher than where the sun rests, which is below the words.
    // By itself it takes the place that the sun has left.
    const moonrise = view.height * interpolate(MOON.rises, MOON.stands, night);

    const risen = {
        x: interpolate(rest.x, view.width - own.x, hold.share),
        y: interpolate(rest.y, Math.max(rest.y, moonrise), hold.share),
    };

    const seen = falls ? clamp01((1 - gone) * 4) * interpolate(litAt(rest), 1, holds) : 1 - between(FADES, course);

    // Some seasons play at night, and then the pointer has the moon instead of the sun.
    const moon = { x: interpolate(risen.x, sun.x, season.night), y: interpolate(risen.y, sun.y, season.night) };

    return {
        ...sun,
        goal,
        radius,
        shown: shownAt(sun),
        strength: hero ? seen * (1 - season.night) : 0,
        gone,
        behind: behind * lasts,
        reddened,
        dusk: eased(between(SETS, low)) * (1 - Math.max(night, season.night) * 0.85) * lasts * holds,
        night: Math.max(night, season.night),
        moon: {
            ...moon,
            strength: hero
                ? Math.max(between({ from: DARK_ENOUGH, to: 1 }, night), season.night * seen) * shownAt(moon)
                : 0,
        },
    };
};

let known: { frame: number; light: ReturnType<typeof readLight> } | undefined;

/** The sun and the moon in CSS pixels, and everything else the light depends on, from 0 to 1. Read once for each frame. */
export function sunlight() {
    const { frame } = gsap.ticker;

    if (known?.frame !== frame) known = { frame, light: readLight() };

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

/** Goes the rest of the way in about so many seconds. It arrives at last, so that a sky at rest has nothing to draw. */
const comeTo = (value: number, goal: number, within: number, seconds: number) => {
    const rest = still ? 0 : (value - goal) * Math.exp(-seconds / within);

    return Math.abs(rest) < 0.002 ? goal : goal + rest;
};

/** Takes note of the words that hang in the sky right now. */
export function hangBefore(words: Veil[], seconds: number) {
    const light = sunlight();
    page.stands = page.y === view.y ? page.stands + seconds : 0;
    page.y = view.y;
    const stands = still || page.stands > STANDS;
    const course = courseAt(view.y);
    const falls = currentReading().time >= flight.burst;
    const turnsTo = { town: falls ? 1 : light.gone, ground: falls ? light.gone : 1 };
    const { town, ground } = days ?? turnsTo;
    days = {
        town: comeTo(town, turnsTo.town, TURNS_TO_DAY, seconds),
        ground: comeTo(ground, turnsTo.ground, TURNS_TO_DAY, seconds),
    };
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

    if (course < 0.05) evening.began = near;

    // The evening that a sun nobody holds has made lasts until the words are gone.
    const lasts = evening.began * (1 - hold.share) * (1 - between(evening.ends, course));
    behind = comeTo(behind, Math.max(near, lasts), WARMS_IN, seconds);

    const { goal } = light;
    const place = besideTexts(goal);
    const slow = still ? 0 : Math.exp(-seconds / STEPS_ASIDE);

    for (const axis of ['x', 'y'] as const) {
        const steps = place[axis] - goal[axis];
        aside[axis] = steps + (aside[axis] - steps) * slow;

        if (Math.abs(aside[axis] - steps) < 0.3) aside[axis] = steps;
    }

    known = undefined;
}

/** Seconds of the sunrise that the page opens with. */
const RISES_IN = 3.6;

/** From behind the hills up to its place below the words. */
const rise = (seconds: number) =>
    gsap
        .timeline({ defaults: { duration: seconds, ease: 'sine.out' } })
        .set(at, { x: () => overTheTown().x - radius * 1.5, y: () => view.height })
        .to(at, { x: () => overTheTown().x, ease: 'sine.inOut' }, 0)
        .to(at, { y: () => overTheTown().y }, 0);

/** A whole day in under a minute, for as long as nobody takes the sun. */
const passDays = () =>
    gsap
        .timeline({ repeat: -1, repeatRefresh: true, delay: 5 })
        .to(at, { x: () => view.width * 0.68, duration: 17, ease: 'sine.inOut' }, 0)
        .to(at, { y: () => view.height, duration: 17, ease: 'sine.in' }, 0)
        .add(rise(14), 22)
        .to({}, { duration: 6 });

if (hero && !still) {
    const follow = {
        x: gsap.quickTo(at, 'x', { duration: FOLLOWS, ease: 'power3.out' }),
        y: gsap.quickTo(at, 'y', { duration: FOLLOWS, ease: 'power3.out' }),
    };

    const alone = gsap.timeline().add(rise(RISES_IN)).add(passDays());

    if (window.scrollY > window.innerHeight * 0.5) alone.time(RISES_IN);

    /** The day stands still while the visitor is on the way. */
    const wait = () => alone.paused(window.scrollY > window.innerHeight * 0.1);

    window.addEventListener('scroll', wait, { passive: true });

    const holdOn = gsap.quickTo(hold, 'share', { duration: FOLLOWS, ease: 'power2.out' });

    const letGo = () => {
        moveTo(overTheTown());
        holdOn(0);
    };

    const moveTo = ({ x, y }: Point) => {
        alone.kill();
        // Once it is paused and runs again, even a killed timeline would take the sun back.
        window.removeEventListener('scroll', wait);
        holdOn(1);
        follow.x(x, at.x);
        follow.y(Math.max(y, view.height * HIGHEST, headerHeight() + radius), at.y);
    };

    window.addEventListener(
        'pointermove',
        ({ clientX: x, clientY: y, pointerType }) => pointerType === 'mouse' && moveTo({ x, y }),
        { passive: true },
    );
    // A finger that scrolls ends in `pointercancel`, so only a tap moves the sun.
    window.addEventListener('pointerup', ({ clientX: x, clientY: y }) => moveTo({ x, y }));
    root.addEventListener('pointerleave', letGo);
    window.addEventListener('resize', () => alone.isActive() || letGo());
}

// Some seasons need a dark sky, wherever the sun is.
new MutationObserver(() => {
    gsap.to(season, { night: root.hasAttribute('data-night') ? 1 : 0, duration: still ? 0 : 1.2 });
}).observe(root, { attributeFilter: ['data-night'] });
