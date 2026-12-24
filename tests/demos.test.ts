import { describe, expect, test } from 'bun:test';
import { demos, jobs } from '../src/lib/data';
import { scenes } from '../src/lib/scenes';
import type { Way } from '../src/lib/scenes/scene';

const sceneOf = (id: string, calm = false, isUpright = false) => {
    const scene = scenes.get(id)?.(calm, isUpright);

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
            tells: ['51% of events kept'],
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
        expect(outcomeOf('check24', 'before').tells).toEqual(['2 × 150 ms']);
        expect(outcomeOf('check24', 'before').says).toStartWith('Without the queue');
        expect(outcomeOf('check24', 'after').says).toStartWith('With the queue');
    });

    test('4process flags every wrong edit', () => {
        const scene = sceneOf('4process');
        scene.press(0, { x: 40, y: 30 });
        const now = settle(scene, 0);
        expect(scene.tells(now)[0]).toMatch(/^\d+ wrong edits flagged$/);
    });
});

/** Everything that the reviewer says until nothing moves any more. */
const watch = (scene: ReturnType<typeof sceneOf>, from: number) => {
    const heard = new Set<string>();
    let now = from;

    while (scene.isBusy(now)) {
        now += 0.05;
        heard.add(scene.tells(now)[0]);
    }

    return { now, heard };
};

describe('the demo of working with agents', () => {
    test.each([
        { calm: false, isUpright: false },
        { calm: false, isUpright: true },
        { calm: true, isUpright: false },
        { calm: true, isUpright: true },
    ])('ends whole, however often somebody breaks a piece, %p', ({ calm, isUpright }) => {
        const scene = sceneOf('agents', calm, isUpright);
        const { columns, rows } = scene.size;
        let now = 1;

        for (let i = 0; i < 30; i++) {
            scene.press(now);
            scene.spoil?.(now);
            scene.press(now, { x: (i * 37) % columns, y: (i * 23) % rows });
            now += 0.3;
        }

        expect(settle(scene, now)).toBeLessThan(60);
        expect(scene.isRunning?.()).toBe(false);
        expect(scene.says()).toEndWith('All three pieces fit together.');
    });

    test('the reviewer sends the wrong piece back', () => {
        const scene = sceneOf('agents');
        scene.press(0);
        expect(watch(scene, 0).heard).toEqual(new Set(['', 'Looks good', 'Found a bug']));
        expect(scene.says()).toBe('The reviewer sent one piece back. All three pieces fit together.');
    });

    test('the reviewer finds what a visitor breaks, now or as soon as there is a piece', () => {
        const scene = sceneOf('agents');
        scene.spoil?.(0);
        const { now, heard } = watch(scene, 0);
        expect(heard).toContain('Found a bug');
        expect(scene.says()).toStartWith('The reviewer sent one piece back.');

        scene.press(now);
        scene.spoil?.(now);
        watch(scene, now);
        expect(scene.says()).toStartWith('The reviewer sent 2 pieces back.');
    });

    test('has a place for everything that it counts', () => {
        expect(demos.get('agents')?.tells).toHaveLength(sceneOf('agents').tells(0).length);
    });
});
