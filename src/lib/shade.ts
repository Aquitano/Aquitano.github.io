import { gsap } from './gsap';
import { lightFrom } from './sun';
import { view } from './view';

/** From here on to one side the light no longer counts as coming from straight above. */
const ASIDE = 0.12;

/** Turns the shade of solid letters away from the sun or the moon, in whole pixels. */
export function shadeLetters() {
    // On the root they would restyle everything on the page.
    const letters = [...document.querySelectorAll<HTMLElement>('.shaded, [data-copy-email]')];
    let shown = '';

    gsap.ticker.add(() => {
        const { x, y } = lightFrom({ x: view.width / 2, y: view.height / 2 });
        const across = Math.abs(x) < ASIDE ? 0 : -Math.sign(x);
        // Straight from the side there is still the light of the sky above.
        const down = y > ASIDE ? -1 : 1;
        const key = `${across} ${down}`;

        if (key === shown) return;

        shown = key;

        for (const { style } of letters) {
            style.setProperty('--shade-x', String(across));
            style.setProperty('--shade-y', String(down));
        }
    });
}
