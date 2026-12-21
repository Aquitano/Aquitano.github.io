import { gsap } from './gsap';

/** Cells above the ground where the visitor takes over, and how fast the probe sinks from there. */
export const HANDOVER = 92;

const SINK = 11;

const STEER = 36;

/** How quickly the canopy answers, as a share of the missing speed per second. */
const RESPONSE = 2.6;

/** Landing among the crew counts as a catch. */
const REACH = 12;

const RUN = 26;

/** Where the crew stops beside a probe that came down in the wheat, so nobody stands on it. */
const BESIDE = 16;

const WINDS = 3;

type Wind = { x: number; height: number; length: number };

/** All lengths are in cells: `x` from the left of the screen, `height` above the ground. */
export type Landing = {
    x: number;
    height: number;
    speed: number;
    crew: number;
    /** Wind speed in each layer, from the ground up. */
    winds: number[];
    streaks: Wind[];
    steered: boolean;
    /** Cells between the probe and the crew at touchdown. */
    missed?: number;
};

/** What the visitor asks for: a place to glide towards, or a direction from -1 to 1. */
export type Steering = { towards?: number; push: number };

const clampPush = gsap.utils.clamp(-1, 1);

export function startLanding(columns: number, x: number): Landing {
    const reach = Math.min(125, columns * 0.5);
    const away = gsap.utils.random(Math.min(70, reach * 0.55), reach);
    const side = x - away > columns * 0.14 ? -1 : 1;
    const first = Math.random() < 0.5 ? -1 : 1;

    return {
        x,
        height: HANDOVER,
        speed: 0,
        crew: Math.round(Math.max(24, Math.min(columns - 24, x + side * away))),
        // Neighbouring layers blow against each other, so a landing takes more than one correction.
        winds: Array.from({ length: WINDS }, (_, i) => first * (i % 2 ? -1 : 1) * gsap.utils.random(7, 15)),
        streaks: Array.from({ length: 26 }, () => ({
            x: Math.random() * columns,
            height: gsap.utils.random(14, HANDOVER + 30),
            length: gsap.utils.random(3, 8, 1),
        })),
        steered: false,
    };
}

const windAt = ({ winds }: Landing, height: number) =>
    winds[Math.max(0, Math.min(WINDS - 1, Math.floor((height / (HANDOVER + 30)) * WINDS)))];

/** Moves a landing on by `dt` seconds. After touchdown only the crew moves. */
export function stepLanding(landing: Landing, { towards, push }: Steering, columns: number, dt: number) {
    if (landing.missed !== undefined) {
        const gap = landing.x - landing.crew;

        if (landing.missed > REACH && Math.abs(gap) > BESIDE) landing.crew += Math.sign(gap) * RUN * dt;

        return;
    }

    const wish = push || (towards === undefined ? 0 : clampPush((towards - landing.x) / 9));

    if (wish) landing.steered = true;

    landing.speed += (wish * STEER + windAt(landing, landing.height) - landing.speed) * Math.min(1, RESPONSE * dt);
    landing.x = Math.max(8, Math.min(columns - 8, landing.x + landing.speed * dt));
    landing.height -= SINK * dt;

    for (const streak of landing.streaks) {
        streak.x = (streak.x + windAt(landing, streak.height) * 2.2 * dt + columns) % columns;
    }

    if (landing.height > 0) return;

    landing.height = 0;
    landing.missed = Math.round(Math.abs(landing.x - landing.crew));
}

export const isCaught = ({ missed }: Landing) => missed !== undefined && missed <= REACH;

export const landingReport = (landing: Landing) => {
    const { missed = 0, steered } = landing;

    if (isCaught(landing)) return 'Caught. The crew did not have to walk.';

    return steered
        ? `${missed} pixels from the crew. They are on their way.`
        : `The wind put it down ${missed} pixels from the crew. Steer the next one.`;
};
