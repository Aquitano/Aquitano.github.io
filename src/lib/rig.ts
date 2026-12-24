import { envelopeDrop } from './balloon';
import { gsap } from './gsap';

/** The envelope's middle, its radius and the length of the rope below it, all in cells. */
export type Rig = { x: number; y: number; radius: number; rope: number };

type Screen = { axis: number; columns: number; rows: number; header: number; wide: boolean };

export const PROBE_HEIGHT = 6;

/** The balloon's radius on the meadow, and its rope there. */
const LAUNCH = { radius: 13, rope: 24 };

/** The first stop with something below the balloon. */
const FIRST_LOAD = 2;

/** The share of the way from the town to the sentence after which the balloon waits there. */
const WAITS_AFTER = { wide: 0.475, upright: 0.95 };

const { clamp, interpolate } = gsap.utils;

const smooth = gsap.parseEase('sine.inOut');

/**
 * Where the balloon is at each stop, and on the way from the town to the sentence at every share of that. It only ever
 * goes up and down: the balloon keeps to one line across the whole climb.
 */
export function flightPath({ axis, columns, rows, header, wide }: Screen, burstStop: number) {
    const onMeadow = rows - 7 - PROBE_HEIGHT - LAUNCH.rope - envelopeDrop(LAUNCH.radius);
    // Below the sentence on a phone, and beside its last line on a wide screen, where that slides past above it.
    const waits = wide ? Math.max(onMeadow, rows * 0.82) : rows * 0.735;
    // On a low phone it leaves the room to what it carries.
    const small = Math.round(clamp(8, 16, wide ? rows * 0.054 : (rows - 150) * 0.06));
    const grown = Math.round(small * (wide ? 1.55 : 1.3));
    const hangsAt = header + (wide ? 6 : 1) + grown + envelopeDrop(grown);
    const giant = Math.round(Math.min(rows * (wide ? 0.235 : 0.18), columns * (wide ? 0.15 : 0.36)));
    const last = Math.max(1, burstStop - FIRST_LOAD - 1);

    return (stop: number): Rig => {
        if (stop < FIRST_LOAD) {
            const share = smooth(clamp(0, 1, stop / (wide ? WAITS_AFTER.wide : WAITS_AFTER.upright)));

            return { x: axis, y: interpolate(onMeadow, waits, share), ...LAUNCH };
        }

        if (stop >= burstStop) return { x: axis, y: rows * (wide ? 0.43 : 0.62), radius: giant, rope: 14 };

        const radius = Math.round(interpolate(small, grown, (stop - FIRST_LOAD) / last));

        // It grows upwards, so that everything below it hangs at one height all the way.
        return { x: axis, y: hangsAt - envelopeDrop(radius), radius, rope: wide ? 9 : 4 };
    };
}
