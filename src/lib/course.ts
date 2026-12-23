import { gsap } from './gsap';
import { stopsOnPage, type Stop } from './stops';

let places: Stop[] = [];

export const coursePlaces = () => places;

const clamp01 = gsap.utils.clamp(0, 1);

/** Screens of scrolling that the way to the next stop takes at most. Whatever else a stop is long is time to read it. */
const CROSSING = 0.9;

/** Screens for which a stop of this many screens keeps everything where it is. */
export const staysFor = (length: number) => Math.max(0, length - CROSSING);

/** Reads from the page where each stop is. */
export const measureCourse = () => (places = stopsOnPage());

/** Where the flight is at a scroll position: 3 rests at the fourth stop, 3.5 is halfway on to the fifth. */
export function courseAt(scrollY: number) {
    const index = places.findLastIndex(({ top }) => top <= scrollY);

    if (index < 0) return 0;

    const next = places.at(index + 1);

    if (!next) return index;

    const length = next.top - places[index].top;
    const stays = staysFor(length / window.innerHeight) * window.innerHeight;

    return index + clamp01((scrollY - places[index].top - stays) / (length - stays));
}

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
