import { envelopeDrop } from './balloon';
import { gsap } from './gsap';

/** The envelope's middle, its radius and the length of the rope below it, all in cells. */
export type Rig = { x: number; y: number; radius: number; rope: number };

type Screen = { axis: number; columns: number; rows: number; header: number; wide: boolean };

export const PROBE_HEIGHT = 6;

/** The balloon's radius on the meadow, and its rope there. */
const LAUNCH = { radius: 13, rope: 24 };

/** Stops on the way up, before the first one with a picture below the balloon. */
const CLOSE_UP = 2;

/** The share of the way between two stops in which things move. Around it the screen rests. */
export const MOVES = { from: 0.24, to: 0.8 };

/**
 * The balloon's flight as a timeline that runs over the course, one second for each stop. It only ever goes up and down:
 * the balloon keeps to one line across the whole climb.
 */
export function flightPath({ axis, columns, rows, header, wide }: Screen, burstStop: number) {
    const onMeadow = rows - 7 - PROBE_HEIGHT - LAUNCH.rope - envelopeDrop(LAUNCH.radius);
    const rig: Rig = { x: axis, y: onMeadow, ...LAUNCH };
    const path = gsap.timeline({ paused: true, defaults: { duration: MOVES.to - MOVES.from, ease: 'sine.inOut' } });
    const small = Math.round(gsap.utils.clamp(8, wide ? 16 : 11, rows * 0.054));
    const grown = Math.round(small * (wide ? 1.55 : 1.3));
    const ceiling = header + (wide ? 6 : 3);

    const giant = Math.round(Math.min(rows * (wide ? 0.235 : 0.18), columns * (wide ? 0.15 : 0.36)));

    const closeUp = wide
        ? { y: rows * 0.31, radius: Math.round(rows * 0.12), rope: Math.round(rows * 0.075) }
        : { y: header + 5 + rows * 0.075, radius: Math.round(rows * 0.075), rope: Math.round(rows * 0.045) };

    path.to(rig, { y: rows * 0.735, duration: MOVES.to, ease: 'power1.inOut' }, 0);
    path.to(rig, closeUp, CLOSE_UP - 1 + MOVES.from);

    const carrying = burstStop - CLOSE_UP - 1;

    for (let i = 0; i < carrying; i++) {
        const radius = Math.round(gsap.utils.interpolate(small, grown, i / Math.max(1, carrying - 1)));
        path.to(rig, { y: ceiling + radius, radius, rope: wide ? 9 : 6 }, CLOSE_UP + i + MOVES.from);
    }

    path.to(rig, { y: rows * (wide ? 0.43 : 0.57), radius: giant, rope: 14 }, burstStop - 1 + MOVES.from);

    return (course: number) => {
        path.time(Math.min(course, burstStop));

        return rig;
    };
}
