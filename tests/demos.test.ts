import { describe, expect, test } from 'bun:test';
import { demos, jobs } from '../src/lib/data';
import { scenes } from '../src/lib/scenes';

const sceneOf = (id: string, calm = false) => {
    const scene = scenes.get(id)?.(calm);

    if (!scene) throw new Error(`Nothing to try out beside ${id}`);

    return scene;
};

/** The moment at which nothing moves any more. */
const settle = (scene: ReturnType<typeof sceneOf>, from: number) => {
    let now = from;

    while (scene.isBusy(now)) {
        now += 0.05;
        scene.draw(() => {}, now);
    }

    return now;
};

describe.each(jobs)('the demo of $company', ({ id, value }) => {
    test.each([false, true])('comes back to the number of the job, calm: %p', (calm) => {
        const scene = sceneOf(id, calm);
        expect(scene.reads(0)).toBe(value);

        scene.greet(1);
        let now = settle(scene, 1);
        expect(scene.reads(now)).toBe(value);

        for (const wait of [0.1, 0.6, 1.4]) {
            scene.choose?.('before', now);
            now += wait;
            scene.press(now, { x: 40, y: 40 });
            scene.sweep?.(now, { x: 60, y: 44 });
        }

        now = settle(scene, now);
        scene.mend?.(now);
        now = settle(scene, now);
        expect(now).toBeLessThan(30);
        expect(scene.reads(now)).toBe(value);
        expect(scene.times?.(now) ?? '').toBe('');
    });

    test('is described', () => {
        expect(demos.get(id)?.shows).toBeString();
    });
});

test('without what I built, the numbers are the ones from before', () => {
    const outage = sceneOf('cloudflare');
    outage.choose?.('before', 0);
    expect(outage.reads(settle(outage, 0))).toBe('51%');

    const queue = sceneOf('check24');
    queue.choose?.('before', 0);
    const now = settle(queue, 0);
    expect(`${queue.times?.(now)} ${queue.reads(now)}`).toBe('2 × 150 ms');
});
