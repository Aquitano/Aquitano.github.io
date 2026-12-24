import { courseAt, coursePlaces } from './course';
import { gsap } from './gsap';
import { headsFor } from './lenis';
import { boxOf } from './places';
import { view } from './view';

/**
 * The scroll position says which stop the visitor is at, and nothing more. Texts and pictures come and go by the clock
 * here, so they are whole again a moment later wherever the page rests. The ground at the end is the only stop that lies
 * in the page, so on the way there the page takes everything with it and no clock runs.
 */

/** Seconds that a picture takes to turn into another one. */
export const TURNS = 0.6;

/** Seconds that a text takes to go and to come, and that the sentence above the town takes for either. */
const TEXTS = { goes: 0.16, comes: 0.28, sentence: 0.36 };

/** The stop of that sentence. Until there everything goes by the scroll position. */
export const SENTENCE = 1;

/** A text waits until this much at most is left of the one before. */
const LEFT = 0.15;

/** While the way ahead is longer than this many stops, a visitor on a flight is not there yet. */
const NEAR = 0.9;

/**
 * What has just gone comes back after so many seconds, or once the page rests: for the last `rests` seconds it has moved
 * less than `slow` screens per second. Otherwise whoever goes back and forth would see it flicker.
 */
const RETURNS = { after: 1, rests: 0.1, slow: 0.15 };

/** How much faster than this the page can seem, in screens per second. A single jump is over in one frame. */
const FASTEST = 4;

/** Seconds over which the speed is averaged. */
const AVERAGED = 0.06;

/** Pixels that somebody has to go in a direction until that counts as their way. */
const COUNTS = 24;

const { clamp } = gsap.utils;

const arrives = gsap.parseEase('power2.out');

/** Moves a value towards a goal by no more than a step. */
export const approach = (value: number, goal: number, step: number) => value + clamp(-step, step, goal - value);

const shown: number[] = [];

/** When the visitor left each stop. */
const left: number[] = [];

const now = {
    frame: -1,
    time: 0,
    y: 0,
    speed: 0,
    rested: 0,
    stop: 0,
    /** Whether the stop has begun, which nobody can keep from finishing any more. */
    hasBegun: false,
    isPassing: false,
    sentence: 1,
    back: 0,
};

const turning = { from: 0, isBack: false };

/** Follows the scroll position once for each frame, for whoever asks first. */
const follow = () => {
    const { frame, time } = gsap.ticker;
    const places = coursePlaces();

    if (now.frame === frame || !places.length) return now;

    const isFirst = now.frame < 0;
    const delta = clamp(0.001, 0.2, time - now.time);
    const fastest = FASTEST * view.height;
    const speed = clamp(-fastest, fastest, (view.y - now.y) / delta);
    const goal = headsFor();
    const heads = Math.round(courseAt(goal));
    // The town and the sentence above it are one picture, and so are the last stop in the sky and the ground.
    const stop = clamp(SENTENCE, places.length - 2, heads);
    const length = (places.at(-1)?.top ?? 0) / Math.max(1, places.length - 1);

    now.speed = isFirst ? 0 : now.speed + (speed - now.speed) * (1 - Math.exp(-delta / AVERAGED));
    now.rested = Math.abs(now.speed) < RETURNS.slow * view.height ? now.rested + delta : 0;

    // Somebody goes back and forth between two stops.
    const isUndecided = time - (left[stop] ?? -Infinity) < RETURNS.after && now.rested < RETURNS.rests;

    // Nothing begins that the visitor would have left behind before it is over.
    now.isPassing = Math.abs(now.speed) * TURNS > length || Math.abs(goal - view.y) > length * NEAR || isUndecided;

    if (isFirst || !now.isPassing) left[stop] = -Infinity;

    // Until the next stop begins this one stays as it is, and only whoever goes further than that has left it.
    if (isFirst || !now.isPassing || Math.abs(heads - now.stop) > 1) {
        if (stop !== now.stop) left[now.stop] = time;

        now.stop = stop;
        now.hasBegun = isFirst || !now.isPassing;
    }

    Object.assign(now, { frame, time });

    now.y = view.y;
    turning.from = turning.isBack ? Math.min(turning.from, view.y) : Math.max(turning.from, view.y);

    if (!isUndecided && Math.abs(view.y - turning.from) > COUNTS)
        Object.assign(turning, { isBack: !turning.isBack, from: view.y });

    now.back = approach(now.back, Number(turning.isBack), delta / TEXTS.comes);
    const isLow = now.stop === SENTENCE && (now.sentence > 0 || (now.hasBegun && shown.every((share) => !share)));
    now.sentence = isFirst ? Number(isLow) : approach(now.sentence, Number(isLow), delta / TEXTS.sentence);

    for (const i of places.keys()) {
        const own = shown[i] ?? 0;
        const others = Math.max(now.sentence, ...shown.map((share, other) => (other === i ? 0 : share)));
        const canCome = own > 0 || (now.hasBegun && others <= LEFT);
        const isThere = i === now.stop && i > SENTENCE;

        shown[i] = isFirst
            ? Number(isThere)
            : isThere
              ? approach(own, canCome ? 1 : 0, delta / TEXTS.comes)
              : approach(own, 0, delta / TEXTS.goes);
    }

    return now;
};

/** The stop whose text and picture are there or come. At the town it is the sentence above that, and on the ground the last one in the sky. */
export const stopNow = () => follow().stop;

/** Whether the visitor only flies past right now. */
export const isPassing = () => follow().isPassing;

/** Which way the visitor goes: 0 is on through the page and 1 is back up. It takes a moment to turn round. */
export const wayBack = () => follow().back;

const lastAboveGround = document.querySelector<HTMLElement>('[data-lifts]');

/** How far the page has taken the last stop above the ground up with it, in CSS pixels. */
export const liftedBy = () => (lastAboveGround ? Math.max(0, -boxOf(lastAboveGround).y) : 0);

/** How much of the sentence above the town is there, from 0 to 1. */
export const sentenceShown = () => follow().sentence;

/** How much of a stop's text can be seen, from 0 to 1. */
export const shownAt = (stop: number) => {
    follow();

    return arrives(shown[stop] ?? 0);
};

/** Where a change comes from that began with the blocks wherever they were, instead of the picture of a stop. */
export const LOOSE = -1;

/**
 * Turns pictures into each other. Somebody who turns round gets the way back that the blocks came, and for a third stop
 * they set off from wherever they are, so that never more than one change is ahead.
 */
export function createTurn() {
    const turn = { from: 0, to: 0, share: 1, isBack: false };

    return {
        /** Changes with every step. */
        now: turn,
        /** The stop whose picture comes. */
        goal: () => (turn.isBack ? turn.from : turn.to),
        /** Puts a stop's picture there without a change. */
        set: (stop: number) => Object.assign(turn, { from: stop, to: stop, share: 1, isBack: false }),
        /** Goes on towards a stop, and calls `cut` where the blocks have to be taken as they are. */
        step: (stop: number, delta: number, cut: () => void) => {
            if (turn.share === 1 && stop !== turn.to) {
                Object.assign(turn, { from: turn.to, to: stop, share: 0, isBack: false });
            } else if (turn.share < 1 && stop !== turn.to && stop !== turn.from) {
                cut();
                Object.assign(turn, { from: LOOSE, to: stop, share: 0, isBack: false });
            } else if (turn.share < 1) {
                turn.isBack = stop === turn.from;
            }

            turn.share = approach(turn.share, turn.isBack ? 0 : 1, delta / TURNS);

            if (turn.isBack && turn.share === 0) {
                Object.assign(turn, { to: turn.from, share: 1, isBack: false });
            }
        },
    };
}
