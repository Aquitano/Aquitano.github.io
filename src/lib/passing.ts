import { staysFor } from './course';
import { gsap } from './gsap';
import { isWide } from './layout';
import { scrollToTarget } from './lenis';

/** Where a text starts to move in and is gone again, as shares of the screen that its stop is away. */
const REACH = 0.46;

const RESTS = 0.23;

/** How far a line sinks on its way in and again on its way out, as a share of the screen. A phone has the picture there. */
const SINKS = { wide: 0.2, narrow: 0.1 };

/**
 * The balloon climbs, so whatever it passes comes from above and sinks away below. Each text hangs in its place while
 * the page rests at its stop, and its lines arrive and leave from the last to the first.
 */
export function letTextsPass() {
    for (const text of document.querySelectorAll<HTMLElement>('[data-passes]')) {
        const stop = text.closest<HTMLElement>('[data-stop]');

        if (!stop) continue;

        const lines = [...text.children];
        const stays = text.dataset.passes === 'in';
        const length = () => stop.offsetHeight / window.innerHeight;
        /** The last screen of a long stop takes a text that stays along as the page scrolls it away. */
        const until = () => (stays ? length() : staysFor(length()) + REACH);
        const stagger = { each: 0.022, from: 'end' } as const;
        const duration = REACH - RESTS - stagger.each * (lines.length - 1);
        const sinks = () => window.innerHeight * (isWide() ? SINKS.wide : SINKS.narrow);

        // The timeline leaves a line alone until its turn comes.
        gsap.set(lines, { opacity: 0 });

        const pass = gsap
            .timeline({
                defaults: { duration, stagger },
                scrollTrigger: {
                    trigger: stop,
                    start: `top ${REACH * 100}%`,
                    end: () => `top ${-until() * 100}%`,
                    scrub: true,
                    invalidateOnRefresh: true,
                    onToggle: ({ isActive }) => text.toggleAttribute('data-near', isActive),
                },
            })
            .fromTo(lines, { y: () => -sinks(), opacity: 0 }, { y: 0, opacity: 1, ease: 'power2.out' }, 0);

        if (stays) {
            const leaves = { y: () => -window.innerHeight, duration: 1, stagger: 0, ease: 'none' };
            pass.to(lines, leaves, REACH + length() - 1);
        } else {
            pass.to(lines, { y: sinks, opacity: 0, ease: 'power2.in' }, REACH + staysFor(length()) + RESTS);
        }

        // A link can get the focus while its text is out of sight, and then the page flies there.
        text.addEventListener('focusin', ({ target }) => {
            const byKeyboard = target instanceof Element && target.matches(':focus-visible');

            if (byKeyboard && Math.abs(stop.getBoundingClientRect().top) > window.innerHeight * RESTS) {
                scrollToTarget(stop);
            }
        });
    }
}
