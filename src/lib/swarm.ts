import { supportsHover } from './gsap';

type Pixel = { x: number; y: number; color: string };

export type Art = Pixel[];

type Frame = { x: number; y: number; width: number; height: number };

/** The coloured pixels of an image, measured from its centre. */
export async function readArt(image: HTMLImageElement): Promise<Art> {
    await image.decode();
    const canvas = document.createElement('canvas');
    const width = (canvas.width = image.naturalWidth);
    const height = (canvas.height = image.naturalHeight);
    const ctx = canvas.getContext('2d', { willReadFrequently: true });

    if (!ctx) return [];

    ctx.drawImage(image, 0, 0);
    const { data } = ctx.getImageData(0, 0, width, height);
    const pixels: Art = [];

    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            const i = (y * width + x) * 4;

            if (data[i + 3] < 128) continue;

            pixels.push({
                x: x - width / 2,
                y: y - height / 2,
                color: `rgb(${data[i]} ${data[i + 1]} ${data[i + 2]})`,
            });
        }
    }

    return pixels;
}

const STAR = '#cfdcfb';

/** Share of the way between two projects during which the pixels hold still, half at either end. */
const HOLD = 0.5;

/** How much of a crossing separates the first pixel to leave from the last. */
const STRAGGLE = 0.45;

const PUSH_RADIUS = 110;

const PUSH = 34;

const shuffled = <T>(items: T[]) => {
    const copy = [...items];

    for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
    }

    return copy;
};

const extent = (art: Art, axis: 'x' | 'y') => art.reduce((most, pixel) => Math.max(most, Math.abs(pixel[axis])), 1) * 2;

/**
 * One set of pixels that is a sky of stars between projects and gathers into each project's art as it comes up.
 * The returned `draw(1.5)` is halfway from the second art to the third.
 * A `pinned` canvas stays on screen while the page scrolls past it.
 */
export function createSwarm(canvas: HTMLCanvasElement, arts: Art[], { pinned = false } = {}) {
    const ctx = canvas.getContext('2d');

    if (!ctx || !arts.length) return undefined;

    const casts = arts.map((art) => ({ pixels: shuffled(art), width: extent(art, 'x'), height: extent(art, 'y') }));

    const particles = Array.from({ length: Math.max(...arts.map((art) => art.length)) }, () => ({
        starX: Math.random(),
        starY: Math.random(),
        lag: Math.random(),
        bend: Math.random() - 0.5,
        bright: Math.random() < 0.16,
    }));

    let scale = 1;
    let frame: Frame = { x: 0, y: 0, width: 1, height: 1 };
    let sizes = casts.map(() => 1);
    let shown = '';
    const pointer = { x: -1000, y: -1000 };
    let nearX = -1000;
    let nearY = -1000;

    // The art stands beside the text on wide screens and above it on phones, where the hidden image keeps its place.
    const resize = () => {
        const { clientWidth: width, clientHeight: height } = canvas;
        frame =
            width >= 1024
                ? { x: width * 0.72, y: height * 0.5, width: width * 0.4, height: height * 0.7 }
                : { x: width / 2, y: height * 0.27, width: width * 0.78, height: height * 0.36 };
        scale = Math.min(2, window.devicePixelRatio || 1);
        canvas.width = Math.round(width * scale);
        canvas.height = Math.round(height * scale);
        sizes = casts.map((art) =>
            Math.max(2, Math.floor(Math.min(frame.width / art.width, frame.height / art.height))),
        );
        shown = '';
    };

    const draw = (position: number) => {
        nearX += (pointer.x - nearX) * 0.18;
        nearY += (pointer.y - canvas.getBoundingClientRect().top - nearY) * 0.18;

        const key = `${position.toFixed(4)} ${nearX.toFixed(0)} ${nearY.toFixed(0)}`;

        if (key === shown) return;

        shown = key;
        const index = Math.floor(position);
        const crossing = Math.min(1, Math.max(0, (position - index - HOLD / 2) / (1 - HOLD)));
        const from = casts[index];
        const to = casts[index + 1];
        const fromSize = sizes[index] ?? 2;
        const toSize = sizes[index + 1] ?? 2;
        const width = canvas.width / scale;
        const height = canvas.height / scale;
        const pushable = nearX > -500;
        // Under a pinned canvas on a phone the text would slide over the art, so there the art scrolls along with it.
        const scrolls = pinned && width < 1024 ? height : 0;
        const fromY = frame.y - (position - index) * scrolls;
        const toY = frame.y + (index + 1 - position) * scrolls;
        let color = '';

        ctx.setTransform(scale, 0, 0, scale, 0, 0);
        ctx.clearRect(0, 0, width, height);

        for (const [i, particle] of particles.entries()) {
            const share = Math.min(1, Math.max(0, crossing * (1 + STRAGGLE) - particle.lag * STRAGGLE));
            const eased = share * share * (3 - 2 * share);
            const start = from?.pixels[i];
            const end = to?.pixels[i];

            // Pixels with no place in either drawing stay stars, and only the brighter ones are worth drawing.
            if (!start && !end && !particle.bright) continue;

            const starX = particle.starX * width;
            const starY = particle.starY * height;
            const x0 = start ? frame.x + start.x * fromSize : starX;
            const y0 = start ? fromY + start.y * fromSize : starY;
            const x1 = end ? frame.x + end.x * toSize : starX;
            const y1 = end ? toY + end.y * toSize : starY;
            const swell = Math.sin(eased * Math.PI);
            let x = x0 + (x1 - x0) * eased + swell * (starX - (x0 + x1) / 2) * 0.55;
            let y = y0 + (y1 - y0) * eased + swell * ((starY - (y0 + y1) / 2) * 0.55 + particle.bend * 90);
            const home = eased < 0.5 ? start : end;
            const homeSize = eased < 0.5 ? fromSize : toSize;
            const gathered = home ? 1 - swell : 0;

            if (pushable && gathered > 0.5) {
                const dx = x - nearX;
                const dy = y - nearY;
                const distance = Math.hypot(dx, dy) || 1;

                if (distance < PUSH_RADIUS) {
                    const force = (1 - distance / PUSH_RADIUS) ** 2 * PUSH;
                    x += (dx / distance) * force;
                    y += (dy / distance) * force;
                }
            }

            const size = 2 + (homeSize - 1 - 2) * gathered;
            const next = home && gathered > 0.12 ? home.color : STAR;

            if (next !== color) ctx.fillStyle = color = next;

            ctx.globalAlpha = home ? 0.35 + 0.65 * gathered : particle.bright ? 0.6 : 0.6 * swell;
            ctx.fillRect(x, y, Math.max(1.5, size), Math.max(1.5, size));
        }

        ctx.globalAlpha = 1;
    };

    // Swaps the images for the canvas, which only has a size to measure once it shows.
    canvas.closest('.swarm-host')?.toggleAttribute('data-staged', true);
    resize();
    window.addEventListener('resize', resize);

    if (supportsHover()) {
        const follow = ({ clientX, clientY }: PointerEvent) => Object.assign(pointer, { x: clientX, y: clientY });
        window.addEventListener('pointermove', follow, { passive: true });
    }

    return draw;
}
