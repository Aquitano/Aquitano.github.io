import Lenis from 'lenis';
import 'lenis/dist/lenis.css';
import { gsap, ScrollTrigger, prefersReducedMotion } from './gsap';
import { stopAt, stopsOnPage } from './stops';
import { readView, view } from './view';

const { clamp, mapRange, pipe } = gsap.utils;

/** Long jumps take longer, so the flight in between stays visible, but never so long that a visitor waits for it. */
const jumpSeconds = pipe(mapRange(0, 9000, 0.6, 1.3), clamp(0.6, 1.3));

const jumpEase = gsap.parseEase('power2.inOut');

/** The share of the way to where the wheel has turned that the page covers in a sixtieth of a second. Less looks like a lag. */
const FOLLOWS = 0.17;

let lenis: Lenis | null = null;

type Jump = { top: number; place?: HTMLElement };

const jumps = new WeakMap<object, Jump>();

/** The jump that the page is still gliding along, if there is one. */
export const jumpUnderWay = () => (lenis?.isScrolling === 'smooth' ? jumps.get(lenis.userData) : undefined);

/** Places that somebody left for before the page had reached them, so the browser cannot restore them. */
const neverReached = new Set<HTMLElement>();

/**
 * Starts Lenis and drives it from the GSAP ticker so smooth scroll and
 * ScrollTrigger share one rAF loop. Skipped entirely under reduced motion,
 * which leaves native scrolling in place.
 */
export function initSmoothScroll() {
    if (lenis || prefersReducedMotion()) return;

    const instance = new Lenis({ autoRaf: false, lerp: FOLLOWS });

    instance.on('scroll', () => ScrollTrigger.update());
    instance.on('virtual-scroll', ({ deltaY }) => deltaY && leaveJump());

    // Lenis derives its delta from this clock, so it needs real wall-clock time.
    // The ticker's own `time` argument is lag-smoothed and would desync scroll
    // after a slow frame -- reading performance.now() here lets GSAP keep
    // lagSmoothing for tweens without affecting scroll.
    gsap.ticker.add(
        () => {
            instance.raf(performance.now());
            readView();
        },
        false,
        true,
    );

    lenis = instance;

    document.addEventListener('click', followAnchor);
    window.addEventListener('keydown', letKeysScroll);
    window.addEventListener('keydown', tabFromHere);
    window.addEventListener('popstate', focusRestored);
}

const SCROLL_KEYS = new Set(['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' ']);

/** The browser scrolls for these keys, and a glide that is still under way would pull the page back from there. */
function letKeysScroll({ key, defaultPrevented }: KeyboardEvent) {
    if (defaultPrevented || lenis?.isScrolling !== 'smooth' || !SCROLL_KEYS.has(key)) return;

    leaveJump();
    lenis.scrollTo(window.scrollY, { immediate: true });
}

const placeAt = (scrollY: number) => {
    const stops = stopsOnPage();

    return stops[stopAt(stops, scrollY)]?.el;
};

/** The destination of the last jump that somebody left by scrolling. The focus went there ahead of the page. */
let abandoned: HTMLElement | undefined;

function leaveJump() {
    abandoned = jumpUnderWay()?.place ?? abandoned;
}

/** After such a jump Tab goes on from what is on the screen, not from where the jump would have ended. */
function tabFromHere({ key }: KeyboardEvent) {
    if (key !== 'Tab' || !abandoned || jumpUnderWay()) return;

    // What begins in the upper half of the screen is what somebody is looking at.
    const here = placeAt(view.y + view.height / 2) ?? headingAbove(view.height / 2);

    if (here && document.activeElement === abandoned) focusOn(here);

    abandoned = undefined;
}

/**
 * Links within the page scroll there. Lenis can do this too, but it lets the browser jump as well, and then the
 * destination shows for a frame before the scroll starts.
 */
function followAnchor(e: MouseEvent) {
    if (e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;

    const link = e.target instanceof Element ? e.target.closest('a') : null;
    const target = link?.hash && document.getElementById(link.hash.slice(1));

    if (!link || !target || link.host !== location.host || link.pathname !== location.pathname) return;

    e.preventDefault();

    if (jumpUnderWay()?.place === target) {
        focusOn(target);

        return;
    }

    rememberCutShort();
    neverReached.delete(target);

    if (link.hash !== location.hash) history.pushState(null, '', link.hash);

    scrollToTarget(target);
    focusOn(target);
}

/** Tab goes on from there, without another scroll. */
function focusOn(target: HTMLElement) {
    if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1');
    target.focus({ preventScroll: true });
}

/** Has to come before anything else scrolls the page, or a glide that is still under way pulls it back. */
export const stopGlide = () => lenis?.reset();

function rememberCutShort() {
    const place = jumpUnderWay()?.place;

    if (place) neverReached.add(place);
}

/** For pages without stops in their text. */
const headingAbove = (line: number) =>
    [...document.querySelectorAll<HTMLElement>('main :is(h1, h2, h3)')].findLast(
        (heading) => heading.getBoundingClientRect().top <= line,
    );

/** Back and Forward restore where the page was scrolled to, but not where the keyboard was. */
function focusRestored() {
    rememberCutShort();
    stopGlide();

    // The browser scrolls after it has fired the event.
    requestAnimationFrame(() => {
        const named = document.getElementById(location.hash.slice(1));

        if (named && neverReached.delete(named)) named.scrollIntoView({ behavior: 'instant' });

        readView();
        // Above the first stop of a page there is only what a link has led to.
        const place = placeAt(view.y) ?? named;

        if (place) focusOn(place);
    });
}

/**
 * Where the page is heading rather than where it is mid-animation, so repeated
 * relative jumps chain instead of re-targeting the same stop. Lenis reports the
 * in-flight value as `targetScroll` during programmatic scrolls, so each jump's
 * `userData` object keys its destination in `jumps`. Lenis replaces that object as
 * soon as any other scroll (wheel, anchor, another jump) takes over.
 */
export function targetScrollY() {
    if (!lenis) return window.scrollY;

    return jumpUnderWay()?.top ?? lenis.targetScroll;
}

/**
 * Scrolls via Lenis when it is running, otherwise falls back to the native API
 * so reduced-motion and no-JS paths behave as before.
 */
export function scrollToTarget(target: number | HTMLElement, { immediate = false } = {}) {
    if (lenis) {
        const userData = {};

        const top =
            target instanceof HTMLElement
                ? target.getBoundingClientRect().top +
                  window.scrollY -
                  (parseFloat(getComputedStyle(target).scrollMarginTop) || 0)
                : target;

        const destination = clamp(0, lenis.limit, top);
        const duration = jumpSeconds(Math.abs(destination - window.scrollY));
        jumps.set(userData, { top: destination, place: target instanceof HTMLElement ? target : undefined });
        lenis.scrollTo(destination, { immediate, duration, easing: jumpEase, userData });

        return;
    }

    const behavior: ScrollBehavior = immediate ? 'instant' : 'auto';

    if (target instanceof HTMLElement) target.scrollIntoView({ behavior });
    else window.scrollTo({ top: Math.max(0, target), behavior });
}

/** Scrolls just as far as it takes until all of something can be seen, with its scroll margins around it. */
export function bringIntoView(element: HTMLElement) {
    if (!lenis) {
        element.scrollIntoView({ block: 'nearest' });

        return;
    }

    const { scrollMarginTop, scrollMarginBottom } = getComputedStyle(element);
    const { top, bottom } = element.getBoundingClientRect();
    const above = top - (parseFloat(scrollMarginTop) || 0);
    const below = bottom + (parseFloat(scrollMarginBottom) || 0) - window.innerHeight;
    const by = above < 0 ? above : Math.max(0, Math.min(above, below));

    if (by) scrollToTarget(window.scrollY + by);
}

export const pauseScroll = () => lenis?.stop();

export const resumeScroll = () => lenis?.start();
