import { gsap } from './gsap';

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

    gsap.ticker.add(() => {
        const now = `${window.scrollY} ${window.innerWidth} ${window.innerHeight}`;

        if (now === shown) return;

        shown = now;
        texts ??= textsOnPage();
        const edge = header.offsetHeight * STARTS;
        const rows = ROWS * parseFloat(getComputedStyle(root).getPropertyValue('--cell'));
        const boxes = texts.map((text) => text.getBoundingClientRect());

        for (const [i, text] of texts.entries()) {
            const { top, bottom } = boxes[i];
            const fades = top < edge + rows && bottom > 0;
            text.toggleAttribute('data-fades', fades);

            if (fades) text.style.setProperty('--under', `${edge - top}px`);
        }
    });
}
