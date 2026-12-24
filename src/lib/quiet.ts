import { boxOf, type Box } from './places';
import { view } from './view';

export type { Box };

let texts: HTMLElement[] | undefined;

let known: { scrollY: number; boxes: Box[] } | undefined;

/** The texts on screen that stand right in the sky, in CSS pixels. Clouds, stars and the sun keep clear of them. */
export const textBoxes = () => {
    const { y: scrollY, height } = view;

    if (known?.scrollY === scrollY) return known.boxes;

    texts ??= [...document.querySelectorAll<HTMLElement>('[data-quiet-sky]')];

    const boxes = texts.map(boxOf).filter((box) => box.y + box.height > 0 && box.y < height);

    known = { scrollY, boxes };

    return boxes;
};

/** Has to follow whatever changes the size of a text after the page has scrolled. */
export const forgetBoxes = () => (known = undefined);

export const isInside = ({ x, y, width, height }: Box, pointX: number, pointY: number, margin = 0) =>
    pointX > x - margin && pointX < x + width + margin && pointY > y - margin && pointY < y + height + margin;
