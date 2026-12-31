import { gsap } from './gsap';
import { play } from './sounds';
import { view } from './view';
import { tell } from './world';

/** How far a piece of the sentence is from its place, in font sizes, and how far it has tipped, in degrees. */
type Pose = { x: number; y: number; turn: number };

const WHOLE: Pose = { x: 0, y: 0, turn: 0 };

const pose = (x: number, y: number, turn: number): Pose => ({ x, y, turn });

/**
 * How the letters of "break." hang, from the first to the last. It has only cracked at first. Each time that it comes
 * back up it is worse.
 */
const LETTERS = [
    [pose(-0.04, 0.02, -5), pose(-0.02, 0.09, 9), pose(-0.03, 0.2, -14), pose(0.05, 0.13, 16), pose(0.08, 0.03, 7)],
    [pose(-0.12, 0.1, -20), pose(-0.05, 0.3, 32), pose(-0.04, 0.5, -62), pose(0.12, 0.3, 48), pose(0.16, -0.06, -26)],
    [pose(-0.1, -0.05, 12), pose(0.48, 0.1, -22), pose(-0.42, 0.14, 26), pose(0.02, 0.34, 180), pose(0.14, 0.1, -26)],
    [pose(0.05, 0.25, 95), pose(0.62, -0.1, -35), pose(-0.42, 0.32, 160), pose(0.2, 0.1, -64), pose(0.06, 0.4, 195)],
    [pose(-0.15, 0.6, -130), pose(0.35, -0.2, 75), pose(0.3, 0.75, -190), pose(-0.6, 0.2, 140), pose(-0.3, 0.6, -80)],
];

const DOTS = [pose(0.16, 0.13, 0), pose(0.3, 0.62, 0), pose(0.32, -0.6, 0), pose(-2.35, 0.12, 0), pose(0.25, 0.9, 0)];

/** The words before it, from the last to the first. They go along with it once it has come down more than once. */
const AROUND = [
    [],
    [pose(0, 0.03, 1.5)],
    [pose(-0.04, 0.12, 5)],
    [pose(-0.08, 0.24, -7), pose(0, 0.1, 5), pose(0, 0.04, -2)],
    [
        pose(-0.12, 0.45, 13),
        pose(-0.05, 0.3, -10),
        pose(0, 0.2, 6),
        pose(0, 0.08, -5),
        pose(0.12, 0.15, 14),
        pose(0, 0.05, -2),
    ],
];

/** Every piece of the sentence for each time that it has come down, counted from its end. */
const POSES = LETTERS.map((letters, times) => [DOTS[times], ...letters.toReversed(), ...AROUND[times]]);

const WORST = POSES.length - 1;

/** What else on the screen is hit, and how far it hangs askew the last two times, in degrees. */
const THINGS: { is: string; hangsBy: string; turns: [number, number] }[] = [
    { is: '[data-cue-sign]', hangsBy: '14% 50%', turns: [5, 13] },
    { is: '[data-header-links] > :nth-child(1)', hangsBy: '0 30%', turns: [0, 8] },
    { is: '[data-header-links] > :nth-child(2)', hangsBy: '0 30%', turns: [7, 21] },
    { is: '[data-header-links] .menu-sign', hangsBy: '100% 0', turns: [0, -9] },
    { is: '[data-season-toggle]', hangsBy: '100% 100%', turns: [0, 6] },
];

/** The dot, the letters and the words, from the last one to the first. The sentence has no more than these. */
const pieces = Array.from({ length: 19 }, () => ({ ...WHOLE }));

const LETTERS_END = LETTERS[0].length + 1;

/** Far enough for the lowest line of a phone, and for the highest one, to end up behind the town, in font sizes. */
const FALLS_BY = { letters: 7, all: 14 };

/** Seconds that a fall takes, that nothing is there after it, and that a letter needs for its way back up. */
const TAKES = { fall: 0.42, gone: 0.12, up: 0.12, snap: 0.05 };

/** Seconds until it puts itself back together: after it has cracked, and after somebody has made it worse. */
const MENDS_AFTER = { crack: 0.9, hit: 12 };

/** How far the town jumps when something lands, in cells for each time. */
const SHAKES = 1;

/** How often it has come down, and nothing as long as it is whole. */
let times: number | undefined;

let isBusy = false;

/** Somebody has hit it again before it was back. */
let isHitAgain = false;

/** All of it has come down once, and the smoke of the plane below it is gone. */
let hasFallen = false;

export const holdsSmoke = () => !hasFallen;

/** How far a piece is from its place right now, counted from the end of the sentence. */
export const displacedBy = (fromEnd: number): Pose => pieces.at(fromEnd) ?? WHOLE;

/** Without the clouds the browser writes the sentence, and no piece of it can move. */
const isOfClouds = () => document.documentElement.dataset.sky !== 'off';

const poseOf = (piece: number) => (times === undefined ? WHOLE : (POSES[times][piece] ?? WHOLE));

const run = (build: (line: gsap.core.Timeline) => void) => {
    isBusy = true;
    gsap.killTweensOf(pieces);
    build(
        gsap.timeline({
            onComplete: () => {
                isBusy = false;

                if (isHitAgain) letBreak();
            },
        }),
    );
};

/** Within two or three frames, a little too far and back. */
const snap = (line: gsap.core.Timeline, piece: number, at: number) => {
    const { x, y, turn } = poseOf(piece);

    line.to(pieces[piece], { x, y: y * 1.5, turn: turn * 1.4, duration: TAKES.snap, ease: 'power4.in' }, at);
    line.to(pieces[piece], { y, turn, duration: 0.06, ease: 'steps(2)' }, at + TAKES.snap);
};

const things = () =>
    THINGS.flatMap(({ is, ...thing }) => {
        const el = document.querySelector<HTMLElement>(is);

        return el ? [{ el, ...thing }] : [];
    });

const tipThings = () => {
    for (const { el, hangsBy, turns } of things()) {
        const turn = turns[(times ?? 0) - WORST + 1] ?? 0;
        el.style.transformOrigin = turn ? hangsBy : '';
        el.style.rotate = turn ? `${turn}deg` : '';
    }
};

const land = (force: number) => {
    const px = force * SHAKES * view.cell;

    tell('bang', { x: view.width * 0.85, y: view.height });
    document
        .querySelector('[data-hero-stage]')
        ?.animate([{ translate: `0 ${px}px` }, { translate: `0 ${-px / 2}px` }, { translate: '0 0' }], {
            duration: 150,
            easing: 'steps(1)',
        });
};

const putBack = (line: gsap.core.Timeline, piece: number, at: number, step?: number) =>
    line.to(
        pieces[piece],
        { ...WHOLE, duration: 0.07, ease: 'power3.in', onComplete: () => step !== undefined && play('tick', step) },
        at,
    );

/** It keeps working: whatever is out of place snaps back, one after the other. It does so by itself, and so without a sound. */
const mend = () => {
    if (isBusy || times === undefined) return;

    times = undefined;
    tipThings();
    run((line) => {
        const lost = [...pieces.keys()].filter((i) => pieces[i].y || pieces[i].turn).toReversed();

        for (const [i, piece] of lost.entries()) putBack(line, piece, i * 0.05);
    });
};

const rest = gsap.delayedCall(MENDS_AFTER.hit, mend).pause();

const mendIn = (seconds: number) => rest.delay(seconds).restart(true);

/** Everything of the sentence comes down, and it is built again from its first word on. */
export const letAllFall = (alone = false) => {
    if (isBusy) return;

    rest.pause();
    times = undefined;
    hasFallen = true;
    play('collapse');

    if (!alone) {
        for (const { el } of things()) {
            // It falls from where it hangs.
            const { rotate, transformOrigin: origin } = el.style;
            const transformOrigin = origin || '50% 50%';

            el.animate(
                [
                    {
                        translate: '0 0',
                        rotate: rotate || '0deg',
                        transformOrigin,
                        easing: 'cubic-bezier(0.5, 0, 1, 0.7)',
                    },
                    { translate: '0 110vh', rotate: '70deg', transformOrigin, offset: 0.35 },
                    { translate: '0 110vh', rotate: '0deg', offset: 0.95 },
                    // Put back from right above its place like the letters, and never on the way through the screen
                    { translate: '0 -0.6rem', rotate: '0deg', offset: 0.95 },
                    { translate: '0 0', rotate: '0deg' },
                ],
                { duration: 2300, delay: 150, fill: 'backwards' },
            );
        }
    }

    tipThings();
    run((line) => {
        const gone = TAKES.fall + 0.03 * pieces.length;

        for (const [i, piece] of pieces.entries()) {
            const turn = (i % 2 ? 1 : -1) * (30 + ((i * 37) % 60));
            line.to(piece, { y: FALLS_BY.all, turn, duration: TAKES.fall, ease: 'power2.in' }, i * 0.03);
        }

        line.call(land, [5], TAKES.fall);

        for (const i of pieces.keys()) {
            const at = gone + TAKES.gone + i * 0.06;
            const piece = pieces.length - 1 - i;

            line.set(pieces[piece], { x: 0, y: -0.3, turn: 0 }, at);
            putBack(line, piece, at + 0.01, Math.floor(i / 2));
        }

        line.call(() => play('copied'), [], '+=0.1');
    });
};

/** The word drops out of the sentence, and comes back up worse than before. */
const comeDown = () => {
    const next = (times ?? 0) + 1;
    times = next;
    play('collapse');

    run((line) => {
        for (let i = 0; i < LETTERS_END; i++) {
            const turn = (i % 2 ? 1 : -1) * (50 + ((i * 41) % 70));
            const { x } = poseOf(i);

            line.to(
                pieces[i],
                { y: FALLS_BY.letters, turn: `+=${turn}`, duration: TAKES.fall, ease: 'power2.in' },
                0.025 * ((i * 4) % 7),
            );

            const at = TAKES.fall + 0.12 + TAKES.gone + (LETTERS_END - 1 - i) * 0.045;
            const { y, turn: hangs } = poseOf(i);

            line.set(pieces[i], { x, turn: hangs - 40 }, at);
            line.to(pieces[i], { y: y - 0.2, turn: hangs + 12, duration: TAKES.up, ease: 'power2.out' }, at);
            line.to(
                pieces[i],
                { y, turn: hangs, duration: TAKES.snap, ease: 'power4.in', onComplete: () => play('clunk', next) },
                at + TAKES.up,
            );
        }

        const lands = TAKES.fall + 0.04;
        line.call(land, [next], lands);
        line.call(tipThings, [], lands);

        for (let i = LETTERS_END; i < POSES[next].length; i++) snap(line, i, lands + (i - LETTERS_END) * 0.03);
    });

    mendIn(MENDS_AFTER.hit);
};

/** Somebody has poked a word of the sentence. Each has a note of its own, from the lowest one to the highest. */
export const poke = (piece: number) => {
    if (isBusy || !pieces[piece]) return;

    const { y, turn } = poseOf(piece);

    play('note', pieces.length - 1 - piece);
    gsap.killTweensOf(pieces[piece]);
    gsap.timeline()
        .to(pieces[piece], { y: y + 0.14, turn: turn + (piece % 2 ? 3 : -3), duration: 0.04, ease: 'power4.in' })
        .to(pieces[piece], { y, turn, duration: 0.12, ease: 'steps(3)' });
};

/** The word cracks. Nothing happens to it if it is no longer whole. */
export const letCrack = () => {
    // Somebody points at it again, and it does not mend below the pointer.
    if (times === 0) rest.pause();

    if (isBusy || times !== undefined || !isOfClouds()) return false;

    rest.pause();
    times = 0;
    run((line) => {
        for (let i = 0; i < LETTERS_END; i++) snap(line, i, Math.abs(i - 3) * 0.02);
    });

    return true;
};

/** A word that has only cracked mends itself, once nobody points at it any more. */
export const letMend = () => {
    if (times === 0) mendIn(MENDS_AFTER.crack);
};

let hasCracked = false;

/** It cracks and mends by itself, unless that has already happened. */
export const letCrackOnce = () => {
    if (hasCracked || !letCrack()) return;

    hasCracked = true;
    letMend();
};

/** The first hit cracks it. Each one after that makes it come down and come back worse, until all of it falls apart. */
export function letBreak() {
    hasCracked = true;
    isHitAgain = isBusy && isOfClouds();

    if (isHitAgain) return;

    if (letCrack()) {
        play('crack');
        mendIn(MENDS_AFTER.hit);
    } else if (times === WORST) letAllFall();
    else if (times !== undefined) comeDown();
}
