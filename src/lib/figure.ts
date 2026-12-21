import { gsap } from './gsap';
import type { Art } from './swarm';

/** The one colour in a figure that says "this part changed". It is `--accent` as `readArt` reports it. */
const CHANGED = 'rgb(255 138 76)';

/** Room around a figure for pixels that fly in or drop, in CSS pixels. */
const BLEED = 140;

/** Below this size a gap between two pixels would cost more light than it adds detail. */
const GAP_FROM = 5;

const HOLD_SECONDS = 0.6;

const MORPH_SECONDS = 1.6;

type Point = { x: number; y: number };

type Mover = { from: Point; to: Point; color: string; start: number; span: number; drops: boolean };

const clamp01 = gsap.utils.clamp(0, 1);

const slide = gsap.parseEase('power3.inOut');

const drop = gsap.parseEase('bounce.out');

const leftToRight = (a: Point, b: Point) => a.x - b.x || a.y - b.y;

/**
 * Pairs the pixels of two figures. Pixels both have slide over from left to right, so no digit crosses another.
 * The changed ones either have no place in the first figure and fly in, or lose theirs and drop.
 */
function pairUp(before: Art, after: Art): Mover[] {
    const kept = after.filter(({ color }) => color !== CHANGED).toSorted(leftToRight);
    const changed = after.filter(({ color }) => color === CHANGED);
    const surplus = before.length - kept.length;
    const mixed = gsap.utils.shuffle([...before]);
    const dropped = mixed.slice(0, Math.max(0, surplus));
    const stayed = mixed.slice(dropped.length).toSorted(leftToRight);

    return [
        ...kept.map((to, i) => ({
            from: stayed[i],
            to,
            color: to.color,
            start: 0.12 + Math.random() * 0.12,
            span: 0.5,
            drops: false,
        })),
        ...changed.map((to, i) => ({
            from: dropped.at(i) ?? { x: to.x * 1.2 + (Math.random() - 0.3) * 30, y: to.y - 34 - Math.random() * 30 },
            to,
            color: to.color,
            start: Math.random() * 0.45,
            span: 0.55,
            drops: true,
        })),
    ];
}

type Motion = { before: Art } | { fillSeconds: number };

/**
 * Draws a figure on a canvas laid over its image, pixel for pixel, and plays how it came about: `before` turns into
 * it, or its pixels light up one by one over `fillSeconds` of real time.
 */
export function createFigure(canvas: HTMLCanvasElement, image: HTMLImageElement, art: Art, motion: Motion) {
    const ctx = canvas.getContext('2d');

    if (!ctx) return undefined;

    const movers = 'before' in motion ? pairUp(motion.before, art) : [];

    const queue = art
        .map((pixel) => ({ pixel, turn: pixel.x + Math.random() * image.naturalWidth * 0.12 }))
        .toSorted((a, b) => a.turn - b.turn);

    const readingOrder = art.toSorted(leftToRight);
    const run = { share: 0 };
    let size = 1;
    let tinted = 0;
    let picked: number | undefined;

    const draw = () => {
        const { width, height } = canvas;
        const scale = width / (image.clientWidth + BLEED * 2);
        const side = size >= GAP_FROM ? size - 1 : size;
        const left = BLEED + image.clientWidth / 2;
        const top = BLEED + image.clientHeight / 2;
        let color = '';

        const paint = (x: number, y: number, next: string) => {
            if (next !== color) ctx.fillStyle = color = next;

            ctx.fillRect(left + x * size, top + y * size, side, side);
        };

        /** Sets one pixel off from its neighbours without moving any of them. */
        const markPicked = ({ x, y }: Point) => {
            const grow = Math.max(3, size * 0.35);
            ctx.fillStyle = '#03040f';
            ctx.fillRect(
                left + x * size - grow - 2,
                top + y * size - grow - 2,
                side + grow * 2 + 4,
                side + grow * 2 + 4,
            );
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(left + x * size - grow, top + y * size - grow, side + grow * 2, side + grow * 2);
        };

        ctx.setTransform(scale, 0, 0, scale, 0, 0);
        ctx.clearRect(0, 0, width / scale, height / scale);

        if ('before' in motion) {
            for (const [i, { from, to, color: own, start, span, drops }] of movers.entries()) {
                const share = clamp01((run.share - start) / span);
                const across = slide(share);
                const down = drops ? drop(share) : across;
                const hue = i >= movers.length - tinted ? CHANGED : own;
                paint(from.x + (to.x - from.x) * across, from.y + (to.y - from.y) * down, hue);
            }

            if (picked !== undefined) markPicked(readingOrder[picked]);

            return;
        }

        const lit = Math.round(run.share * queue.length);

        for (const [i, { pixel }] of queue.entries()) {
            ctx.globalAlpha = i < lit ? 1 : 0.2;
            paint(pixel.x, pixel.y, pixel.color);
        }

        ctx.globalAlpha = 1;
    };

    /** Rounds the figure down to whole device pixels per cell, so every one of its pixels is the same size. */
    const resize = () => {
        const scale = Math.min(2, window.devicePixelRatio || 1);
        image.style.removeProperty('width');
        size = Math.max(1, Math.floor((image.clientWidth / image.naturalWidth) * scale)) / scale;
        image.style.width = `${size * image.naturalWidth}px`;
        canvas.width = Math.round((image.clientWidth + BLEED * 2) * scale);
        canvas.height = Math.round((image.clientHeight + BLEED * 2) * scale);
        canvas.style.width = `${canvas.width / scale}px`;
        canvas.style.height = `${canvas.height / scale}px`;
        canvas.style.left = canvas.style.top = `${-BLEED}px`;
        draw();
    };

    resize();
    window.addEventListener('resize', resize);

    const tween = gsap.to(run, {
        share: 1,
        duration: 'before' in motion ? MORPH_SECONDS : motion.fillSeconds,
        delay: HOLD_SECONDS,
        ease: 'none',
        paused: true,
        onUpdate: draw,
    });

    return {
        play: () => {
            run.share = 0;
            draw();
            tween.restart(true);
        },
        finish: () => {
            run.share = 1;
            draw();
        },
        /** Colours the last pixels of the figure, read from left to right, as the part that changed. */
        tint: (count: number) => {
            tinted = count;
            draw();
        },
        /** Sets off one pixel, counted from left to right. */
        pick: (index: number | undefined) => {
            picked = index;
            draw();
        },
        /** The pixel under a point on the screen, or the closest one to it. */
        nearest: (clientX: number, clientY: number) => {
            const box = image.getBoundingClientRect();
            const x = (clientX - box.left - box.width / 2) / size - 0.5;
            const y = (clientY - box.top - box.height / 2) / size - 0.5;
            const distances = readingOrder.map((pixel) => Math.hypot(pixel.x - x, pixel.y - y));

            return distances.indexOf(Math.min(...distances));
        },
    };
}
