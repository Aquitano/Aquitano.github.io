import { view } from './view';

export type Box = { x: number; y: number; width: number; height: number };

type Place = Box & { hangs: boolean };

const places = new Map<HTMLElement, Place>();

let pageHeight: number | undefined;

/** Counted from offsets, which leave out how far something has been moved from its place. */
const measure = (element: HTMLElement): Place => {
    const place: Place = { x: 0, y: 0, width: element.offsetWidth, height: element.offsetHeight, hangs: false };

    for (let part: Element | null = element; part instanceof HTMLElement; part = part.offsetParent) {
        place.x += part.offsetLeft;
        place.y += part.offsetTop;
        place.hangs ||= getComputedStyle(part).position === 'fixed';
    }

    return place;
};

/**
 * The box that an element has its place in on the screen right now, in CSS pixels. It is measured once for each layout
 * of the page and then follows the scroll position, because a box that is read after something was written keeps the
 * frame waiting for a new layout. Nothing sticky is measured this way, whose offset depends on the scroll position.
 */
export function boxOf(element: HTMLElement): Box {
    const known = places.get(element) ?? measure(element);
    places.set(element, known);
    const { x, y, width, height, hangs } = known;

    return { x, y: hangs ? y : y - view.y, width, height };
}

export const isInside = ({ x, y, width, height }: Box, pointX: number, pointY: number, margin = 0) =>
    pointX > x - margin && pointX < x + width + margin && pointY > y - margin && pointY < y + height + margin;

/** From a point to the closest side of a box, or 0 inside of it. */
export const awayFrom = ({ x, y, width, height }: Box, point: { x: number; y: number }) =>
    Math.hypot(Math.max(x - point.x, 0, point.x - x - width), Math.max(y - point.y, 0, point.y - y - height));

export const bottomOf = (element: HTMLElement) => {
    const { y, height } = boxOf(element);

    return y + height;
};

/** How far the page can scroll, in CSS pixels. */
export const maxScroll = () => Math.max(1, (pageHeight ??= document.documentElement.scrollHeight) - view.height);

/** Has to follow whatever changes the layout. Sky.astro does it for every new size of the window and of the page. */
export const forgetPlaces = () => {
    places.clear();
    pageHeight = undefined;
};
