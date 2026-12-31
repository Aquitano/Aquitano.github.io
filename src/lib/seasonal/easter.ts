import { prefersReducedMotion } from '../gsap';
import type { EffectRun } from '../seasons';
import { placeOnLedge } from './ledge';
import { pixelIcon, pixelSprite } from './sprite';
import { EASE_OUT_STRONG, GOLD } from './stage';

export const icon = pixelIcon([
    '...###...',
    '..#...#..',
    '.#.....#.',
    '.#.....#.',
    '#.#.#.#.#',
    '##.#.#.##',
    '#.......#',
    '.#.....#.',
    '..#####..',
]);

const EGG = [
    '.....ooo.....',
    '....ooooo....',
    '...ooooooo...',
    '..owoowoowo..',
    '..ooooooooo..',
    '.wwwwwwwwwww.',
    '.ooooooooooo.',
    '.oowoowoowoo.',
    'ooooooooooooo',
    'wwwwwwwwwwwww',
    'ddddddddddddd',
    'ddwddwddwddwd',
    '.ddddddddddd.',
    '.wwwwwwwwwww.',
    '..ddddddddd..',
    '...ddddddd...',
];

const CHICK = [
    '....gg.....',
    '..gggggg...',
    '.gggggkgg..',
    '.ggggggggoo',
    '.gggggggg..',
    '.gggggggg..',
    '.gggggggg..',
    '.gggggggg..',
];

const COLORS = { o: '#ff8a4c', d: '#e8622c', w: '#ffffff', g: GOLD, k: '#03040f' };

/** The shell breaks along a zigzag: the row at which each column passes from the lid to the base. */
const crackAt = (column: number) => 7 + [0, 1, 2, 1][column % 4];

const shell = (keep: (column: number, row: number) => boolean) =>
    pixelSprite(
        EGG.map((line, row) =>
            line
                .split('')
                .map((key, column) => (keep(column, row) ? key : '.'))
                .join(''),
        ),
        COLORS,
        { position: 'absolute', inset: '0' },
    );

export function start(signal: AbortSignal, { onLoad }: EffectRun) {
    const still = prefersReducedMotion();
    // The two halves fit without a seam until the egg is pressed, so it does not give its surprise away.
    const lid = shell((column, row) => row < crackAt(column));
    const base = shell((column, row) => row >= crackAt(column));

    const chick = pixelSprite(CHICK, COLORS, {
        position: 'absolute',
        left: 'calc(2 * var(--cell))',
        top: 'calc(3 * var(--cell))',
        opacity: '0',
    });

    const egg = pixelSprite(EGG, {}, { position: 'relative', transformOrigin: '50% 100%' });
    egg.replaceChildren(chick, lid, base);

    const wobble = still
        ? undefined
        : egg.animate(
              [
                  { rotate: '0deg' },
                  { rotate: '0deg', offset: 0.94 },
                  { rotate: '-12deg', offset: 0.952 },
                  { rotate: '10deg', offset: 0.964 },
                  { rotate: '-6deg', offset: 0.976 },
                  { rotate: '3deg', offset: 0.988 },
                  { rotate: '0deg' },
              ],
              // A short wobble every twelve seconds hints at what is inside. The negative delay starts partway through
              // the cycle, so the first wobble comes soon after the egg appears.
              { duration: 12_000, delay: onLoad ? -9000 : -10_800, iterations: Infinity },
          );

    // Reduced motion keeps the reveal but swaps the lid's flight for a plain fade.
    const lidOff = still ? { opacity: 0 } : { transform: 'translate(-60%, -90%) rotate(-50deg)', opacity: 0 };
    const hidden = { transform: 'translateY(calc(6 * var(--cell)))', opacity: 0 };

    placeOnLedge(signal, {
        label: 'Crack open the Easter egg',
        toy: egg,
        note: 'Happy Easter',
        still,
        onLoad,
        onPress: () => {
            wobble?.cancel();
            lid.animate([{ transform: 'none', opacity: 1 }, lidOff], {
                duration: still ? 200 : 900,
                easing: EASE_OUT_STRONG,
                fill: 'forwards',
            });
            chick.animate([still ? { opacity: 0 } : hidden, { transform: 'none', opacity: 1 }], {
                duration: still ? 200 : 520,
                delay: still ? 0 : 160,
                easing: EASE_OUT_STRONG,
                fill: 'both',
            });
        },
    });
}
