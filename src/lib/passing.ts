import { coursePlaces } from './course';
import { gsap } from './gsap';
import { scrollToTarget } from './lenis';
import { forgetBoxes } from './quiet';
import { shownAt, stopNow, wayBack } from './scene';

/** How far a text sinks on its way in and again on its way out, in pixels of its type. Half the gap to what is above it. */
const SINKS = 6;

/** The size of a pixel of the type, in CSS pixels. */
let dot = 2;

const measure = () => {
    dot = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--dot'));
};

const indexOf = (stop: HTMLElement) => coursePlaces().findIndex(({ el }) => el === stop);

/** How far below its place, or above it, the text of a stop is right now, in CSS pixels. */
export const sunkAt = (stop: number) => {
    const here = stopNow();
    const isBelow = stop === here ? wayBack() > 0.5 : stop < here;

    return Math.round((1 - shownAt(stop)) * SINKS * dot) * (isBelow ? 1 : -1);
};

/**
 * The balloon climbs, so whatever it passes comes from above and sinks away below. All texts hang in one place, and each
 * comes and leaves as one piece.
 */
export function letTextsPass() {
    const texts = [...document.querySelectorAll<HTMLElement>('[data-passes]')].flatMap((text) => {
        const stop = text.closest<HTMLElement>('[data-stop]');

        return stop ? [{ text, stop, state: '' }] : [];
    });

    measure();
    window.addEventListener('resize', measure);

    gsap.ticker.add(() => {
        for (const entry of texts) {
            const { text, stop } = entry;
            const index = indexOf(stop);
            const shown = shownAt(index);
            const state = shown ? `${shown.toFixed(3)} ${sunkAt(index)}` : '';

            if (state === entry.state) continue;

            entry.state = state;
            const [opacity, y] = state.split(' ');

            if (text.hasAttribute('data-near') !== shown > 0) {
                text.toggleAttribute('data-near', shown > 0);
                forgetBoxes();
            }

            text.style.opacity = opacity;
            text.style.transform = y && y !== '0' ? `translateY(${y}px)` : '';
        }
    });

    for (const { text, stop } of texts) {
        // A link can get the focus while its text is out of sight, and then the page flies there.
        text.addEventListener('focusin', ({ target }) => {
            const byKeyboard = target instanceof Element && target.matches(':focus-visible');

            if (byKeyboard && stopNow() !== indexOf(stop)) scrollToTarget(stop);
        });
    }
}
