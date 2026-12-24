import { boxOf } from './places';
import { approach } from './scene';
import { view } from './view';

type Point = { x: number; y: number };

/** Seconds that it takes to fall or to come up. It is out of the way before anybody reads what comes next. */
const FALLS = 0.4;

/** The board above the list of all jobs. The balloon brings it from below, and it falls off when the balloon goes on. */
export function createBoard(el: HTMLElement) {
    let held: number | undefined;

    return {
        isMoving: () => held !== undefined && held > 0 && held < 1,
        /** Hangs it from the end of the rope, in CSS pixels, and says where the rope meets it while that holds it. */
        hang: (end: Point, isHeld: boolean, delta: number): Point | undefined => {
            held = held === undefined ? Number(isHeld) : approach(held, Number(isHeld), delta / FALLS);
            el.toggleAttribute('data-live', held > 0);

            if (!held) return undefined;

            const y = Math.round(end.y + (1 - held) ** 2 * (view.height - end.y));
            el.style.transform = `translate(${Math.round(end.x - boxOf(el).width / 2)}px, ${y}px)`;

            return isHeld || held === 1 ? { x: end.x, y } : undefined;
        },
    };
}
