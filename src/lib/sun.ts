import { courseAt, coursePlaces, riseAt } from './course';
import { currentReading, flight } from './flight';
import { gsap, prefersReducedMotion } from './gsap';
import { isWide } from './layout';
import type { Box } from './quiet';

const { clamp, mapRange, pipe } = gsap.utils;

const clamp01 = clamp(0, 1);

/** Seconds the sun takes to catch up with the pointer. */
const FOLLOWS = 0.9;

/** How far down the screen the sun is when dusk begins and when it is complete, and the same for the night. */
const SETS = { from: 0.34, to: 0.6 };

const DARKENS = { from: 0.66, to: 0.92 };

/** It never climbs into the header, whose links have to be read against the sky. */
const HIGHEST = 0.14;

/** The sun is a drawing that only makes sense where there is air to light up. */
const strengthAt = pipe(mapRange(3000, 5200, 1, 0), clamp01);

/** Texts use the full width of a phone, so the sun sinks away from them on the climb and is high on the way down. */
const SINKS = 0.17;

const ON_THE_WAY_DOWN = { x: 0.08, y: -0.3 };

/** At the end of the page it is half out of the picture, clear of the address. */
const AT_THE_END = { x: 0.23, y: -0.3 };

const movedOnPhone = (course: number) => {
    if (currentReading().time >= flight.burst) {
        return gsap.utils.interpolate(ON_THE_WAY_DOWN, AT_THE_END, clamp01((course - coursePlaces().length + 2) * 1.6));
    }

    // Without motion the texts scroll past, and the sun goes with them.
    return { x: 0, y: still ? -window.scrollY / window.innerHeight : course * SINKS };
};

/** The pointer has the sun among the clouds. Above them there are texts to read, and it goes back to its place. */
const holds = pipe(mapRange(1.1, 1.7, 1, 0), clamp01);

const between = ({ from, to }: typeof SETS, share: number) => {
    const at = clamp01((share - from) / (to - from));

    return at * at * (3 - 2 * at);
};

/** Share of the screen's width within which a heading beside the sun already takes some of its light. */
const TOUCHES = 0.07;

let headings: Box[][] = [];

/** Reads where the lines of the headings are that hang over the first two stops. */
export function measureHeadings(elements: HTMLElement[]) {
    headings = elements.map((element) => {
        const range = document.createRange();
        const texts = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
        const lines: Box[] = [];

        while (texts.nextNode()) {
            range.selectNodeContents(texts.currentNode);
            lines.push(...range.getClientRects());
        }

        return lines;
    });
}

/** How far the sun is behind one of the headings, from 0 to 1. */
const behind = (heading: Box[] = [], sun: { x: number; y: number }) => {
    const away = Math.min(
        ...heading.map(({ x, y, width, height }) =>
            Math.hypot(Math.max(x - sun.x, 0, sun.x - x - width), Math.max(y - sun.y, 0, sun.y - y - height)),
        ),
    );

    const share = clamp01(1 - away / (window.innerWidth * TOUCHES));

    return share * share * (3 - 2 * share);
};

const root = document.documentElement;

const hero = document.querySelector<HTMLElement>('[data-hero]');

/** On low screens the name is one long line, and the sun stands between it and the hills. */
const lowScreen = window.matchMedia('(min-aspect-ratio: 19 / 10)');

/** Where the sun stands when nobody holds it. */
const restingPlace = () => ({
    x: window.innerWidth * (isWide() ? 0.875 : 0.8),
    y: window.innerHeight * (lowScreen.matches ? 0.43 : isWide() ? 0.25 : 0.47),
});

const at = restingPlace();

const season = { night: 0 };

const still = prefersReducedMotion();

/** The sun in CSS pixels, how strong it is, how far it is behind a heading, and how dark it has left the first screen. */
export function sunlight() {
    const course = courseAt(window.scrollY);
    const rise = riseAt(course);
    const inHero = hero ? clamp01(1 - course * 2.4) : 0;
    const height = at.y / window.innerHeight;
    const night = between(DARKENS, height);
    const moved = isWide() ? { x: 0, y: 0 } : movedOnPhone(course);
    const rest = restingPlace();
    const held = holds(course);

    return {
        x: rest.x + (at.x - rest.x) * held + window.innerWidth * moved.x,
        y: rest.y + (at.y - rest.y) * held + window.innerHeight * moved.y,
        strength: hero ? strengthAt(currentReading().altitude) : 0,
        // While one heading gives way to the other, so does its share. A sun that is behind both stays as it is.
        behind: (behind(headings[0], at) * (1 - rise) + behind(headings[1], at) * rise) * held,
        dusk: between(SETS, height) * (1 - night * 0.55) * inHero,
        night: Math.max(night * 0.9 * inHero, season.night),
    };
}

if (hero && !still) {
    const follow = {
        x: gsap.quickTo(at, 'x', { duration: FOLLOWS, ease: 'power3.out' }),
        y: gsap.quickTo(at, 'y', { duration: FOLLOWS, ease: 'power3.out' }),
    };

    // The page opens with a sunrise. After it the sun drifts a little, so the light on the letters is never quite still.
    const alone = gsap
        .timeline()
        .from(at, { y: window.innerHeight * 0.72, duration: 3.2, ease: 'power2.out' })
        .to(at, { x: () => at.x + window.innerWidth * 0.04, duration: 14, ease: 'sine.inOut', repeat: -1, yoyo: true });

    if (window.scrollY > window.innerHeight * 0.5) alone.time(3.2);

    const moveTo = ({ x, y }: { x: number; y: number }) => {
        alone.kill();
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
    root.addEventListener('pointerleave', () => moveTo(restingPlace()));
}

// Some seasons need a dark sky, wherever the sun is.
new MutationObserver(() => {
    gsap.to(season, { night: root.hasAttribute('data-night') ? 1 : 0, duration: still ? 0 : 1.2 });
}).observe(root, { attributeFilter: ['data-night'] });
