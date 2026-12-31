import { clamp01 } from './gsap';
import { maxScroll } from './places';
import { view } from './view';

type Stop = { el: HTMLElement; top: number };

/** The places on the page a visitor can go to, each with the scroll position an anchor jump would land on. */
export const stopsOnPage = (): Stop[] =>
    [...document.querySelectorAll<HTMLElement>('[data-stop]')].map((el) => {
        const margin = parseFloat(getComputedStyle(el).scrollMarginTop) || 0;
        const top = Math.round(el.getBoundingClientRect().top + view.y - margin);

        return { el, top: Math.max(0, Math.min(maxScroll(), top)) };
    });

/** The last stop the page has reached at a scroll position, or -1 above the first one. */
export const stopAt = (stops: Stop[], scrollY: number) => {
    const line = scrollY + view.height * 0.05;

    return scrollY >= maxScroll() - 2 ? stops.length - 1 : stops.findLastIndex(({ top }) => top <= line);
};

let places: Stop[] = [];

export const coursePlaces = () => places;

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
