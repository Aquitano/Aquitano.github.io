import { prefersReducedMotion } from './gsap';
import { boxOf, type Box } from './places';
import { view } from './view';

export type { Box };

type Carried = { boxes: Box[]; balloon?: Box };

const hangs = !prefersReducedMotion();

let texts: HTMLElement[] | undefined;

let known: { scrollY: number; boxes: Box[] } | undefined;

/** The texts on screen, in CSS pixels. Clouds, stars and everything that flies past keep clear of them. */
export const textBoxes = () => {
    const { y: scrollY, height: innerHeight } = view;

    if (known?.scrollY === scrollY) return known.boxes;

    texts ??= [...document.querySelectorAll<HTMLElement>('[data-quiet-sky]')];

    const boxes = texts.flatMap((text) => {
        // All of them are measured together, and none only once it comes up.
        const box = boxOf(text);

        // Texts that hang in the sky keep their place there after they have faded.
        if (hangs && text.closest('[data-passes]:not([data-near])')) return [];

        return box.y + box.height > 0 && box.y < innerHeight ? [box] : [];
    });

    known = { scrollY, boxes };

    return boxes;
};

/** Texts change size without the page scrolling when a font arrives or a line of text is replaced. */
export const forgetBoxes = () => (known = undefined);

/**
 * Where the pictures below the balloon are right now, whose white numbers would be lost in front of a cloud, and where
 * the balloon is on its way up, wherever somebody has pulled it.
 */
export const carried: Carried = { boxes: [] };

export const isInside = ({ x, y, width, height }: Box, pointX: number, pointY: number, margin = 0) =>
    pointX > x - margin && pointX < x + width + margin && pointY > y - margin && pointY < y + height + margin;
