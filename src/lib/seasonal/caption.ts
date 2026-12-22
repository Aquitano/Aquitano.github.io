import { prefersReducedMotion } from '../gsap';
import { EASE_OUT_STRONG, fadeOutOnAbort } from './stage';

/** The clouds have formed the name by about here. */
export const INTRO_MS = 1400;

/** Puts a line under the name. Returns false when the page has no place for one. */
export function captionName(signal: AbortSignal, text: string, onLoad: boolean) {
    const status = document.querySelector<HTMLElement>('[data-hero] [data-hero-status]');

    if (!status) return false;

    const caption = document.createElement('span');
    caption.className = 'mt-2 block w-fit bg-deep px-2.5 py-1 font-bold';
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
