import { maxScroll } from './places';
import { view } from './view';

export type Stop = { el: HTMLElement; label: string; top: number };

/** The places on the page a visitor can go to, each with the scroll position an anchor jump would land on. */
export const stopsOnPage = (): Stop[] =>
    [...document.querySelectorAll<HTMLElement>('[data-stop]')].map((el) => {
        const margin = parseFloat(getComputedStyle(el).scrollMarginTop) || 0;
        const top = Math.round(el.getBoundingClientRect().top + view.y - margin);

        return { el, label: el.dataset.stop ?? '', top: Math.max(0, Math.min(maxScroll(), top)) };
    });

/** The last stop the page has reached at a scroll position, or -1 above the first one. */
export const stopAt = (stops: Stop[], scrollY: number) => {
    const line = scrollY + view.height * 0.05;

    return scrollY >= maxScroll() - 2 ? stops.length - 1 : stops.findLastIndex(({ top }) => top <= line);
};
