import { gsap } from './gsap';

/** Seconds in which the words of the first screen come in. */
export const OPENS_IN = 1.2;

/** A frame that took longer than this, in milliseconds, is a break, and after so many without one the page is calm. */
const CALM = { frame: 34, after: 120 };

/** Nobody waits longer than this, however slow the machine or the network is. */
const LONGEST = 1500;

let missing = 0;

/** The opening has to wait for this, or begins without it when it takes too long. */
export const waitFor = (thing: Promise<unknown>) => {
    const arrives = () => {
        missing -= 1;
    };

    missing += 1;
    thing.then(arrives, arrives);
};

waitFor(document.fonts.ready);

let waiting: (() => void)[] | undefined = [];

/**
 * What opens the page begins together, and only once the page has been set up. Otherwise the first frames come late, and
 * whatever moves in them jumps.
 */
export const whenCalm = (begin: () => void) => {
    if (waiting) waiting.push(begin);
    else begin();
};

const began = performance.now();

let last = began;

let calm = 0;

const watch = () => {
    const now = performance.now();
    calm = missing || now - last > CALM.frame ? 0 : calm + now - last;
    last = now;

    if (calm < CALM.after && now - began < LONGEST) return;

    gsap.ticker.remove(watch);
    const begins = waiting ?? [];
    waiting = undefined;

    for (const begin of begins) begin();
};

gsap.ticker.add(watch);
