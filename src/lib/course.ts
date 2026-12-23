import { gsap } from './gsap';
import { stopsOnPage, type Stop } from './stops';
import { view } from './view';

let places: Stop[] = [];

export const coursePlaces = () => places;

const clamp01 = gsap.utils.clamp(0, 1);

/** Screens of scrolling that the way to the next stop takes at most. Whatever else a stop is long is time to read it. */
const CROSSING = 0.9;

/** Screens for which a stop of this many screens keeps everything where it is. */
const staysFor = (length: number) => Math.max(0, length - CROSSING);

/** Reads from the page where each stop is. */
export const measureCourse = () => (places = stopsOnPage());

/** How far a stop is from the next one, and for how much of that everything keeps its place, in CSS pixels. */
const stretchAt = (index: number) => {
    const length = (places.at(index + 1)?.top ?? places[index].top) - places[index].top;

    return { length, stays: staysFor(length / view.height) * view.height };
};

/** Where the flight is at a scroll position: 3 rests at the fourth stop, 3.5 is halfway on to the fifth. */
export function courseAt(scrollY: number) {
    const index = places.findLastIndex(({ top }) => top <= scrollY);

    if (index < 0) return 0;

    if (index === places.length - 1) return index;

    const { length, stays } = stretchAt(index);

    return index + clamp01((scrollY - places[index].top - stays) / (length - stays));
}

/** The scroll position at which the flight is there. */
export function scrollFor(course: number) {
    const index = Math.min(places.length - 1, Math.floor(course));
    const { length, stays } = stretchAt(index);
    const passed = course - index;

    return places[index].top + (passed ? stays + passed * (length - stays) : 0);
}

/**
 * The one clock of every way between two stops, as shares of that way: what is there leaves, the picture turns into the
 * next one, and then the rest of the next stop comes. Text, sign and key all go by it.
 */
export const CLOCK = {
    leaves: { from: 0.03, to: 0.35 },
    turns: { from: 0.05, to: 0.95 },
    comes: { from: 0.6, to: 0.95 },
};

const shareOf = ({ from, to }: { from: number; to: number }, at: number) => clamp01((at - from) / (to - from));

const arrives = gsap.parseEase('power2.out');

/** How much of a stop's text can be seen, from 0 to 1. */
export function shownAt(stop: number, course: number) {
    const passed = course - stop;

    return arrives(passed < 0 ? shareOf(CLOCK.comes, 1 + passed) : 1 - shareOf(CLOCK.leaves, passed));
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
