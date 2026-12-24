import { view } from './view';

export type Box = { x: number; y: number; width: number; height: number };

/** What is sticky hangs at the top of the screen from one scroll position on, for so many pixels. */
type Place = Box & { hangs: boolean; sticks?: { from: number; pixels: number } };

const places = new Map<HTMLElement, Place>();

let pageHeight: number | undefined;

/** Counted from offsets, which leave out how far something has been moved from its place. */
const measure = (element: HTMLElement): Place => {
    const place: Place = { x: 0, y: 0, width: element.offsetWidth, height: element.offsetHeight, hangs: false };

    for (let part: Element | null = element; part instanceof HTMLElement; part = part.offsetParent) {
        const { position } = getComputedStyle(part);
        place.x += part.offsetLeft;
        place.hangs ||= position === 'fixed';

        // The offset of something sticky says where it is right now. All of them begin at the top of what they are in.
        if (position === 'sticky' && part.offsetParent) {
            place.sticks = { from: -place.y, pixels: part.offsetParent.clientHeight - part.offsetHeight };
        } else {
            place.y += part.offsetTop;
        }
    }

    if (place.sticks) place.sticks.from += place.y;

    return place;
};

/**
 * The box that an element has its place in on the screen right now, in CSS pixels. It is measured once for each layout
 * of the page and then follows the scroll position, because a box that is read after something was written keeps the
 * frame waiting for a new layout.
 */
export function boxOf(element: HTMLElement): Box {
    const known = places.get(element) ?? measure(element);
    places.set(element, known);
    const { x, y, width, height, hangs, sticks } = known;
    const stuck = sticks ? Math.max(0, Math.min(sticks.pixels, view.y - sticks.from)) : 0;

    return { x, y: hangs ? y : y - view.y + stuck, width, height };
}

export const bottomOf = (element: HTMLElement) => {
    const { y, height } = boxOf(element);

    return y + height;
};

/** The boxes of the single lines of a text where it has its place, however far it has been moved from there. */
export function linesOf(text: HTMLElement): Box[] {
    const range = document.createRange();
    range.selectNodeContents(text);
    const moved = text.getBoundingClientRect().y - boxOf(text).y;

    return [...range.getClientRects()].map(({ x, y, width, height }) => ({ x, y: y - moved, width, height }));
}

/** How far the page can scroll, in CSS pixels. */
export const maxScroll = () => Math.max(1, (pageHeight ??= document.documentElement.scrollHeight) - view.height);

/** Has to follow whatever changes the layout. Sky.astro does it for every new size of the window and of the page. */
export const forgetPlaces = () => {
    places.clear();
    pageHeight = undefined;
};
