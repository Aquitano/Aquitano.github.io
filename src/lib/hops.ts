import { SplitText } from 'gsap/SplitText';
import { gsap, prefersReducedMotion } from './gsap';

gsap.registerPlugin(SplitText);

/** How high a letter hops, in font sizes, and how much lower the ones beside it do. */
const HOP = { high: 0.28, beside: 0.5, reach: 2 };

/** Letters that somebody touches hop, and the ones beside them along with them. */
export function letHop(headings: Iterable<HTMLElement>) {
    if (prefersReducedMotion()) return;

    for (const heading of headings) {
        let letters: Element[] | undefined;

        heading.addEventListener('pointerdown', ({ clientX, button }) => {
            if (button) return;

            letters ??= SplitText.create(heading, { type: 'words,chars', aria: 'none' }).chars;
            const size = parseFloat(getComputedStyle(heading).fontSize);

            const middles = letters
                .map((letter) => letter.getBoundingClientRect())
                .map(({ x, width }) => x + width / 2);

            const away = middles.map((middle) => Math.abs(middle - clientX));
            const touched = away.indexOf(Math.min(...away));

            for (const [i, letter] of letters.entries()) {
                const beside = Math.abs(i - touched);

                if (beside > HOP.reach || gsap.isTweening(letter)) continue;

                const high = size * HOP.high * HOP.beside ** beside;
                gsap.timeline({ delay: beside * 0.05 })
                    .to(letter, { y: -high, duration: 0.14, ease: 'steps(4)' })
                    .to(letter, { y: 0, duration: 0.42, ease: 'bounce.out', clearProps: 'transform' });
            }
        });
    }
}
