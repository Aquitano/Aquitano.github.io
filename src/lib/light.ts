/*
 * How the light depends on where the sun is. Like src/lib/air.ts this is also a part of the page itself, and needs nothing.
 */

/** What is less than 0 or more than 1 is as good as that. */
const share = (value: number) => Math.min(1, Math.max(0, value));

export const eased = (at: number) => at * at * (3 - 2 * at);

export const between = ({ from, to }: { from: number; to: number }, at: number) => share((at - from) / (to - from));

/** How far down the screen the sun is when dusk begins and when it is complete, and the same for the night. */
const SETS = { from: 0.34, to: 0.6 };

const DARKENS = { from: 0.66, to: 0.92 };

/** The radius of the sun as a share of the screen's width, and the least and the most of it in cells. `--sun` is the same. */
const DISK = { share: 0.042, least: 14, most: 27 };

/** How much further the sun goes down at night, so that it is gone where there is no town in front of it. */
export const DIPS = 0.3;

/** The moon waits until it is this dark. */
export const DARK_ENOUGH = 0.3;

/** Share of the screen's width within which a word beside the sun already takes some of its light. */
export const TOUCHES = 0.07;

/** The radius of the sun on a screen that is so wide, in the unit of both. */
export const radiusOf = (width: number, cell: number) =>
    Math.min(DISK.most * cell, Math.max(DISK.least * cell, width * DISK.share));

/** How much of the disk can show, from 0 to 1, before the header would cut it. */
export const shownBelow = (header: number, y: number, radius: number) =>
    between({ from: 0.15, to: 0.95 }, (y - header) / radius);

/** How dark it is for as long as the sun is that far down the screen. */
export const nightAt = (low: number) => eased(between(DARKENS, low));

/** How far dusk has come by then, of which the night leaves little. */
export const duskAt = (low: number, night: number) => eased(between(SETS, low)) * (1 - night * 0.85);
