import { actFor, restOf, shaded } from './acts';
import { readingOf } from './data';
import { clockOf, readingAfter } from './flight';
import { gsap, prefersReducedMotion } from './gsap';
import { operationFor } from './operations';
import { createPicture, readArt, type Frame, type Picture } from './picture';
import { view } from './view';

/** Fired on a balloon in the page that somebody has popped. */
export const POPS = 'balloon-pops';

type Point = { x: number; y: number };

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

const clamp01 = gsap.utils.clamp(0, 1);

type Toy = {
    stand: HTMLElement;
    operate: HTMLElement | null;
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
    const key = operate.querySelector('[data-operate-key]');
    const isOnKey = (target: EventTarget | null) => target instanceof Node && (key?.contains(target) ?? false);
    const at = ({ clientX: x, clientY: y }: MouseEvent) => onCanvas(toy, { x, y });

    if (operate.getAttribute('role') !== 'slider') {
        operate.addEventListener('click', (e) =>
            picture.operate(toy.frame, e.detail && !isOnKey(e.target) ? at(e) : undefined),
        );

        // Only a mouse, because a finger that moves scrolls the page.
        operate.addEventListener('pointermove', (e) => {
            if (e.buttons && e.pointerType === 'mouse' && picture.sweeps && !isOnKey(e.target))
                picture.operate(toy.frame, at(e));
        });

        return;
    }

    const says = operate.querySelector('[data-says]');
    let start: Point = { x: 0, y: 0 };

    const goTo = (share: number) => {
        const box = picture.boxIn(toy.frame);
        const to = clamp01(share);
        const { altitude, time } = readingAfter(to, 0.5 / box.width);
        const reading = readingOf(altitude, clockOf(time).slice(0, 5));
        operate.setAttribute('aria-valuenow', String(Math.round(to * 100)));
        operate.setAttribute('aria-valuetext', reading);

        if (says) says.textContent = reading;

        picture.operate(toy.frame, { x: box.x + to * box.width, y: box.y });
    };

    const follow = (e: PointerEvent) => {
        const box = picture.boxIn(toy.frame);
        goTo((at(e).x - box.x) / box.width);
    };

    operate.addEventListener('pointerdown', (e) => {
        if (e.button || isOnKey(e.target)) return;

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
        const step = STEPS.get(e.key);

        if (step === undefined) return;

        e.preventDefault();
        goTo((Number(operate.getAttribute('aria-valuenow')) + step) / 100);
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
    const isJob = root.closest('[data-job]') !== null;
    const own = await readArt(image);
    const drawing = isJob ? shaded(own) : own;
    const art = restOf(id, drawing);
    const act = actFor(id, drawing);

    const picture = createPicture(canvas, {
        art,
        act,
        operation: operationFor(id, art, act, still),
        played: still,
        // A number has to be read, and so has the chart while somebody drags across it.
        stirs: !isJob && !still && operate?.getAttribute('role') !== 'slider',
    });

    if (!picture) return undefined;

    const frame = { x: 0, top: 0, width: 0, height: 0 };
    const toy: Toy = { stand, operate, canvas, picture, frame, isSeen: false, stir: { share: 0 }, shown: '' };

    // Its row can be shut, and then it gets its size once that opens.
    new ResizeObserver(([{ contentRect }]) => {
        const { width, height } = contentRect;

        if (!width) return;

        picture.resize();
        Object.assign(frame, { x: width * (0.5 + AROUND), top: height * AROUND, width, height });
        toy.shown = '';
        root.toggleAttribute('data-ready', true);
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
            const { picture, operate, frame, pointer, stir } = toy;

            if (!toy.isSeen || !frame.width) continue;

            const isBusy = picture.isOperating();
            const around = pointer && `${pointer.x} ${pointer.y} ${view.y} ${stir.share.toFixed(2)}`;
            const key = `${around} ${picture.isActing() ? seconds : ''}`;

            if (operate && operate.hasAttribute('data-busy') !== isBusy) {
                operate.toggleAttribute('data-busy', isBusy);

                if (status) status.textContent = isBusy ? '' : (operate.dataset.ends ?? '');
            }

            if (key === toy.shown) continue;

            toy.shown = key;
            picture.draw(frame, pointer && onCanvas(toy, pointer), stir.share);
        }
    });

    for (const balloon of document.querySelectorAll<HTMLElement>('[data-pops]')) letPop(balloon);
}

const POP = { taps: 3, within: 0.8, away: 0.9 };

/** A balloon that holds a number bobs when it is tapped. The third tap in a row is too much for it. */
const letPop = (balloon: HTMLElement) => {
    let taps = { count: 0, at: -Infinity };

    balloon.addEventListener('click', () => {
        const now = gsap.ticker.time;

        if (prefersReducedMotion() || now - taps.at < 0.05) return;

        taps = { count: now - taps.at < POP.within ? taps.count + 1 : 1, at: now };
        gsap.killTweensOf(balloon);

        if (taps.count < POP.taps) {
            const side = taps.count % 2 ? -1 : 1;
            gsap.timeline()
                .to(balloon, { y: -balloon.offsetHeight * 0.12, x: side * 14, duration: 0.16, ease: 'power2.out' })
                .to(balloon, { y: 0, x: 0, duration: 0.7, ease: 'elastic.out(1, 0.45)' });

            return;
        }

        taps = { count: 0, at: now + POP.away };
        balloon.dispatchEvent(new Event(POPS, { bubbles: true }));
        gsap.set(balloon, { autoAlpha: 0, x: 0, y: 0 });
        gsap.fromTo(
            balloon,
            { scale: 0.1, transformOrigin: '50% 100%' },
            { autoAlpha: 1, scale: 1, duration: 0.5, delay: POP.away, ease: 'steps(6)', immediateRender: false },
        );
    });
};
