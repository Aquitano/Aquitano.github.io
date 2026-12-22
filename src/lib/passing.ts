import { gsap } from './gsap';
import { scrollToTarget } from './lenis';

/** Where a text starts to move in and is gone again, as shares of the screen that its stop is away. */
const REACH = 0.56;

const RESTS = 0.27;

/** The last text of the climb stays until the balloon bursts, which hides it. */
const STAYS = 1.4;

/** How far a line sinks on its way in and again on its way out, as a share of the screen. */
const SINKS = 0.2;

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
        const until = stays ? STAYS : REACH;
        const stagger = { each: 0.022, from: 'end' } as const;
        const duration = REACH - RESTS - stagger.each * (lines.length - 1);
        const sinks = () => window.innerHeight * SINKS;

        // The timeline leaves a line alone until its turn comes.
        gsap.set(lines, { opacity: 0 });

        const pass = gsap
            .timeline({
                defaults: { duration, stagger },
                scrollTrigger: {
                    trigger: stop,
                    start: `top ${REACH * 100}%`,
                    end: `top ${-until * 100}%`,
                    scrub: true,
                    invalidateOnRefresh: true,
                    onToggle: ({ isActive }) => text.toggleAttribute('data-near', isActive),
                },
            })
            .fromTo(lines, { y: () => -sinks(), opacity: 0 }, { y: 0, opacity: 1, ease: 'power2.out' }, 0);

        if (stays) pass.to({}, { duration: until + RESTS, stagger: 0 }, REACH - RESTS);
        else pass.to(lines, { y: sinks, opacity: 0, ease: 'power2.in' }, REACH + RESTS);

        // A link can get the focus while its text is out of sight, and then the page flies there.
        text.addEventListener('focusin', ({ target }) => {
            const byKeyboard = target instanceof Element && target.matches(':focus-visible');

            if (byKeyboard && Math.abs(stop.getBoundingClientRect().top) > window.innerHeight * RESTS) {
                scrollToTarget(stop);
            }
        });
    }
}
