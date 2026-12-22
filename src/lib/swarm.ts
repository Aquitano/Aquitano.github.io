import { isWide } from './layout';
import { isInside, type Box } from './quiet';
import type { Act } from './acts';

export type Pixel = { x: number; y: number; color: string };

export type Art = Pixel[];

/** The middle of a picture's place on the canvas and the room it has there. */
type Frame = Box;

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

/** The part of the way between two projects in which the pixels fly. The next picture is whole before its title is up. */
const LEAVE = 0.22;

const ARRIVE = 0.6;

/** How much of a crossing separates the first pixel to leave from the last. */
const STRAGGLE = 0.45;

const ACT_SECONDS = 1.7;

const shuffled = <T>(items: T[]) => {
    const copy = [...items];

    for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
    }

    return copy;
};

const extent = (art: Art, axis: 'x' | 'y') => art.reduce((most, pixel) => Math.max(most, Math.abs(pixel[axis])), 1) * 2;

export type Cast = { art: Art; act: Act };

type Staging = {
    /** Where each picture belongs right now. Without it all of them share the one place that suits a page head. */
    frameOf?: (index: number) => Frame | undefined;
    /** Boxes that loose pixels do not fly through. */
    keepClearOf?: () => Box[];
};

/**
 * One set of pixels that is a sky of stars between projects and gathers into each project's art as it comes up.
 * The returned `draw(1.5)` is halfway from the second art to the third, and `play(1)` has the second one do its act.
 */
export function createSwarm(canvas: HTMLCanvasElement, cast: Cast[], { frameOf, keepClearOf }: Staging = {}) {
    const ctx = canvas.getContext('2d');

    if (!ctx || !cast.length) return undefined;

    const casts = cast.map(({ art, act }) => ({
        pixels: shuffled(art),
        act,
        width: extent(art, 'x'),
        height: extent(art, 'y'),
    }));

    const particles = Array.from({ length: Math.max(...cast.map(({ art }) => art.length)) }, () => ({
        starX: Math.random(),
        starY: Math.random(),
        lag: Math.random(),
        bend: Math.random() - 0.5,
        bright: Math.random() < 0.16,
    }));

    let scale = 1;
    let beside = true;
    let frame: Frame = { x: 0, y: 0, width: 1, height: 1 };
    let shown = '';
    let acting: { index: number; began: number } | undefined;

    // The art stands beside the text on wide screens and above it on phones, where the hidden image keeps its place.
    const resize = () => {
        const { clientWidth: width, clientHeight: height } = canvas;
        beside = isWide();
        frame = beside
            ? { x: width * 0.72, y: height * 0.5, width: width * 0.4, height: height * 0.7 }
            : { x: width / 2, y: height * 0.27, width: width * 0.78, height: height * 0.36 };
        scale = Math.min(2, window.devicePixelRatio || 1);
        canvas.width = Math.round(width * scale);
        canvas.height = Math.round(height * scale);
        shown = '';
    };

    /** The largest whole number of screen pixels per pixel of a picture that fits its place. */
    const sizeIn = ({ width, height }: Frame, index: number) => {
        const art = casts.at(index);

        if (index < 0 || !art) return 2;

        return Math.max(2, Math.floor(Math.min(width / art.width, height / art.height) * scale) / scale);
    };

    const draw = (position: number) => {
        const progress = acting ? (performance.now() / 1000 - acting.began) / ACT_SECONDS : 1;

        if (progress >= 1) acting = undefined;

        const key = `${position.toFixed(4)} ${acting ? progress.toFixed(3) : ''}`;

        if (key === shown) return;

        shown = key;
        const index = Math.floor(position);
        const crossing = Math.min(1, Math.max(0, (position - index - LEAVE) / (ARRIVE - LEAVE)));
        const from = casts[index];
        const to = casts[index + 1];
        const width = canvas.width / scale;
        const height = canvas.height / scale;
        const fromFrame = frameOf?.(index) ?? frame;
        const toFrame = frameOf?.(index + 1) ?? frame;
        const fromSize = sizeIn(fromFrame, index);
        const toSize = sizeIn(toFrame, index + 1);
        const texts = keepClearOf?.() ?? [];
        const act = acting && casts[acting.index].act;
        const inAct = (at: number, pixel: Pixel) => (act && acting?.index === at ? act(pixel, progress) : pixel);
        let color = '';

        ctx.setTransform(scale, 0, 0, scale, 0, 0);
        ctx.clearRect(0, 0, width, height);

        for (const [i, particle] of particles.entries()) {
            const share = Math.min(1, Math.max(0, crossing * (1 + STRAGGLE) - particle.lag * STRAGGLE));
            const eased = share * share * (3 - 2 * share);
            const leaving = from?.pixels[i];
            const arriving = to?.pixels[i];
            const start = leaving && inAct(index, leaving);
            const end = arriving && inAct(index + 1, arriving);

            if ((leaving && !start) || (arriving && !end)) continue;

            // Pixels with no place in either drawing stay stars, and only the brighter ones are worth drawing.
            if (!start && !end && !particle.bright) continue;

            // With one place for the art, stars stay on its side, so none of them ends up behind the text.
            const starX = (beside && !frameOf ? 0.48 + particle.starX * 0.52 : particle.starX) * width;
            const starY = (beside || frameOf ? particle.starY : particle.starY * 0.48) * height;
            const x0 = start ? fromFrame.x + start.x * fromSize : starX;
            const y0 = start ? fromFrame.y + start.y * fromSize : starY;
            const x1 = end ? toFrame.x + end.x * toSize : starX;
            const y1 = end ? toFrame.y + end.y * toSize : starY;
            const swell = Math.sin(eased * Math.PI);
            const x = x0 + (x1 - x0) * eased + swell * (starX - (x0 + x1) / 2) * 0.55;
            const y = y0 + (y1 - y0) * eased + swell * ((starY - (y0 + y1) / 2) * 0.55 + particle.bend * 90);

            if (texts.some((text) => isInside(text, x, y, 10))) continue;

            const home = eased < 0.5 ? start : end;
            const homeSize = eased < 0.5 ? fromSize : toSize;
            const gathered = home ? 1 - swell : 0;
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

    return {
        draw,
        play: (index: number) => (acting ??= { index, began: performance.now() / 1000 }),
    };
}
