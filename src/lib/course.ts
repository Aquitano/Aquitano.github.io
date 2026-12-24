import { gsap } from './gsap';
import { stopsOnPage, type Stop } from './stops';

let places: Stop[] = [];

export const coursePlaces = () => places;

const clamp01 = gsap.utils.clamp(0, 1);

/** Reads from the page where each stop is. */
export const measureCourse = () => (places = stopsOnPage());

/** Where the visitor is at a scroll position: 3 is the fourth stop, and 3.5 is halfway on to the fifth. */
export function courseAt(scrollY: number) {
    const index = places.findLastIndex(({ top }) => top <= scrollY);

    if (index < 0) return 0;

    if (index === places.length - 1) return index;

    return index + clamp01((scrollY - places[index].top) / (places[index + 1].top - places[index].top));
}

/** The scroll position that belongs to such a place. */
export function scrollFor(course: number) {
    const index = Math.min(places.length - 1, Math.floor(course));
    const { top } = places[index];

    return top + (course - index) * ((places.at(index + 1)?.top ?? top) - top);
}
