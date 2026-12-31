import { airAt, CLOUD_CELLS, fract, GLINTS, hash, SECONDS, rampAt, riseAt, TILE, topAt } from './air';
import { between, DARK_ENOUGH, DIPS, duskAt, eased, nightAt, radiusOf, shownBelow, TOUCHES } from './light';

/*
 * The sky that every page opens with. It is part of the page and painted before anybody sees it, because the scripts and
 * the graphics card need a moment longer. src/lib/sky.ts draws the same one, and whatever changes there belongs in here as
 * well: `bun run test:ui` compares the two. Everything is in cells.
 */

type Rgb = number[];

type Box = { left: number; top: number; right: number; bottom: number };

/** How far each line of the headline reaches in font sizes, because its font is not there yet. A screen held upright has more. */
const LINES = { wide: [7.09, 13.18, 15.2], tall: [7.09, 7.06, 5.8, 6.18, 5.6, 2.82] };

const { min, max, floor, ceil, exp, hypot, sin, sqrt } = Math;

const smooth = (from: number, to: number, at: number) => eased(min(1, max(0, (at - from) / (to - from))));

const mix = (from: number, to: number, share: number) => from + (to - from) * share;

const blend = (from: Rgb, to: Rgb, share: number): Rgb => [
    mix(from[0], to[0], share),
    mix(from[1], to[1], share),
    mix(from[2], to[2], share),
];

const [GOLD, AMBER, PINK, GLOW] = [
    [1, 0.91, 0.6],
    [1, 0.66, 0.27],
    [1, 0.54, 0.39],
    [0.46, 0.24, 0.02],
];

/** The cell of a tile in whose row and column a glint is. */
const MIDDLE = (TILE - 1) / 2;

/** Interleaves the bits of a place, which gives each of 8 × 8 cells a threshold of its own. */
const GRID = Array.from({ length: 64 }, (_, i) => {
    const y = i >> 3;
    const x = (i & 7) ^ y;
    const at = ((x & 1) << 5) | ((y & 1) << 4) | ((x & 2) << 2) | ((y & 2) << 1) | ((x & 4) >> 1) | ((y & 4) >> 2);

    return (at + 0.5) / 64;
});

/** The noise repeats like the texture of the graphics card, which has 256 steps. A corner is one more here, and 0 is a new one. */
const SIDE = 512;

const corners = new Uint16Array(SIDE ** 2);

const corner = (x: number, y: number) => {
    const across = (x + SIDE / 2) & (SIDE - 1);
    const down = (y + SIDE / 2) & (SIDE - 1);
    const at = down * SIDE + across;
    corners[at] ||= floor(hash(across - SIDE / 2, down - SIDE / 2) * 255) + 1;

    return corners[at] - 1;
};

const noise = (x: number, y: number) => {
    const left = floor(x);
    const top = floor(y);
    const across = eased(x - left);
    const above = mix(corner(left, top), corner(left + 1, top), across);
    const below = mix(corner(left, top + 1), corner(left + 1, top + 1), across);

    return mix(above, below, eased(y - top)) / 255;
};

/** Where less than `least` comes out of it, any number below that will do. */
const fbm = (x: number, y: number, least = 0) => {
    let sum = 0;

    for (let gain = 0.5; gain > 0.05; gain /= 2) {
        sum += noise(x, y) * gain;

        if (sum + gain < least) return 0;

        x = x * 2.03 + 17.1;
        y = y * 2.03 + 17.1;
    }

    return sum;
};

/** `climbed` counts from where the page would be on the ground. */
const cumulus = (cellX: number, climbed: number, least = 0) => {
    const x = cellX * 0.011 - SECONDS * 0.006;
    const y = climbed * 0.021;
    const bent = fbm(x * 1.7, y * 1.7) * 0.35;

    return fbm(x + bent, y + bent, least);
};

/** `Float32Array.from` takes several times as long. */
const tableOf = (length: number, valueAt: (i: number) => number) => {
    const table = new Float32Array(length);

    for (let i = 0; i < length; i++) table[i] = valueAt(i);

    return table;
};

const single = Math.fround;

const TURN = single(33.33);

/** Along one side of the picture, the first half of the hash of each place. */
const starShares = (length: number, from: number) =>
    tableOf(length, (i) => fract(single(single(i + from) * single(0.1031))));

/** The hash of a place as a graphics card counts it. Its numbers are shorter, and with others other stars would come out. */
const starAt = (a: number, b: number) => {
    const shift = single(
        single(single(a * single(b + TURN)) + single(b * single(a + TURN))) + single(a * single(a + TURN)),
    );

    return fract(single(single(single(a + shift) + single(b + shift)) * single(a + shift)));
};

/** So many cells above the lower edge of the screen the hills hide everything, even where a low screen lets them sink. */
const HILLS = 60;

/** How fine the tables below are, in steps for each cell of distance. */
const FINE = 8;

type Scene = {
    /** The headings, which the clouds make way for. */
    words: Box[];
    sun: { x: number; y: number; strength: number };
    radius: number;
    /** How much of the disk shows, and how far the evening has come because it is close to a word. */
    shown: number;
    behind: number;
    moon: { x: number; y: number; strength: number };
    dusk: number;
    night: number;
};

/** The pages without a town are high up in the open air by day. */
const OPEN_AIR: Scene = {
    words: [],
    sun: { x: 0, y: 0, strength: 0 },
    radius: 1,
    shown: 0,
    behind: 0,
    moon: { x: 0, y: 0, strength: 0 },
    dusk: 0,
    night: 0,
};

const awayFrom = ({ left, top, right, bottom }: Box, x: number, y: number) =>
    sqrt(max(left - x, x - right, 0) ** 2 + max(top - y, y - bottom, 0) ** 2);

/** The light over the town as in src/lib/sun.ts, while nobody holds the sun. */
const overTheTown = (headline: Element, restingPlace: Element, header: Element, cell: number): Scene => {
    const boxOf = (element: Element): Box => {
        const { left, top, right, bottom } = element.getBoundingClientRect();

        return { left: left / cell, top: top / cell, right: right / cell, bottom: bottom / cell };
    };

    const width = innerWidth / cell;
    const height = innerHeight / cell;
    const held = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 1;
    const isNight = document.documentElement.hasAttribute('data-night');
    const text = boxOf(headline);

    const [size, leading] = ['font-size', 'line-height'].map(
        (name) => parseFloat(getComputedStyle(headline).getPropertyValue(name)) / cell,
    );

    const lines = (matchMedia('(orientation: landscape)').matches ? LINES.wide : LINES.tall).map((reaches, i): Box => {
        const top = text.top + i * leading - 0.1 * size;

        return { left: text.left, top, right: text.left + reaches * size, bottom: top + 1.3 * size };
    });

    const [greeting, ...others] = lines;
    const { left: x, top } = boxOf(restingPlace);
    // In another font there can be more lines above it.
    const y = top + lines.length * leading - (text.bottom - text.top);
    const falls = nightAt(y / height) * held;
    const night = isNight ? 1 : falls;
    const lowered = y + falls * height * DIPS;
    const radius = radiusOf(width, 1);
    const { bottom: bar } = boxOf(header);
    const moonrise = isNight ? lowered : y;
    const moonlight = isNight ? 1 : between({ from: DARK_ENOUGH, to: 1 }, falls);

    return {
        words: [
            greeting,
            { ...others[0], bottom: others[others.length - 1].bottom, right: max(...others.map(({ right }) => right)) },
        ],
        sun: { x: Math.round(x), y: Math.round(lowered), strength: isNight ? 0 : 1 },
        radius,
        shown: shownBelow(bar, lowered, radius),
        behind: max(...lines.map((box) => eased(between({ from: width * TOUCHES, to: 0 }, awayFrom(box, x, lowered))))),
        moon: { x: Math.round(x), y: Math.round(moonrise), strength: moonlight * shownBelow(bar, moonrise, radius) },
        dusk: duskAt(y / height, night) * held,
        night,
    };
};

const paint = (canvas: HTMLCanvasElement) => {
    const ctx = canvas.getContext('2d');
    const cell = parseFloat(getComputedStyle(canvas).getPropertyValue('--cell')) || 3;
    const columns = ceil(canvas.clientWidth / cell);
    const rows = ceil(canvas.clientHeight / cell);
    const headline = document.querySelector('[data-hero] h1');
    const restingPlace = document.querySelector('[data-sun-rests]');
    const header = document.querySelector('[data-header]');
    const isHome = headline && restingPlace && header;
    const visible = isHome ? min(rows, ceil(innerHeight / cell) - HILLS) : rows;

    if (!ctx || !columns || visible <= 0) return;

    const { words, sun, radius, shown, behind, moon, dusk, night } = isHome
        ? overTheTown(headline, restingPlace, header, cell)
        : OPEN_AIR;

    const km = Number(canvas.dataset.km);
    const rise = riseAt(km);

    // The clouds, with one value for some cells along each side, counted from the bottom like on the graphics card
    const air = airAt(km);
    const across = ceil(columns / CLOUD_CELLS);
    const down = ceil(rows / CLOUD_CELLS);
    const inside = new Float32Array(across * down);
    const lit = new Float32Array(across * down);
    const cover = air.cover * (1 - night);
    /** Whether there are any in a row of them or in the one below it. */
    const hasClouds = new Uint8Array(down + 2);

    const besideWords = (x: number, y: number) => {
        let beside = 0;
        let fray = NaN;

        for (const box of words) {
            const off = awayFrom(box, x, y);

            // The noise brings nothing closer than by 29.
            if (off > 89) continue;

            if (Number.isNaN(fray)) fray = (fbm((x * 0.8 - y * 0.6) * 0.07, (x * 0.6 + y * 0.8) * 0.07) - 0.47) * 60;

            beside = max(beside, 1 - smooth(0, 60, off + fray * smooth(2, 20, off)));
        }

        return beside;
    };

    const isBetweenWords = (x: number, y: number) => {
        for (const box of words) if (awayFrom(box, x, y) < 2) return true;

        return false;
    };

    const formCloud = (i: number, y: number, edge: number) => {
        const x = ((i % across) + 0.5) * CLOUD_CELLS;

        // There is no cloud between words, and the noise is most of the work.
        if (isBetweenWords(x, y)) return;

        const here = cumulus(x, y - rise, edge - 0.1);

        if (here < edge - 0.1) return;

        const is = here - edge + 0.1 - 0.5 * besideWords(x, y);

        if (is < 0) return;

        const away = max(1, hypot(sun.x - x, sun.y - y));

        const toSun =
            here -
            cumulus(
                x + mix(0.51, (sun.x - x) / away, sun.strength) * 8.6,
                y - rise + mix(-0.86, (sun.y - y) / away, sun.strength) * 8.6,
            );

        hasClouds.fill(1, floor(i / across), floor(i / across) + 3);
        inside[i] = min(1, is / 0.3);
        lit[i] = min(1, max(0, (2.2 + toSun * 16) / 3.6));
    };

    const firstLine = cover > 0 ? max(0, floor((rows - visible) / CLOUD_CELLS) - 1) : down;

    for (let line = firstLine; line < down; line++) {
        const y = rows - (line + 0.5) * CLOUD_CELLS;
        const edge = mix(0.86, 0.4, cover) - 0.22 * smooth(0.35, 1, y / rows) + 0.5 * (1 - smooth(22, 48, y));

        // The noise never reaches that far.
        if (edge > 0.94) break;

        for (let i = line * across; i < (line + 1) * across; i++) formCloud(i, y, edge);
    }

    const wisps = new Float32Array(air.wisps > 0 ? across * down : 0);

    /** Bands of high cloud */
    const spreadWisps = (line: number) => {
        const y = (rows - (line + 0.5) * CLOUD_CELLS - rise * 0.8) * 0.034;

        for (let i = 0; i < across; i++) {
            const cellX = (i + 0.5) * CLOUD_CELLS;
            const x = cellX * 0.0052 - SECONDS * 0.004;
            const bent = fbm(x * 2, (y + cellX * 0.003) * 2) * 0.6;
            wisps[line * across + i] = fbm(x + bent, y + cellX * 0.003 + bent);
        }
    };

    for (let line = 0; wisps.length > 0 && line < down; line++) spreadWisps(line);

    /** What lies between the four values around a cell. */
    const cloudsAt = (values: Float32Array, x: number, y: number) => {
        const u = max(0, x / CLOUD_CELLS - 0.5);
        const v = max(0, (rows - y) / CLOUD_CELLS - 0.5);
        const left = floor(u);
        const low = floor(v);
        const right = min(across - 1, left + 1);
        const high = min(down - 1, low + 1);

        return mix(
            mix(values[low * across + left], values[low * across + right], u - left),
            mix(values[high * across + left], values[high * across + right], u - left),
            v - low,
        );
    };

    const ramp = rampAt(dusk);
    const [top, bottom] = [topAt(air, { dusk, night }), air.bottom * (1 - night * 0.62)];
    const stars = max(air.stars, night);
    const moonDisk = min(18, max(9, columns * 0.028));

    /** How bright a cell of the moon is. Three seas, and a shaded edge away from where the sun went down. */
    const faceOfMoon = (x: number, y: number) => {
        const seas = max(
            0.34 - hypot(x + 0.25, y + 0.3),
            0.26 - hypot(x - 0.3, y - 0.1),
            0.2 - hypot(x + 0.15, y - 0.45),
        );

        return 14.6 - smooth(0, 0.1, seas) * 1.7 - smooth(0.55, 1, hypot(x - 0.3, y + 0.3)) * 1.5;
    };

    const picture = ctx.createImageData(columns, visible);
    const { data } = picture;
    const cells = new Uint32Array(data.buffer);
    const farthest = ceil(hypot(columns, rows)) * FINE;
    const shine = tableOf(farthest, (i) => sun.strength * 1.6 * exp(-i / FINE / 62));
    const glows = tableOf(farthest, (i) => exp((-i / FINE / radius) * 0.65) * 10);

    // Every colour of the open sky: each step of the ramp, in each step of the glow
    const plain = new Uint32Array(16 * 11);
    const channels = new Uint8ClampedArray(plain.buffer);

    for (let i = 0; i < channels.length; i++) {
        const channel = i % 4;
        const glow = sun.strength * floor(i / 64) * 0.1;
        channels[i] = channel === 3 ? 255 : (ramp[floor(i / 4) % 16][channel] + GLOW[channel] * glow) * 255;
    }

    // Too little of it to see would still take a lot longer.
    const evening = sun.strength * behind * (1 - dusk);
    const late = evening > 0.02 ? evening : 0;
    const starRow = floor(rise * 0.12);
    const [starsX, bornX, twinkleX, brightX] = [0, 7.7, 3.1, 1.3].map((shift) => starShares(columns, shift));
    const [starsY, bornY, twinkleY, brightY] = [0, 7.7, 3.1, 1.3].map((shift) => starShares(rows, shift - starRow));

    /** Whatever is not only open sky: the sun and its glints, a cloud, or the evening behind the words. */
    const paintOver = (x: number, y: number, color: Rgb, level: number, grid: number, covered: number) => {
        const off = hypot(x - sun.x, y - sun.y) / radius;
        const glow = floor(exp(-off * 0.65) * 10 + grid) * 0.1;
        let sky = color;
        let cloud = covered;

        if (late > 0) {
            let warm = blend([0.06, 0.1, 0.36], [0.48, 0.34, 0.78], smooth(5.5, 10, level));
            warm = blend(blend(warm, PINK, smooth(0.24, 0.77, y / rows)), GOLD, smooth(10, 14, level));
            sky = blend(sky, warm, late);
        }

        sky = blend(sky, [sky[0] + GLOW[0], sky[1] + GLOW[1], sky[2] + GLOW[2]], glow);

        if (off < 1) {
            if (shown >= grid) {
                const tall = (y - sun.y) / radius;
                sky = tall + 0.5 + dusk * 0.6 >= grid ? GOLD : [1, 1, 0.91];

                if (tall - 0.35 + dusk * 0.9 >= grid) sky = AMBER;
            }

            cloud = mix(cloud, cloud >= 0.5 + grid * 0.5 ? 1 : 0, shown);
        } else if (off < GLINTS.reach) {
            // Tiny four-point glints around it
            const pick = hash(floor(x / TILE), floor(y / TILE));
            const isOnCross = floor(x % TILE) === MIDDLE || floor(y % TILE) === MIDDLE;
            const long = max(Math.abs((x % TILE) - TILE / 2), Math.abs((y % TILE) - TILE / 2));

            if (isOnCross && pick < GLINTS.below && long < sin(SECONDS * 4 + pick * 31) * 3.8)
                sky = blend(sky, GOLD, behind * (1 - smooth(1.2, GLINTS.reach, off)));
        }

        if (cloud) {
            const step = min(1, floor(smooth(11, 15, level) * 4 + grid) / 4);
            const cool = blend([0.74, 0.69, 0.96], [1, 0.95, 0.84], step);
            const white = blend(cool, blend([1, 0.72, 0.52], [1, 0.94, 0.7], step), min(1, glow * 2.8));
            sky = blend(sky, blend(color, white, behind), cloud);
        }

        const at = (floor(y) * columns + floor(x)) * 4;

        for (let i = 0; i < 3; i++) data[at + i] = sky[i] * 255;

        data[at + 3] = 255;
    };

    // What the row that is being painted has in each cell
    const levels = new Float32Array(columns);
    const covers = new Float32Array(columns);
    const aways = new Float32Array(columns);
    const glints = radius * GLINTS.reach;

    const lightIn = (y: number) => {
        const open = mix(top, bottom, eased((y / rows) ** 1.35));

        for (let column = 0; column < columns; column++) {
            const away = sqrt((column + 0.5 - sun.x) ** 2 + (y - sun.y) ** 2);
            aways[column] = away;
            levels[column] = open + shine[floor(away * FINE)];
        }
    };

    const starsIn = (row: number) => {
        for (let column = 0; column < columns; column++) {
            const pick = starAt(starsX[column], starsY[row]);

            if (pick < 0.9972 || starAt(bornX[column], bornY[row]) < 1 - stars) continue;

            const speed = 0.6 + starAt(twinkleX[column], twinkleY[row]) * 1.6;
            const twinkle = 0.62 + 0.38 * sin(SECONDS * speed + pick * 900);
            levels[column] += 4 + 11 * starAt(brightX[column], brightY[row]) ** 2 * twinkle;
        }
    };

    const cloudsIn = (y: number) => {
        for (let column = 0; column < columns; column++) {
            const x = column + 0.5;
            const cloud = smooth(0.1, 0.17, cloudsAt(inside, x, y) * 0.3);
            covers[column] = cloud;

            if (cloud) levels[column] = mix(levels[column], 11.4 + cloudsAt(lit, x, y) * 3.6, cloud);
        }
    };

    const wispsIn = (y: number) => {
        const strength = air.wisps * smooth(20, 40, y);

        for (let column = 0; column < columns; column++) {
            const wisp = cloudsAt(wisps, column + 0.5, y);
            levels[column] += (smooth(0.5, 0.74, wisp) * 1.7 + smooth(0.62, 0.8, wisp) * 2.6) * strength;
        }
    };

    const moonIn = (y: number) => {
        for (let column = 0; column < columns; column++) {
            const x = column + 0.5;
            const toMoon = sqrt((x - moon.x) ** 2 + (y - moon.y) ** 2);
            levels[column] += moon.strength * 2.6 * exp(-max(0, toMoon - moonDisk) / 22);

            if (toMoon >= moonDisk) continue;

            const face = faceOfMoon((x - moon.x) / moonDisk, (y - moon.y) / moonDisk);
            levels[column] = mix(levels[column], face, smooth(0, 0.25, moon.strength));
            covers[column] = 0;
        }
    };

    const colorsIn = (row: number) => {
        const y = row + 0.5;
        const isOnLine = row % TILE === MIDDLE;

        for (let column = 0; column < columns; column++) {
            const away = aways[column];
            const grid = GRID[(row & 7) * 8 + (column & 7)];
            const level = min(14.999, max(0, levels[column]));
            const step = floor(level) + (level % 1 >= grid ? 1 : 0);
            const isGlint = away < glints && (isOnLine || column % TILE === MIDDLE);

            if (sun.strength && (covers[column] || late || away < radius || isGlint))
                paintOver(column + 0.5, y, ramp[step], level, grid, covers[column]);
            else cells[row * columns + column] = plain[floor(glows[floor(away * FINE)] + grid) * 16 + step];
        }
    };

    // One row at a time, in small functions: browsers make those fast after a few rows, and one long loop much later.
    for (let row = 0; row < visible; row++) {
        const y = row + 0.5;
        lightIn(y);

        if (stars > 0) starsIn(row);

        if (wisps.length > 0) wispsIn(y);

        if (hasClouds[ceil((rows - y) / CLOUD_CELLS)]) cloudsIn(y);
        else covers.fill(0);

        if (moon.strength) moonIn(y);

        colorsIn(row);
    }

    canvas.width = columns;
    canvas.height = rows;
    ctx.putImageData(picture, 0, 0);
};

const canvas = document.querySelector<HTMLCanvasElement>('[data-first-sky]');

if (canvas) paint(canvas);
