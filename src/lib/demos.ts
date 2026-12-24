import { gsap, prefersReducedMotion } from './gsap';
import { scenes } from './scenes';
import type { Fill, Point, Scene } from './scenes/scene';

/** Pixels that a finger has to go sideways before it draws instead of scrolling the page. */
const DRAWS_AFTER = 8;

/** Seconds for which it shows how things were before, until it goes back to what I built. */
const HOLDS = 3.5;

/** The share of it that has to be in sight before it plays by itself. */
const PLAYS_AT = 0.6;

const STEPS = new Map([
    ['ArrowLeft', -1],
    ['ArrowDown', -1],
    ['ArrowRight', 1],
    ['ArrowUp', 1],
]);

type Demo = {
    /** Draws it and writes what it says, as long as its row is open and in sight. */
    update: (now: number) => void;
};

const write = (element: Element | null | undefined, text: string) => {
    if (element && element.textContent !== text) element.textContent = text;
};

const setUp = (root: HTMLElement): Demo | undefined => {
    const canvas = root.querySelector<HTMLCanvasElement>('[data-stage]');
    const row = root.closest<HTMLDetailsElement>('[data-job]');
    const ctx = canvas?.getContext('2d');
    const create = scenes.get(root.dataset.demo ?? '');

    if (!canvas || !row || !ctx || !create) return undefined;

    const calm = prefersReducedMotion();
    const keys = [...root.querySelectorAll<HTMLButtonElement>('[data-way]')];
    const told = root.querySelector('[data-tells]');
    const status = document.querySelector('[data-operate-status]');
    let scene: Scene = create(calm);
    let isSeen = false;
    let isDrawn = false;
    /** Its row has just opened, and it plays once as soon as somebody can see it. */
    let isNew = false;
    /** Somebody waits for how it ends. */
    let isAsked = false;
    let endedAt = Infinity;

    const fill: Fill = (x, y, width, height, color) => {
        ctx.fillStyle = color;
        ctx.fillRect(Math.round(x), Math.round(y), Math.max(1, Math.round(width)), height);
    };

    const showNumber = (now: number) => {
        const times = scene.times?.(now) ?? '';
        write(row.querySelector('[data-reads]'), scene.reads(now));
        write(row.querySelector('[data-times]'), times);
        const way = scene.way?.() ?? '';
        row.toggleAttribute('data-before', way === 'before');

        if (scene.stands) canvas.ariaValueNow = String(scene.stands());

        for (const key of keys) {
            const isOn = String(key.dataset.way === way);

            if (key.ariaPressed !== isOn) key.ariaPressed = isOn;
        }
    };

    const draw = (now: number) => {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        scene.draw(fill, now);
        showNumber(now);
        write(told, scene.tells?.(now) ?? '');
        isDrawn = true;
    };

    /** Whatever it was in the middle of, the number that is true stands in its row again. */
    const reset = () => {
        scene = create(calm);
        isAsked = false;
        endedAt = Infinity;
        draw(gsap.ticker.time);
    };

    const act = (what: (now: number) => void) => {
        what(gsap.ticker.time);
        isDrawn = false;
        isNew = false;
        isAsked = true;
        endedAt = Infinity;
        write(status, '');
    };

    const placeOf = ({ clientX, clientY }: MouseEvent): Point => {
        const { left, top, width, height } = canvas.getBoundingClientRect();

        return { x: ((clientX - left) / width) * canvas.width, y: ((clientY - top) / height) * canvas.height };
    };

    const pressAt = (e: MouseEvent) => act((now) => scene.press(now, placeOf(e)));

    row.addEventListener('toggle', () => {
        isNew = row.open && !calm;

        if (!row.open) reset();
    });

    const watch = ([{ isIntersecting, intersectionRatio }]: IntersectionObserverEntry[]) => {
        if (isSeen && !isIntersecting && row.open) reset();

        isSeen = isIntersecting;

        if (isNew && intersectionRatio >= PLAYS_AT) act(scene.greet);
    };

    new IntersectionObserver(watch, { threshold: [0, PLAYS_AT] }).observe(canvas);

    for (const key of keys) {
        const way = key.dataset.way === 'before' ? 'before' : 'after';
        key.addEventListener('click', () => act((now) => scene.choose?.(way, now)));
    }

    root.querySelector('[data-press]')?.addEventListener('click', () => act((now) => scene.press(now)));

    let stroke: { x: number; isDrawing: boolean } | undefined;
    /** The stroke has already done what its click would do. */
    let isDone = false;

    canvas.addEventListener('pointerdown', (e) => {
        isDone = false;

        if (e.button || !scene.sweep) return;

        stroke = { x: e.clientX, isDrawing: e.pointerType === 'mouse' };
        isDone = stroke.isDrawing;

        if (!stroke.isDrawing) return;

        canvas.setPointerCapture(e.pointerId);
        pressAt(e);
    });

    canvas.addEventListener('pointermove', (e) => {
        if (!stroke) return;

        if (!stroke.isDrawing) {
            if (Math.abs(e.clientX - stroke.x) < DRAWS_AFTER) return;

            stroke.isDrawing = true;
            pressAt(e);
        }

        for (const part of e.getCoalescedEvents?.() ?? [e]) act((now) => scene.sweep?.(now, placeOf(part)));
    });

    for (const type of ['pointerup', 'pointercancel'] as const) {
        window.addEventListener(type, () => (stroke = undefined));
    }

    canvas.addEventListener('click', (e) => {
        if (!isDone) pressAt(e);
    });

    canvas.addEventListener('keydown', (e) => {
        const by = STEPS.get(e.key);

        if (by === undefined || !scene.step) return;

        e.preventDefault();
        act((now) => scene.step?.(now, by));
    });

    return {
        update: (now) => {
            if (!isSeen || !row.open) return;

            const isBusy = scene.isBusy(now);

            if (isBusy || !isDrawn) draw(now);

            if (isBusy) {
                // The last frame shows how it all ended.
                isDrawn = false;

                return;
            }

            if (!isAsked) return;

            if (endedAt === Infinity) {
                endedAt = now;
                write(status, root.dataset.shows ?? '');
            }

            if (scene.way?.() === 'after' || !scene.mend) {
                isAsked = false;
            } else if (now - endedAt > HOLDS) {
                scene.mend(now);
                isDrawn = false;
                isAsked = false;
            }
        },
    };
};

/** Everything beside the jobs that a visitor can try out. */
export function setUpDemos() {
    const demos = [...document.querySelectorAll<HTMLElement>('[data-demo]')].flatMap((root) => setUp(root) ?? []);

    gsap.ticker.add((now) => {
        for (const { update } of demos) update(now);
    });
}
