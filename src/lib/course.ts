import { gsap } from './gsap';
import { stopsOnPage, type Stop } from './stops';

let places: Stop[] = [];

export const coursePlaces = () => places;

const clamp01 = gsap.utils.clamp(0, 1);

/** Reads from the page where each stop is. */
export const measureCourse = () => (places = stopsOnPage());

/** Where the flight is at a scroll position: 3 rests at the fourth stop, 3.5 is halfway on to the fifth. */
export function courseAt(scrollY: number) {
    const index = places.findLastIndex(({ top }) => top <= scrollY);

    if (index < 0) return 0;

    const next = places.at(index + 1);

    return next ? index + clamp01((scrollY - places[index].top) / (next.top - places[index].top)) : index;
}
