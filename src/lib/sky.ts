import { Geometry, Mesh, Program, RenderTarget, Renderer, Texture, Triangle } from 'ogl';
import type { Box } from './quiet';
import { SHOWS_FROM, WORDS_EDGE, type Word } from './skyWords';
import { GUSTS } from './wind';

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

const toRgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);

const DAY_RGB = RAMP.map(toRgb);

const LATE_RGB = LATE.map(toRgb);

const DUSK_RGB = DUSK.map(toRgb);

const blend = (from: number[][], to: number[][], share: number) =>
    from.map((color, i) => color.map((channel, j) => channel + (to[i][j] - channel) * share));

const rampAt = (dusk: number) => {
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
type Light = { dusk: number; night: number };

const airAt = (km: number): Air => {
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
const topAt = (air: Air, { dusk, night }: Light) => (air.top - dusk * 2.6) * (1 - night) + night;

const vertex = /* glsl */ `#version 300 es
in vec2 position;

void main() {
    gl_Position = vec4(position, 0.0, 1.0);
}`;

/** How many blocks of text can be on the screen at once. */
const QUIET_BOXES = 4;

/** How many headings the clouds can spell at once. */
const BLOCKS = 3;

/** The clouds far away are so soft that one value for as many cells along each side is enough to draw them from. */
const CLOUD_CELLS = 3;

/** How many words the sun can be behind at once. */
const VEILS = 10;

/** How many hashes the noise texture has along each side before it repeats. */
const NOISE_SIDE = 512;

const fract = (value: number) => value - Math.floor(value);

/** The same formula as `hash` in the shader. */
const hash = (x: number, y: number) => {
    const [across, down] = [fract(x * 0.1031), fract(y * 0.1031)];
    const shift = across * (down + 33.33) + down * (across + 33.33) + across * (across + 33.33);

    return fract((across + down + shift * 2) * (across + shift));
};

/** One random number for each corner of the noise. The second half of each side is what lies before zero. */
const drawNoise = () => {
    const wrapped = (i: number) => (i < NOISE_SIDE / 2 ? i : i - NOISE_SIDE);

    return Uint8Array.from(
        { length: NOISE_SIDE ** 2 },
        (_, i) => hash(wrapped(i % NOISE_SIDE), wrapped(Math.floor(i / NOISE_SIDE))) * 255,
    );
};

/** How many heads of cloud there are next to each other and below each other until they repeat. */
const HEADS = { columns: 64, rows: 32 };

/** Two angles for each head, from which it starts to circle around its place. */
const HEAD_STARTS = Array.from({ length: HEADS.columns * HEADS.rows }, (_, i) => {
    const [x, y] = [i % HEADS.columns, Math.floor(i / HEADS.columns)];

    return [hash(x, y) * 6.28, hash(x + 5.3, y + 5.3) * 6.28];
}).flat();

/** Where each head is within its own square at a time, from 0 to 255 along both sides. */
const drawHeads = (seconds: number) =>
    Uint8Array.from(HEAD_STARTS, (start) => (0.5 + 0.38 * Math.sin(start + seconds * 0.35)) * 255);

const common = /* glsl */ `#version 300 es
precision highp float;

#define QUIET_BOXES ${QUIET_BOXES}
#define BLOCKS ${BLOCKS}
#define CLOUD_CELLS ${CLOUD_CELLS}

uniform vec2 uCells;
uniform float uTime;
uniform float uHeader;
uniform vec4 uQuiet[QUIET_BOXES];
uniform sampler2D uNoise;
uniform sampler2D uWords;

out vec4 color;

float hash(vec2 p) {
    vec3 q = fract(vec3(p.xyx) * 0.1031);
    q += dot(q, q.yzx + 33.33);
    return fract((q.x + q.y) * q.z);
}

// The texture filter mixes four hashes at once.
float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = p - i;
    return textureLod(uNoise, (i + f * f * (3.0 - 2.0 * f) + 0.5) / ${NOISE_SIDE}.0, 0.0).r;
}

float fbm(vec2 p) {
    float sum = 0.0;
    float gain = 0.5;
    for (int i = 0; i < 4; i++) {
        sum += noise(p) * gain;
        p = p * 2.03 + 17.1;
        gain *= 0.5;
    }
    return sum;
}

float bayer(vec2 p) {
    ivec2 c = ivec2(p) & 7;
    int x = c.x ^ c.y;
    int y = c.y;
    int v = ((x & 1) << 5) | ((y & 1) << 4) | ((x & 2) << 2) | ((y & 2) << 1) | ((x & 4) >> 1) | ((y & 4) >> 2);
    return (float(v) + 0.5) / 64.0;
}

vec4 words(vec2 cell) {
    return texelFetch(uWords, ivec2(clamp(vec2(cell.x, uCells.y - cell.y), vec2(0.0), uCells - 1.0)), 0);
}

// Cells between here and the nearest text.
float fromText(vec2 cell) {
    float nearest = 1000.0;
    for (int i = 0; i < QUIET_BOXES; i++) {
        if (uQuiet[i].z == 0.0) break;
        nearest = min(nearest, length(max(abs(cell - uQuiet[i].xy) - uQuiet[i].zw, 0.0)));
    }
    return nearest;
}

// Whatever comes near the header thins out before it gets behind its text.
float belowHeader(vec2 cell) {
    return smoothstep(uHeader * 0.55, uHeader * 0.95, cell.y);
}
`;

/** What both stages of the first pass know about a word. */
const wordPlace = /* glsl */ `
// How strongly the wind blows on small and on large letters
float grainOfWord() {
    return clamp(uPlace.w * uPlace.z / 90.0, 0.3, 1.2);
}

vec2 windReach(float scatter) {
    return vec2(3.0, 1.6) * grainOfWord() + scatter * vec2(30.0, 12.0);
}

// How many cells a gust pushes what it leaves of a cloud
#define PUSH 12.0

vec2 middleOfWord() {
    return (uSize * 0.5 - ${WORDS_EDGE}.0) * uPlace.z;
}
`;

/** The wind blows only for a moment after a click, and a shader that does not know it is quicker. */
const windy = (isWindy: boolean) => `#define WINDY ${isWindy ? 1 : 0}`;

const wordVertex = (isWindy: boolean) => /* glsl */ `#version 300 es
${windy(isWindy)}
in vec2 position;
uniform vec2 uCells;
uniform vec4 uPlace;
uniform vec2 uSize;
uniform vec4 uShows;
uniform vec2 uTurn;
uniform float uScatter;
uniform vec3 uGusts[${GUSTS}];

${wordPlace}
void main() {
    vec2 middle = middleOfWord();
    // The wind carries nothing further than half of its strength.
#if WINDY
    float blown = 0.0;
    for (int i = 0; i < ${GUSTS}; i++) blown = max(blown, uGusts[i].z);
    vec2 reach = windReach(max(uScatter, blown)) * 0.5 + 1.0 + blown * PUSH;
#else
    vec2 reach = windReach(uScatter) * 0.5 + 1.0;
#endif
    vec2 local = mix(uShows.xy * uPlace.z - reach, uShows.zw * uPlace.z + reach, position);
    vec2 cell = uPlace.xy + middle + mat2(uTurn.x, uTurn.y, -uTurn.y, uTurn.x) * (local - middle);
    gl_Position = vec4(cell.x / uCells.x * 2.0 - 1.0, 1.0 - cell.y / uCells.y * 2.0, 0.0, 1.0);
}`;

/**
 * The first of two passes writes the words into a picture of their own: how much cloud there is (red), how thick it is
 * (green), the threshold for its dithering (blue), and whether it has to be read, in the lower half of alpha, or in the
 * upper half where it is a marked word. All of it is counted from the word's own corner, so that a word that moves takes its edges, bumps and dither pattern along, and the second pass only
 * has to light it.
 */
const wordFragment = (isWindy: boolean) => /* glsl */ `${common}
${windy(isWindy)}
uniform sampler2D uWord;
uniform sampler2D uHeads;
// The word's corner in cells, its scale, and its font size in cells before scaling
uniform vec4 uPlace;
uniform vec2 uSize;
// The cosine and the sine of how far the word has tipped over
uniform vec2 uTurn;
uniform float uScatter;
uniform float uMarked;
// Where somebody has let the wind blow, in cells, and how strong it is there
uniform vec3 uGusts[${GUSTS}];

${wordPlace}
// Round heads of cloud with creases between them. The nearest one is almost always in the closest four squares.
float heads(vec2 p) {
    ivec2 corner = ivec2(floor(p - 0.5));
    float nearest = 1.0;
    for (int y = 0; y <= 1; y++) {
        for (int x = 0; x <= 1; x++) {
            ivec2 at = corner + ivec2(x, y);
            vec2 away = vec2(at) + texelFetch(uHeads, at & ivec2(${HEADS.columns - 1}, ${HEADS.rows - 1}), 0).rg - p;
            nearest = min(nearest, dot(away, away));
        }
    }
    return 1.0 - nearest;
}

void main() {
    vec2 cell = vec2(gl_FragCoord.x, uCells.y - gl_FragCoord.y);
    vec2 middle = middleOfWord();
    vec2 local = mat2(uTurn.x, -uTurn.y, uTurn.y, uTurn.x) * (cell - uPlace.xy - middle) + middle;
    float size = uPlace.w;
    float grain = grainOfWord();
    vec2 em = local / uPlace.z / size;
    float scatter = uScatter;
    vec2 pushed = vec2(0.0);
#if WINDY
    float reach = 12.0 + uCells.x * 0.05;
    for (int i = 0; i < ${GUSTS}; i++) {
        if (uGusts[i].z == 0.0) continue;
        vec2 away = cell - uGusts[i].xy;
        float far = length(away);
        // It tears a hole with a ragged edge.
        float torn = far + (noise(cell * 0.09 + uTime * 0.3) - 0.5) * reach * 0.8;
        float blown = uGusts[i].z * (1.0 - smoothstep(reach * 0.2, reach, torn));
        scatter = max(scatter, blown);
        pushed += away / max(far, 1.0) * blown * PUSH;
    }
#endif
    vec2 wind = vec2(fbm(vec2(em.x * 3.1 - uTime * 0.06, em.y * 4.5)) - 0.47, noise(em * 5.4 + uTime * 0.05) - 0.5);
    vec2 at = local - pushed + wind * windReach(scatter);
    vec2 uv = (at / uPlace.z + ${WORDS_EDGE}.0) / uSize;

    vec2 ink = texture(uWord, uv).rg;
    // The most that the noise below can add leaves no cloud here, which spares most of the quad all of it.
    if (ink.r < ${SHOWS_FROM} + scatter * 0.21) discard;

    vec2 bump = at / uPlace.z / size * 4.6;
    float puff = heads(bump) * 0.66 + heads(bump * 2.3 + 9.0) * 0.34 - 0.74;
    float torn = scatter > 0.0 ? fbm(bump * 1.7 - vec2(uTime * 0.09, 0.0)) - 0.47 : 0.0;
    // The noise eats less into small letters, which have less to give.
    float body = ink.r + puff * 0.5 * min(1.0, grain + 0.3) + torn * scatter * 1.9 - scatter * 1.1;
    float cover = clamp((body - 0.3) / 0.1, 0.0, 1.0);
    if (cover == 0.0) discard;

    // What the wind has taken thins out before it gets behind a text, along an edge as ragged as its own.
    float beside = fromText(cell);
    float thins = smoothstep(1.0, 14.0, beside + torn * 26.0) * smoothstep(1.0, 5.0, beside);
    float open = mix(1.0, thins, smoothstep(0.0, 0.05, uScatter));
    open = min(open, mix(1.0, belowHeader(cell), smoothstep(0.0, 0.05, scatter)));
    if (bayer(cell) > open) discard;

    // A letter's stroke is as thick as it is wide, so the slope of its flanks is the same at every size.
    float thick = min(1.0, size * uPlace.z / 90.0);
    float height = (ink.g * 0.85 + puff * 0.55) * thick;
    // The last of a word is only cloud again.
    float reads = 1.0 - smoothstep(0.2, 0.6, scatter) * 0.5;
    color = vec4(cover, clamp(height, 0.0, 1.0), bayer(floor(cell - uPlace.xy) + 800.0), (reads + uMarked) * 0.5);
}`;

/**
 * The clouds far away, in fewer texels than there are cells: how far each one is inside of an edge (red), how light it is
 * there (green), the noise of the high bands (blue), and how much of the sun the letters take away (alpha).
 */
const cloudFragment = /* glsl */ `${common}
uniform float uCover;
uniform float uWisps;
uniform float uRise;
uniform vec4 uSun;
uniform vec4 uBlocks[BLOCKS];
uniform float uHolds[BLOCKS];

// A distance to a box without the straight sides of the box.
float frayed(float off, float fray) {
    return off + fray * smoothstep(2.0, 20.0, off);
}

// White clouds make way for the words, so that they always stand against blue.
float besideWords(vec2 cell, float fray) {
    float beside = 0.0;
    for (int i = 0; i < BLOCKS; i++) {
        float off = length(max(abs(cell - uBlocks[i].xy) - uBlocks[i].zw, 0.0));
        beside = max(beside, uHolds[i] * (1.0 - smoothstep(0.0, 60.0, frayed(off, fray))));
    }
    return beside;
}

float cumulus(vec2 cell) {
    vec2 p = vec2(cell.x * 0.011 - uTime * 0.006, (cell.y - uRise) * 0.021);
    return fbm(p + fbm(p * 1.7) * 0.35);
}

// How much of the last stretch towards the sun is behind letters. Every cell looks at another part of the disk, which
// makes the edges of the shadows soft.
float shadow(vec2 cell, float away) {
    vec2 toSun = (uSun.xy - cell) / max(away, 1.0);
    vec2 aside = vec2(-toSun.y, toSun.x) * (bayer(cell.yx + 3.0) - 0.5) * uCells.x * 0.025;
    vec2 ray = (uSun.xy + aside - cell) * min(1.0, 84.0 / max(away, 1.0));
    float start = bayer(cell);
    float sum = 0.0;
    for (int i = 0; i < 12; i++) sum += words(cell + ray * (float(i) + start) / 12.0).r;
    return sum / 12.0;
}

void main() {
    vec2 cell = vec2(gl_FragCoord.x, uCells.y / float(CLOUD_CELLS) - gl_FragCoord.y) * float(CLOUD_CELLS);
    float clear = fromText(cell);
    color = vec4(0.0);

    if (uSun.z > 0.0) color.a = shadow(cell, distance(cell, uSun.xy));

    if (uWisps > 0.0) {
        // Bands of high cloud, which sink past while the balloon climbs through them.
        vec2 p = vec2(cell.x * 0.0052 - uTime * 0.004, (cell.y - uRise * 0.8) * 0.034 + cell.x * 0.003);
        // Towards a text less and less of each one is left, so that they end in their own shape.
        color.b = fbm(p + fbm(p * 2.0) * 0.6) - 0.3 * (1.0 - smoothstep(0.0, 74.0, clear));
    }

    if (uCover > 0.0) {
        float edge = mix(0.86, 0.4, uCover) - 0.22 * smoothstep(0.35, 1.0, cell.y / uCells.y) * step(uCover, 0.5);
        // The noise is turned, or its own squares would show.
        float fray = (fbm(mat2(0.8, 0.6, -0.6, 0.8) * cell * 0.07) - 0.47) * 60.0;
        // Towards a text less and less of each one is left, so that they end in their own shape.
        edge += 0.42 * (1.0 - smoothstep(4.0, 96.0, frayed(clear, fray)));
        edge += 0.5 * besideWords(cell, fray);
        // Clouds thin out before they reach the header's text.
        edge += 0.5 * (1.0 - smoothstep(22.0, 48.0, cell.y));
        float here = cumulus(cell);
        vec2 toSun = mix(vec2(0.51, -0.86), (uSun.xy - cell) / max(distance(cell, uSun.xy), 1.0), uSun.z);
        float lit = here - cumulus(cell + toSun * 8.6);
        color.rg = vec2((here - edge + 0.1) / 0.3, (2.2 + lit * 16.0) / 3.6);
    }
}`;

/** Low in the air by day there are neither stars nor the Earth's edge, and a shader that does not know them is quicker. */
const skyFragment = (isHigh: boolean) => /* glsl */ `${common}
#define HIGH ${isHigh ? 1 : 0}
uniform vec3 uRamp[16];
uniform vec2 uGradient;
uniform float uWisps;
uniform float uStars;
uniform float uRise;
uniform float uHorizon;
uniform sampler2D uClouds;
uniform float uNight;
uniform float uDusk;
uniform vec4 uSun;
// The radius of its disk, how much of that shows, and how far it has turned red behind the words
uniform vec3 uDisk;
uniform vec3 uMoon;
// The words closest to the sun
uniform vec4 uVeils[${VEILS}];

// How much cloud there is at least a few cells to every side.
float depth(vec2 cell, float reach) {
    float across = min(words(cell + vec2(reach, 0.0)).r, words(cell - vec2(reach, 0.0)).r);
    return min(across, min(words(cell + vec2(0.0, reach)).r, words(cell - vec2(0.0, reach)).r));
}

// How red a sun that reaches behind the words is here: all of it between them, and less and less further away.
float redness(vec2 cell) {
    float off = 1000.0;
    for (int i = 0; i < ${VEILS}; i++) {
        if (uVeils[i].z == 0.0) break;
        off = min(off, length(max(abs(cell - uVeils[i].xy) - uVeils[i].zw, 0.0)));
    }
    return uDisk.z * (1.0 - smoothstep(0.2, 1.3, off / uDisk.x));
}

void main() {
    // Cells count from the top left, like the page.
    vec2 cell = vec2(gl_FragCoord.x, uCells.y - gl_FragCoord.y);
    float down = cell.y / uCells.y;
    float shade = mix(uGradient.x, uGradient.y, smoothstep(0.0, 1.0, pow(down, 1.35)));
    float grid = bayer(cell);
    float away = distance(cell, uSun.xy);
    float near = uSun.z * exp(-max(0.0, away - 60.0) / 130.0);
    // Whatever the sun is behind, from 0 to 1.
    float cloud = 0.0;

    vec4 letter = words(cell);
    bool isOpen = letter.r < 1.0;

    vec4 far = textureLod(uClouds, gl_FragCoord.xy / float(CLOUD_CELLS) / vec2(textureSize(uClouds, 0)), 0.0);

#if HIGH
    if (isOpen && fromText(cell) > 3.0) {
        vec2 at = vec2(floor(cell.x), floor(cell.y) - floor(uRise * 0.12));
        float pick = hash(at);
        float born = step(0.9972, pick) * step(1.0 - uStars, hash(at + 7.7));
        float twinkle = 0.62 + 0.38 * sin(uTime * (0.6 + hash(at + 3.1) * 1.6) + pick * 900.0);
        shade += born * (4.0 + 11.0 * pow(hash(at + 1.3), 2.0) * twinkle);
    }

#endif

    if (isOpen && uSun.z > 0.0) {
        shade += uSun.z * 1.6 * exp(-away / 62.0);
        shade -= near * far.a * 3.4;
    }

    if (isOpen) {
        float band = smoothstep(0.5, 0.74, far.b) * 1.7 + smoothstep(0.62, 0.8, far.b) * 2.6;
        shade += band * uWisps * smoothstep(20.0, 40.0, cell.y);
        cloud = smoothstep(0.1, 0.17, far.r * 0.3);
        shade = mix(shade, 11.4 + far.g * 3.6, cloud);
    }

#if HIGH
    // The Earth's edge shows from as high up as the stars do.
    if (isOpen && uHorizon > -200.0) {
        float air = shade;
        float reach = (cell.x - uCells.x * 0.5) / uCells.x;
        float line = uCells.y - uHorizon + reach * reach * uCells.y * 0.34;
        float above = line - cell.y;
        if (above > 0.0) {
            shade += 10.5 * exp(-above / 7.0) + 3.6 * exp(-above / 34.0);
        } else {
            vec2 land = vec2(cell.x * 0.02, -above * 0.13);
            float veil = smoothstep(0.42, 0.75, fbm(land + fbm(land * 2.0)));
            // Far enough below the edge the view is inside the air again.
            shade = mix(12.6 * exp(above / 60.0) + veil * 2.4 - 1.0, shade, smoothstep(30.0, 72.0, -above));
        }
        shade = mix(air, shade, smoothstep(0.0, 0.4, uStars));
    }

#endif

    float toMoon = distance(cell, uMoon.xy);
    float moonDisk = clamp(uCells.x * 0.028, 9.0, 18.0);

    if (uMoon.z > 0.0) {
        float disk = moonDisk;
        shade += uMoon.z * 2.6 * exp(-max(0.0, toMoon - disk) / 22.0);

        if (toMoon < disk) {
            vec2 face = (cell - uMoon.xy) / disk;
            // Three seas, and a shaded edge away from where the sun went down
            float seas = max(max(0.34 - distance(face, vec2(-0.25, -0.3)), 0.26 - distance(face, vec2(0.3, 0.1))), 0.2 - distance(face, vec2(-0.15, 0.45)));
            float full = 14.6 - smoothstep(0.0, 0.1, seas) * 1.7 - smoothstep(0.55, 1.0, distance(face, vec2(0.3, -0.3))) * 1.5;
            shade = mix(shade, full, smoothstep(0.0, 0.25, uMoon.z));
            cloud = 0.0;
        }
    }

    float marked = step(0.625, letter.a);
    // Letters in front of the moon or a yellow sun are dark, or they would be as bright as what is behind them. A sun
    // that the visitor holds behind them is dark and red instead, and they stay as light as the rest of their word.
    float reads = step(0.65 + bayer(cell) * 0.2, letter.a * 2.0 - marked);
    float beforeSun = reads * letter.r * uSun.z * uDisk.y * (1.0 - smoothstep(0.92, 1.16, away / uDisk.x));
    float red = uDisk.z > 0.0 ? redness(cell) : 0.0;
    float backlit = beforeSun * red;
    beforeSun *= 1.0 - red;
    float beforeMoon = reads * letter.r * uMoon.z * (1.0 - smoothstep(0.95, 1.4, toMoon / moonDisk));

    if (letter.r > 0.0) {
        vec2 rise = vec2(
            words(cell + vec2(2.0, 0.0)).g - words(cell - vec2(2.0, 0.0)).g,
            words(cell + vec2(0.0, 2.0)).g - words(cell - vec2(0.0, 2.0)).g
        );
        // The light comes from in front as well, so its side fades out where the sun is right over a letter.
        vec2 light = mix(vec2(0.51, -0.86), (uSun.xy - cell) / sqrt(away * away + 900.0), uSun.z);
        light = mix(light, (uMoon.xy - cell) / sqrt(toMoon * toMoon + 900.0), uMoon.z);
        float facing = -dot(rise, light) * 5.5;
        // The underside stays a little darker wherever the sun is.
        float under = max(0.0, -rise.y) * 1.8;
        // The evening colours everything, so letters have to be lighter in it.
        float lit = 13.9 + uDusk * 0.8 + facing * (2.0 + near) - under - near * 0.4;
        lit = clamp(lit, 11.2 - near * 1.4, 15.0) - uNight * 2.4;
        lit = mix(lit, 5.0 + facing, beforeMoon);
        lit = min(15.0, lit + backlit * 1.3);
        shade = mix(shade, lit, letter.r);
        cloud = max(cloud, letter.r);
        grid = letter.b;
    }

    float level = clamp(shade, 0.0, 14.999);
    float upper = step(grid, fract(level));
    vec3 rgb = uRamp[int(min(15.0, floor(level) + upper))];

    if (uSun.z > 0.0) {
        float disk = uDisk.x;
        float off = away / disk;
        // How far the evening has come because the sun is behind a heading.
        float light = uSun.w;
        float glow = floor(exp(-off * 0.65) * 10.0 + grid) * 0.1;
        vec3 amber = vec3(1.0, 0.66, 0.27);
        vec3 gold = vec3(1.0, 0.91, 0.60);
        vec3 pink = vec3(1.0, 0.54, 0.39);
        vec3 evening = mix(vec3(0.06, 0.10, 0.36), vec3(0.48, 0.34, 0.78), smoothstep(5.5, 10.0, level));
        evening = mix(evening, pink, smoothstep(0.24, 0.77, down));
        evening = mix(evening, gold, smoothstep(10.0, 14.0, level));
        vec3 air = mix(rgb, evening, light * (1.0 - uDusk)) + mix(vec3(0.46, 0.24, 0.02), vec3(0.56, 0.10, 0.06), red) * glow;

        if (off < 1.0) {
            float height = (cell.y - uSun.y) / disk;
            vec3 face = mix(vec3(1.0, 1.0, 0.91), gold, step(bayer(cell), height + 0.5 + uDusk * 0.6));
            face = mix(face, amber, step(bayer(cell), height - 0.35 + uDusk * 0.9));
            vec3 ember = mix(vec3(0.80, 0.20, 0.27), vec3(0.67, 0.13, 0.29), step(bayer(cell), height + 0.5));
            ember = mix(ember, vec3(0.53, 0.09, 0.31), step(bayer(cell), height - 0.35));
            // It goes through the colours of a sunset on the way.
            float sets = floor(red * 3.0 + bayer(cell));
            if (sets > 0.0) face = min(face, gold);
            if (sets > 1.0) face = min(face, amber);
            if (sets > 2.0) face = ember;
            // All of it dissolves at once near a text or the header, so that neither of them seems to cut it.
            air = mix(air, face, step(bayer(cell), uDisk.y));
        }

        // Tiny four-point glints travel with the light over the cloud tops.
        vec2 tile = floor(cell / 15.0);
        vec2 place = abs(mod(cell, 15.0) - 7.5);
        float star = max(0.0, sin(uTime * 4.0 + hash(tile) * 31.0)) * 3.8;
        if (min(place.x, place.y) < 0.5 && max(place.x, place.y) < star && hash(tile) < 0.26) {
            // Between letters they would look like one of them.
            air = mix(air, gold, light * (1.0 - red) * (1.0 - smoothstep(1.2, 4.2, off)));
        }

        // Four steps from the shaded side to the lit one, dithered like the rest.
        float step4 = floor(smoothstep(11.0, 15.0, level) * 4.0 + grid) / 4.0;
        vec3 lit = mix(vec3(0.74, 0.69, 0.96), vec3(1.0, 0.95, 0.84), min(1.0, step4));
        lit = mix(lit, mix(vec3(1.0, 0.72, 0.52), vec3(1.0, 0.94, 0.70), min(1.0, step4)), min(1.0, glow * 2.8));
        lit = mix(rgb, lit, light);

        if (beforeSun > grid) {
            // The sun shines through a letter's edge, and its middle is as dark as the evening.
            float slope = words(cell + vec2(-2.0, 2.0)).g - words(cell + vec2(2.0, -2.0)).g;
            float relief = floor(clamp(0.4 + slope * 2.6, 0.0, 1.0) * 3.0 + bayer(cell)) / 3.0;
            vec3 dark = mix(vec3(0.15, 0.09, 0.36), vec3(0.46, 0.28, 0.66), min(1.0, relief));
            dark = mix(vec3(0.62, 0.32, 0.62), dark, step(0.5, depth(cell, 2.0)));
            lit = mix(vec3(1.0, 0.68, 0.50), dark, step(0.5, depth(cell, 1.0)));
        }

        // In front of the disk a cloud is made of whole pixels too, and the sun outshines the thin ones.
        if (off < 1.0) cloud = mix(cloud, step(0.5 + bayer(cell) * 0.5, cloud), uDisk.y);

        rgb = mix(rgb, mix(air, lit, cloud), uSun.z);
    }

    if (marked * letter.r > 0.0 && beforeSun <= grid) {
        // A marked word has the sun on it, whatever the light on the others is.
        float step4 = floor(smoothstep(10.5, 15.0, level) * 4.0 + grid) / 4.0;
        vec3 sunlit = mix(vec3(1.0, 0.62, 0.27), vec3(1.0, 0.92, 0.60), min(1.0, step4));
        rgb = mix(rgb, sunlit, letter.r);
    }

    color = vec4(rgb, 1.0);
}`;

/** Stands for no box in the shaders, whose loops end at the first one without a width. */
const NOWHERE: Box = { x: -1000, y: -1000, width: 0, height: 0 };

/** A box as the shader reads it: its middle, and half of its width and height. */
const centred = ({ x, y, width, height }: Box) => [x + width / 2, y + height / 2, width / 2, height / 2];

/** A word that the clouds spell, where its corner is in cells, how large it is drawn and how far the wind has taken it apart. */
export type Spelling = {
    word: Word;
    x: number;
    y: number;
    scale: number;
    scatter: number;
    /** How far it has tipped over, in degrees. */
    turn?: number;
};

/** How much of a word the wind has left standing. */
const standing = ({ scatter }: Spelling) => 1 - scatter;

/** The box around the letters of a word. */
export const inkOf = ({ word, x, y, scale }: Spelling): Box => ({
    x,
    y: y + word.ink.top * scale,
    width: word.width * scale,
    height: (word.ink.bottom - word.ink.top) * scale,
});

const closestTo = (sun: { x: number; y: number }, boxes: Box[]) => {
    const away = ({ x, y, width, height }: Box) =>
        Math.hypot(Math.max(x - sun.x, 0, sun.x - x - width), Math.max(y - sun.y, 0, sun.y - y - height));

    return boxes.toSorted((a, b) => away(a) - away(b));
};

/** The box around all words of a heading that can be seen. */
const blockAround = (heading: Spelling[]): Box => {
    const words = heading.filter((word) => standing(word) > 0);

    if (!words.length) return NOWHERE;

    const left = Math.min(...words.map(({ x }) => x));
    const top = Math.min(...words.map(({ y }) => y));

    return {
        x: left,
        y: top,
        width: Math.max(...words.map(({ x, word, scale }) => x + word.width * scale)) - left,
        height: Math.max(...words.map(({ y, word, scale }) => y + word.height * scale)) - top,
    };
};

type SkyState = Light & {
    seconds: number;
    km: number;
    /** Cells the view has climbed; clouds move down by this much. */
    rise: number;
    /** Height of the Earth's edge above the bottom of the screen, in cells. */
    horizon: number;
    /** The words of each heading. */
    headings: Spelling[][];
    /** Where text stands in front of the sky. Clouds and stars keep clear of it. */
    quiet: Box[];
    /** Where somebody has let the wind blow, and how strongly, from 0 to 1. */
    gusts: { x: number; y: number; strength: number }[];
    /**
     * The sun's place and radius in cells. How much of its disk shows, how strong its light is, how far the evening has
     * come because it is behind a heading, and how red it is there go from 0 to 1.
     */
    sun: {
        x: number;
        y: number;
        radius: number;
        shown: number;
        strength: number;
        behind: number;
        reddened: number;
    };
    moon: { x: number; y: number; strength: number };
};

export type Sky = {
    /** All three in cells. The header lies over the top of the sky. */
    resize: (columns: number, rows: number, header: number) => void;
    /** Hands over all words there are, in place of the ones before. None is uploaded in the middle of a movement. */
    take: (words: Word[]) => void;
    render: (state: SkyState) => void;
};

/** Paints the sky, one canvas pixel per cell. Returns undefined without WebGL 2, where the page keeps its CSS gradient. */
export function createSky(canvas: HTMLCanvasElement): Sky | undefined {
    const context = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false });

    if (!context) return undefined;

    const renderer = new Renderer({ canvas, dpr: 1, depth: false, autoClear: false });
    const { gl } = renderer;
    const letters = new RenderTarget(gl, { width: 1, height: 1, depth: false, minFilter: gl.NEAREST });
    const clouds = new RenderTarget(gl, { width: 1, height: 1, depth: false });
    const textures = new Map<Word, Texture>();
    let written = '';

    const take = (words: Word[]) => {
        for (const { texture } of textures.values()) gl.deleteTexture(texture);

        textures.clear();
        written = '';

        for (const word of words) {
            const texture = new Texture(gl, {
                image: word.texels,
                width: word.columns,
                height: word.rows,
                format: context.RG,
                internalFormat: context.RG8,
                unpackAlignment: 1,
                generateMipmaps: false,
                minFilter: gl.LINEAR,
                flipY: false,
            });

            texture.update();
            textures.set(word, texture);
        }
    };

    const heads = new Texture(gl, {
        image: drawHeads(0),
        width: HEADS.columns,
        height: HEADS.rows,
        format: context.RG,
        internalFormat: context.RG8,
        generateMipmaps: false,
        flipY: false,
    });

    const shared = {
        uCells: { value: [1, 1] },
        uTime: { value: 0 },
        uHeader: { value: 0 },
        uQuiet: { value: [[0, 0, 0, 0]] },
        uWords: { value: letters.texture },
        uNoise: {
            value: new Texture(gl, {
                image: drawNoise(),
                width: NOISE_SIDE,
                height: NOISE_SIDE,
                format: context.RED,
                internalFormat: context.R8,
                wrapS: gl.REPEAT,
                wrapT: gl.REPEAT,
                generateMipmaps: false,
                flipY: false,
            }),
        },
    };

    const wordUniforms = {
        ...shared,
        uWord: { value: new Texture(gl) },
        uHeads: { value: heads },
        uPlace: { value: [0, 0, 1, 1] },
        uSize: { value: [1, 1] },
        uShows: { value: [0, 0, 1, 1] },
        uTurn: { value: [1, 0] },
        uScatter: { value: 0 },
        uMarked: { value: 0 },
        uGusts: { value: [[0, 0, 0]] },
    };

    const uniforms = {
        ...shared,
        uRamp: { value: DAY_RGB },
        uGradient: { value: [0, 0] },
        uCover: { value: 0 },
        uWisps: { value: 0 },
        uStars: { value: 0 },
        uRise: { value: 0 },
        uHorizon: { value: -1000 },
        uClouds: { value: clouds.texture },
        uNight: { value: 0 },
        uDusk: { value: 0 },
        uSun: { value: [0, 0, 0, 0] },
        uDisk: { value: [1, 0, 0] },
        uMoon: { value: [0, 0, 0] },
        uBlocks: { value: [[0, 0, 0, 0]] },
        uHolds: { value: [0] },
        uVeils: { value: [[0, 0, 0, 0]] },
    };

    const flat = { depthTest: false, depthWrite: false };

    const square = new Geometry(gl, { position: { size: 2, data: new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]) } });

    const [calm, blown] = [false, true].map((isWindy) => {
        const program = new Program(gl, {
            vertex: wordVertex(isWindy),
            fragment: wordFragment(isWindy),
            uniforms: wordUniforms,
            transparent: true,
            cullFace: false,
            ...flat,
        });

        // Where two words overlap there is as much cloud as the thicker one has.
        program.setBlendFunc(gl.ONE, gl.ONE);
        program.setBlendEquation(context.MAX, context.MAX);

        return new Mesh(gl, { mode: gl.TRIANGLE_STRIP, geometry: square, program });
    });

    const screen = new Triangle(gl);

    const [low, high] = [false, true].map(
        (isHigh) =>
            new Mesh(gl, {
                geometry: screen,
                program: new Program(gl, { vertex, fragment: skyFragment(isHigh), uniforms, ...flat }),
            }),
    );

    const farClouds = new Mesh(gl, {
        geometry: screen,
        program: new Program(gl, { vertex, fragment: cloudFragment, uniforms, ...flat }),
    });

    const resize = (columns: number, rows: number, header: number) => {
        renderer.setSize(columns, rows);
        letters.setSize(columns, rows);
        clouds.setSize(Math.ceil(columns / CLOUD_CELLS), Math.ceil(rows / CLOUD_CELLS));
        // OGL sizes the element to its buffer; the stylesheet stretches it over the screen.
        canvas.style.removeProperty('width');
        canvas.style.removeProperty('height');
        shared.uCells.value = [columns, rows];
        shared.uHeader.value = header;
    };

    resize(1, 1, 0);

    /** Words that are out of sight or blown away cost nothing. */
    const isSeen = ({ word, y, scale, scatter }: Spelling) =>
        scatter < 1 && y - WORDS_EDGE * scale < shared.uCells.value[1] && y + (word.height + WORDS_EDGE) * scale > 0;

    const writeLetters = (words: Spelling[], isWindy: boolean) => {
        renderer.bindFramebuffer(letters);
        gl.clear(gl.COLOR_BUFFER_BIT);

        for (const spelling of words) {
            const texture = textures.get(spelling.word);

            if (!texture || !isSeen(spelling)) continue;

            const { word, x, y, scale, scatter, turn = 0 } = spelling;
            const angle = (turn / 180) * Math.PI;
            wordUniforms.uWord.value = texture;
            wordUniforms.uPlace.value = [x, y, scale, word.size];
            wordUniforms.uSize.value = [word.columns, word.rows];
            wordUniforms.uShows.value = word.shows;
            wordUniforms.uTurn.value = [Math.cos(angle), Math.sin(angle)];
            wordUniforms.uScatter.value = scatter;
            wordUniforms.uMarked.value = word.marked ? 1 : 0;
            renderer.render({ scene: isWindy ? blown : calm, target: letters, sort: false, frustumCull: false });
        }
    };

    return {
        resize,
        take,
        render({ seconds, km, rise, horizon, headings, quiet, gusts, dusk, night, sun, moon }) {
            const air = airAt(km);
            const words = headings.flat();

            if (seconds !== shared.uTime.value) {
                shared.uTime.value = seconds;
                heads.image = drawHeads(seconds);
            }

            shared.uQuiet.value = Array.from({ length: QUIET_BOXES }, (_, i) => centred(quiet[i] ?? NOWHERE));

            wordUniforms.uGusts.value = Array.from({ length: GUSTS }, (_, i) => {
                const { x, y, strength } = gusts.at(i) ?? { x: 0, y: 0, strength: 0 };

                return [x, y, strength];
            });

            // Words that hang still while the sky moves past them are the same picture until the next step of time.
            const places = words.map(({ word, x, y, scale, scatter, turn }) => [
                word.width,
                x,
                y,
                scale,
                scatter,
                turn,
            ]);

            const key = JSON.stringify([
                seconds,
                shared.uCells.value,
                shared.uQuiet.value,
                wordUniforms.uGusts.value,
                places,
            ]);

            if (key !== written) writeLetters(words, gusts.length > 0);

            written = key;

            uniforms.uRamp.value = rampAt(dusk);
            uniforms.uGradient.value = [topAt(air, { dusk, night }), air.bottom * (1 - night * 0.62)];
            uniforms.uCover.value = air.cover * (1 - night);
            uniforms.uWisps.value = air.wisps;
            uniforms.uStars.value = Math.max(air.stars, night);
            uniforms.uRise.value = rise;
            uniforms.uHorizon.value = horizon;
            uniforms.uNight.value = night;
            uniforms.uDusk.value = dusk;
            uniforms.uSun.value = [sun.x, sun.y, sun.strength, sun.behind];
            uniforms.uDisk.value = [sun.radius, sun.shown, sun.reddened];
            uniforms.uMoon.value = [moon.x, moon.y, moon.strength];
            uniforms.uBlocks.value = Array.from({ length: BLOCKS }, (_, i) => centred(blockAround(headings[i] ?? [])));
            uniforms.uHolds.value = Array.from({ length: BLOCKS }, (_, i) =>
                Math.max(0, ...(headings[i] ?? []).map(standing)),
            );
            const veils = closestTo(sun, headings.flat().map(inkOf));
            uniforms.uVeils.value = Array.from({ length: VEILS }, (_, i) => centred(veils[i] ?? NOWHERE));
            renderer.render({ scene: farClouds, target: clouds });
            renderer.render({ scene: uniforms.uStars.value > 0 ? high : low });
        },
    };
}

/** The evening at the top of the screen in the shader above, where the sun is behind a heading. */
const EVENING = { deep: [0.06, 0.1, 0.36], bright: [0.48, 0.34, 0.78] };

/** The colour at the top of the screen, which the header paints itself with. */
export const skyColor = (km: number, light: Light, behind: number) => {
    const level = topAt(airAt(km), light);
    const step = Math.max(0, Math.round(level));
    const share = Math.min(1, Math.max(0, (level - 5.5) / 4.5));
    const evening = blend([EVENING.deep], [EVENING.bright], share * share * (3 - 2 * share));
    const [color] = blend([rampAt(light.dusk)[step]], evening, behind * (1 - light.dusk));

    return `rgb(${color.map((channel) => Math.round(channel * 255)).join(' ')})`;
};
