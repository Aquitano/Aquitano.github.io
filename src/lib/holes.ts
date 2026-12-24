import { dither, drawLine, drawProbe, envelope, envelopeDrop, PROBE_HEIGHT } from './balloon';
import { gsap, prefersReducedMotion } from './gsap';
import { cellNow } from './layout';
import { drawAboard } from './passenger';

type Point = { x: number; y: number };

/** The radius in cells that a hole has after so many clicks at the same place, and the seconds it stays that wide. */
const DUG = [
    { radius: 5, stays: 0.25 },
    { radius: 10, stays: 0.5 },
    { radius: 16, stays: 0.8 },
    { radius: 25, stays: 3.3 },
];

const MOST = { holes: 4, side: 61 };

/** Cells per second that the cloud takes to close again. */
const CLOSES = 34;

/** The heads of cloud that stand around a hole. Where they are and how large is a share of its radius. */
const HEADS = { count: 11, away: 1.22, least: 0.3, most: 0.52 };

type Head = Point & { radius: number };

const headsAround = (): Head[] =>
    Array.from({ length: HEADS.count }, (_, i) => {
        const turn = ((i + Math.random() * 0.6) / HEADS.count) * Math.PI * 2;
        const radius = HEADS.least + Math.random() * (HEADS.most - HEADS.least);

        return { x: Math.cos(turn) * HEADS.away, y: Math.sin(turn) * HEADS.away, radius };
    });

const SKY = ['#1747bd', '#1d54d2', '#3b78e8', '#6aa2f7'];

const RIM = { below: '#a9b7ea', deeper: '#cfd9f8', lit: '#ffffff' };

/** The balloon that somebody has seen leave goes by once a hole is as wide as it gets. */
const BALLOON = { radius: 8, rope: 9, passes: 3.3 };

type Hole = Point & {
    canvas: HTMLCanvasElement;
    ctx: CanvasRenderingContext2D;
    clicks: number;
    radius: number;
    heads: Head[];
    print?: ReturnType<typeof printHole>;
    dugAt: number;
    /** When it was first as wide as it gets. */
    openSince?: number;
};

let holes: Hole[] = [];

const drawBalloon = (ctx: CanvasRenderingContext2D, share: number) => {
    const paint = (x: number, y: number, color: string) => {
        ctx.fillStyle = color;
        ctx.fillRect(Math.round(x), Math.round(y), 1, 1);
    };

    const { radius, rope } = BALLOON;
    const hangs = envelopeDrop(radius) + rope;
    const way = MOST.side + radius + hangs + PROBE_HEIGHT;
    const x = Math.round(MOST.side / 2 + (share - 0.5) * 12);
    const y = Math.round(MOST.side - share * way);

    drawLine(paint, x, y + envelopeDrop(radius), x, y + hangs, '#e8eeff');
    ctx.drawImage(envelope(radius), x - radius, y - radius);
    drawProbe(paint, x, y + hangs + PROBE_HEIGHT - 1);
    drawAboard(paint, { x, y: y - radius + 1 });
};

const dot = (ctx: CanvasRenderingContext2D | null, x: number, y: number, color: string) => {
    if (!ctx) return;

    ctx.fillStyle = color;
    ctx.fillRect(x, y, 1, 1);
};

/** The sky in a hole of this radius, and on its own the edge of the cloud, which is in front of everything in the hole. */
const printHole = (heads: Head[], radius: number) => {
    const { side } = MOST;
    const middle = (side - 1) / 2;
    const [sky, rim] = [0, 1].map(() => Object.assign(document.createElement('canvas'), { width: side, height: side }));
    const [skyCtx, rimCtx] = [sky.getContext('2d'), rim.getContext('2d')];
    const around = heads.map(({ x, y, radius: own }) => ({ x: x * radius, y: y * radius, radius: own * radius }));

    for (let y = 0; y < side; y++) {
        for (let x = 0; x < side; x++) {
            const from = { x: x - middle, y: y - middle };
            let inside = radius - Math.sqrt(from.x ** 2 + from.y ** 2);

            if (inside <= 0) continue;

            for (const head of around)
                inside = Math.min(inside, Math.sqrt((from.x - head.x) ** 2 + (from.y - head.y) ** 2) - head.radius);

            if (inside <= 0) continue;

            const isAbove = from.y < radius * 0.25;
            dot(skyCtx, x, y, dither(SKY, 0.45 + (from.y / side) * 0.9, x, y));

            if (inside < 1.7) dot(rimCtx, x, y, isAbove ? RIM.below : RIM.lit);
            else if (inside < 3.2 && isAbove) dot(rimCtx, x, y, RIM.deeper);
        }
    }

    return { radius, sky, rim };
};

const draw = (hole: Hole, now: number) => {
    const { ctx, heads, openSince } = hole;
    const radius = Math.round(hole.radius);

    if (hole.print?.radius !== radius) hole.print = printHole(heads, radius);

    const { sky, rim } = hole.print;
    ctx.globalCompositeOperation = 'source-over';
    ctx.clearRect(0, 0, MOST.side, MOST.side);
    ctx.drawImage(sky, 0, 0);

    if (openSince !== undefined) {
        ctx.globalCompositeOperation = 'source-atop';
        drawBalloon(ctx, prefersReducedMotion() ? 0.5 : (now - openSince) / BALLOON.passes);
    }

    ctx.drawImage(rim, 0, 0);
};

const FRAMES_PER_SECOND = 24;

let lastFrame = 0;

const update = (now: number) => {
    if (now - lastFrame < 1 / FRAMES_PER_SECOND) return;

    const passed = Math.min(0.1, now - lastFrame);
    lastFrame = now;
    const calm = prefersReducedMotion();

    for (const hole of holes) {
        const { radius: goal, stays } = DUG[hole.clicks - 1];
        const isOpen = now - hole.dugAt < stays;

        if (isOpen) hole.radius += (goal - hole.radius) * (calm ? 1 : Math.min(1, passed * 16));
        else hole.radius -= calm ? goal : passed * CLOSES;

        if (hole.radius < 1) hole.canvas.remove();
        else draw(hole, now);
    }

    holes = holes.filter(({ radius }) => radius >= 1);

    if (!holes.length) gsap.ticker.remove(update);
};

/** Takes some of the cloud away that the page is written on. Whoever goes on at the same place gets through to the sky. */
export function dig(cloud: HTMLElement, at: Point) {
    const cell = cellNow();
    const { left, top } = cloud.getBoundingClientRect();
    const place = { x: Math.round((at.x - left) / cell), y: Math.round((at.y - top) / cell) };
    const now = gsap.ticker.time;
    const known = holes.find(({ x, y, radius }) => Math.hypot(place.x - x, place.y - y) < radius + 7);

    if (known) {
        known.clicks = Math.min(DUG.length, known.clicks + 1);

        // It closes when the balloon has gone by, however often somebody clicks.
        if (known.openSince !== undefined) return;

        known.dugAt = now;

        if (known.clicks === DUG.length) known.openSince = now;

        return;
    }

    const canvas = Object.assign(document.createElement('canvas'), { width: MOST.side, height: MOST.side });
    const ctx = canvas.getContext('2d');

    if (!ctx || holes.length === MOST.holes) return;

    canvas.className = 'pixels';
    canvas.setAttribute('aria-hidden', 'true');

    // Below everything that is written on the cloud.
    Object.assign(canvas.style, {
        position: 'absolute',
        zIndex: '-1',
        left: `${(place.x - (MOST.side - 1) / 2) * cell}px`,
        top: `${(place.y - (MOST.side - 1) / 2) * cell}px`,
        width: `${MOST.side * cell}px`,
        maxWidth: 'none',
        pointerEvents: 'none',
    });

    cloud.append(canvas);
    holes.push({ ...place, canvas, ctx, clicks: 1, radius: 1, heads: headsAround(), dugAt: now });
    gsap.ticker.add(update);
}
