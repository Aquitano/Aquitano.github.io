import { gsap, prefersReducedMotion } from './gsap';
import { bringIntoView } from './lenis';
import { scenes } from './scenes';
import type { Fill, Point, Scene } from './scenes/scene';

/** Pixels that a finger has to go sideways before it draws instead of scrolling the page. */
const DRAWS_AFTER = 8;

/** The share of it that has to be in sight before it plays by itself. */
const PLAYS_AT = 0.6;

const STEPS = new Map([
    ['ArrowLeft', -1],
    ['ArrowDown', -1],
    ['ArrowRight', 1],
    ['ArrowUp', 1],
    ['Home', -Infinity],
    ['End', Infinity],
]);

type Demo = {
    /** Draws it and writes what it says, as long as it is in sight and its row is open. */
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

    if (!canvas || !ctx || !create) return undefined;

    const calm = prefersReducedMotion();
    const upright = matchMedia('(orientation: portrait)');
    const keys = [...root.querySelectorAll<HTMLButtonElement>('[data-way]')];
    const starts = root.querySelector('[data-press]');
    const told = [...root.querySelectorAll('[data-tells]')];
    const status = document.querySelector('[data-operate-status]');
    let scene: Scene = create(calm, upright.matches);
    /** The share of it that is in sight. */
    let seen = 0;
    let isDrawn = false;
    /** Its row has just opened, and it plays once as soon as somebody can see it. */
    let isNew = false;
    /** Somebody waits for how it ends. */
    let isAsked = false;

    const fill: Fill = (x, y, width, height, color) => {
        ctx.fillStyle = color;
        ctx.fillRect(Math.round(x), Math.round(y), Math.max(1, Math.round(width)), height);
    };

    const showState = (now: number) => {
        for (const [i, text] of scene.tells(now).entries()) write(told[i], text);

        if (scene.stands) {
            canvas.ariaValueNow = String(scene.stands());
            canvas.ariaValueText = scene.says();
        }

        for (const key of keys) {
            const isOn = String(key.dataset.way === scene.way?.());

            if (key.ariaPressed !== isOn) key.ariaPressed = isOn;
        }

        const isRunning = scene.isRunning && String(scene.isRunning());

        if (starts && isRunning && starts.ariaDisabled !== isRunning) starts.ariaDisabled = isRunning;
    };

    const draw = (now: number) => {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        scene.draw(fill, now);
        showState(now);
        isDrawn = true;
    };

    const fit = () => {
        canvas.width = scene.size.columns;
        canvas.height = scene.size.rows;
    };

    /** It starts afresh when its row opens again, and when a turned screen has room for another picture. */
    const reset = () => {
        scene = create(calm, upright.matches);
        isAsked = false;
        fit();
        draw(gsap.ticker.time);
    };

    fit();
    upright.addEventListener('change', () => {
        if (create(calm, upright.matches).size.columns !== scene.size.columns) reset();
    });

    const act = (what: (now: number) => void) => {
        what(gsap.ticker.time);
        isDrawn = false;
        isNew = false;
        isAsked = true;
        write(status, '');
    };

    const placeOf = ({ clientX, clientY }: MouseEvent): Point => {
        const { left, top, width, height } = canvas.getBoundingClientRect();

        return { x: ((clientX - left) / width) * canvas.width, y: ((clientY - top) / height) * canvas.height };
    };

    const pressAt = (e: MouseEvent) => act((now) => scene.press(now, placeOf(e)));

    row?.addEventListener('toggle', () => {
        isNew = row.open && !calm;

        if (!row.open) reset();
    });

    new IntersectionObserver(([{ intersectionRatio }]) => (seen = intersectionRatio), {
        threshold: [0, 0.01, PLAYS_AT],
    }).observe(canvas);

    // Whoever gets here with the keyboard has to see what the keys do.
    root.addEventListener('focusin', ({ target }) => {
        if (target instanceof Element && target.matches(':focus-visible')) bringIntoView(root);
    });

    for (const key of keys) {
        const way = key.dataset.way === 'before' ? 'before' : 'after';
        key.addEventListener('click', () => act((now) => scene.choose?.(way, now)));
    }

    starts?.addEventListener('click', () => act((now) => scene.press(now)));
    root.querySelector('[data-spoil]')?.addEventListener('click', () => act((now) => scene.spoil?.(now)));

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
            if (!seen || row?.open === false) return;

            if (isNew && seen >= PLAYS_AT) {
                scene.greet(now);
                isNew = false;
                isDrawn = false;
            }

            const isBusy = scene.isBusy(now);

            if (isBusy || !isDrawn) draw(now);

            if (isBusy) {
                // The last frame shows how it all ended.
                isDrawn = false;

                return;
            }

            if (!isAsked) return;

            isAsked = false;

            // Whoever moves the slider hears its value anyway.
            if (document.activeElement !== canvas) write(status, scene.says());
        },
    };
};

/** Everything beside the jobs and the text about agents that a visitor can try out. */
export function setUpDemos() {
    const demos = [...document.querySelectorAll<HTMLElement>('[data-demo]')].flatMap((root) => setUp(root) ?? []);

    gsap.ticker.add((now) => {
        for (const { update } of demos) update(now);
    });
}
