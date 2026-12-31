import { expect, test } from 'bun:test';
import { gsap } from '../src/lib/gsap';
import { seeded, shrink } from './random';

// The sentence only asks the page whether it is written in clouds.
Object.assign(globalThis, {
    document: { documentElement: { dataset: {}, hasAttribute: () => false }, querySelector: () => null },
});

const { displacedBy, letAllFall, letBreak, letCrack, letCrackOnce, letMend, poke } = await import('../src/lib/loose');

const PIECES = 19;

/** What a visitor can do to the sentence, or what happens to it by itself. */
const DEEDS = {
    click: letBreak,
    enter: letCrack,
    leave: letMend,
    plane: letCrackOnce,
    type: () => letAllFall(true),
    poke: (piece: number) => poke(piece),
};

type Step = { deed: keyof typeof DEEDS; piece: number; waits: number };

gsap.ticker.remove(gsap.updateRoot);

let now = 0;

const pass = (seconds: number) => {
    for (const until = now + seconds; now < until;) gsap.updateRoot((now += 1 / 60));
};

const isWhole = () =>
    Array.from({ length: PIECES }, (_, i) => displacedBy(i)).every(
        ({ x, y, turn }) => Math.abs(x) + Math.abs(y) + Math.abs(turn) < 1e-6,
    );

/** Whether the sentence is whole again once nobody has touched it for a while. */
const mends = (steps: Step[]) => {
    for (const { deed, piece, waits } of steps) {
        DEEDS[deed](piece);
        pass(waits);
    }

    DEEDS.leave();
    pass(20);

    return isWhole();
};

test('the sentence mends itself, whatever somebody does to it', async () => {
    for (let seed = 1; seed <= 300; seed++) {
        const random = seeded(seed);
        const deeds = Object.keys(DEEDS).filter((deed): deed is Step['deed'] => deed in DEEDS);

        const steps = Array.from({ length: 1 + Math.floor(random() * 25) }, () => ({
            // Mostly clicks, because only several of them in a row get to the end
            deed: random() < 0.5 ? 'click' : deeds[Math.floor(random() * deeds.length)],
            piece: Math.floor(random() * PIECES),
            waits: random() < 0.5 ? random() * 0.4 : random() * 3,
        }));

        if (mends(steps)) continue;

        const least = await shrink(steps, (fewer) => !mends(fewer));
        throw new Error(`Seed ${seed} leaves it broken: ${JSON.stringify(least)}`);
    }
});

test('it breaks for whoever clicks, and further each time', () => {
    const displaced = () => {
        pass(2.5);

        return Array.from({ length: PIECES }, (_, i) => displacedBy(i)).reduce(
            (sum, { x, y }) => sum + Math.hypot(x, y),
            0,
        );
    };

    const far = Array.from({ length: 5 }, () => {
        letBreak();

        return displaced();
    });

    expect(far).toEqual(far.toSorted((a, b) => a - b));
    expect(new Set(far).size).toBe(5);
    letBreak();
    pass(6);
    expect(isWhole()).toBe(true);
});
