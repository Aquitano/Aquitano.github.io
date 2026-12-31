import { prefersReducedMotion } from '../gsap';
import type { EffectRun } from '../seasons';
import { pixelIcon, pixelSprite } from './sprite';
import { EASE_OUT_STRONG, fadeOutOnAbort, nightUntil } from './stage';

const SPIDER = [
    '..#.........#..',
    '.#.#.......#.#.',
    '#...#.###.#...#',
    '.....#####.....',
    '..##.#####.##..',
    '.#..#######..#.',
    '#....#####....#',
    '...##e###e##...',
    '..#...###...#..',
    '.#...........#.',
];

export const icon = pixelIcon(SPIDER);

const HIDDEN_Y = -80;

const FLEE_RADIUS = 110;

const RETURN_MS = 5000;

/** Share of the screen height the spider lets itself down to. */
const REST = 0.2;

// Under reduced motion the spider hangs still and vanishes instead of climbing.
function lowerSpider(host: HTMLElement, signal: AbortSignal, onLoad: boolean) {
    const still = prefersReducedMotion();
    // The web hangs from below the fixed header, so the thread never runs through the nav links.
    const ceiling = document.querySelector<HTMLElement>('[data-header]')?.offsetHeight ?? 0;
    const web = document.createElement('div');
    web.setAttribute('aria-hidden', 'true');
    Object.assign(web.style, {
        position: 'absolute',
        inset: `${ceiling}px 0 0`,
        zIndex: '20',
        overflow: 'hidden',
        pointerEvents: 'none',
    });

    const anchor = document.createElement('div');
    Object.assign(anchor.style, { position: 'absolute', top: '0', left: '85%' });

    const drop = document.createElement('div');
    drop.style.transform = `translateY(${HIDDEN_Y}px)`;

    const thread = document.createElement('span');
    Object.assign(thread.style, {
        position: 'absolute',
        bottom: 'calc(100% - 3 * var(--cell))',
        left: 'calc(7 * var(--cell))',
        width: 'var(--cell)',
        height: '100vh',
        background: 'rgb(255 255 255 / 0.35)',
    });

    const spider = pixelSprite(SPIDER, { '#': '#bbd6fe', e: 'var(--accent)' });
    drop.append(thread, spider);
    anchor.append(drop);
    web.append(anchor);
    host.append(web);

    if (!still) {
        anchor.animate([{ transform: 'rotate(-4deg)' }, { transform: 'rotate(4deg)' }], {
            duration: 3200,
            direction: 'alternate',
            easing: 'ease-in-out',
            iterations: Infinity,
        });
    }

    let current: Animation | undefined;
    let returning: ReturnType<typeof setTimeout> | undefined;

    const moveTo = (y: number, options: KeyframeAnimationOptions) => {
        const from = getComputedStyle(drop).transform;
        current?.cancel();
        current = drop.animate([{ transform: from }, { transform: `translateY(${y}px)` }], {
            ...options,
            duration: still ? 0 : options.duration,
            delay: still ? 0 : options.delay,
            fill: 'forwards',
        });
    };

    const descend = (delay: number) =>
        moveTo(web.clientHeight * REST, { duration: 2600, delay, easing: EASE_OUT_STRONG });

    let pointerX = -Infinity;
    let pointerY = -Infinity;

    const nearPointer = (x: number, y: number) => Math.hypot(pointerX - x, pointerY - y) < FLEE_RADIUS;

    // Waits until the cursor has moved off the spot, so the spider does not drop straight onto it again.
    const returnLater = (ms: number) => {
        returning = setTimeout(() => {
            const box = web.getBoundingClientRect();

            if (nearPointer(anchor.getBoundingClientRect().left, box.top + box.height * REST)) {
                returnLater(1500);

                return;
            }

            returning = undefined;
            descend(0);
        }, ms);
    };

    const fleeFrom = (e: PointerEvent) => {
        pointerX = e.clientX;
        pointerY = e.clientY;
        const body = spider.getBoundingClientRect();

        if (returning || !nearPointer(body.left + body.width / 2, body.top + body.height / 2)) return;

        // A startled spider leaves at once, so the climb starts fast instead of easing in.
        moveTo(HIDDEN_Y, { duration: 300, easing: 'cubic-bezier(0.2, 0.9, 0.3, 1)' });
        returnLater(RETURN_MS);
    };

    host.addEventListener('pointermove', fleeFrom, { passive: true, signal });
    host.addEventListener('pointerdown', fleeFrom, { passive: true, signal });
    host.addEventListener('pointerleave', () => (pointerX = pointerY = -Infinity), { signal });
    signal.addEventListener('abort', () => clearTimeout(returning));
    fadeOutOnAbort(signal, web);
    descend(onLoad ? 1800 : 300);
}

export function start(signal: AbortSignal, { onLoad }: EffectRun) {
    const host = document.querySelector<HTMLElement>('[data-hero-stage]');

    if (!host) return;

    nightUntil(signal);
    lowerSpider(host, signal, onLoad);
}
