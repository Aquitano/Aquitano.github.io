import { SplitText } from 'gsap/SplitText';
import { sendAnswer } from './answers';
import { gsap, prefersReducedMotion } from './gsap';
import { play } from './sounds';
import { drawThing } from './things';
import { view } from './view';
import type { Point } from './world';

gsap.registerPlugin(SplitText);

/** What the letters of a heading do. `calm` is for visitors who have asked for less motion: nothing leaves its place. */
type Play = (letters: HTMLElement[], heading: HTMLElement, calm: boolean) => gsap.core.Timeline;

const { interpolate, snap } = gsap.utils;

const EMBER = 'var(--ember)';

/** Seconds that an answer without motion stays. */
const STAYS = 2;

const ruler = document.createElement('canvas').getContext('2d');

const sizeOf = (element: HTMLElement) => parseFloat(getComputedStyle(element).fontSize);

/** One of the type's own pixels, of which it has 56 / 3 to the em. */
const pixelOf = (element: HTMLElement) => (sizeOf(element) * 3) / 56;

/** Where a text is on the screen: its sides, the line it stands on, and the top and the width of one of its letters. */
const inkOf = (element: HTMLElement, letter = element.textContent.trim()) => {
    const range = document.createRange();
    range.selectNodeContents(element);
    const { left, right, top, height } = range.getBoundingClientRect();

    if (!ruler) return { left, right, top, line: top + height, wide: right - left };

    ruler.font = getComputedStyle(element).font;
    const ink = ruler.measureText(letter);
    const share = ink.fontBoundingBoxAscent / (ink.fontBoundingBoxAscent + ink.fontBoundingBoxDescent);
    const line = top + height * share;

    return { left, right, line, top: line - ink.actualBoundingBoxAscent, wide: ink.width };
};

/**
 * A jump in whole pixels of the page, `high` above the higher one of both places. They are counted from where the element
 * is without it.
 */
const leap = (element: HTMLElement, from: Point, to: Point, high: number, duration: number) => {
    const flown = { share: 0 };
    const inCells = snap(view.cell);
    const peak = Math.min(from.y, to.y) - high;
    const climbs = Math.sqrt(from.y - peak);
    const turns = climbs / (climbs + Math.sqrt(to.y - peak));

    return gsap.to(flown, {
        share: 1,
        duration,
        ease: 'none',
        onUpdate: () => {
            const { share } = flown;
            const isThere = share === 1;
            const x = interpolate(from.x, to.x, share);
            const y = peak + (from.y - peak) * (share / turns - 1) ** 2;
            gsap.set(element, { x: isThere ? to.x : inCells(x), y: isThere ? to.y : inCells(y) });
        },
    });
};

const HOME: Point = { x: 0, y: 0 };

const VISITS = { leap: 0.31, first: 0.4, stands: 0.06 };

/** "Where I've worked": the I goes to all of the places, in the order in which I was there, and comes back. */
const visit: Play = (letters, heading, calm) => {
    const all = [...document.querySelectorAll<HTMLElement>('[data-job] h3')].toReversed();
    const timeline = gsap.timeline();

    if (calm) return timeline.set(all, { color: 'var(--number)' }).set(all, { clearProps: 'color' }, STAYS);

    const me = letters.find(({ textContent }) => textContent === 'I') ?? letters[0];
    const own = inkOf(me);
    const middle = (own.left + own.right) / 2;
    const header = document.querySelector('[data-header]')?.clientHeight ?? 0;

    const stops = all.flatMap((name) => {
        const last = inkOf(name, name.textContent.trim().slice(-1));
        const scale = sizeOf(name) / sizeOf(heading);
        const isSeen = last.line < window.innerHeight && last.top - (own.line - own.top) * scale > header;
        const place = { x: last.right - last.wide / 2, y: last.top };

        return isSeen ? [{ name, scale, place, x: place.x - middle, y: place.y - own.line }] : [];
    });

    gsap.set(heading, { position: 'relative', zIndex: 1 });
    gsap.set(me, { transformOrigin: `50% ${own.line - me.getBoundingClientRect().top}px`, color: EMBER });

    const high = sizeOf(heading) * 0.22;
    const scrolled = window.scrollY;
    let from = HOME;
    let at = 0;

    for (const { name, scale, place, x, y } of stops) {
        const takes = at ? VISITS.leap : VISITS.first;
        timeline
            .add(leap(me, from, { x, y }, high, takes), at)
            .set(me, { scale }, at + takes / 2)
            .call(
                () => {
                    play(
                        'tick',
                        stops.findIndex((stop) => stop.name === name),
                    );
                    sendAnswer('dust', place.x, place.y + scrolled - window.scrollY);
                },
                undefined,
                at + takes,
            )
            .set(name, { y: pixelOf(name) }, at + takes)
            .set(name, { clearProps: 'transform' }, at + takes + 0.11);
        from = { x, y };
        at += takes + VISITS.stands;
    }

    return timeline.set(me, { scale: 1 }, at + VISITS.first / 2).add(leap(me, from, HOME, high, VISITS.first), at);
};

const TOSS = { each: 0.11, flies: 1, high: 9, pixel: 2 };

/** "Projects": its letters throw one thing for each project onto the pile of cards below, all across it. */
const toss: Play = (letters, heading, calm) => {
    const { cell } = view;
    const pixel = pixelOf(heading);
    const { left, top, bottom } = heading.getBoundingClientRect();
    const width = heading.parentElement?.clientWidth ?? 0;

    const things = [...document.querySelectorAll<HTMLElement>('[data-card]')].flatMap(
        ({ dataset }) => drawThing(dataset.card ?? '') ?? [],
    );

    const timeline = gsap.timeline({ onComplete: () => things.forEach((thing) => thing.remove()) });

    // Behind the letters, and the cards come after the heading and cover it.
    gsap.set(heading, { position: 'relative', isolation: 'isolate' });

    for (const [i, thing] of things.entries()) {
        const letter = letters[Math.round((i / Math.max(1, things.length - 1)) * (letters.length - 1))];
        const ink = inkOf(letter);
        const wide = thing.width * TOSS.pixel * cell;
        const tall = thing.height * TOSS.pixel * cell;
        const begins = i * TOSS.each;
        const lands = { x: ((i + 0.5) / things.length) * width - wide / 2, y: bottom - top + cell };

        const from = calm
            ? { x: lands.x, y: bottom - top - tall }
            : { x: (ink.left + ink.right - wide) / 2 - left, y: ink.top - top };

        gsap.set(thing, {
            position: 'absolute',
            left: snap(cell, from.x),
            top: snap(cell, from.y),
            zIndex: -1,
            width: wide,
            height: tall,
            imageRendering: 'pixelated',
            pointerEvents: 'none',
            autoAlpha: Number(calm),
        });
        heading.append(thing);

        if (calm) continue;

        const falls = { x: lands.x - from.x, y: lands.y - from.y };
        timeline
            .to(letter, { y: pixel, duration: 0.09, ease: 'steps(1)' }, begins)
            .set(thing, { autoAlpha: 1 }, begins + 0.1)
            .call(play, ['toss', i], begins + 0.1)
            .add(leap(thing, HOME, falls, TOSS.high * cell, TOSS.flies), begins + 0.1)
            .to(letter, { y: -pixel * 1.5, duration: 0.05, ease: 'steps(1)' }, begins + 0.1)
            .to(letter, { y: 0, duration: 0.2, ease: 'steps(3)' }, begins + 0.17);
    }

    return calm ? timeline.to({}, { duration: STAYS }) : timeline;
};

const STACKS = { each: 0.18, leap: 0.2, sinks: 0.08, waits: 0.35 };

/** "Stack": the first letter sinks below the line, the next one takes its place, and so on. The last one in is the first one out. */
const push: Play = (letters, heading, calm) => {
    const timeline = gsap.timeline();

    if (calm) {
        const lastFirst = letters.toReversed();

        return timeline
            .set(lastFirst, { color: EMBER, stagger: 0.12 })
            .set(letters, { color: 'inherit', stagger: 0.12 }, STAYS - letters.length * 0.12);
    }

    const pixel = pixelOf(heading);
    const inks = letters.map((letter) => inkOf(letter));
    const middles = inks.map(({ left, right }) => (left + right) / 2);
    const below = heading.getBoundingClientRect().bottom - inks[0].line - pixel;
    const high = sizeOf(heading) * 0.12;
    const last = letters.length - 1;
    const moves = { duration: STACKS.sinks, ease: 'steps(4)' };
    gsap.set(heading, { clipPath: `inset(-100vh -100vw ${below}px)` });

    /** How far the pile goes down to make room for the letter with this number. */
    const sinks = (i: number) => inks[i - 1].line - inks[i - 1].top + 2 * pixel;
    const slot = (i: number): Point => ({ x: middles[0] - middles[i], y: 0 });

    for (let i = 1; i <= last; i++) {
        const begins = (i - 1) * STACKS.each;
        timeline
            .to(letters.slice(0, i), { y: `+=${sinks(i)}`, ...moves }, begins)
            .call(play, ['clunk', i], begins + STACKS.leap)
            .add(leap(letters[i], HOME, slot(i), high, STACKS.leap), begins);
    }

    const turns = timeline.duration() + STACKS.waits;

    for (let i = last; i > 0; i--) {
        const begins = turns + (last - i) * STACKS.each;
        timeline
            .add(leap(letters[i], slot(i), HOME, high, STACKS.leap), begins)
            .call(play, ['tick', last - i], begins + STACKS.leap)
            .to(letters.slice(0, i), { y: `-=${sinks(i)}`, ...moves }, begins + STACKS.leap - STACKS.sinks);
    }

    return timeline;
};

const BUILDS = { types: 0.07, word: 0.75, falls: 0.12, waits: 0.3, mends: 0.3 };

/** "Working with agents": all words are built side by side. One letter is upside down, and the review puts it right. */
const build: Play = (letters, heading, calm) => {
    const words = [...new Set(letters.map(({ parentElement }) => parentElement))].map((word) =>
        letters.filter(({ parentElement }) => parentElement === word),
    );

    const wrong = words.at(-1)?.find(({ textContent }) => textContent === 'e') ?? letters[0];
    const timeline = gsap.timeline();

    if (calm) return timeline.set(wrong, { color: EMBER }).set(wrong, { color: 'inherit' }, STAYS);

    const pixel = pixelOf(heading);
    const { line, top } = inkOf(wrong);
    gsap.set(letters, { autoAlpha: 0 });
    gsap.set(wrong, {
        rotation: 180,
        color: EMBER,
        transformOrigin: `50% ${(line + top) / 2 - wrong.getBoundingClientRect().top}px`,
    });

    for (const word of words) {
        timeline.fromTo(
            word,
            { y: -4 * pixel },
            { y: 0, autoAlpha: 1, duration: BUILDS.falls, ease: 'steps(4)', stagger: BUILDS.word / word.length },
            0.1,
        );
    }

    for (let at = 0.1; at < timeline.duration(); at += BUILDS.types) timeline.call(play, ['type'], at);

    return timeline
        .to(wrong, { y: -5 * pixel, duration: BUILDS.mends / 2, ease: 'steps(4)' }, `+=${BUILDS.waits}`)
        .set(wrong, { rotation: 0, color: 'inherit' })
        .to(wrong, { y: 0, duration: BUILDS.mends / 2, ease: 'steps(4)' })
        .call(play, ['copied']);
};

const PLAYS = new Map([
    ['Jobs', visit],
    ['Agents', build],
    ['Projects', toss],
    ['Stack', push],
]);

/** Every heading of a part of the page answers a click with what it says. */
export function letHeadingsAnswer() {
    const calm = prefersReducedMotion();

    for (const heading of document.querySelectorAll<HTMLElement>('[data-heading]')) {
        const answer = PLAYS.get(heading.closest<HTMLElement>('[data-stop]')?.dataset.stop ?? '');
        let playing: gsap.core.Timeline | undefined;

        if (!answer) continue;

        // A second click would select one of its words.
        heading.addEventListener('mousedown', (e) => {
            if (e.detail > 1) e.preventDefault();
        });

        heading.addEventListener('click', () => {
            if (playing?.isActive() || getSelection()?.isCollapsed === false) return;

            const split = SplitText.create(heading, { type: 'words,chars', aria: 'none' });
            const letters = split.chars.filter((letter) => letter instanceof HTMLElement);

            const restore = () => {
                split.revert();
                heading.removeAttribute('style');
            };

            playing = gsap.timeline({ onComplete: restore }).add(answer(letters, heading, calm));
        });
    }
}
