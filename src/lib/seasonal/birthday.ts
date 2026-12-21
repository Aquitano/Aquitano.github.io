import { prefersReducedMotion } from '../gsap';
import type { EffectRun } from '../seasons';
import { placeOnLedge } from './ledge';
import { captionRoleLine } from './roleLine';
import { pixelIcon, pixelSprite } from './sprite';
import { EASE_OUT_STRONG, GOLD } from './stage';

export const icon = pixelIcon([
    '....#....',
    '...##....',
    '....#....',
    '.........',
    '....#....',
    '.#######.',
    '.#.#.#.#.',
    '.#######.',
    '#########',
]);

const FLAME = ['..g..', '.gg..', '.ggo.', 'goog.', '.oo..'];

const SMOKE = ['...s.', '..s..', '.s...', '.s...', '..s..', '...s.', '..s..'];

const CAKE = [
    '.........wo.........',
    '.........ow.........',
    '.........wo.........',
    '.........ow.........',
    '...wwwwwwwwwwwwww...',
    '..wwwwwwwwwwwwwwww..',
    '..wwpwwwppwwwpwwww..',
    '..wpppwppppwpppwwp..',
    '..pppppppppppppppp..',
    '..cccccccccccccccc..',
    '..wwwwwwwwwwwwwwww..',
    '..pppppppppppppppp..',
    '..dddddddddddddddd..',
    'bbbbbbbbbbbbbbbbbbbb',
];

const COLORS = {
    g: GOLD,
    o: '#ff8a4c',
    w: '#ffffff',
    p: '#ff9bb0',
    c: '#c9743a',
    d: '#d9667f',
    b: '#bbd6fe',
    s: '#deecff',
};

const OVER_CANDLE = { position: 'absolute', bottom: '100%', left: 'calc(8 * var(--cell))' };

export function start(signal: AbortSignal, { onLoad }: EffectRun) {
    const still = prefersReducedMotion();
    const flame = pixelSprite(FLAME, COLORS, OVER_CANDLE);
    const smoke = pixelSprite(SMOKE, COLORS, { ...OVER_CANDLE, opacity: '0' });
    const cake = pixelSprite(CAKE, COLORS, { position: 'relative' });
    cake.append(flame, smoke);

    // Two frames, like any fire in a game with this many pixels.
    const flicker = still
        ? undefined
        : flame.animate([{ transform: 'none' }, { transform: 'scaleX(-1)' }], {
              duration: 520,
              iterations: Infinity,
              easing: 'steps(2, jump-none)',
          });

    const placed = placeOnLedge(signal, {
        label: 'Blow out the birthday candle',
        toy: cake,
        note: 'Thanks for the birthday wish',
        still,
        onLoad,
        onPress: () => {
            flicker?.cancel();
            flame.style.opacity = '0';

            if (still) return;

            smoke.animate(
                [
                    { opacity: 0, transform: 'none' },
                    { opacity: 0.9, offset: 0.2 },
                    { opacity: 0, transform: 'translateY(calc(-9 * var(--cell)))' },
                ],
                { duration: 1800, easing: EASE_OUT_STRONG },
            );
        },
    });

    if (placed) captionRoleLine(signal, "It's my birthday", onLoad);
}
