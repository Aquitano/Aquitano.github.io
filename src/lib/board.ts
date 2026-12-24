import { boxOf } from './places';
import { approach } from './scene';

type Point = { x: number; y: number };

/** Seconds that it takes to turn into sight or out of it. */
const TURNS_IN = 0.24;

/** It gets this many widths on the way, like the sign to the next stop. */
const WIDTHS = 6;

/** The board above the list of all jobs. It turns in on the rope of the balloon, so it never passes a text. */
export function createBoard(el: HTMLElement) {
    let held: number | undefined;

    return {
        isMoving: () => held !== undefined && held > 0 && held < 1,
        /** Hangs it from the end of the rope, in CSS pixels, and says whether that has something to hold. */
        hang: ({ x, y }: Point, isHeld: boolean, delta: number) => {
            held = held === undefined ? Number(isHeld) : approach(held, Number(isHeld), delta / TURNS_IN);
            el.toggleAttribute('data-live', held > 0);

            if (!held) return false;

            const left = Math.round(x - boxOf(el).width / 2);
            el.style.transform = `translate(${left}px, ${Math.round(y)}px) scaleX(${Math.ceil(held * WIDTHS) / WIDTHS})`;

            return true;
        },
    };
}
