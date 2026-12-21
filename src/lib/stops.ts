export type Stop = { el: HTMLElement; label: string; top: number };

export const maxScroll = () => Math.max(1, document.documentElement.scrollHeight - window.innerHeight);

/** The places on the page a visitor can go to, each with the scroll position an anchor jump would land on. */
export const stopsOnPage = (): Stop[] =>
    [...document.querySelectorAll<HTMLElement>('[data-stop]')].map((el) => {
        const margin = parseFloat(getComputedStyle(el).scrollMarginTop) || 0;
        const top = Math.round(el.getBoundingClientRect().top + window.scrollY - margin);

        return { el, label: el.dataset.stop ?? '', top: Math.max(0, Math.min(maxScroll(), top)) };
    });

/** The last stop the page has reached at a scroll position. */
export const stopAt = (stops: Stop[], scrollY: number) => {
    const line = scrollY + window.innerHeight * 0.35;
    const reached = stops.findLastIndex(({ top }) => top <= line);

    return Math.max(0, scrollY >= maxScroll() - 2 ? stops.length - 1 : reached);
};
