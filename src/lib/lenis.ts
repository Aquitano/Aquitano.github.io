import Lenis from 'lenis';
import 'lenis/dist/lenis.css';
import { courseAt, scrollFor } from './course';
import { gsap, ScrollTrigger, prefersReducedMotion } from './gsap';
import { readView, view } from './view';

/** Long jumps take longer, so the flight in between stays visible, but never so long that a visitor waits for it. */
const jumpSeconds = gsap.utils.pipe(gsap.utils.mapRange(0, 9000, 0.9, 2.8), gsap.utils.clamp(0.9, 2.8));

const jumpEase = gsap.parseEase('power2.inOut');

const glideEase = gsap.parseEase('sine.inOut');

/**
 * How far the wheel can get ahead of the flight, in screens. Lenis covers about six times what is left in a second, so
 * this limits the speed as well, and the page comes to rest soon after the wheel does.
 */
const LEAD = 0.28;

/** How long the wheel has to be still before the page flies on to a stop, in seconds. */
const STILL = 0.14;

/** How long a flight over a whole screen takes when nobody scrolls any more, in seconds. */
const GLIDE = 1.1;

let lenis: Lenis | null = null;

const jumpDestinations = new WeakMap<object, number>();

/**
 * A picture between two stops is only half turned, so the page does not rest there. It flies on to the stop that it was
 * on its way to.
 */
function reachStop() {
    if (!lenis) return;

    const course = courseAt(lenis.targetScroll);

    if (Number.isInteger(course)) return;

    const top = scrollFor(lenis.direction < 0 ? Math.floor(course) : Math.ceil(course));
    const screens = Math.abs(top - lenis.animatedScroll) / view.height;
    lenis.scrollTo(top, { duration: Math.max(0.5, screens * GLIDE), easing: glideEase });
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
            const lead = LEAD * view.height;
            const ahead = instance.targetScroll - instance.animatedScroll;
            data.deltaY = gsap.utils.clamp(-lead - ahead, lead - ahead, deltaY);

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
        lenis.scrollTo(target, { immediate, duration: jumpSeconds(Math.abs(top)), easing: jumpEase, userData });

        return;
    }

    const behavior: ScrollBehavior = immediate ? 'instant' : 'auto';

    if (target instanceof HTMLElement) target.scrollIntoView({ behavior });
    else window.scrollTo({ top: Math.max(0, target), behavior });
}

export const pauseScroll = () => lenis?.stop();

export const resumeScroll = () => lenis?.start();
