import Lenis from 'lenis';
import 'lenis/dist/lenis.css';
import { courseAt, isBeside, scrollFor } from './course';
import { gsap, ScrollTrigger, prefersReducedMotion } from './gsap';
import { readView, view } from './view';

const { clamp, mapRange, pipe } = gsap.utils;

/** Long jumps take longer, so the flight in between stays visible, but never so long that a visitor waits for it. */
const jumpSeconds = pipe(mapRange(0, 9000, 0.9, 2.8), clamp(0.9, 2.8));

/** Back up everybody has seen that flight, and wants to be there. */
const returnSeconds = pipe(mapRange(0, 9000, 0.7, 1.4), clamp(0.7, 1.4));

const jumpEase = gsap.parseEase('power2.inOut');

const glideEase = gsap.parseEase('sine.inOut');

/**
 * How far the wheel can get ahead of the flight on the way on and on the way back, in screens. Lenis covers about six
 * times what is left in a second, so this limits the speed as well, and the page comes to rest soon after the wheel does.
 */
const LEAD = { on: 0.28, back: 0.42 };

/** How long the wheel has to be still before the page flies on to a stop, in seconds. */
const STILL = 0.14;

/** How long a flight over a whole screen takes when nobody scrolls any more, in seconds. */
const GLIDE = { on: 1.1, back: 0.8 };

let lenis: Lenis | null = null;

const jumpDestinations = new WeakMap<object, number>();

/** The stop that the page has last come to rest at. */
let restsAt = 0;

/**
 * A picture between two stops is only half turned, so the page does not rest there. It flies on to the stop that it was
 * on its way to. At a new stop it goes to the middle of the room there is for reading, where nothing moves, so that a
 * nudge up and a nudge down both stay there.
 */
function reachStop() {
    if (!lenis) return;

    const course = courseAt(lenis.targetScroll);
    const isBack = lenis.direction < 0;
    const stop = isBack ? Math.floor(course) : Math.ceil(course);
    const hasArrived = stop === course;

    if (hasArrived && (stop === restsAt || !isBeside(stop, lenis.targetScroll))) return;

    restsAt = stop;
    const top = scrollFor(stop);
    const screens = Math.abs(top - lenis.animatedScroll) / view.height;
    const duration = Math.max(0.5, screens * (isBack ? GLIDE.back : GLIDE.on));
    lenis.scrollTo(top, { duration, easing: glideEase });
}

const reachStopSoon = gsap.delayedCall(STILL, reachStop).pause();

/**
 * Starts Lenis and drives it from the GSAP ticker so smooth scroll and
 * ScrollTrigger share one rAF loop. Skipped entirely under reduced motion,
 * which leaves native scrolling in place.
 */
export function initSmoothScroll() {
    if (lenis || prefersReducedMotion()) return;

    const isFlight = document.querySelector('[data-hero]') !== null;

    const instance = new Lenis({
        autoRaf: false,
        virtualScroll: (data) => {
            const { event, deltaY } = data;

            if (!isFlight || event.type !== 'wheel' || event.ctrlKey || !deltaY) return true;

            reachStopSoon.restart(true);
            const lead = (deltaY < 0 ? LEAD.back : LEAD.on) * view.height;
            const ahead = instance.targetScroll - instance.animatedScroll;
            data.deltaY = clamp(-lead - ahead, lead - ahead, deltaY);

            // Without a distance Lenis leaves the event to the browser, which would jump.
            if (!data.deltaY) event.preventDefault();

            return data.deltaY !== 0;
        },
    });

    instance.on('scroll', () => ScrollTrigger.update());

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

    // Keys, the scroll bar and fingers scroll without Lenis.
    if (isFlight) {
        window.addEventListener('scrollend', () => {
            if (instance.isScrolling !== 'smooth') reachStop();
        });
    }

    document.addEventListener('click', followAnchor);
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
    history.pushState(null, '', link.hash);
    scrollToTarget(target);

    if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1');
    target.focus({ preventScroll: true });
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
        reachStopSoon.pause();
        const userData = {};

        if (!(target instanceof HTMLElement)) {
            jumpDestinations.set(userData, Math.max(0, Math.min(target, lenis.limit)));
        }

        const top = target instanceof HTMLElement ? target.getBoundingClientRect().top : target - window.scrollY;
        const duration = (top < 0 ? returnSeconds : jumpSeconds)(Math.abs(top));
        lenis.scrollTo(target, { immediate, duration, easing: jumpEase, userData });

        return;
    }

    const behavior: ScrollBehavior = immediate ? 'instant' : 'auto';

    if (target instanceof HTMLElement) target.scrollIntoView({ behavior });
    else window.scrollTo({ top: Math.max(0, target), behavior });
}

export const pauseScroll = () => lenis?.stop();

export const resumeScroll = () => lenis?.start();
