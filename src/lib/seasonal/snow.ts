import { currentReading } from '../flight';
import { gsap, prefersReducedMotion } from '../gsap';
import { view } from '../view';
import { pixelIcon } from './sprite';
import { createStage, cssVar, everyFrame, random } from './stage';

type Flake = { x: number; y: number; vx: number; vy: number; phase: number };

type Layer = { near: number; size: number; alpha: number; share: number; flakes: Flake[] };

export const icon = pixelIcon([
    '....#....',
    '.#..#..#.',
    '..#.#.#..',
    '...###...',
    '#########',
    '...###...',
    '..#.#.#..',
    '.#..#..#.',
    '....#....',
]);

const REPEL_RADIUS = 36;

const clampScroll = gsap.utils.clamp(-20, 20);

const clamp01 = gsap.utils.clamp(0, 1);

const flakeCount = (width: number, height: number) => gsap.utils.clamp(50, 260, Math.round((width * height) / 700));

/** It only snows below the clouds, so the flakes are gone before the page gets to its body copy. */
const overTheTown = () => clamp01(1.6 - currentReading().altitude / 1000);

/** Behind the text of a page without the town it thins to half once the first screen is gone. */
const behindText = () => 1 - 0.5 * clamp01(view.y / view.height);

export function start(signal: AbortSignal) {
    const hasTown = document.querySelector('[data-hero]') !== null;
    const strength = hasTown ? overTheTown : behindText;
    const zIndex = hasTown ? '4' : '-1';
    // 100lvh keeps the canvas from resizing whenever a mobile URL bar shows or hides.
    const stage = createStage(document.body, signal, { position: 'fixed', zIndex, height: '100lvh' });

    if (!stage) return;

    const { ctx } = stage;
    const color = cssVar('--fg');

    // Three depths: far flakes are smaller, fainter and slower.
    const layers: Layer[] = [
        { near: 0.4, size: 1, alpha: 0.5, share: 0.5, flakes: [] },
        { near: 0.7, size: 1, alpha: 0.95, share: 0.35, flakes: [] },
        { near: 1, size: 2, alpha: 0.95, share: 0.15, flakes: [] },
    ];

    const populate = (total: number, width: number, height: number) => {
        for (const layer of layers) {
            const count = Math.round(total * layer.share);

            while (layer.flakes.length < count) {
                layer.flakes.push({ x: random(0, width), y: random(0, height), vx: 0, vy: 0, phase: random(0, 7) });
            }

            layer.flakes.length = count;
        }
    };

    const paint = (scaleX: number, scaleY: number) => {
        ctx.clearRect(0, 0, stage.width, stage.height);
        ctx.fillStyle = color;

        for (const { size, alpha, flakes } of layers) {
            ctx.globalAlpha = alpha * strength();

            for (const { x, y } of flakes) ctx.fillRect(Math.round(x * scaleX), Math.round(y * scaleY), size, size);
        }
    };

    // Reduced motion gets a still frame. Flakes live in 0-1 coordinates so a resize rescales them instead of reshuffling.
    if (prefersReducedMotion()) {
        const draw = () => paint(stage.width, stage.height);

        stage.onResize = () => {
            if (!layers[0].flakes.length) populate(flakeCount(stage.width, stage.height) / 2, 1, 1);

            draw();
        };

        window.addEventListener('scroll', draw, { passive: true, signal });

        return;
    }

    let pointerX = -Infinity;
    let pointerY = -Infinity;
    let lastScrollY = window.scrollY;

    window.addEventListener(
        'pointermove',
        (e) => {
            pointerX = e.clientX / stage.cell;
            pointerY = e.clientY / stage.cell;
        },
        { passive: true, signal },
    );

    document.documentElement.addEventListener('pointerleave', () => (pointerX = -Infinity), { signal });

    let skipped = 0;
    let falling = true;

    // Slow snow looks the same at half the frame rate, which halves its cost. Scrolling moves the flakes with the
    // page, so every frame is drawn while the page moves.
    everyFrame(signal, (time, frameDt) => {
        const { width, height } = stage;
        const wasFalling = falling;
        falling = strength() > 0;

        if (!width || (!falling && !wasFalling)) return;

        if (!skipped && window.scrollY === lastScrollY) {
            skipped = frameDt;

            return;
        }

        const dt = frameDt + skipped;
        skipped = 0;

        populate(flakeCount(width, height), width, height);

        // Flakes sit in the page rather than on the glass, so scrolling carries them along, near ones further.
        const scrolled = clampScroll((window.scrollY - lastScrollY) / stage.cell);
        lastScrollY = window.scrollY;
        const damping = Math.exp(-2.5 * dt);

        for (const { near, flakes } of layers) {
            for (const flake of flakes) {
                const dx = flake.x - pointerX;
                const dy = flake.y - pointerY;
                const distance = Math.hypot(dx, dy);

                if (distance < REPEL_RADIUS && distance > 0) {
                    const force = (1 - distance / REPEL_RADIUS) * 300 * dt;
                    flake.vx += (dx / distance) * force;
                    flake.vy += (dy / distance) * force;
                }

                flake.vx *= damping;
                flake.vy *= damping;
                flake.x += (Math.sin(time * 0.7 + flake.phase) * 5 * near + flake.vx) * dt;
                flake.y += (3 + 16 * near + flake.vy) * dt - scrolled * near * 0.4;

                if (flake.y > height + 2) Object.assign(flake, { y: -2, x: random(0, width) });
                else if (flake.y < -2) Object.assign(flake, { y: height + 2, x: random(0, width) });

                if (flake.x > width + 2) flake.x = -2;
                else if (flake.x < -2) flake.x = width + 2;
            }
        }

        paint(1, 1);
    });
}
