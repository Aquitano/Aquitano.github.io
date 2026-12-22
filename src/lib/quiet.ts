import { prefersReducedMotion } from './gsap';

export type Box = { x: number; y: number; width: number; height: number };

type Reading = { boxes?: Box[] };

const readings: Reading[] = [];

let readAt = '';

const hangs = !prefersReducedMotion();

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

            const { left, top, bottom, width, height } = element.getBoundingClientRect();

            return bottom > 0 && top < innerHeight ? [{ x: left, y: top, width, height }] : [];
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

export const isInside = ({ x, y, width, height }: Box, pointX: number, pointY: number, margin = 0) =>
    pointX > x - margin && pointX < x + width + margin && pointY > y - margin && pointY < y + height + margin;
