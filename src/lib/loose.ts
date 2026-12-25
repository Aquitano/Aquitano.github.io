import { gsap } from './gsap';

/**
 * How far each letter of the last word falls, in font sizes, and how far it tips over, in degrees. None of them falls so
 * far that the word cannot be read.
 */
const FALLS = [
    { x: -0.05, y: 0.12, turn: -9 },
    { x: 0, y: 0.34, turn: 15 },
    { x: -0.01, y: 0.17, turn: -12 },
    { x: 0.05, y: 0.4, turn: 10 },
    { x: 0.1, y: 0.15, turn: 17 },
    { x: 0.3, y: 0.42, turn: 0 },
];

const WHOLE = { x: 0, y: 0, turn: 0 };

const letters = FALLS.map(() => ({ ...WHOLE }));

/** How far the letter with this number is from its place right now, in font sizes, and how far it has tipped, in degrees. */
export const fallenBy = (letter: number) => letters.at(letter) ?? WHOLE;

const fall = gsap
    .timeline({ paused: true })
    .to(letters, {
        x: (i: number) => FALLS[i].x,
        y: (i: number) => FALLS[i].y,
        turn: (i: number) => FALLS[i].turn,
        duration: 0.6,
        ease: 'bounce.out',
        stagger: { each: 0.05, from: 'end' },
    })
    // It keeps working: one after the other they climb back.
    .to(letters, { ...WHOLE, duration: 0.42, ease: 'back.out(2)', stagger: 0.09 }, '+=0.3');

/** The last word of the tagline breaks, and puts itself together again. Nothing happens while it still does so. */
export const letBreak = () => {
    if (!fall.isActive()) fall.restart();
};

/** The same, unless it has already done so. */
export const letBreakOnce = () => {
    if (!fall.progress()) fall.play();
};
