import { DUSK, RAMP } from './sky';

export type Rgb = [number, number, number];

export const toRgb = (hex: string): Rgb => [
    parseInt(hex.slice(1, 3), 16),
    parseInt(hex.slice(3, 5), 16),
    parseInt(hex.slice(5, 7), 16),
];

/** Each step of the light pulls the drawing's own colours towards the sky's, by how bright they are. */
export const TINTS = {
    dusk: { ramp: DUSK.map(toRgb), keeps: 0.5, dims: 0.86, brightest: 14 },
    night: { ramp: RAMP.map(toRgb), keeps: 0.34, dims: 0.4, brightest: 6 },
};

export type Tint = (typeof TINTS)[keyof typeof TINTS];

export const tinted = ([red, green, blue]: Rgb, { ramp, keeps, dims, brightest }: Tint): Rgb => {
    const light = (red * 0.3 + green * 0.59 + blue * 0.11) / 255;
    const sky = ramp[Math.round(light * brightest)];
    const channel = (own: number, i: number) => own * dims * keeps + sky[i] * (1 - keeps);

    return [channel(red, 0), channel(green, 1), channel(blue, 2)];
};

const mixed = (from: Rgb, to: Rgb, share: number): Rgb => [
    from[0] + (to[0] - from[0]) * share,
    from[1] + (to[1] - from[1]) * share,
    from[2] + (to[2] - from[2]) * share,
];

/** One colour of the land in the light of the evening and the night, like the drawings that `createLand` paints. */
export const landColor = (hex: string, { dusk, night }: { dusk: number; night: number }) => {
    const own = toRgb(hex);
    const evening = mixed(own, tinted(own, TINTS.dusk), dusk);

    return `rgb(${mixed(evening, tinted(own, TINTS.night), night).map(Math.round).join(' ')})`;
};
