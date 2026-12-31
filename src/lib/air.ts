import { toRgb } from './pixels';

/*
 * What Sky.astro draws the sky from, and FirstSky.astro the picture of it that the page opens with. Nothing in here may need
 * the page or a library, because all of it is part of the page itself.
 */

/** From the stratosphere to a white cloud. The sky only ever uses these colours and dithers between neighbours. */
export const RAMP = [
    '#03040f',
    '#060a1f',
    '#0a1234',
    '#0d1b4c',
    '#0f2466',
    '#122e82',
    '#15399f',
    '#1946bb',
    '#1d54d2',
    '#2b67e4',
    '#4582f0',
    '#6a9ff6',
    '#93bdfb',
    '#bbd6fe',
    '#deecff',
    '#ffffff',
];

/** The same sixteen steps late in the day, when the clouds are warm and the sky behind them is still blue. */
const LATE = [
    '#060820',
    '#0b0c2e',
    '#131345',
    '#1c1b60',
    '#27267f',
    '#36319c',
    '#4a3db2',
    '#624abf',
    '#7f58c4',
    '#a069c2',
    '#c37eb7',
    '#e098a8',
    '#f5b598',
    '#ffcf98',
    '#ffe8bc',
    '#fffbea',
];

/** And once the sun is down at the hills. */
export const DUSK = [
    '#0b0620',
    '#150a35',
    '#220f49',
    '#33165d',
    '#481c6e',
    '#61257a',
    '#7e2f7f',
    '#9d3b7b',
    '#bb4973',
    '#d65b68',
    '#ea735d',
    '#f78f59',
    '#ffad66',
    '#ffc986',
    '#ffe3b1',
    '#fff7e0',
];

const toShares = (hex: string) => toRgb(hex).map((channel) => channel / 255);

export const DAY_RGB = RAMP.map(toShares);

const LATE_RGB = LATE.map(toShares);

const DUSK_RGB = DUSK.map(toShares);

export const blend = (from: number[][], to: number[][], share: number) =>
    from.map((color, i) => color.map((channel, j) => channel + (to[i][j] - channel) * share));

export const rampAt = (dusk: number) => {
    if (dusk === 0) return DAY_RGB;

    return dusk < 0.5 ? blend(DAY_RGB, LATE_RGB, dusk * 2) : blend(LATE_RGB, DUSK_RGB, dusk * 2 - 1);
};

/** How the air looks at an altitude: ramp positions of the top and bottom of the screen, then amounts from 0 to 1. */
const AIR = [
    { km: 0.4, top: 7.3, bottom: 12.4, cover: 0.34, wisps: 0, stars: 0 },
    { km: 1.1, top: 7.5, bottom: 11.4, cover: 0.62, wisps: 0, stars: 0 },
    { km: 2.3, top: 7.4, bottom: 9.8, cover: 0.1, wisps: 0.2, stars: 0 },
    { km: 3, top: 7.2, bottom: 8.8, cover: 0, wisps: 0.4, stars: 0 },
    { km: 7, top: 6.4, bottom: 8, cover: 0, wisps: 0.75, stars: 0 },
    { km: 12, top: 5.1, bottom: 7, cover: 0, wisps: 0.5, stars: 0 },
    { km: 17, top: 3.2, bottom: 5.6, cover: 0, wisps: 0.1, stars: 0.35 },
    { km: 24, top: 1.1, bottom: 3, cover: 0, wisps: 0, stars: 0.8 },
    { km: 37.2, top: 0, bottom: 1.2, cover: 0, wisps: 0, stars: 1 },
];

type Air = (typeof AIR)[number];

/** How far the sun has gone down, and how dark it is after that. Both from 0 to 1. */
export type Light = { dusk: number; night: number };

export const airAt = (km: number): Air => {
    const next = AIR.findIndex((air) => air.km > km);

    if (next <= 0) return next === 0 ? AIR[0] : AIR[AIR.length - 1];

    const from = AIR[next - 1];
    const to = AIR[next];
    const share = (km - from.km) / (to.km - from.km);
    const between = (key: keyof Air) => from[key] + (to[key] - from[key]) * share;

    return {
        km,
        top: between('top'),
        bottom: between('bottom'),
        cover: between('cover'),
        wisps: between('wisps'),
        stars: between('stars'),
    };
};

/** The top of the sky darkens first, while the light is still on the horizon. */
export const topAt = (air: Pick<Air, 'top'>, { dusk, night }: Light) => (air.top - dusk * 2.6) * (1 - night) + night;

export const fract = (value: number) => value - Math.floor(value);

export const shareOf = (place: number) => fract(place * 0.1031);

export const hashOf = (across: number, down: number) => {
    const shift = across * (down + 33.33) + down * (across + 33.33) + across * (across + 33.33);

    return fract((across + down + shift * 2) * (across + shift));
};

/** The same formula as `hash` in the shader. */
export const hash = (x: number, y: number) => hashOf(shareOf(x), shareOf(y));

/** The clouds far away are so soft that one value for as many cells along each side is enough to draw them from. */
export const CLOUD_CELLS = 3;

/** Cells along each side of the tiles that the sky is drawn in. Each has room for one glint. */
export const TILE = 15;

/** A glint is in every tile whose hash is below this, and that far from the sun at most, in its radius. */
export const GLINTS = { below: 0.26, reach: 4.2 };

/** The clouds of every page have drifted for so long when it opens. */
export const SECONDS = 20;

/** How many cells the view has climbed at a height in kilometres. */
export const riseAt = (km: number) => Math.min(km, 3) * 90 + Math.max(0, km - 3) * 48;
