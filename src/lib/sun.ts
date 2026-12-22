import { UPPER_RIGHT } from './balloon';
import { courseAt, coursePlaces, grownAt } from './course';
import { currentReading, flight } from './flight';
import { gsap, prefersReducedMotion } from './gsap';
import { isWide } from './layout';
import { textBoxes, type Box } from './quiet';
import { growTo } from './tagline';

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

/** How much of a screen the sun sinks on a phone while the tagline grows across the whole width. */
const SINKS = 0.17;

/** How much further the sun goes down at night, so that it is gone where there is no town in front of it. */
const DIPS = 0.3;

/** The moon waits until it is this dark. */
const DARK_ENOUGH = 0.3;

/** How high the moon stands at night, as a share of the screen. */
const MOON = { rises: 0.72, stands: 0.545 };

/** Share of the screen's width within which a word beside the sun already takes some of its light. */
const TOUCHES = 0.07;

/** A word of cloud in CSS pixels, and how much of it the wind has left standing. */
type Veil = Box & { holds: number };

/** Seconds the sky takes to follow when the sun goes behind a word or comes out again. */
const WARMS_IN = 0.7;

let behind = 0;

/** How far the sun was behind a word on the first screen, and how much of that is left on the way up. */
const evening = { began: 0, ends: { from: 1.05, to: 1.45 } };

/** How far the sun is behind one of the words, from 0 to 1. */
const covered = (sun: Point, words: Veil[]) =>
    Math.max(
        0,
        ...words.map(({ x, y, width, height, holds }) => {
            const away = Math.hypot(
                Math.max(x - sun.x, 0, sun.x - x - width),
                Math.max(y - sun.y, 0, sun.y - y - height),
            );

            return eased(clamp01(1 - away / (window.innerWidth * TOUCHES))) * holds;
        }),
    );

const root = document.documentElement;

const hero = document.querySelector<HTMLElement>('[data-hero]');

const places = [...document.querySelectorAll<HTMLElement>('[data-sun-rests]')];

const still = prefersReducedMotion();

/** Where the sun stands over the town when nobody holds it: in the gap at the end of a line of the tagline. */
const overTheTown = (): Point => {
    const place = places.find((element) => element.getClientRects().length);

    if (!place) return { x: window.innerWidth * 0.875, y: window.innerHeight * 0.25 };

    const { left, top, width, height } = place.getBoundingClientRect();

    return { x: left + width / 2, y: top + height / 2 };
};

const gapAhead = document.querySelector<HTMLElement>('[data-sun-goes]');

const small = document.querySelector<HTMLElement>('[data-sky-words="tagline"]');

const large = document.querySelector<HTMLElement>('[data-sky-words="sentence"]');

const sizeOf = (heading: HTMLElement) => parseFloat(getComputedStyle(heading).fontSize);

/** How far that line has taken the sun along while the tagline grows. On a phone the sun stays below the sentence. */
const takenAlong = (course: number): Point => {
    const gap = gapAhead?.getBoundingClientRect();

    if (!gap?.width || !small || !large) return { x: 0, y: 0 };

    const from = overTheTown();
    const corner = large.getBoundingClientRect();
    const place = { x: gap.x + gap.width / 2 - corner.x, y: gap.y + gap.height / 2 - corner.y, size: sizeOf(large) };
    const { x, y } = growTo({ ...from, size: sizeOf(small) }, corner, place, grownAt(course));

    return { x: x - from.x, y: y - from.y };
};

/** On the way down it keeps clear of the texts, and next to the address on a phone it is half out of the picture. */
const overTheField = (course: number): Point => {
    if (isWide()) return { x: window.innerWidth * 0.875, y: window.innerHeight * 0.25 };

    const atTheEnd = clamp01((course - coursePlaces().length + 2) * 1.6);

    return { x: window.innerWidth * interpolate(0.88, 1.03, atTheEnd), y: window.innerHeight * 0.17 };
};

const measureRadius = () => {
    const cell = parseFloat(getComputedStyle(root).getPropertyValue('--cell')) || 3;

    return clamp(DISK.least * cell, DISK.most * cell, window.innerWidth * DISK.share);
};

let radius = measureRadius();

window.addEventListener('resize', () => (radius = measureRadius()));

const header = document.querySelector<HTMLElement>('[data-header]');

const headerHeight = () => header?.offsetHeight ?? 64;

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
        ].filter((way) => way.x > 0 && way.x < window.innerWidth && way.y > headerHeight() + radius);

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

const at = overTheTown();

const season = { night: 0 };

/** How firmly the visitor holds the sun, from 0 to 1. */
const hold = { share: 0 };

const readLight = () => {
    const course = courseAt(window.scrollY);
    const falls = currentReading().time >= flight.burst;
    const cloudStop = coursePlaces().length - 2;

    const gone = eased(
        falls ? 1 - between({ from: cloudStop - 0.6, to: cloudStop - 0.15 }, course) : between(LEAVES, course),
    );

    const held = still ? 0 : (1 - gone) * (falls ? hold.share : 1);
    const rest = falls ? overTheField(course) : overTheTown();
    const sunk = falls || isWide() || still ? 0 : window.innerHeight * SINKS * course;
    const low = at.y / window.innerHeight;
    const night = eased(between(DARKENS, low)) * held;

    const along = falls || still ? { x: 0, y: 0 } : takenAlong(course);

    const own = {
        x: interpolate(rest.x, at.x, held) + along.x * (1 - hold.share),
        y: interpolate(rest.y, at.y, held) + along.y * (1 - hold.share) + sunk + night * window.innerHeight * DIPS,
    };

    const goal = { x: own.x, y: interpolate(own.y, window.innerHeight * OUT_OF_SIGHT, gone) };
    const sun = { x: goal.x + aside.x, y: goal.y + aside.y };

    // The visitor's moon stands across from the sun. By itself it takes the gap in the tagline that the sun has left.
    const risen = {
        x: interpolate(rest.x, window.innerWidth - own.x, hold.share),
        y: interpolate(rest.y, window.innerHeight * interpolate(MOON.rises, MOON.stands, night), hold.share),
    };

    const seen = falls ? clamp01((1 - gone) * 4) : 1 - between(FADES, course);

    // Some seasons play at night, and then the pointer has the moon instead of the sun.
    const moon = { x: interpolate(risen.x, sun.x, season.night), y: interpolate(risen.y, sun.y, season.night) };

    return {
        ...sun,
        goal,
        radius,
        shown: shownAt(sun),
        strength: hero ? seen * (1 - season.night) : 0,
        behind: behind * (1 - gone),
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
        const away = Math.hypot(body.x - x, body.y - y, window.innerWidth * 0.08);

        return { x: ((body.x - x) / away) * 0.8, y: ((body.y - y) / away) * 0.8 };
    };

    const bySun = towards({ x: sunX, y: sunY });
    const byMoon = towards(moon);

    const from = (axis: 'x' | 'y') =>
        interpolate(interpolate(UPPER_RIGHT[axis], bySun[axis], strength), byMoon[axis], moon.strength);

    return { x: from('x'), y: from('y') };
}

/** Takes note of the words that hang in the sky right now. Words fly past the sun, and the colour of the sky must not flicker. */
export function hangBefore(words: Veil[], seconds: number) {
    const light = sunlight();
    const course = courseAt(window.scrollY);
    const near = covered(light, words);

    if (course < 0.05) evening.began = near;

    // A sun that nobody holds goes along with the tagline, and the evening it has made lasts until that is gone.
    const lasts = evening.began * (1 - hold.share) * (1 - between(evening.ends, course));
    const hidden = Math.max(near, lasts);
    behind = still ? hidden : hidden + (behind - hidden) * Math.exp(-seconds / WARMS_IN);

    if (Math.abs(hidden - behind) < 0.002) behind = hidden;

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

/**
 * Where the sun goes when it leaves its gap in the tagline: out to the side until it is clear of the lines below, then
 * down past them to the hills.
 */
const aroundTheWords = () => {
    const gap = overTheTown();
    const words = document.createRange();
    const tagline = document.querySelector('[data-sky-words="tagline"]');

    if (tagline) words.selectNodeContents(tagline);

    const below = [...words.getClientRects()].filter(({ top }) => top > gap.y);
    const keeps = radius * 1.1;

    return {
        gap,
        side: Math.max(gap.x, ...below.map(({ right }) => right + keeps)),
        low: Math.max(window.innerHeight * SETS.to, gap.y + keeps * 2, ...below.map(({ bottom }) => bottom + keeps)),
    };
};

/** Seconds of the sunrise that the page opens with. */
const RISES_IN = 3.6;

/** From behind the hills up to the gap in the tagline. */
const rise = (seconds: number) =>
    gsap
        .timeline({ defaults: { ease: 'sine.inOut' } })
        .set(at, { x: () => aroundTheWords().side - radius * 1.5, y: () => window.innerHeight })
        .to(at, { x: () => aroundTheWords().side, duration: seconds * 0.4 }, 0)
        .to(at, { y: () => aroundTheWords().gap.y, duration: seconds * 0.8, ease: 'sine.out' }, 0)
        .to(at, { x: () => aroundTheWords().gap.x, duration: seconds * 0.4 }, seconds * 0.6);

/** A whole day in under a minute, for as long as nobody takes the sun. */
const passDays = () =>
    gsap
        .timeline({ repeat: -1, repeatRefresh: true, delay: 5, defaults: { ease: 'sine.inOut' } })
        .to(at, { x: () => aroundTheWords().side, duration: 6 })
        .to(at, { y: () => aroundTheWords().low, duration: 9 }, 4)
        .to(at, { x: () => window.innerWidth * 0.68, duration: 9 }, 12.4)
        .to(at, { y: () => window.innerHeight, duration: 8, ease: 'sine.in' }, 13)
        .add(rise(16), 26)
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
        follow.y(Math.max(y, window.innerHeight * HIGHEST, headerHeight() + radius), at.y);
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
