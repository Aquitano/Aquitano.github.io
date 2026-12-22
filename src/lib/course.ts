import { gsap } from './gsap';
import { isWide } from './layout';
import { stopsOnPage, type Stop } from './stops';

/** Something a stop puts on the screen, in CSS pixels: across the screen and down from the top of the stop. */
export type Block = { left: number; right: number; top: number; bottom: number; afterBurst: boolean };

/** Where the balloon hangs while the page rests at a stop, and the room it has there. */
export type Berth = { x: number; y: number; room: number; zoom: number };

export type Place = Stop & {
    /** Where on the page the stop begins, and for how much of the scroll its screen stays put. */
    start: number;
    held: number;
    /** The text and the figure, which the balloon never crosses. */
    blocks: Block[];
    berth: Berth;
};

let places: Place[] = [];

export const coursePlaces = () => places;

const clamp01 = gsap.utils.clamp(0, 1);

/** Reads from the page where each stop is, what it shows and where the balloon belongs beside it. */
export function measureCourse() {
    places = stopsOnPage().flatMap((stop) => {
        const mark = stop.el.querySelector<HTMLElement>('[data-berth]');

        if (!mark) return [];

        const box = stop.el.getBoundingClientRect();
        const stage = stop.el.querySelector('[data-pinned]')?.getBoundingClientRect();
        const origin = stage?.top ?? box.top;
        const berth = mark.getBoundingClientRect();

        // Beside the text a picture stays where it is, and the balloon has a column of its own.
        const pictures = isWide() ? '' : ', [data-project-link]';
        const shown = `[data-quiet-sky], [data-sky-words], [data-figure]${pictures}`;

        const blocks = [...stop.el.querySelectorAll(shown)].map((el) => {
            const { left, right, top, bottom } = el.getBoundingClientRect();

            return {
                left,
                right,
                top: top - origin,
                bottom: bottom - origin,
                afterBurst: el.hasAttribute('data-aftermath'),
            };
        });

        return [
            {
                ...stop,
                start: box.top + window.scrollY,
                held: stage ? box.height - stage.height : 0,
                blocks,
                berth: {
                    x: berth.left + berth.width / 2,
                    y: berth.top - origin,
                    room: berth.width / 2,
                    zoom: Number(mark.dataset.zoom),
                },
            },
        ];
    });
}

/** Where the flight is at a scroll position: 3 rests at the fourth stop, 3.5 is halfway on to the fifth. */
export function courseAt(scrollY: number) {
    const index = places.findLastIndex(({ top }) => top <= scrollY);

    if (index < 0) return 0;

    const next = places.at(index + 1);

    return next ? index + clamp01((scrollY - places[index].top) / (next.top - places[index].top)) : index;
}

/** How far down the screen the top of a stop is, or of the part of it that stays put. */
export const screenTop = ({ start, held }: Place, scrollY: number) =>
    start - scrollY + Math.max(0, Math.min(held, scrollY - start));

/**
 * How many screens below its place the scenery of a stop is. On the way up the world sinks past the balloon, and on the
 * way down it rises.
 */
export const sinkOf = (stop: number, course: number, burstStop: number) =>
    stop < burstStop ? course - stop : stop - course;
