import { gsap } from '../gsap';

export type Point = { x: number; y: number };

export type Fill = (x: number, y: number, width: number, height: number, color: string) => void;

export type Size = { columns: number; rows: number };

/** The two states that some scenes can be switched between: without what I built, and with it. */
export type Way = 'before' | 'after';

/**
 * What can be seen and done beside a job or a text. All of it is a function of the time in seconds, and all places are counted in
 * its own pixels from the upper left corner.
 */
export type Scene = {
    size: Size;
    draw: (fill: Fill, now: number) => void;
    isBusy: (now: number) => boolean;
    /** What it has counted so far, for each of the places that it has for that. */
    tells: (now: number) => string[];
    /** What a visitor has brought about, for whoever cannot see it. */
    says: () => string;
    choose?: (way: Way, now: number) => void;
    /** What it does once when its row opens. It ends the way it has begun. */
    greet: (now: number) => void;
    /** Which of the two it is in, or none while it is somewhere in between. */
    way?: () => Way | undefined;
    /** Somebody has pressed the button, or a place in the picture. */
    press: (now: number, at?: Point) => void;
    /** Somebody has pressed the button that lets something go wrong. */
    spoil?: (now: number) => void;
    /** Whether the first button has nothing to do until this is over. */
    isRunning?: () => boolean;
    /** Whoever drags across the picture does it all along the way. */
    sweep?: (now: number, at: Point) => void;
    /** The arrow keys move it by so many steps. */
    step?: (now: number, by: number) => void;
    /** Where those steps have brought it. */
    stands?: () => number;
};

/** The room that most of them take. */
export const STAGE: Size = { columns: 160, rows: 112 };

export const COLORS = {
    ink: '#ffffff',
    pale: '#bbd6fe',
    soft: '#6a9ff6',
    dark: '#0f2466',
    lost: '#ff8a4c',
    sign: '#ffcf40',
};

export const { clamp, interpolate } = gsap.utils;

export const clamp01 = clamp(0, 1);

export const smooth = gsap.parseEase('power2.inOut');

/** A number from 0 to 1 that always belongs to the same number. */
export const chanceOf = (seed: number) => Math.abs((Math.sin(seed * 12.9898 + 4.1) * 43758.5453) % 1);

/** Draws rows of keys, each of which stands for a colour. */
export const drawSprite = (fill: Fill, rows: string[], left: number, top: number, colors: Map<string, string>) => {
    for (const [y, row] of rows.entries()) {
        for (const { index, 0: run } of row.matchAll(/([^.])\1*/g)) {
            const color = colors.get(run[0]);

            if (color) fill(left + index, top + y, run.length, 1, color);
        }
    }
};
