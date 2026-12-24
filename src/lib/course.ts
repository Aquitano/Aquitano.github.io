import { gsap } from './gsap';
import { stopsOnPage, type Stop } from './stops';
import { view } from './view';

let places: Stop[] = [];

/** Which way the flight goes: 0 is on through the page and 1 is back up. It takes a moment to turn round. */
export const way = { back: 0 };

export const coursePlaces = () => places;

const clamp01 = gsap.utils.clamp(0, 1);

/** Screens of scrolling that the way to the next stop takes at most. Whatever else a stop is long is time to read it. */
const CROSSING = 0.9;

/** Screens for which a stop of this many screens keeps everything where it is. */
const staysFor = (length: number) => Math.max(0, length - CROSSING);

/** A stop begins this many screens above the place where the page comes to rest, so that it can be read from both sides. */
const EARLY = 0.1;

/** Reads from the page where each stop is. */
export const measureCourse = () => (places = stopsOnPage());

const startOf = (index: number) => Math.max(0, places[index].top - (index ? EARLY * view.height : 0));

/** Where a stop begins, how far that is from the next one, and for how much of it everything keeps its place. */
const stretchAt = (index: number) => {
    const start = startOf(index);
    const length = startOf(Math.min(index + 1, places.length - 1)) - start;

    return { start, length, stays: staysFor(length / view.height) * view.height };
};

/** Where the flight is at a scroll position: 3 rests at the fourth stop, 3.5 is halfway on to the fifth. */
export function courseAt(scrollY: number) {
    const index = places.findLastIndex((_, i) => startOf(i) <= scrollY);

    if (index < 0) return 0;

    if (index === places.length - 1) return index;

    const { start, length, stays } = stretchAt(index);

    return index + clamp01((scrollY - start - stays) / (length - stays));
}

/** The scroll position at which the flight is there. At a stop that is where the page comes to rest. */
export function scrollFor(course: number) {
    const index = Math.min(places.length - 1, Math.floor(course));
    const { start, length, stays } = stretchAt(index);
    const passed = course - index;

    return passed ? start + stays + passed * (length - stays) : places[index].top;
}

/** Whether the page is as near to the place where it comes to rest at a stop as a stop begins above it. */
export const isBeside = (stop: number, scrollY: number) =>
    Math.abs(scrollY - places[stop].top) <= EARLY * view.height + 1;

/**
 * The one clock of every way between two stops, as shares of that way: what is there leaves, the picture turns into the
 * next one, and then the rest of the next stop comes. Text, sign and key all go by it.
 */
export const CLOCK = {
    leaves: { from: 0.03, to: 0.35 },
    turns: { from: 0.05, to: 0.95 },
    comes: { from: 0.6, to: 0.95 },
};

/** Somebody who goes back has seen the flight and looks something up, so there the texts leave sooner and are back sooner. */
const BACK = {
    leaves: { from: 0.42, to: 0.68 },
    comes: { from: 0.72, to: 0.97 },
};

type Range = { from: number; to: number };

const shareOf = ({ from, to }: Range, at: number) => clamp01((at - from) / (to - from));

const { interpolate } = gsap.utils;

const byWay = (on: Range, back: Range): Range => ({
    from: interpolate(on.from, back.from, way.back),
    to: interpolate(on.to, back.to, way.back),
});

const arrives = gsap.parseEase('power2.out');

/** How much of a stop's text can be seen, from 0 to 1. */
export function shownAt(stop: number, course: number) {
    const passed = course - stop;

    return arrives(
        passed < 0
            ? shareOf(byWay(CLOCK.comes, BACK.comes), 1 + passed)
            : 1 - shareOf(byWay(CLOCK.leaves, BACK.leaves), passed),
    );
}

/** How far the picture of the last stop has turned into that of the next one, from 0 to 1. */
export const turnedAt = (course: number) => shareOf(CLOCK.turns, course - Math.floor(course));

/** The first stretch of the course, in which the view rises from the town to the sentence above it. */
const RISES = { from: 0.02, to: 0.92 };

const rise = gsap.parseEase('sine.inOut');

/** How far the view has risen from the town, from 0 to 1. The town and the clouds move by it as one picture. */
export const riseAt = (course: number) => rise(clamp01((course - RISES.from) / (RISES.to - RISES.from)));

/** The stretch of that rise in which the small tagline grows into the large one. */
const GROWS = { from: 0.04, to: 0.94 };

/** How far the tagline has grown, from 0 to 1. */
export const grownAt = (course: number) => clamp01((riseAt(course) - GROWS.from) / (GROWS.to - GROWS.from));

/** The share of the tagline's way to its large size in which the greeting above it thins out into the air. */
const THINS = 0.36;

/** How far the greeting has thinned out, from 0 to 1. */
export const thinnedAt = (course: number) => clamp01(grownAt(course) / THINS);

const turnTo = gsap.quickTo(way, 'back', { duration: 0.3, ease: 'power2.out' });

let lastCourse = 0;

let isGoingBack = false;

gsap.ticker.add(() => {
    const course = courseAt(view.y);
    const goesBack = course === lastCourse ? isGoingBack : course < lastCourse;
    lastCourse = course;

    if (goesBack === isGoingBack) return;

    isGoingBack = goesBack;
    turnTo(Number(goesBack));
});
