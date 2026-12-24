import { envelopeDrop } from './balloon';
import { CLOCK } from './course';
import { gsap } from './gsap';

/** The envelope's middle, its radius and the length of the rope below it, all in cells. */
export type Rig = { x: number; y: number; radius: number; rope: number };

export type Screen = { axis: number; columns: number; rows: number; header: number; wide: boolean };

export const PROBE_HEIGHT = 6;

/** The balloon's radius on the meadow, and its rope there. */
const LAUNCH = { radius: 13, rope: 24 };

/** The stop where the boards with all jobs hang below the balloon. A picture of its own hangs there from the next one on. */
const BOARDS = 2;

/** On the short way to the boards it has to be past the sentence before they come up. */
const CATCHES = { from: -0.04, to: 0.55 };

/** On an upright screen the words are above the boards, and the balloon goes past them while nobody can read them. */
const PASSES = { from: 0.68, to: 0.95 };

/** The balloon's radius with the first picture. On a low phone it leaves the room to what it carries. */
const firstRadius = ({ rows, wide }: Screen) =>
    Math.round(gsap.utils.clamp(8, 16, wide ? rows * 0.054 : (rows - 150) * 0.06));

/** Its radius with the boards, which take up most of the screen. */
export const radiusWithBoards = (screen: Screen) => Math.min(LAUNCH.radius, firstRadius(screen));

/**
 * The balloon's flight as a timeline that runs over the course, one second for each stop. It only ever goes up and down:
 * the balloon keeps to one line across the whole climb.
 */
export function flightPath(screen: Screen, withBoards: Omit<Rig, 'x'>, burstStop: number) {
    const { axis, columns, rows, header, wide } = screen;
    const onMeadow = rows - 7 - PROBE_HEIGHT - LAUNCH.rope - envelopeDrop(LAUNCH.radius);
    const rig: Rig = { x: axis, y: onMeadow, ...LAUNCH };
    const { leaves, turns } = CLOCK;
    const path = gsap.timeline({ paused: true, defaults: { duration: turns.to - turns.from, ease: 'sine.inOut' } });
    const small = firstRadius(screen);
    const grown = Math.round(small * (wide ? 1.55 : 1.3));
    const ceiling = header + (wide ? 6 : 1);
    const hangsAt = ceiling + grown + envelopeDrop(grown);
    const giant = Math.round(Math.min(rows * (wide ? 0.235 : 0.18), columns * (wide ? 0.15 : 0.36)));

    // Below the sentence on a phone, and beside its last line on a wide screen, where that slides past above it.
    const waits = wide
        ? { y: Math.max(onMeadow, rows * 0.82), duration: turns.to / 2 }
        : { y: rows * 0.735, duration: turns.to };

    path.to(rig, waits, 0);
    path.to(rig, { ...withBoards, duration: CATCHES.to - CATCHES.from }, BOARDS - 1 + CATCHES.from);

    const loads = burstStop - BOARDS - 1;

    for (let i = 0; i < loads; i++) {
        const radius = Math.round(gsap.utils.interpolate(small, grown, i / Math.max(1, loads - 1)));
        // It grows upwards, so that everything below it hangs at one height all the way.
        const place = { y: hangsAt - envelopeDrop(radius), radius, rope: wide ? 9 : 4 };
        const { from, to } = i || wide ? turns : PASSES;
        path.to(rig, { ...place, duration: to - from }, BOARDS + i + from);
    }

    // On an upright screen the way down leads past the text, which has to be gone by then.
    const swells = wide ? turns : { from: leaves.to, to: turns.to };
    const whole = { y: rows * (wide ? 0.43 : 0.62), radius: giant, rope: 14 };
    path.to(rig, { ...whole, duration: swells.to - swells.from }, burstStop - 1 + swells.from);

    return (course: number) => {
        path.time(Math.min(course, burstStop));

        return rig;
    };
}
