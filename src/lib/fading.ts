import { gsap } from './gsap';
import { bottomOf, boxOf } from './places';
import { view } from './view';

/** Where the texts begin to come back below the links, as a share of the header's height. */
const STARTS = 0.75;

/** Rows of `--fades`, in which they come back. */
const ROWS = 8;

/** The header lies over the open sky on the flight, so a text that scrolls up to it comes apart before it gets behind the links. */
export function letTextsFade(header: HTMLElement) {
    const root = document.documentElement;
    let texts: HTMLElement[] | undefined;
    let shown = '';

    const textsOnPage = () => {
        // Those that src/lib/passing.ts moves never get that high.
        const selector = '[data-quiet-sky]:not([data-passes], [data-passes] *)';
        // Without WebGL the headings are plain text as well.
        const headings = root.dataset.sky === 'off' ? ', [data-sky-words]' : '';

        return [...document.querySelectorAll<HTMLElement>(selector + headings)];
    };

    let rows = 0;

    const measure = () => {
        rows = ROWS * parseFloat(getComputedStyle(root).getPropertyValue('--cell'));
        shown = '';
    };

    measure();
    window.addEventListener('resize', measure);

    gsap.ticker.add(() => {
        const now = String(view.y);

        if (now === shown) return;

        shown = now;
        texts ??= textsOnPage();
        const edge = boxOf(header).height * STARTS;

        for (const text of texts) {
            const { y } = boxOf(text);
            const fades = y < edge + rows && bottomOf(text) > 0;
            text.toggleAttribute('data-fades', fades);

            if (fades) text.style.setProperty('--under', `${edge - y}px`);
        }
    });
}
