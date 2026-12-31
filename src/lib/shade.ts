import { gsap } from './gsap';
import { lightFrom } from './sun';
import { view } from './view';

/** From here on to one side the light no longer counts as coming from straight above. */
const ASIDE = 0.12;

/** Seconds that the light has to stay on a side until the shade turns. A pointer that quickly comes and goes does not shake it. */
const STAYS = 0.4;

/** Turns the shade of the address on the hill away from the sun or the moon. Text that is there to be read keeps its own. */
export function shadeAddress() {
    const address = document.querySelector<HTMLElement>('[data-copy-email]');

    if (!address) return;

    // The stylesheet begins with this side.
    let shown = -1;
    let next = { across: shown, since: 0 };

    gsap.ticker.add((time) => {
        const { x } = lightFrom({ x: view.width / 2, y: view.height / 2 });
        const across = Math.abs(x) < ASIDE ? 0 : -Math.sign(x);

        if (across !== next.across) next = { across, since: time };

        if (across === shown || time - next.since < STAYS) return;

        shown = across;
        address.style.setProperty('--shade-x', String(across));
    });
}
