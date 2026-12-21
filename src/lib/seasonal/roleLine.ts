import { prefersReducedMotion } from '../gsap';
import { EASE_OUT_STRONG, fadeOutOnAbort } from './stage';

/** The hero intro has brought the name and role line in by about here. */
export const INTRO_MS = 1400;

/** Adds a line under the hero's role line. Returns false when the page has no role line. */
export function captionRoleLine(signal: AbortSignal, text: string, onLoad: boolean) {
    const status = document.querySelector<HTMLElement>('[data-hero] [data-hero-status]');

    if (!status) return false;

    const caption = document.createElement('span');
    caption.className = 'mt-2 block font-bold';
    caption.textContent = text;
    status.append(caption);
    fadeOutOnAbort(signal, caption);

    if (!prefersReducedMotion()) {
        caption.animate([{ opacity: 0 }, { opacity: 1 }], {
            duration: 600,
            delay: onLoad ? INTRO_MS : 0,
            easing: EASE_OUT_STRONG,
            fill: 'backwards',
        });
    }

    return true;
}
