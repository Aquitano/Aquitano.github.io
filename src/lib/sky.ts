import { Mesh, Program, Renderer, Texture, Triangle } from 'ogl';
import type { Box } from './quiet';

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

const fragment = /* glsl */ `#version 300 es
precision highp float;

#define QUIET_BOXES ${QUIET_BOXES}

uniform vec2 uCells;
uniform float uTime;
uniform vec3 uRamp[16];
uniform vec2 uGradient;
uniform float uCover;
uniform vec4 uQuiet[QUIET_BOXES];
uniform float uWisps;
uniform float uStars;
uniform float uRise;
uniform float uHorizon;
uniform sampler2D uFrom;
uniform sampler2D uTo;
uniform vec4 uFromBox;
uniform vec4 uToBox;
uniform bvec2 uSpelled;
uniform vec2 uGrains;
uniform float uSeam;
uniform float uScatter;
uniform float uNight;
uniform float uDusk;
uniform vec4 uSun;

out vec4 color;

float hash(vec2 p) {
    vec3 q = fract(vec3(p.xyx) * 0.1031);
    q += dot(q, q.yzx + 33.33);
    return fract((q.x + q.y) * q.z);
}

float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
        mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
        mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
        f.y
    );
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

float written(sampler2D image, vec4 box, vec2 cell) {
    vec2 uv = (cell - box.xy) / box.zw;
    if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) return 0.0;
    return texture(image, uv).a;
}

// Two headings at once, one above the other.
float words(vec2 cell) {
    float sum = 0.0;
    if (uSpelled.x) sum += written(uFrom, uFromBox, cell);
    if (uSpelled.y) sum += written(uTo, uToBox, cell);
    return sum;
}

float softWords(vec2 cell, float grain) {
    float sum = words(cell) * 2.0;
    for (int i = 0; i < 6; i++) {
        float a = float(i) * 1.0472;
        sum += words(cell + vec2(cos(a), sin(a)) * 1.7 * grain);
    }
    return sum / 8.0;
}

// How close the letters are, from 0 to 1. White clouds make way for them, so that they always stand against blue.
float besideWords(vec2 cell) {
    float sum = 0.0;
    for (int i = 0; i < 8; i++) {
        float a = float(i) * 0.7854;
        sum += words(cell + vec2(cos(a), sin(a)) * (i % 2 == 0 ? 7.0 : 14.0));
    }
    return min(1.0, sum / 3.0);
}

// Where the wind has carried the words: drifting noise, and more of it while they scatter.
vec2 blown(vec2 cell, float grain) {
    vec2 at = cell;
    at.x += (fbm(vec2(cell.x * 0.035 - uTime * 0.06, cell.y * 0.05)) - 0.47) * (3.0 * grain + uScatter * 30.0);
    at.y += (noise(cell * 0.06 + uTime * 0.05) - 0.5) * (1.6 * grain + uScatter * 12.0);
    return at;
}

float puffs(vec2 cell, float grain) {
    return fbm(cell * 0.085 / grain + vec2(-uTime * 0.09, 0.0)) - 0.47;
}

// How much of the last stretch towards the sun is behind letters.
float shadow(vec2 cell, vec2 toSun, float away) {
    float sum = 0.0;
    float reach = min(away, 84.0);
    for (int i = 0; i < 12; i++) sum += words(cell + toSun * reach * (float(i) + bayer(cell)) / 12.0);
    return sum / 12.0;
}

float cumulus(vec2 cell) {
    vec2 p = vec2(cell.x * 0.011 - uTime * 0.006, (cell.y - uRise) * 0.021);
    return fbm(p + fbm(p * 1.7) * 0.35);
}

// Cells between here and the nearest text.
float fromText(vec2 cell) {
    float nearest = 1000.0;
    for (int i = 0; i < QUIET_BOXES; i++) {
        nearest = min(nearest, length(max(abs(cell - uQuiet[i].xy) - uQuiet[i].zw, 0.0)));
    }
    return nearest;
}

void main() {
    // Cells count from the top left, like the page.
    vec2 cell = vec2(gl_FragCoord.x, uCells.y - gl_FragCoord.y);
    float down = cell.y / uCells.y;
    float shade = mix(uGradient.x, uGradient.y, smoothstep(0.0, 1.0, pow(down, 1.35)));
    float clear = fromText(cell);
    float away = distance(cell, uSun.xy);
    vec2 toSun = mix(vec2(0.51, -0.86), (uSun.xy - cell) / max(away, 1.0), uSun.z);
    float near = uSun.z * exp(-max(0.0, away - 60.0) / 130.0);
    // Whatever the sun is behind, from 0 to 1.
    float cloud = 0.0;

    if (uStars > 0.0 && clear > 3.0) {
        vec2 at = vec2(floor(cell.x), floor(cell.y) - floor(uRise * 0.12));
        float pick = hash(at);
        float born = step(0.9972, pick) * step(1.0 - uStars, hash(at + 7.7));
        float twinkle = 0.62 + 0.38 * sin(uTime * (0.6 + hash(at + 3.1) * 1.6) + pick * 900.0);
        shade += born * (4.0 + 11.0 * pow(hash(at + 1.3), 2.0) * twinkle);
    }

    if (uSun.z > 0.0) {
        shade += uSun.z * 1.6 * exp(-away / 62.0);
        shade -= near * (1.0 - uScatter) * shadow(cell, toSun, away) * 3.4;
    }

    if (uWisps > 0.0) {
        // Bands of high cloud, which sink past while the balloon climbs through them.
        vec2 p = vec2(cell.x * 0.0052 - uTime * 0.004, (cell.y - uRise * 0.8) * 0.034 + cell.x * 0.003);
        float wisp = fbm(p + fbm(p * 2.0) * 0.6);
        float band = smoothstep(0.5, 0.74, wisp) * 1.7 + smoothstep(0.62, 0.8, wisp) * 2.6;
        shade += band * uWisps * smoothstep(2.0, 40.0, clear) * smoothstep(20.0, 40.0, cell.y);
    }

    if (uCover > 0.0) {
        float edge = mix(0.86, 0.4, uCover) - 0.22 * smoothstep(0.35, 1.0, down) * step(uCover, 0.5);
        edge += 0.5 * (1.0 - smoothstep(4.0, 34.0, clear));
        edge += 0.4 * besideWords(cell) * (1.0 - uScatter);
        // Clouds thin out before they reach the header's text.
        edge += 0.5 * (1.0 - smoothstep(22.0, 48.0, cell.y));
        float here = cumulus(cell);
        float lit = here - cumulus(cell + toSun * 8.6);
        float body = smoothstep(edge, edge + 0.07, here);
        cloud = body;
        shade = mix(shade, clamp(13.6 + lit * 16.0, 11.4, 15.0), body);
    }

    // The Earth's edge shows from as high up as the stars do.
    if (uHorizon > -200.0 && uStars > 0.0) {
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

    if (uScatter < 1.0) {
        float grain = cell.y < uSeam ? uGrains.y : uGrains.x;
        vec2 at = blown(cell, grain);
        float puff = puffs(at, grain);
        // The noise eats less into small letters, which have less to give.
        float body = softWords(at, grain) + puff * (0.62 * min(1.0, grain + 0.3) + uScatter * 1.5) - uScatter * 1.1;
        // Loose pieces of the words dissolve before they drift behind other text or into the header.
        body -= smoothstep(0.0, 0.12, uScatter) * (1.0 - smoothstep(1.0, 9.0, clear));
        body -= smoothstep(0.0, 0.05, uScatter) * (1.0 - smoothstep(13.0, 21.0, cell.y));
        if (body > 0.4) {
            cloud = 1.0;
            vec2 sun = toSun * 5.1 * grain;
            float slope = words(at - sun) - words(at + sun);
            float relief = puff - puffs(at + sun * 0.7, grain);
            // Close to the sun the lit edges burn out and the far sides fall into shade.
            shade = 14.1 + slope * (2.6 + near * 2.2) + relief * 9.0 - near * 0.7;
            shade = clamp(shade, 11.6 - near * 1.8, 15.0) - uNight * 2.4;
        } else if (body > 0.3) {
            float rim = (body - 0.3) * 9.0;
            cloud = max(cloud, rim);
            shade = mix(shade, 13.4, rim);
        }
    }

    float level = clamp(shade, 0.0, 14.999);
    float upper = step(bayer(cell), fract(level));
    vec3 rgb = uRamp[int(min(15.0, floor(level) + upper))];

    if (uSun.z > 0.0) {
        float disk = clamp(uCells.x * 0.042, 10.0, 27.0);
        float off = away / disk;
        // How far the evening has come because the sun is behind a heading.
        float light = uSun.w;
        float glow = floor(exp(-off * 0.65) * 10.0 + bayer(cell)) * 0.1;
        vec3 amber = vec3(1.0, 0.66, 0.27);
        vec3 gold = vec3(1.0, 0.91, 0.60);
        vec3 pink = vec3(1.0, 0.54, 0.39);
        vec3 evening = mix(vec3(0.06, 0.10, 0.36), vec3(0.48, 0.34, 0.78), smoothstep(5.5, 10.0, level));
        evening = mix(evening, pink, smoothstep(0.24, 0.77, down));
        evening = mix(evening, gold, smoothstep(10.0, 14.0, level));
        vec3 air = mix(rgb, evening, light * (1.0 - uDusk)) + vec3(0.46, 0.24, 0.02) * glow;

        if (off < 1.0) {
            float height = (cell.y - uSun.y) / disk;
            air = mix(vec3(1.0, 1.0, 0.91), gold, step(bayer(cell), height + 0.5 + uDusk * 0.6));
            air = mix(air, amber, step(bayer(cell), height - 0.35 + uDusk * 0.9));
        }

        // Tiny four-point glints travel with the light over the cloud tops.
        vec2 tile = floor(cell / 15.0);
        vec2 place = abs(mod(cell, 15.0) - 7.5);
        float star = max(0.0, sin(uTime * 4.0 + hash(tile) * 31.0)) * 3.8;
        if (min(place.x, place.y) < 0.5 && max(place.x, place.y) < star && hash(tile) < 0.26) {
            air = mix(air, gold, light * (1.0 - smoothstep(1.2, 4.2, off)));
        }

        vec3 lit = mix(vec3(0.74, 0.69, 0.96), vec3(1.0, 0.95, 0.84), smoothstep(11.5, 15.0, level));
        lit = mix(lit, mix(pink, gold, smoothstep(11.8, 15.0, level)), min(1.0, glow * 2.8));
        rgb = mix(rgb, mix(air, mix(rgb, lit, light), cloud), uSun.z);
    }
    color = vec4(rgb, 1.0);
}`;

const NOWHERE: Box = { x: -1000, y: -1000, width: 0, height: 0 };

/**
 * A heading that the clouds spell and where its picture is, in cells. `grain` is the size of the clouds' bumps, so that
 * small letters keep their shape. 1 suits letters 90 cells tall.
 */
type Spelling = { image: HTMLCanvasElement; x: number; y: number; grain: number };

type SkyState = Light & {
    seconds: number;
    km: number;
    /** Cells the view has climbed; clouds move down by this much. */
    rise: number;
    /** Height of the Earth's edge above the bottom of the screen, in cells. */
    horizon: number;
    /** 0 holds the words together, 1 has blown them away. */
    scatter: number;
    /** At most two headings, the lower one first. */
    words: Spelling[];
    /** Where text stands in front of the sky. Clouds and stars keep clear of it. */
    quiet: Box[];
    /** The sun's place in cells. How much of it there is and how far it is behind a heading go from 0 to 1. */
    sun: { x: number; y: number; strength: number; behind: number };
};

export type Sky = {
    resize: (columns: number, rows: number) => void;
    render: (state: SkyState) => void;
};

const boxOf = ({ image, x, y }: Spelling) => [x, y, image.width, image.height];

/** Paints the sky, one canvas pixel per cell. Returns undefined without WebGL 2, where the page keeps its CSS gradient. */
export function createSky(canvas: HTMLCanvasElement): Sky | undefined {
    if (!canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false })) return undefined;

    const renderer = new Renderer({ canvas, dpr: 1, depth: false, autoClear: false });
    const { gl } = renderer;
    const textures = new Map<HTMLCanvasElement, Texture>();
    const blank = new Texture(gl, { generateMipmaps: false, minFilter: gl.LINEAR, flipY: false });

    const textureOf = (image: HTMLCanvasElement) => {
        const known = textures.get(image);

        if (known) return known;

        const texture = new Texture(gl, { image, generateMipmaps: false, minFilter: gl.LINEAR, flipY: false });
        textures.set(image, texture);

        return texture;
    };

    const uniforms = {
        uCells: { value: [1, 1] },
        uTime: { value: 0 },
        uRamp: { value: DAY_RGB },
        uGradient: { value: [0, 0] },
        uCover: { value: 0 },
        uQuiet: { value: [[0, 0, 0, 0]] },
        uWisps: { value: 0 },
        uStars: { value: 0 },
        uRise: { value: 0 },
        uHorizon: { value: -1000 },
        uFrom: { value: blank },
        uTo: { value: blank },
        uFromBox: { value: [0, 0, 1, 1] },
        uToBox: { value: [0, 0, 1, 1] },
        uSpelled: { value: [0, 0] },
        uGrains: { value: [1, 1] },
        uSeam: { value: 0 },
        uScatter: { value: 1 },
        uNight: { value: 0 },
        uDusk: { value: 0 },
        uSun: { value: [0, 0, 0, 0] },
    };

    const mesh = new Mesh(gl, {
        geometry: new Triangle(gl),
        program: new Program(gl, { vertex, fragment, uniforms, depthTest: false, depthWrite: false }),
    });

    const resize = (columns: number, rows: number) => {
        renderer.setSize(columns, rows);
        // OGL sizes the element to its buffer; the stylesheet stretches it over the screen.
        canvas.style.removeProperty('width');
        canvas.style.removeProperty('height');
        uniforms.uCells.value = [columns, rows];
    };

    resize(1, 1);

    return {
        resize,
        render({ seconds, km, rise, horizon, scatter, words, quiet, dusk, night, sun }) {
            const air = airAt(km);
            const [from, to] = words;

            // Every heading is drawn anew after a resize, and the pictures of the old size would pile up.
            for (const [image, texture] of textures) {
                if (words.some((word) => word.image === image)) continue;

                gl.deleteTexture(texture.texture);
                textures.delete(image);
            }

            uniforms.uTime.value = seconds;
            uniforms.uRamp.value = rampAt(dusk);
            uniforms.uGradient.value = [topAt(air, { dusk, night }), air.bottom * (1 - night * 0.62)];
            uniforms.uCover.value = air.cover * (1 - night);
            uniforms.uQuiet.value = Array.from({ length: QUIET_BOXES }, (_, i) => {
                const { x, y, width: across, height: tall } = quiet[i] ?? NOWHERE;

                return [x + across / 2, y + tall / 2, across / 2, tall / 2];
            });
            uniforms.uWisps.value = air.wisps;
            uniforms.uStars.value = Math.max(air.stars, night);
            uniforms.uRise.value = rise;
            uniforms.uHorizon.value = horizon;
            uniforms.uSpelled.value = [from ? 1 : 0, to ? 1 : 0];

            if (from) {
                uniforms.uFrom.value = textureOf(from.image);
                uniforms.uFromBox.value = boxOf(from);
            }

            if (to) {
                uniforms.uTo.value = textureOf(to.image);
                uniforms.uToBox.value = boxOf(to);
            }

            uniforms.uGrains.value = [from?.grain ?? 1, to?.grain ?? 1];
            uniforms.uSeam.value = to ? (to.y + to.image.height + from.y) / 2 : -1000;
            uniforms.uScatter.value = scatter;
            uniforms.uNight.value = night;
            uniforms.uDusk.value = dusk;
            uniforms.uSun.value = [sun.x, sun.y, sun.strength, sun.behind];
            renderer.render({ scene: mesh });
        },
    };
}

/** The ramp colour at the top of the screen, which the header paints itself with. */
export const skyColor = (km: number, light: Light) => RAMP[Math.max(0, Math.round(topAt(airAt(km), light)))];
