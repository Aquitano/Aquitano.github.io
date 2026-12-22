import { prefersReducedMotion } from './gsap';

export type Box = { x: number; y: number; width: number; height: number };

type Reading = { boxes?: Box[] };

type Carried = { boxes: Box[]; balloon?: Box };

const readings: Reading[] = [];

let readAt = '';

const hangs = !prefersReducedMotion();

/** The box around an element, or around its lines where src/lib/passing.ts moves them. */
const boxAround = (element: Element) => {
    const lines = element.matches('[data-passes]') ? [...element.children] : [element];
    const boxes = lines.map((line) => line.getBoundingClientRect());
    const left = Math.min(...boxes.map((box) => box.left));
    const top = Math.min(...boxes.map((box) => box.top));

    return {
        x: left,
        y: top,
        width: Math.max(...boxes.map((box) => box.right)) - left,
        height: Math.max(...boxes.map((box) => box.bottom)) - top,
    };
};

/** A reader for the boxes that some elements take up on the screen right now, in CSS pixels. */
const onScreen = (selector: string) => {
    const reading: Reading = {};
    let elements: Element[] | undefined;
    readings.push(reading);

    return () => {
        const { innerHeight, innerWidth, scrollY } = window;
        const at = `${scrollY} ${innerWidth} ${innerHeight}`;

        if (at !== readAt) forgetBoxes();

        readAt = at;
        elements ??= [...document.querySelectorAll(selector)];

        reading.boxes ??= elements.flatMap((element) => {
            // Texts that hang in the sky keep their place there after they have faded.
            if (hangs && element.closest('[data-passes]:not([data-near])')) return [];

            const box = boxAround(element);

            return box.y + box.height > 0 && box.y < innerHeight ? [box] : [];
        });

        return reading.boxes;
    };
};

/** Texts change size without the page scrolling when a font arrives or a line of text is replaced. */
export const forgetBoxes = () => {
    for (const reading of readings) reading.boxes = undefined;
};

/** The texts on screen. Clouds, stars and everything that flies past keep clear of them. */
export const textBoxes = onScreen('[data-quiet-sky]');

/**
 * Where the pictures below the balloon are right now, whose white numbers would be lost in front of a cloud, and where
 * the balloon is on its way up, wherever somebody has pulled it.
 */
export const carried: Carried = { boxes: [] };

export const isInside = ({ x, y, width, height }: Box, pointX: number, pointY: number, margin = 0) =>
    pointX > x - margin && pointX < x + width + margin && pointY > y - margin && pointY < y + height + margin;
