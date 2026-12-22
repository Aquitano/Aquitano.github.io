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

const toRgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);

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

const topAt = (air: Air, night: number) => air.top * (1 - night) + night;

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
uniform sampler2D uWords;
uniform vec4 uWordsBox;
uniform float uGrain;
uniform float uScatter;
uniform float uNight;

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

float words(vec2 cell) {
    vec2 uv = (cell - uWordsBox.xy) / uWordsBox.zw;
    if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) return 0.0;
    return texture(uWords, uv).a;
}

float softWords(vec2 cell) {
    float sum = words(cell) * 2.0;
    for (int i = 0; i < 6; i++) {
        float a = float(i) * 1.0472;
        sum += words(cell + vec2(cos(a), sin(a)) * 1.7 * uGrain);
    }
    return sum / 8.0;
}

// Where the wind has carried the words: drifting noise, and more of it while they scatter.
vec2 blown(vec2 cell) {
    vec2 at = cell;
    at.x += (fbm(vec2(cell.x * 0.035 - uTime * 0.06, cell.y * 0.05)) - 0.47) * (3.0 * uGrain + uScatter * 150.0);
    at.y += (noise(cell * 0.06 + uTime * 0.05) - 0.5) * (1.6 * uGrain + uScatter * 60.0);
    return at;
}

float puffs(vec2 cell) {
    return fbm(cell * 0.085 / uGrain + vec2(-uTime * 0.09, 0.0)) - 0.47;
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

    if (uStars > 0.0 && clear > 3.0) {
        vec2 at = vec2(floor(cell.x), floor(cell.y) - floor(uRise * 0.12));
        float pick = hash(at);
        float born = step(0.9972, pick) * step(1.0 - uStars, hash(at + 7.7));
        float twinkle = 0.62 + 0.38 * sin(uTime * (0.6 + hash(at + 3.1) * 1.6) + pick * 900.0);
        shade += born * (4.0 + 11.0 * pow(hash(at + 1.3), 2.0) * twinkle);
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
        // Clouds thin out before they reach the header's text.
        edge += 0.5 * (1.0 - smoothstep(22.0, 48.0, cell.y));
        float here = cumulus(cell);
        float lit = here - cumulus(cell + vec2(5.0, -7.0));
        float body = smoothstep(edge, edge + 0.07, here);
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
        vec2 at = blown(cell);
        float puff = puffs(at);
        float body = softWords(at) + puff * (0.62 + uScatter * 1.5) - uScatter * 1.1;
        // Loose pieces of the words dissolve before they drift behind other text or into the header.
        body -= smoothstep(0.0, 0.12, uScatter) * (1.0 - smoothstep(1.0, 9.0, clear));
        body -= smoothstep(0.0, 0.12, uScatter) * (1.0 - smoothstep(13.0, 21.0, cell.y));
        if (body > 0.4) {
            vec2 sun = vec2(2.6, -4.4) * uGrain;
            float slope = words(at - sun) - words(at + sun);
            float relief = puff - puffs(at + sun * 0.7);
            shade = clamp(14.1 + slope * 2.6 + relief * 9.0, 11.6, 15.0) - uNight * 2.4;
        } else if (body > 0.3) {
            shade = mix(shade, 13.4, (body - 0.3) * 9.0);
        }
    }

    float level = clamp(shade, 0.0, 14.999);
    float upper = step(bayer(cell), fract(level));
    color = vec4(uRamp[int(min(15.0, floor(level) + upper))], 1.0);
}`;

const NOWHERE: Box = { x: -1000, y: -1000, width: 0, height: 0 };

export type SkyState = {
    seconds: number;
    km: number;
    /** Cells the view has climbed; clouds move down by this much. */
    rise: number;
    /** Height of the Earth's edge above the bottom of the screen, in cells. */
    horizon: number;
    /** 0 holds the words together, 1 has blown them away. */
    scatter: number;
    words: { x: number; y: number };
    /** Size of the clouds' bumps, so that small letters keep their shape. 1 suits letters 90 cells tall. */
    grain: number;
    /** Where text stands in front of the sky. Clouds and stars keep clear of it. */
    quiet: Box[];
    /** Night over the hero, for the seasons that need a dark sky. */
    night: number;
};

export type Sky = {
    resize: (columns: number, rows: number) => void;
    write: (words: HTMLCanvasElement) => void;
    render: (state: SkyState) => void;
};

/** Paints the sky, one canvas pixel per cell. Returns undefined without WebGL 2, where the page keeps its CSS gradient. */
export function createSky(canvas: HTMLCanvasElement): Sky | undefined {
    if (!canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false })) return undefined;

    const renderer = new Renderer({ canvas, dpr: 1, depth: false, autoClear: false });
    const { gl } = renderer;
    const words = new Texture(gl, { generateMipmaps: false, minFilter: gl.LINEAR, flipY: false });

    const uniforms = {
        uCells: { value: [1, 1] },
        uTime: { value: 0 },
        uRamp: { value: RAMP.map(toRgb) },
        uGradient: { value: [0, 0] },
        uCover: { value: 0 },
        uQuiet: { value: [[0, 0, 0, 0]] },
        uWisps: { value: 0 },
        uStars: { value: 0 },
        uRise: { value: 0 },
        uHorizon: { value: -1000 },
        uWords: { value: words },
        uWordsBox: { value: [0, 0, 1, 1] },
        uGrain: { value: 1 },
        uScatter: { value: 1 },
        uNight: { value: 0 },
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
        write(image) {
            words.image = image;
            words.needsUpdate = true;
        },
        render({ seconds, km, rise, horizon, scatter, words: at, grain, quiet, night }) {
            const air = airAt(km);
            const width = words.image instanceof HTMLCanvasElement ? words.image.width : 1;
            const height = words.image instanceof HTMLCanvasElement ? words.image.height : 1;
            uniforms.uTime.value = seconds;
            uniforms.uGradient.value = [topAt(air, night), air.bottom * (1 - night * 0.62)];
            uniforms.uCover.value = air.cover * (1 - night);
            uniforms.uQuiet.value = Array.from({ length: QUIET_BOXES }, (_, i) => {
                const { x, y, width: across, height: tall } = quiet[i] ?? NOWHERE;

                return [x + across / 2, y + tall / 2, across / 2, tall / 2];
            });
            uniforms.uWisps.value = air.wisps;
            uniforms.uStars.value = Math.max(air.stars, night);
            uniforms.uRise.value = rise;
            uniforms.uHorizon.value = horizon;
            uniforms.uWordsBox.value = [at.x, at.y, width, height];
            uniforms.uGrain.value = grain;
            uniforms.uScatter.value = scatter;
            uniforms.uNight.value = night;
            renderer.render({ scene: mesh });
        },
    };
}

/** The ramp colour at the top of the screen, which the header paints itself with. */
export const skyColor = (km: number, night: number) => RAMP[Math.round(topAt(airAt(km), night))];
