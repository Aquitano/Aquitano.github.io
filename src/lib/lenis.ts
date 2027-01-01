import Lenis from 'lenis';
import 'lenis/dist/lenis.css';
import { gsap, prefersReducedMotion } from './gsap';
import { boxOf } from './places';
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
 * Starts Lenis and drives it from the GSAP ticker, so that everything on the page shares one rAF loop. Skipped entirely
 * under reduced motion, which leaves native scrolling in place.
 */
export function initSmoothScroll() {
    if (prefersReducedMotion()) return;

    const instance = new Lenis({ autoRaf: false, lerp: FOLLOWS });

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
    window.addEventListener('keydown', tabOnTheWay);
    window.addEventListener('popstate', focusRestored);
}

/** The keys that a browser scrolls for. */
export const SCROLL_KEYS = new Set(['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' ']);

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

/** The menu bar and whatever else stays where it is while the page scrolls. */
const isFixed = (element: HTMLElement) => {
    let outer = element;

    while (outer.offsetParent instanceof HTMLElement) outer = outer.offsetParent;

    return getComputedStyle(outer).position === 'fixed';
};

/** Tab can lead away from where the page is gliding to, and then the page follows the focus instead. */
function tabOnTheWay({ key }: KeyboardEvent) {
    if (key !== 'Tab' || lenis?.isScrolling !== 'smooth') return;

    // The browser moves the focus after it has fired the event.
    requestAnimationFrame(() => {
        const { activeElement: focused } = document;

        // After the last link of the page the focus leaves it, and then it is the body that has it.
        if (!(focused instanceof HTMLElement) || focused === document.body) return;

        if (focused === jumpUnderWay()?.place || isFixed(focused)) return;

        const { top, bottom } = focused.getBoundingClientRect();
        const moves = window.scrollY - targetScrollY();
        const isSeenThere = top + moves >= 0 && bottom + moves <= window.innerHeight;

        if (isSeenThere) return;

        stopGlide();
        bringIntoView(focused);
    });
}

/**
 * Links within the page scroll there. Lenis can do this too, but it lets the browser jump as well, and then the
 * destination shows for a frame before the scroll starts.
 */
function followAnchor(e: MouseEvent) {
    if (e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;

    const link = e.target instanceof Element ? e.target.closest('a') : null;
    const target = link?.hash && document.getElementById(decodeURIComponent(link.hash.slice(1)));

    if (!link || !target || link.host !== location.host || link.pathname !== location.pathname) return;

    e.preventDefault();

    const isOnTheWay = jumpUnderWay()?.place === target;

    if (!isOnTheWay) rememberCutShort();

    neverReached.delete(target);

    if (link.hash !== location.hash) history.pushState(null, '', link.hash);

    if (isOnTheWay) {
        focusOn(target);

        return;
    }

    scrollToTarget(target, { seconds: Number(link.dataset.seconds) || undefined });
    focusOn(target);
}

/** Tab goes on from there, without another scroll. */
export function focusOn(target: HTMLElement) {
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

function glideTo(
    instance: Lenis,
    top: number,
    {
        immediate = false,
        place,
        seconds,
        onComplete,
    }: { immediate?: boolean; place?: HTMLElement; seconds?: number; onComplete?: () => void } = {},
) {
    const userData = {};
    // Or the wheel goes on turning the page, if that is at the destination already.
    instance.reset();
    // It only notices a while later that the page has become longer, as it does when a job opens.
    instance.resize();
    const destination = clamp(0, instance.limit, top);
    const duration = seconds ?? jumpSeconds(Math.abs(destination - window.scrollY));
    jumps.set(userData, { top: destination, place });
    instance.scrollTo(destination, { immediate, duration, easing: jumpEase, userData, onComplete });
}

/** The scroll position at which a place is where a link leads to. */
const topOf = (place: HTMLElement) =>
    place.getBoundingClientRect().top + window.scrollY - (parseFloat(getComputedStyle(place).scrollMarginTop) || 0);

/** Without Lenis, as under reduced motion, the browser goes there at once. */
export function scrollToTarget(
    place: HTMLElement,
    { immediate = false, seconds }: { immediate?: boolean; seconds?: number } = {},
) {
    if (!lenis) {
        place.scrollIntoView({ behavior: immediate ? 'instant' : 'auto' });

        return;
    }

    const instance = lenis;

    // A job that opens meanwhile moves everything below it. Lenis forgets the jump right after it has told of its end.
    const arrive = () => {
        instance.resize();

        if (Math.abs(clamp(0, instance.limit, topOf(place)) - window.scrollY) > 4)
            glideTo(instance, topOf(place), { place });
    };

    glideTo(instance, topOf(place), { immediate, place, seconds, onComplete: () => queueMicrotask(arrive) });
}

/**
 * Scrolls just as far as it takes until all of something can be seen, with its scroll margins around it. Where there is
 * no room for all of it, its beginning counts.
 */
export function bringIntoView(element: HTMLElement) {
    const above = element.getBoundingClientRect().top - (parseFloat(getComputedStyle(element).scrollMarginTop) || 0);
    const margin = parseFloat(getComputedStyle(element).scrollMarginBottom) || 0;
    const below = element.getBoundingClientRect().bottom + margin - window.innerHeight;
    const by = above < 0 ? above : Math.max(0, Math.min(above, below));

    if (!by) return;

    if (lenis) glideTo(lenis, window.scrollY + by);
    else window.scrollBy({ top: by, behavior: 'instant' });
}

/** Seconds without scrolling until the page has come to rest, and how far before a place and past it that counts, in screens. */
const RESTS = { after: 0.12, before: 0.16, past: 0.4 };

/** Milliseconds after the last turn of the wheel in which the page may still come to rest from it. */
const ROLLS_OUT = 2500;

/**
 * Whoever scrolls down to about a place with the wheel comes to rest right there, once each time that they come from above.
 * After that nothing holds them, and neither does it hold whoever gets there in another way.
 */
export function restAt(place: HTMLElement) {
    if (prefersReducedMotion() || !window.matchMedia('(pointer: fine)').matches) return;

    let comesFromAbove = false;
    let stands = 0;
    let last = NaN;
    let turnedAt = -Infinity;

    window.addEventListener(
        'wheel',
        ({ deltaY, ctrlKey }) => {
            // Sideways it does not scroll the page, and together with Ctrl it zooms.
            if (deltaY && !ctrlKey) turnedAt = performance.now();
        },
        { passive: true },
    );

    for (const type of ['pointerdown', 'keydown', 'popstate', 'hashchange'])
        window.addEventListener(type, () => (turnedAt = -Infinity), { capture: true });

    gsap.ticker.add((_, delta) => {
        const top = boxOf(place).y - (parseFloat(getComputedStyle(place).scrollMarginTop) || 0);
        stands = view.y === last ? stands + delta / 1000 : 0;
        last = view.y;

        if (top > view.height * 0.5) comesFromAbove = true;
        else if (jumpUnderWay() || top < -view.height * RESTS.past) comesFromAbove = false;

        const isRolling = performance.now() - turnedAt < ROLLS_OUT;

        if (!comesFromAbove || !isRolling || stands < RESTS.after || top > view.height * RESTS.before) return;

        comesFromAbove = false;

        if (Math.abs(top) > 2) scrollToTarget(place);
    });
}

export const pauseScroll = () => lenis?.stop();

export const resumeScroll = () => lenis?.start();
