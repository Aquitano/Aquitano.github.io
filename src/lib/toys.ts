import { actFor } from './acts';
import { sendAnswer, type AnswerName } from './answers';
import { readingOf } from './data';
import { clockOf, flight, readingAfter } from './flight';
import { clamp01, gsap, prefersReducedMotion } from './gsap';
import { operationFor } from './operations';
import { createPicture, readArt, type Frame, type Picture } from './picture';
import { play, type Sound } from './sounds';
import { view } from './view';
import type { Point } from './world';

/** The canvas reaches this far beyond the picture on every side, as a share of it, for whatever flies off. */
const AROUND = 0.3;

/** Seconds in which the pixels give way to a pointer and come back once it is gone. */
const STIRS = 0.35;

/** How much of the flight an arrow key goes, and a page key, as shares of a hundred. */
const STEPS = new Map([
    ['ArrowLeft', -1],
    ['ArrowDown', -1],
    ['ArrowRight', 1],
    ['ArrowUp', 1],
    ['PageDown', -10],
    ['PageUp', 10],
    ['Home', -100],
    ['End', 100],
]);

/** What a picture sounds like when somebody operates it and when it is done, and what flies up from it. */
const REPLIES = new Map<string, { sound: Sound; done?: Sound; answer?: AnswerName }>([
    ['aqt-sync', { sound: 'knock', done: 'whole' }],
    ['aqt-health', { sound: 'pulse', answer: 'hearts' }],
    ['chill-flow', { sound: 'track', answer: 'notes' }],
    ['bettergaming', { sound: 'coin', answer: 'coins' }],
    ['griffin-energy', { sound: 'can' }],
]);

/** How many steps the sound takes from the ground up to where the balloon bursts. */
const HEIGHT_STEPS = 14;

type Toy = {
    root: HTMLElement;
    operate: HTMLElement | null;
    /** The value of a slider whose picture is at rest. */
    rests: string | null;
    canvas: HTMLCanvasElement;
    picture: Picture;
    frame: Frame;
    isSeen: boolean;
    pointer?: Point;
    /** How much the pointer stirs, from 0 to 1. */
    stir: { share: number };
    shown: string;
};

/** Where a place on the screen is on a toy's canvas. */
const onCanvas = ({ canvas }: Toy, { x, y }: Point): Point => {
    const { left, top } = canvas.getBoundingClientRect();

    return { x: x - left, y: y - top };
};

const letOperate = (toy: Toy, operate: HTMLElement) => {
    const { picture } = toy;
    const at = ({ clientX: x, clientY: y }: MouseEvent) => onCanvas(toy, { x, y });

    if (operate.getAttribute('role') !== 'slider') {
        const reply = REPLIES.get(operate.dataset.operate ?? '');
        let hits = 0;

        const press = (point?: Point) => {
            if (picture.operate(toy.frame, point) && reply) play(reply.sound, hits++);
        };

        operate.addEventListener('click', (e) => {
            // A key has no place on the screen.
            press(e.detail ? at(e) : undefined);

            if (!reply?.answer || prefersReducedMotion()) return;

            const { left, top, width, height } = operate.getBoundingClientRect();
            const from = e.detail ? { x: e.clientX, y: e.clientY } : { x: left + width / 2, y: top + height / 2 };
            sendAnswer(reply.answer, from.x, from.y);
        });

        // Only a mouse, because a finger that moves scrolls the page.
        operate.addEventListener('pointermove', (e) => {
            if (e.buttons && e.pointerType === 'mouse' && picture.sweeps) press(at(e));
        });

        return;
    }

    const says = operate.querySelector('[data-says]');
    let start: Point = { x: 0, y: 0 };
    let step: number | undefined;

    const goTo = (share: number) => {
        const box = picture.boxIn(toy.frame);
        const to = clamp01(share);
        const { altitude, time } = readingAfter(to, 0.5 / box.width);
        const reading = readingOf(altitude, clockOf(time).slice(0, 5));
        operate.setAttribute('aria-valuenow', String(Math.round(to * 100)));
        operate.setAttribute('aria-valuetext', reading);

        if (says) says.textContent = reading;

        const reached = Math.round((altitude / flight.ceiling) * HEIGHT_STEPS);

        // Once the probe is back at rest, the same height is heard again.
        if (reached !== step || !picture.isOperating()) play('height', reached);

        step = reached;

        picture.operate(toy.frame, { x: box.x + to * box.width, y: box.y });
    };

    const follow = (e: PointerEvent) => {
        const box = picture.boxIn(toy.frame);
        goTo((at(e).x - box.x) / box.width);
    };

    operate.addEventListener('pointerdown', (e) => {
        if (e.button) return;

        operate.setPointerCapture(e.pointerId);
        start = { x: e.clientX, y: e.clientY };

        if (e.pointerType !== 'touch') follow(e);
    });

    for (const type of ['pointermove', 'pointerup'] as const) {
        operate.addEventListener(type, (e) => {
            // A finger that goes up or down is about to scroll the page.
            const isScroll = e.pointerType === 'touch' && Math.abs(e.clientY - start.y) > Math.abs(e.clientX - start.x);

            if (operate.hasPointerCapture(e.pointerId) && !isScroll) follow(e);
        });
    }

    operate.addEventListener('keydown', (e) => {
        const by = STEPS.get(e.key);

        if (by === undefined) return;

        e.preventDefault();
        goTo((Number(operate.getAttribute('aria-valuenow')) + by) / 100);
    });
};

const setUp = async (root: HTMLElement): Promise<Toy | undefined> => {
    const stand = root.querySelector<HTMLElement>('[data-toy-stand]');
    const image = root.querySelector<HTMLImageElement>('[data-toy-art]');
    const canvas = root.querySelector('canvas');
    const operate = root.querySelector<HTMLElement>('[data-operate]');
    const { toy: id = '' } = root.dataset;

    if (!stand || !image || !canvas) return undefined;

    const still = prefersReducedMotion();
    const art = await readArt(image);
    const act = actFor(id, art);

    const picture = createPicture(canvas, {
        art,
        act,
        operation: operationFor(id, art, act, still),
        played: still,
        // The chart has to be read while somebody drags across it.
        stirs: !still && operate?.getAttribute('role') !== 'slider',
    });

    if (!picture) return undefined;

    const frame = { x: 0, top: 0, width: 0, height: 0 };
    const rests = operate?.getAttribute('aria-valuenow') ?? null;
    const toy: Toy = { root, operate, rests, canvas, picture, frame, isSeen: false, stir: { share: 0 }, shown: '' };

    new ResizeObserver(([{ contentRect }]) => {
        const { width, height } = contentRect;
        picture.resize();
        Object.assign(frame, { x: width * (0.5 + AROUND), top: height * AROUND, width, height });
        toy.shown = '';
    }).observe(stand);

    new IntersectionObserver(([{ isIntersecting }]) => (toy.isSeen = isIntersecting)).observe(canvas);
    new IntersectionObserver(([{ isIntersecting }]) => isIntersecting && picture.play(), { threshold: 0.7 }).observe(
        stand,
    );

    if (operate) letOperate(toy, operate);

    root.addEventListener('pointermove', ({ clientX: x, clientY: y, pointerType }) => {
        if (pointerType !== 'mouse') return;

        toy.pointer = { x, y };

        if (!still && toy.stir.share < 1 && !gsap.isTweening(toy.stir))
            gsap.to(toy.stir, { share: 1, duration: STIRS });
    });

    root.addEventListener('pointerleave', () => {
        gsap.to(toy.stir, {
            share: 0,
            duration: still ? 0 : STIRS,
            overwrite: true,
            onComplete: () => (toy.pointer = undefined),
        });
    });

    return toy;
};

/** Every picture on the page that somebody can play with. */
export function setUpToys() {
    const toys: Toy[] = [];
    const status = document.querySelector<HTMLElement>('[data-operate-status]');

    for (const root of document.querySelectorAll<HTMLElement>('[data-toy]')) {
        setUp(root).then(
            (toy) => toy && toys.push(toy),
            () => {},
        );
    }

    gsap.ticker.add((seconds) => {
        for (const toy of toys) {
            const { root, picture, operate, rests, frame, pointer, stir } = toy;

            if (!toy.isSeen || !frame.width) continue;

            const isBusy = picture.isOperating();
            const around = pointer && `${pointer.x} ${pointer.y} ${view.y} ${stir.share.toFixed(2)}`;
            const key = `${around} ${picture.isActing() ? seconds : ''}`;

            if (operate && operate.hasAttribute('data-busy') !== isBusy) {
                operate.toggleAttribute('data-busy', isBusy);

                if (!isBusy && rests) {
                    operate.setAttribute('aria-valuenow', rests);
                    operate.removeAttribute('aria-valuetext');
                }

                if (status) status.textContent = isBusy ? '' : (operate.dataset.ends ?? '');

                const done = REPLIES.get(operate.dataset.operate ?? '')?.done;

                if (!isBusy && done) play(done);
            }

            if (key === toy.shown) continue;

            toy.shown = key;
            picture.draw(frame, pointer && onCanvas(toy, pointer), stir.share);
            // It takes the place of the image, which stays until there is something to see instead.
            root.toggleAttribute('data-ready', true);
        }
    });
}
