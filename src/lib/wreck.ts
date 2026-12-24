import { SplitText } from 'gsap/SplitText';
import { gsap, prefersReducedMotion } from './gsap';
import { letBreak } from './loose';

/** Fired on the document when everything on the screen comes down. */
export const WRECKED = 'wrecked';

const TYPED = 'break';

/** Texts that come down word by word. */
const TEXTS = '[data-heading], .row > :not(.opens), .did li, .title, .aside, .summary, .label, .text, .tool p';

/** What comes down in one piece. */
const PIECES =
    '[data-header] .name, [data-nav-link], [data-header-links] > a, .sign, .links > a, .tool > div > a, [data-toy-stand], [data-demo] > .stage, .key, .tile, .address, .stone, .hut';

gsap.registerPlugin(SplitText);

const seen = (selector: string) =>
    [...document.querySelectorAll<HTMLElement>(selector)].filter((el) => {
        const { top, bottom } = el.getBoundingClientRect();

        return top < window.innerHeight && bottom > 0 && el.checkVisibility({ visibilityProperty: true });
    });

let wreck: gsap.core.Timeline | undefined;

/** Everything on the screen falls onto a heap at its lower edge and climbs back to where it was. */
const letAllBreak = () => {
    if (wreck?.isActive()) return;

    // The heading above may be pressing one of the names down, and what is split comes back as it was.
    gsap.set('[data-job] h3', { clearProps: 'transform' });
    const texts = SplitText.create(seen(TEXTS), { type: 'words', aria: 'none' });
    const parts = [...texts.words, ...seen(PIECES)];
    const falls = parts.map((part) => window.innerHeight - part.getBoundingClientRect().bottom);

    letBreak();
    document.dispatchEvent(new Event(WRECKED));

    wreck = gsap
        .timeline({
            onComplete: () => {
                gsap.set(parts, { clearProps: 'transform' });
                texts.revert();
            },
        })
        .to(parts, {
            y: (i: number) => falls[i] - gsap.utils.random(0, 12),
            x: () => gsap.utils.random(-40, 40),
            rotation: () => gsap.utils.random(-24, 24),
            duration: 0.9,
            ease: 'bounce.out',
            stagger: { amount: 0.35, from: 'random' },
        })
        // It keeps working.
        .to(
            parts,
            { x: 0, y: 0, rotation: 0, duration: 0.5, ease: 'back.out(1.2)', stagger: { amount: 0.8 } },
            '+=0.35',
        );
};

if (!prefersReducedMotion()) {
    let typed = '';

    // Before the shortcuts hear of it, because the last letter of the word is one of them.
    window.addEventListener(
        'keydown',
        (e) => {
            if (e.metaKey || e.ctrlKey || e.altKey) return;

            typed = (typed + e.key.toLowerCase()).slice(-TYPED.length);

            if (typed !== TYPED) return;

            e.stopImmediatePropagation();
            letAllBreak();
        },
        { capture: true },
    );
}
