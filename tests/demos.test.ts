import { describe, expect, test } from 'bun:test';
import { demos, jobs } from '../src/lib/data';
import { scenes } from '../src/lib/scenes';
import type { Way } from '../src/lib/scenes/scene';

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

describe.each(jobs)('the demo of $company', ({ id }) => {
    test.each([false, true])('comes to rest, whatever somebody does with it, calm: %p', (calm) => {
        const scene = sceneOf(id, calm);
        scene.greet(1);
        let now = settle(scene, 1);

        for (const wait of [0.1, 0.6, 1.4]) {
            scene.choose?.('before', now);
            now += wait;
            scene.press(now, { x: 40, y: 40 });
            scene.sweep?.(now, { x: 60, y: 44 });
        }

        scene.choose?.('after', now);
        expect(settle(scene, now)).toBeLessThan(30);
        expect(scene.way?.() ?? 'after').toBe('after');
    });

    test('has a place for everything that it counts', () => {
        expect(demos.get(id)?.tells).toHaveLength(sceneOf(id).tells(0).length);
    });
});

/** What a demo shows and what a screen reader hears once somebody has chosen one of the two ways. */
const outcomeOf = (id: string, way: Way) => {
    const scene = sceneOf(id);
    scene.choose?.(way, 0);
    const now = settle(scene, 0);

    return { tells: scene.tells(now).filter(Boolean), says: scene.says() };
};

describe('demos say what they show', () => {
    test('Cloudflare', () => {
        expect(outcomeOf('cloudflare', 'before')).toEqual({
            tells: ['What did not fit is gone', '51% kept, 49% lost'],
            says: '51% of events kept without compaction.',
        });
        expect(outcomeOf('cloudflare', 'after').says).toBe('77% of events kept with compaction.');
    });

    test('itestra, file by file', () => {
        const scene = sceneOf('itestra');
        scene.choose?.('before', 0);
        const now = settle(scene, 0);
        scene.press(now, { x: 12, y: 40 });
        expect(scene.says()).toBe('1 of 10 files in Java');
        expect(scene.stands?.()).toBe(1);
        scene.step?.(now, 1);
        expect(scene.stands?.()).toBe(2);
        scene.step?.(now, Infinity);
        expect(scene.stands?.()).toBe(10);
        scene.step?.(now, -Infinity);
        expect(scene.stands?.()).toBe(0);
    });

    test('CHECK24', () => {
        expect(outcomeOf('check24', 'before').tells).toEqual(['The page had to wait for the call']);
        expect(outcomeOf('check24', 'before').says).toStartWith('Without the queue');
        expect(outcomeOf('check24', 'after').says).toStartWith('With the queue');
    });

    test('4process flags every broken cell', () => {
        const scene = sceneOf('4process');
        scene.press(0, { x: 40, y: 30 });
        const now = settle(scene, 0);
        expect(scene.tells(now)[0]).toMatch(/^\d+ broken cells caught in time$/);
    });
});
