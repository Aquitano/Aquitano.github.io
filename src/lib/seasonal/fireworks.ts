import { gsap, prefersReducedMotion } from '../gsap';
import type { EffectRun } from '../seasons';
import { wordAt } from '../letters';
import { play } from '../sounds';
import { view } from '../view';
import { pixelIcon } from './sprite';
import { GOLD, createStage, cssVar, everyFrame, nightUntil, random } from './stage';

type Particle = { x: number; y: number; vx: number; vy: number; age: number; ttl: number; color: string };

/** `reach` is how far the burst's sparks may fly, in cells. */
type Spot = { x: number; y: number; reach: number };

/** Somebody hears the ones that they have launched. */
type Rocket = Particle & { reach: number; isHeard: boolean };

export const icon = pixelIcon([
    '....#....',
    '.#..#..#.',
    '..#...#..',
    '.........',
    '##..#..##',
    '.........',
    '..#...#..',
    '.#..#..#.',
    '....#....',
]);

const GRAVITY = 46;

const DRAG = 1.6;

/** Under drag, a spark launched at speed v travels about v / DRAG before it stalls. */
const MAX_REACH = 84;

const FLIGHT_S = 1.1;

/** A click should pay off quickly, so its rocket flies a shorter fuse than the ones the show launches itself. */
const CLICK_FLIGHT_S = 0.6;

/** Cells from the bottom of the screen to the town's rooftops. */
const ROOFTOPS = 90;

export function start(signal: AbortSignal, { onLoad }: EffectRun) {
    const host = document.querySelector<HTMLElement>('[data-hero-stage]');
    const stage = host && createStage(host, signal, { position: 'absolute', zIndex: '0' });

    if (!host || !stage) return;

    nightUntil(signal);

    const { ctx } = stage;
    // First in the stage, so the rockets climb from behind the town.
    host.prepend(ctx.canvas);

    const white = cssVar('--fg');
    const palette = [cssVar('--accent'), GOLD, white, '#6a9ff6', '#ff6f91'];
    const rockets: Rocket[] = [];
    const sparks: Particle[] = [];
    const header = document.querySelector<HTMLElement>('[data-header]');

    const spotAt = (x: number, y: number): Spot => {
        const ceiling = (header?.offsetHeight ?? 0) / stage.cell;
        const height = gsap.utils.clamp(ceiling + 24, Math.max(ceiling + 24, stage.height - ROOFTOPS), y);

        return { x, y: height, reach: Math.min(MAX_REACH, height - ceiling + 12) };
    };

    const anySpot = () => spotAt(random(0.1, 0.9) * stage.width, random(0.16, 0.6) * stage.height);

    const clickSpot = (e: MouseEvent) => {
        const { left, top } = host.getBoundingClientRect();

        return spotAt((e.clientX - left) / stage.cell, (e.clientY - top) / stage.cell);
    };

    const burst = ({ x, y, reach }: Spot, color: string) => {
        for (let i = 0; i < 110; i++) {
            const angle = random(0, Math.PI * 2);
            const speed = Math.sqrt(Math.random()) * reach * DRAG;
            sparks.push({
                x,
                y,
                vx: Math.cos(angle) * speed,
                vy: Math.sin(angle) * speed,
                age: 0,
                ttl: random(1.1, 1.9),
                color: Math.random() < 0.75 ? color : white,
            });
        }
    };

    const step = (particle: Particle, dt: number, drag: number) => {
        particle.age += dt;
        particle.vx *= drag;
        particle.vy = particle.vy * drag + GRAVITY * dt;
        particle.x += particle.vx * dt;
        particle.y += particle.vy * dt;
    };

    /** A head of whole pixels and a fainter tail along the way it came. */
    const streak = ({ x, y, vx, vy, color }: Particle, alpha: number, size: number) => {
        ctx.fillStyle = color;

        for (let i = 0; i < 4; i++) {
            ctx.globalAlpha = alpha / (i * 1.4 + 1);
            const thick = i ? 1 : size;
            ctx.fillRect(Math.round(x - vx * i * 0.03), Math.round(y - vy * i * 0.03), thick, thick);
        }
    };

    const onEmptyClick = (handler: (e: MouseEvent) => void) =>
        host.addEventListener(
            'click',
            (e) => {
                const isTaken = e.target instanceof Element && e.target.closest('a, button, [data-breaks]') !== null;

                if (!isTaken && wordAt(e.clientX / view.cell, e.clientY / view.cell) === undefined) handler(e);
            },
            { signal },
        );

    // Reduced motion gets a still frame of a burst caught mid-air; a click adds one where it lands.
    if (prefersReducedMotion()) {
        const develop = (spot: Spot) => {
            burst(spot, gsap.utils.random(palette));

            for (const spark of sparks.splice(0)) {
                for (let i = 0; i < 30; i++) step(spark, 1 / 60, Math.exp(-DRAG / 60));

                streak(spark, 1 - spark.age / spark.ttl, 2);
            }
        };

        stage.onResize = () => develop(anySpot());
        onEmptyClick((e) => develop(clickSpot(e)));

        return;
    }

    let nextLaunch = onLoad ? 2.4 : 0.2;

    // Solves the launch velocity so the rocket peaks out exactly at the target when its fuse ends.
    const launch = ({ x: toX, y: toY, reach }: Spot, flight: number, isHeard = false) => {
        const x = toX + random(-20, 20);
        const y = stage.height - 40;
        const vy = (toY - y - 0.5 * GRAVITY * flight ** 2) / flight;
        const color = gsap.utils.random(palette);
        rockets.push({ x, y, vx: (toX - x) / flight, vy, age: 0, ttl: flight, color, reach, isHeard });
    };

    onEmptyClick((e) => {
        launch(clickSpot(e), CLICK_FLIGHT_S, true);
        play('rocket');
    });

    everyFrame(signal, (_, dt) => {
        // Hero.astro hides it behind the clouds, where it is still on the screen.
        if (host.style.visibility) return;

        nextLaunch -= dt;

        if (stage.width && nextLaunch <= 0) {
            launch(anySpot(), FLIGHT_S);
            nextLaunch = random(0.6, 2.2);
        }

        if (!rockets.length && !sparks.length) return;

        ctx.clearRect(0, 0, stage.width, stage.height);

        for (let i = rockets.length - 1; i >= 0; i--) {
            const rocket = rockets[i];
            step(rocket, dt, 1);

            if (rocket.age >= rocket.ttl) {
                burst(rocket, rocket.color);

                if (rocket.isHeard) play('bang');

                rockets.splice(i, 1);
            } else {
                streak(rocket, 1, 2);
            }
        }

        const drag = Math.exp(-DRAG * dt);

        for (let i = sparks.length - 1; i >= 0; i--) {
            const spark = sparks[i];
            step(spark, dt, drag);

            if (spark.age >= spark.ttl) sparks.splice(i, 1);
            else streak(spark, (1 - spark.age / spark.ttl) ** 1.2, spark.age < 0.5 ? 2 : 1);
        }
    });
}
