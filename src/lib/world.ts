export type Point = { x: number; y: number };

/**
 * What happens in the world and where on the screen, in CSS pixels. Whoever causes it does not know who else takes note,
 * so a pebble in the river can wake the pigeons on a roof that it knows nothing of.
 */
type Happening = 'gust' | 'bell' | 'splash' | 'seeds' | 'rocket' | 'bang' | 'birds' | 'hoot' | 'copied' | 'wreck';

type Reaction = (at: Point) => void;

const reactions = new Map<Happening, Reaction[]>();

export const hear = (what: Happening, react: Reaction) => {
    reactions.set(what, [...(reactions.get(what) ?? []), react]);
};

export const tell = (what: Happening, at: Point) => {
    for (const react of reactions.get(what) ?? []) react(at);
};

/** Who gets a click first: what flies in front, what stands on the ground, and the sky behind both. */
const LAYERS = ['front', 'land', 'sky'] as const;

type Layer = (typeof LAYERS)[number];

/** Says whether it has an answer to a click there. */
type Answer = (at: Point, target: Element) => boolean;

const answers = new Map<Layer, Answer[]>();

export const answerTo = (layer: Layer, answer: Answer) => {
    answers.set(layer, [...(answers.get(layer) ?? []), answer]);
};

/** Whatever somebody can follow, operate, read or select keeps its clicks for itself, and so does the cloud that the page is written on. */
const KEEPS =
    '[data-cloud], a, button, input, dialog, nav, [role="slider"], [data-header], p, h3, li, figcaption, .stone';

/** What does something of its own. */
const OPERATED = 'a, button, input, summary, dialog, nav, [role="slider"], [data-toy], [data-demo], [data-header]';

/** What answers.ts has an answer for. */
const ANSWERS_ITSELF = '[data-answers]';

/** The clouds are letters that nobody can hurt. */
const CLOUDS = '[data-sky-words]';

/** A click is over within so many milliseconds and moves by so many pixels at most. Anything else selects or scrolls. */
const CLICK = { ms: 450, px: 7 };

const isWorld = (target: Element) => target.closest(CLOUDS) !== null || !target.closest(KEEPS);

const touch = (at: Point, target: Element) => {
    if (!isWorld(target)) return false;

    return LAYERS.some((layer) => answers.get(layer)?.some((answer) => answer(at, target)));
};

/** Places that a key tries until one of them answers. */
const TRIES = 30;

/** Whether the world has answered the last click. */
let hasAnswered = false;

/** Touches the page here and there until something answers, for whoever has no pointer. */
export const touchSomething = () => {
    for (let i = 0; i < TRIES; i++) {
        const [x, y] = [Math.random() * window.innerWidth, Math.random() * window.innerHeight];
        const target = document.elementFromPoint(x, y);

        if (!target || target.closest(OPERATED)) continue;

        hasAnswered = false;

        for (const type of ['pointerdown', 'pointerup', 'click'])
            target.dispatchEvent(
                new PointerEvent(type, {
                    bubbles: true,
                    isPrimary: true,
                    clientX: x,
                    clientY: y,
                    pointerType: 'touch',
                }),
            );

        if (hasAnswered || target.closest(ANSWERS_ITSELF)) return;
    }
};

let pressed: (Point & { at: number; pointer: number }) | undefined;

/** The next click only ends what somebody has selected, or closes the menu. */
const isBusy = () => !(getSelection()?.isCollapsed ?? true) || document.querySelector(':popover-open') !== null;

if (typeof window !== 'undefined') {
    // Two quick clicks into the sky would select the text next to it.
    window.addEventListener('mousedown', (e) => {
        if (answers.size && e.detail > 1 && e.target instanceof Element && isWorld(e.target)) e.preventDefault();
    });

    window.addEventListener('pointerdown', ({ button, isPrimary, clientX: x, clientY: y, pointerId, timeStamp }) => {
        pressed = button || !isPrimary || isBusy() ? undefined : { x, y, at: timeStamp, pointer: pointerId };
    });

    // A finger that scrolls ends in `pointercancel`, and a `click` on something without a link never reaches the window in Safari.
    window.addEventListener('pointerup', ({ clientX: x, clientY: y, pointerId, timeStamp, target }) => {
        const start = pressed;
        pressed = undefined;

        if (!start || start.pointer !== pointerId || !(target instanceof Element) || isBusy()) return;

        if (timeStamp - start.at > CLICK.ms || Math.hypot(x - start.x, y - start.y) > CLICK.px) return;

        hasAnswered = touch({ x, y }, target);
    });
}
