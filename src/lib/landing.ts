import { gsap } from './gsap';

/** How high above the ground the wind blows, in cells. The probe waits for the visitor just below that. */
const AIR = 92;

const SINK = 10;

const STEER = 38;

/** How quickly the canopy answers, as a share of the missing speed per second. */
const RESPONSE = 2.6;

/** Landing among the crew counts as a catch. */
const REACH = 16;

const RUN = 30;

/** Where the crew stops beside a probe that came down in the wheat, so nobody stands on it. */
const BESIDE = 22;

/** Room the crew and its receiver need on either side of where they stand. */
const CREW_ROOM = 37;

const WINDS = 3;

type Streak = { x: number; height: number; length: number };

/** All lengths are in cells: `x` from the left of the screen, `height` above the ground. */
export type Landing = {
    x: number;
    height: number;
    speed: number;
    crew: number;
    /** Wind speed in each layer, from the ground up. */
    winds: number[];
    streaks: Streak[];
    /** Whether the visitor has taken over. Until then the probe hangs in the air and waits. */
    steered: boolean;
    /** Cells between the probe and the crew at touchdown. */
    missed?: number;
};

/** What the visitor asks for: a place to glide towards, or a direction from -1 to 1. */
export type Steering = { towards?: number; push: number };

const clampPush = gsap.utils.clamp(-1, 1);

export function startLanding(columns: number, x: number, height: number): Landing {
    const reach = Math.min(150, columns * 0.5);
    const away = gsap.utils.random(Math.min(80, reach * 0.6), reach);
    const first = Math.random() < 0.5 ? -1 : 1;

    return {
        x,
        height,
        speed: 0,
        crew: Math.round(Math.max(CREW_ROOM, x - away)),
        // Neighbouring layers blow against each other, so a landing takes more than one correction.
        winds: Array.from({ length: WINDS }, (_, i) => first * (i % 2 ? -1 : 1) * gsap.utils.random(7, 14)),
        streaks: Array.from({ length: 24 }, () => ({
            x: Math.random() * columns,
            height: gsap.utils.random(20, AIR),
            length: gsap.utils.random(3, 8, 1),
        })),
        steered: false,
    };
}

const windAt = ({ winds }: Landing, height: number) =>
    winds[Math.max(0, Math.min(WINDS - 1, Math.floor((height / AIR) * WINDS)))];

/** Moves a landing on by `dt` seconds. Before the visitor takes over only the wind moves, and afterwards only the crew. */
export function stepLanding(landing: Landing, { towards, push }: Steering, columns: number, dt: number) {
    if (landing.missed !== undefined) {
        const gap = landing.x - landing.crew;

        if (landing.missed > REACH && Math.abs(gap) > BESIDE) landing.crew += Math.sign(gap) * RUN * dt;

        return;
    }

    for (const streak of landing.streaks) {
        streak.x = (streak.x + windAt(landing, streak.height) * 2.2 * dt + columns) % columns;
    }

    if (!landing.steered) return;

    const wish = push || (towards === undefined ? 0 : clampPush((towards - landing.x) / 9));
    landing.speed += (wish * STEER + windAt(landing, landing.height) - landing.speed) * Math.min(1, RESPONSE * dt);
    landing.x = Math.max(8, Math.min(columns - 8, landing.x + landing.speed * dt));
    landing.height = Math.max(0, landing.height - SINK * dt);

    if (landing.height === 0) landing.missed = Math.round(Math.abs(landing.x - landing.crew));
}

export const isCaught = ({ missed }: Landing) => missed !== undefined && missed <= REACH;

/** Whether the crew still has to run to the probe. */
export const isRunning = (landing: Landing) =>
    landing.missed !== undefined && !isCaught(landing) && Math.abs(landing.x - landing.crew) > BESIDE;

export const landingReport = (landing: Landing) =>
    isCaught(landing)
        ? { title: 'Caught.', text: 'The crew did not have to walk.' }
        : { title: 'Down.', text: `It landed ${landing.missed ?? 0} pixels from the crew. They are running to it.` };
