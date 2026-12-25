import { prefersReducedMotion } from '../gsap';
import { whenCalm } from '../opening';
import type { EffectRun } from '../seasons';
import { captionName } from './caption';
import { pixelIcon } from './sprite';

export const icon = pixelIcon([
    '...........',
    '......#....',
    '..#...#.#..',
    '.#....#..#.',
    '#....#....#',
    '.#..#....#.',
    '..#.#...#..',
    '....#......',
    '...........',
]);

const BITS = '01';

const HEX = '0123456789abcdef';

const FRAME_MS = 55;

const BINARY_MS = 350;

const LOCK_STAGGER_MS = 70;

/** The clouds have formed the name by here, counted from when the page begins to move. */
const WORDS_FORM_MS = 1300;

const HOVER_COOLDOWN_MS = 3000;

const pick = (chars: string) => chars[Math.floor(Math.random() * chars.length)];

// Each character gets a box as wide as the letter it stands in for, so the name keeps its exact width while the
// noise plays. A digit wider than its box is squeezed to fit rather than spilling into its neighbours.
function cellsFor(name: HTMLElement, word: string) {
    const text = [...name.childNodes].find((node): node is Text => node instanceof Text && node.data.includes(word));

    if (!text) return undefined;

    const offset = text.data.indexOf(word);
    const range = document.createRange();

    const widths = Array.from({ length: word.length }, (_, i) => {
        range.setStart(text, offset + i);
        range.setEnd(text, offset + i + 1);

        return range.getBoundingClientRect().width;
    });

    const probe = document.createElement('span');
    Object.assign(probe.style, { position: 'absolute', visibility: 'hidden', whiteSpace: 'pre' });
    name.append(probe);

    const glyphWidths = new Map(
        [...new Set(BITS + HEX)].map((char) => {
            probe.textContent = char;

            return [char, probe.getBoundingClientRect().width] as const;
        }),
    );

    probe.remove();

    return widths.map((width) => {
        const cell = document.createElement('span');
        Object.assign(cell.style, { display: 'inline-block', width: `${width}px`, textAlign: 'center' });

        const show = (char: string) => {
            cell.textContent = char;
            cell.style.transform = `scaleX(${Math.min(1, width / (glyphWidths.get(char) ?? width))})`;
        };

        return { cell, show };
    });
}

function decoder(name: HTMLElement, signal: AbortSignal) {
    const original = [...name.childNodes];
    const word = name.textContent.trim();
    let timer: ReturnType<typeof setInterval> | undefined;

    const settle = () => {
        clearInterval(timer);
        timer = undefined;
        name.replaceChildren(...original);
    };

    signal.addEventListener('abort', settle);

    return () => {
        if (timer !== undefined) return;

        const cells = cellsFor(name, word);

        if (!cells) return;

        const shown = document.createElement('span');
        shown.setAttribute('aria-hidden', 'true');
        shown.style.whiteSpace = 'nowrap';
        shown.append(...cells.map(({ cell }) => cell));

        // Screen readers keep the real name while the visible one is noise.
        const spoken = document.createElement('span');
        spoken.className = 'sr-only';
        spoken.textContent = word;
        name.replaceChildren(shown, spoken);

        const began = performance.now();

        const frame = () => {
            const elapsed = performance.now() - began;

            if (elapsed >= BINARY_MS + word.length * LOCK_STAGGER_MS) {
                settle();

                return;
            }

            cells.forEach(({ show }, i) => {
                if (elapsed < BINARY_MS) show(pick(BITS));
                else show(elapsed < BINARY_MS + (i + 1) * LOCK_STAGGER_MS ? pick(HEX) : word[i]);
            });
        };

        frame();
        timer = setInterval(frame, FRAME_MS);
    };
}

export function start(signal: AbortSignal, { onLoad }: EffectRun) {
    const name = document.querySelector<HTMLElement>('[data-sky-words="greeting"] mark');

    if (!name || !captionName(signal, 'It is day 0x100 of the year', onLoad)) return;

    if (prefersReducedMotion()) return;

    const decode = decoder(name, signal);

    whenCalm(() => {
        if (signal.aborted) return;

        const first = setTimeout(decode, onLoad ? WORDS_FORM_MS : 0);
        signal.addEventListener('abort', () => clearTimeout(first));
    });

    // Swapping the letters under a resting cursor fires pointerenter again, so a hover replays only after the cursor
    // leaves. The name is large, so a cooldown keeps a cursor passing over it from replaying every time.
    let armed = true;
    let lastHover = -Infinity;
    name.addEventListener(
        'pointerenter',
        () => {
            if (!armed || performance.now() - lastHover < HOVER_COOLDOWN_MS) return;

            armed = false;
            lastHover = performance.now();
            decode();
        },
        { signal },
    );
    name.addEventListener('pointerleave', () => (armed = true), { signal });
}
