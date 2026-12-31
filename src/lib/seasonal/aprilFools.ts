import { gsap, prefersReducedMotion } from '../gsap';
import type { EffectRun } from '../seasons';
import { pixelIcon } from './sprite';
import { EASE_OUT_STRONG, fadeOutOnAbort, styleUntil } from './stage';

export const icon = pixelIcon([
    '..#####..',
    '.#.....#.',
    '#.......#',
    '#.##..#.#',
    '#.......#',
    '#.#...#.#',
    '#..###..#',
    '.#.....#.',
    '..#####..',
]);

const DODGES = 2;

const LEAP_PX = 170;

const NOTICE_PX = 70;

const GIVE_UP_MS = 900;

/** The header's Contact link hops away from the cursor twice before it gives up. */
export function start(signal: AbortSignal, { reveal }: EffectRun) {
    const link = document.querySelector<HTMLElement>('[data-nav-link][href$="#contact"]');
    const beside = document.querySelector<HTMLElement>('[data-header-links]');

    if (!link || !beside) return;

    // Reduced motion still gets the joke, but the link jumps instead of sliding.
    const still = prefersReducedMotion();
    let dodges = 0;
    let leaping = false;
    let offset = 0;
    let leap: Animation | undefined;
    let givingUp: ReturnType<typeof setTimeout> | undefined;

    const note = document.createElement('span');
    note.setAttribute('role', 'status');
    note.className = 'pointer-events-none font-bold';
    Object.assign(note.style, { position: 'absolute', top: 'calc(100% + 0.75rem)', left: '0', whiteSpace: 'nowrap' });

    styleUntil(signal, link, { position: 'relative', display: 'inline-block' });
    link.append(note);
    fadeOutOnAbort(signal, note);
    signal.addEventListener('abort', () => {
        clearTimeout(givingUp);
        leap?.cancel();
    });

    // A dodge hops, so a jump back past the cursor reads as leaping over it rather than sliding through.
    const slideTo = (x: number, duration: number, hop = 0) => {
        leap?.cancel();
        leap = link.animate(
            [
                { translate: `${offset}px 0` },
                { translate: `${(offset + x) / 2}px ${hop}px`, offset: 0.45 },
                { translate: `${x}px 0` },
            ],
            { duration: still ? 0 : duration, easing: EASE_OUT_STRONG, fill: 'forwards' },
        );
        offset = x;

        return leap;
    };

    // A click that lands mid-leap would follow a link the visitor never aimed at.
    link.addEventListener(
        'click',
        (e) => {
            if (!leaping) return;

            e.preventDefault();
            e.stopPropagation();
        },
        { capture: true, signal },
    );

    const giveUp = () => {
        slideTo(0, 700);
        note.textContent = 'April Fools';
        note.animate([{ opacity: 0 }, { opacity: 1 }], {
            duration: 500,
            delay: still ? 0 : 500,
            fill: 'backwards',
        }).finished.then(reveal, () => {});
    };

    const dodge = (e: PointerEvent) => {
        if (leaping || e.pointerType !== 'mouse') return;

        // The links of the header are out of sight beside the greeting.
        if (link.closest('[data-waits]')) return;

        const { left, right, top, bottom } = link.getBoundingClientRect();
        const dx = Math.max(left - e.clientX, e.clientX - right, 0);
        const dy = Math.max(top - e.clientY, e.clientY - bottom, 0);

        if (Math.hypot(dx, dy) > NOTICE_PX) return;

        // It has the gap between its own place and the links beside it to run in, and hops back once that is used up.
        const room = gsap.utils.clamp(0, LEAP_PX, beside.getBoundingClientRect().left - 24 - (right - offset));
        leaping = true;
        dodges += 1;
        slideTo(offset ? 0 : room, 420, 14).addEventListener('finish', () => (leaping = false), { once: true });

        if (dodges < DODGES) return;

        window.removeEventListener('pointermove', dodge);
        givingUp = setTimeout(giveUp, GIVE_UP_MS);
    };

    window.addEventListener('pointermove', dodge, { passive: true, signal });
}
