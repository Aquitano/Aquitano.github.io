import { gsap } from './gsap';
import { stopsOnPage, type Stop } from './stops';

let places: Stop[] = [];

export const coursePlaces = () => places;

const clamp01 = gsap.utils.clamp(0, 1);

/** Reads from the page where each stop is. */
export const measureCourse = () => (places = stopsOnPage());

/** Where the flight is at a scroll position: 3 is the fourth stop, and 3.5 is halfway on to the fifth. */
export function courseAt(scrollY: number) {
    const index = places.findLastIndex(({ top }) => top <= scrollY);

    if (index < 0) return 0;

    if (index === places.length - 1) return index;

    return index + clamp01((scrollY - places[index].top) / (places[index + 1].top - places[index].top));
}

/** The scroll position at which the flight is there. */
export function scrollFor(course: number) {
    const index = Math.min(places.length - 1, Math.floor(course));
    const { top } = places[index];

    return top + (course - index) * ((places.at(index + 1)?.top ?? top) - top);
}

/** The last stop stands on the ground, which has come up to the text of the one before after this share of the way. */
const GROUND = 0.3;

/** The stop that somebody is at who is here on the course. */
export const stopFor = (course: number) => {
    const last = places.length - 1;

    return course > last - 1 ? (course < last - 1 + GROUND ? last - 1 : last) : Math.round(course);
};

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
