import { CLOCK, courseAt, coursePlaces, shownAt } from './course';
import { gsap } from './gsap';
import { scrollToTarget } from './lenis';

/** How far a text sinks on its way in and again on its way out, in pixels of its type. */
const SINKS = 12;

/**
 * The balloon climbs, so whatever it passes comes from above and sinks away below. All texts hang in one place, and each
 * comes and leaves as one piece, by the clock that the pictures and the signs go by as well.
 */
export function letTextsPass() {
    const texts = [...document.querySelectorAll<HTMLElement>('[data-passes]')].flatMap((text) => {
        const stop = text.closest<HTMLElement>('[data-stop]');

        return stop ? [{ text, stop, state: '' }] : [];
    });

    let dot = 2;
    let passed = '';

    const measure = () => {
        dot = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--dot'));
        passed = '';
    };

    measure();
    window.addEventListener('resize', measure);

    gsap.ticker.add(() => {
        const { scrollY } = window;
        const places = coursePlaces();
        const now = `${scrollY} ${places.length} ${places.at(-1)?.top}`;

        if (now === passed) return;

        passed = now;
        const course = courseAt(scrollY);

        for (const entry of texts) {
            const { text, stop } = entry;
            const index = places.findIndex(({ el }) => el === stop);
            const shown = shownAt(index, course);
            const sunk = Math.round((1 - shown) * SINKS * dot) * (course > index ? 1 : -1);
            const state = shown ? `${shown.toFixed(3)} ${sunk}` : '';

            if (state === entry.state) continue;

            entry.state = state;
            const [opacity, y] = state.split(' ');
            text.toggleAttribute('data-near', shown > 0);
            text.style.opacity = opacity;
            text.style.transform = y && y !== '0' ? `translateY(${y}px)` : '';
        }
    });

    for (const { text, stop } of texts) {
        // A link can get the focus while its text is out of sight, and then the page flies there.
        text.addEventListener('focusin', ({ target }) => {
            const byKeyboard = target instanceof Element && target.matches(':focus-visible');
            const index = coursePlaces().findIndex(({ el }) => el === stop);

            if (byKeyboard && Math.abs(courseAt(window.scrollY) - index) > CLOCK.leaves.from) scrollToTarget(stop);
        });
    }
}
