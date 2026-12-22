import { UPPER_RIGHT } from './balloon';
import { courseAt, coursePlaces } from './course';
import { currentReading, flight } from './flight';
import { gsap, prefersReducedMotion } from './gsap';
import { isWide } from './layout';
import type { Box } from './quiet';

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

/** It never climbs into the header, whose links have to be read against the sky. */
const HIGHEST = 0.14;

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

/** On the way down it keeps clear of the texts, and next to the address on a phone it is half out of the picture. */
const overTheField = (course: number): Point => {
    if (isWide()) return { x: window.innerWidth * 0.875, y: window.innerHeight * 0.25 };

    const atTheEnd = clamp01((course - coursePlaces().length + 2) * 1.6);

    return { x: window.innerWidth * interpolate(0.88, 1.03, atTheEnd), y: window.innerHeight * 0.17 };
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

    const own = {
        x: interpolate(rest.x, at.x, held),
        y: interpolate(rest.y, at.y, held) + sunk + night * window.innerHeight * DIPS,
    };

    const sun = { x: own.x, y: interpolate(own.y, window.innerHeight * OUT_OF_SIGHT, gone) };
    const risen = { x: window.innerWidth - own.x, y: window.innerHeight * interpolate(MOON.rises, MOON.stands, night) };
    const seen = falls ? clamp01((1 - gone) * 4) : 1 - between(FADES, course);

    return {
        ...sun,
        strength: hero ? seen * (1 - season.night) : 0,
        behind: behind * (1 - gone),
        dusk: eased(between(SETS, low)) * (1 - Math.max(night, season.night) * 0.85) * held,
        night: Math.max(night, season.night),
        // Some seasons play at night, and then the pointer has the moon instead of the sun.
        moon: hero
            ? {
                  x: interpolate(risen.x, sun.x, season.night),
                  y: interpolate(risen.y, sun.y, season.night),
                  strength: Math.max(between({ from: DARK_ENOUGH, to: 1 }, night), season.night * seen),
              }
            : { x: 0, y: 0, strength: 0 },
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
    const { strength, moon, ...sun } = sunlight();

    const towards = (body: Point) => {
        const away = Math.hypot(body.x - x, body.y - y, window.innerWidth * 0.08);

        return { x: ((body.x - x) / away) * 0.8, y: ((body.y - y) / away) * 0.8 };
    };

    const bySun = towards(sun);
    const byMoon = towards(moon);

    const from = (axis: 'x' | 'y') =>
        interpolate(interpolate(UPPER_RIGHT[axis], bySun[axis], strength), byMoon[axis], moon.strength);

    return { x: from('x'), y: from('y') };
}

/** Takes note of the words that hang in the sky right now. Words fly past the sun, and the colour of the sky must not flicker. */
export function hangBefore(words: Veil[], seconds: number) {
    const goal = covered(sunlight(), words);
    behind = still ? goal : goal + (behind - goal) * Math.exp(-seconds / WARMS_IN);

    if (Math.abs(goal - behind) < 0.002) behind = goal;

    known = undefined;
}

/** A whole day in under a minute, for as long as nobody takes the sun. */
const passDays = () => {
    const { innerWidth: width, innerHeight: height } = window;
    const { x, y } = overTheTown();

    return gsap
        .timeline({ repeat: -1, delay: 5, defaults: { ease: 'sine.inOut' } })
        .to(at, { x: width * 0.6, y: height * 0.57, duration: 13 })
        .to(at, { x: width * 0.52, y: height, duration: 9, ease: 'sine.in' })
        .set(at, { x: width * 0.14 }, '+=5')
        .to(at, { y: height * 0.56, duration: 8, ease: 'sine.out' })
        .to(at, { x, y, duration: 14 })
        .to({}, { duration: 6 });
};

if (hero && !still) {
    const follow = {
        x: gsap.quickTo(at, 'x', { duration: FOLLOWS, ease: 'power3.out' }),
        y: gsap.quickTo(at, 'y', { duration: FOLLOWS, ease: 'power3.out' }),
    };

    // The page opens with a sunrise.
    const alone = gsap
        .timeline()
        .from(at, { y: window.innerHeight * 0.72, duration: 3.2, ease: 'power2.out' })
        .add(passDays());

    if (window.scrollY > window.innerHeight * 0.5) alone.time(3.2);

    // The day stands still while the visitor is on the way.
    window.addEventListener('scroll', () => alone.paused(window.scrollY > window.innerHeight * 0.1), { passive: true });

    const holdOn = gsap.quickTo(hold, 'share', { duration: FOLLOWS, ease: 'power2.out' });

    const letGo = () => {
        moveTo(overTheTown());
        holdOn(0);
    };

    const moveTo = ({ x, y }: Point) => {
        alone.kill();
        holdOn(1);
        follow.x(x, at.x);
        follow.y(Math.max(y, window.innerHeight * HIGHEST), at.y);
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
