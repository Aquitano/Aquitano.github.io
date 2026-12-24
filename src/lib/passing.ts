import { CLOCK, courseAt, coursePlaces, shownAt, way } from './course';
import { gsap } from './gsap';
import { scrollToTarget } from './lenis';
import { forgetBoxes } from './quiet';
import { view } from './view';

/** How far a text sinks on its way in and again on its way out, in pixels of its type. Half the gap to what is above it. */
const SINKS = 6;

/** The size of a pixel of the type, in CSS pixels. */
let dot = 2;

/** How far below its place, or above it, the text of a stop is right now, in CSS pixels. */
export const sunkAt = (stop: number, course: number) =>
    Math.round((1 - shownAt(stop, course)) * SINKS * dot) * (course > stop ? 1 : -1);

/** A link can get the focus while it is out of sight, and then the page flies there. */
export function comeToFocus(element: HTMLElement, stop: HTMLElement) {
    element.addEventListener('focusin', ({ target }) => {
        const byKeyboard = target instanceof Element && target.matches(':focus-visible');
        const index = coursePlaces().findIndex(({ el }) => el === stop);

        if (byKeyboard && Math.abs(courseAt(view.y) - index) > CLOCK.leaves.from) scrollToTarget(stop);
    });
}

/**
 * The balloon climbs, so whatever it passes comes from above and sinks away below. All texts hang in one place, and each
 * comes and leaves as one piece, by the clock that the pictures and the signs go by as well.
 */
export function letTextsPass() {
    const texts = [...document.querySelectorAll<HTMLElement>('[data-passes]')].flatMap((text) => {
        const stop = text.closest<HTMLElement>('[data-stop]');

        return stop ? [{ text, stop, state: '' }] : [];
    });

    let passed = '';

    const measure = () => {
        dot = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--dot'));
        passed = '';
    };

    measure();
    window.addEventListener('resize', measure);

    gsap.ticker.add(() => {
        const { y: scrollY } = view;
        const places = coursePlaces();
        const now = `${scrollY} ${way.back.toFixed(2)} ${places.length} ${places.at(-1)?.top}`;

        if (now === passed) return;

        passed = now;
        const course = courseAt(scrollY);

        for (const entry of texts) {
            const { text, stop } = entry;
            const index = places.findIndex(({ el }) => el === stop);
            const shown = shownAt(index, course);
            const state = shown ? `${shown.toFixed(3)} ${sunkAt(index, course)}` : '';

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

    for (const { text, stop } of texts) comeToFocus(text, stop);
}
