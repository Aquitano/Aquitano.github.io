import Lenis from 'lenis';
import 'lenis/dist/lenis.css';
import { prefersReducedMotion } from './media';

const JUMP_DURATION = 1.2;

let lenis: Lenis | null = null;

const scrollListeners = new Set<() => void>();

const jumpDestinations = new WeakMap<object, number>();

/**
 * Registers a callback for Lenis scroll updates without forcing Lenis to depend
 * on GSAP/ScrollTrigger on pages that don't load them.
 */
export function onSmoothScroll(fn: () => void) {
    if (lenis) {
        lenis.on('scroll', fn);

        return;
    }

    scrollListeners.add(fn);
}

/**
 * Starts Lenis with its own rAF loop. Skipped entirely under reduced motion,
 * which leaves native scrolling in place.
 */
export function initSmoothScroll() {
    if (lenis || prefersReducedMotion()) return;

    const instance = new Lenis({ autoRaf: true, anchors: { duration: JUMP_DURATION } });

    for (const listener of scrollListeners) instance.on('scroll', listener);
    scrollListeners.clear();
    lenis = instance;
}

/**
 * Where the page is heading rather than where it is mid-animation, so repeated
 * relative jumps chain instead of re-targeting the same stop. Lenis reports the
 * in-flight value as `targetScroll` during programmatic scrolls, so each jump's
 * `userData` object keys its destination here. Lenis replaces that object as
 * soon as any other scroll (wheel, anchor, another jump) takes over.
 */
export function targetScrollY() {
    if (!lenis) return window.scrollY;

    const destination = jumpDestinations.get(lenis.userData);

    return lenis.isScrolling && destination !== undefined ? destination : lenis.targetScroll;
}

/**
 * Scrolls via Lenis when it is running, otherwise falls back to the native API
 * so reduced-motion and no-JS paths behave as before.
 */
export function scrollToTarget(target: number | HTMLElement, { immediate = false } = {}) {
    if (lenis) {
        const userData = {};

        if (!(target instanceof HTMLElement)) {
            jumpDestinations.set(userData, Math.max(0, Math.min(target, lenis.limit)));
        }

        lenis.scrollTo(target, { immediate, duration: JUMP_DURATION, userData });

        return;
    }

    const behavior: ScrollBehavior = immediate ? 'instant' : 'auto';

    if (target instanceof HTMLElement) target.scrollIntoView({ behavior });
    else window.scrollTo({ top: Math.max(0, target), behavior });
}

export const pauseScroll = () => lenis?.stop();

export const resumeScroll = () => lenis?.start();
