import { bayer } from './balloon';
import { gsap, prefersReducedMotion } from './gsap';

type Point = { x: number; y: number };

/** The drawings behind the projects, in cells. */
const SIZE = { width: 640, height: 320 };

type Stage = {
    ctx: CanvasRenderingContext2D;
    drawing: HTMLImageElement;
    calm: boolean;
    /** The picture in front of the drawing, which something in it can set off, and where its middle is. */
    operate: () => void;
    middle: () => Point;
};

/** What stands in a drawing and moves. All times are in seconds and all places in the drawing's own cells. */
type Player = {
    touch: (at: Point, now: number) => void;
    /** Somebody has operated the picture in front of it. */
    operated?: (now: number) => void;
    /** Draws everything that is not as it is in the drawing, and says whether that goes on. */
    draw: (now: number) => boolean;
};

type Scene = {
    /** Whether there is something at this place that has an answer. */
    answers: (at: Point) => boolean;
    create: (stage: Stage) => Player;
};

const { clamp, interpolate, random } = gsap.utils;

const clamp01 = clamp(0, 1);

/** A number from 0 to 1 that always belongs to the same thing. */
const chanceOf = (i: number, salt = 0) => Math.abs((Math.sin(i * 12.9898 + salt * 78.233) * 43758.5453) % 1);

/** The colours in a part of a drawing, each as one number. Outside of it there is none. */
const colorsIn = (drawing: HTMLImageElement, left: number, top: number, width: number, height: number) => {
    const canvas = Object.assign(document.createElement('canvas'), { width, height });
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx?.drawImage(drawing, -left, -top);
    const data = ctx?.getImageData(0, 0, width, height).data ?? [];

    return (x: number, y: number) => {
        const i = ((y - top) * width + x - left) * 4;
        const isInside = x >= left && y >= top && x < left + width && y < top + height;

        return isInside ? (data[i] << 16) | (data[i + 1] << 8) | data[i + 2] : undefined;
    };
};

const PANE = { width: 3, height: 4 };

const DARK = 0x0d2f36;

const LAMPS = [0x4fd1c5, 0xffb84d, 0xffd76a];

const hexOf = (color: number) => `#${color.toString(16).padStart(6, '0')}`;

/** Where the houses in front begin, and how far from a window somebody can click. */
const STREET = { from: 246 };

type Pane = Point & {
    color: number;
    /** How far up it is among the windows above each other, from 0 to 1. */
    high: number;
};

/** The windows of the houses in front, which are the only things in the drawing that have these colours. */
const panesIn = (drawing: HTMLImageElement): Pane[] => {
    const { width, height } = SIZE;
    const colorAt = colorsIn(drawing, 0, STREET.from, width, height - STREET.from);
    const colors = new Set<number | undefined>([DARK, ...LAMPS]);
    const isPane = (x: number, y: number) => colors.has(colorAt(x, y));
    const panes: Pane[] = [];

    for (let y = STREET.from; y <= height - PANE.height; y++) {
        for (let x = 0; x <= width - PANE.width; x++) {
            const isCorner = isPane(x, y) && !isPane(x - 1, y) && !isPane(x, y - 1);

            if (isCorner && isPane(x + 2, y) && isPane(x, y + 3) && isPane(x + 2, y + 3))
                panes.push({ x, y, color: colorAt(x, y) ?? DARK, high: 0 });
        }
    }

    for (const pane of panes) {
        const column = panes.filter(({ x }) => x === pane.x);
        pane.high = (column.length - column.indexOf(pane)) / column.length;
    }

    return panes;
};

/** As long as the bars in front take. */
const DANCE = { lasts: 2.4, perSecond: 12 };

/** A click turns the lamp in a window on or off, and the whole street plays along with the music. */
const city: Scene = {
    answers: ({ y }) => y >= STREET.from,
    create: ({ ctx, drawing, calm }) => {
        const panes = panesIn(drawing);
        const changed = new Map<Pane, { color: number; isHome: boolean }>();
        let danced = -Infinity;

        const fillAll = (color: number, those: Pane[]) => {
            ctx.fillStyle = hexOf(color);

            for (const { x, y } of those) ctx.fillRect(x, y, PANE.width, PANE.height);
        };

        /** A head and shoulders in front of the lamp. */
        const drawSomebody = ({ x, y }: Pane) => {
            ctx.fillStyle = hexOf(DARK);
            ctx.fillRect(x + 1, y + 1, 1, 1);
            ctx.fillRect(x, y + 2, PANE.width, PANE.height - 2);
        };

        const dance = (age: number) => {
            const settles = Math.min(1, age * 5, (DANCE.lasts - age) * 4);

            const isOn = ({ x, high }: Pane) =>
                high <= Math.abs(Math.sin(age * (5 + (x % 5) * 1.3) + x * 0.61)) * settles;

            fillAll(DARK, panes);

            for (const [i, lamp] of LAMPS.entries())
                fillAll(
                    lamp,
                    panes.filter((pane) => Math.min(2, Math.floor(pane.high * 3)) === i && isOn(pane)),
                );
        };

        return {
            touch: (at) => {
                const away = ({ x, y }: Pane) => Math.hypot(at.x - x - PANE.width / 2, at.y - y - PANE.height / 2);

                const pane = panes.toSorted((a, b) => away(a) - away(b)).at(0);

                if (!pane) return;

                const isOn = (changed.get(pane)?.color ?? pane.color) !== DARK;
                changed.set(pane, { color: isOn ? DARK : random(LAMPS), isHome: !isOn && Math.random() < 0.3 });
            },
            operated: (now) => (danced = calm ? -Infinity : now),
            draw: (now) => {
                const age = Math.floor((now - danced) * DANCE.perSecond) / DANCE.perSecond;

                if (age < DANCE.lasts) {
                    dance(age);

                    return true;
                }

                for (const [pane, { color, isHome }] of changed) {
                    fillAll(color, [pane]);

                    if (isHome) drawSomebody(pane);
                }

                return false;
            },
        };
    },
};

const BLOCK = 12;

/** The blocks in the air, and the sky beside each group of them, which shows below a block that somebody has hit. */
const BLOCKS = [
    { x: 30, y: 206, sky: 16 },
    { x: 42, y: 206, sky: 16, pays: true },
    { x: 54, y: 206, sky: 16 },
    { x: 128, y: 216, sky: 114 },
    { x: 140, y: 216, sky: 114, pays: true },
    { x: 234, y: 200, sky: 220 },
    { x: 246, y: 200, sky: 220, pays: true },
    { x: 404, y: 216, sky: 390 },
    { x: 416, y: 216, sky: 390, pays: true },
    { x: 560, y: 190, sky: 546 },
    { x: 572, y: 190, sky: 546, pays: true },
    { x: 584, y: 190, sky: 546 },
];

const blockAt = ({ x, y }: Point) =>
    BLOCKS.find((block) => x > block.x - 2 && x < block.x + BLOCK + 2 && y > block.y - 3 && y < block.y + BLOCK + 3);

const BUMP = { lasts: 0.24, high: 5 };

/** A coin comes out of its block, hangs there for a moment and flies into the large one. */
const COIN = { rises: 0.34, high: 24, waits: 0.1, flies: 0.5, most: 8 };

const COIN_TURNS = [
    ['..yyy..', '.ywyyo.', 'ywyyyyo', 'ywyooyo', 'ywyooyo', 'ywyooyo', 'yyyyyyo', '.yyyyo.', '..ooo..'],
    ['..yy..', '.ywyo.', '.ywyo.', '.ywoo.', '.ywoo.', '.ywoo.', '.yyyo.', '.yyyo.', '..oo..'],
    ['..w..', '..y..', '..y..', '..y..', '..y..', '..y..', '..y..', '..y..', '..o..'],
    ['..yy..', '.ywyo.', '.ywyo.', '.ywoo.', '.ywoo.', '.ywoo.', '.yyyo.', '.yyyo.', '..oo..'],
];

const COIN_COLORS = new Map([
    ['y', '#ffd75e'],
    ['w', '#fff6cf'],
    ['o', '#c98f3a'],
]);

/** Somebody hits a block from below, and what comes out of it goes to the coin in front, which spins for it. */
const blocks: Scene = {
    answers: (at) => {
        const block = blockAt(at);

        // Without motion the others have nothing to show.
        return block !== undefined && (block.pays === true || !prefersReducedMotion());
    },
    create: ({ ctx, drawing, calm, operate, middle }) => {
        const hits = new Map<(typeof BLOCKS)[number], number>();
        let coins: { from: Point; to: Point; began: number }[] = [];
        const lasts = COIN.rises + COIN.waits + COIN.flies;

        const drawCoin = ({ x, y }: Point, turn: number) => {
            const rows = COIN_TURNS[Math.floor(turn) % COIN_TURNS.length];

            for (const [j, row] of rows.entries()) {
                for (const [i, key] of Array.from(row).entries()) {
                    const color = COIN_COLORS.get(key);

                    if (!color) continue;

                    ctx.fillStyle = color;
                    ctx.fillRect(Math.round(x - row.length / 2) + i, Math.round(y - rows.length / 2) + j, 1, 1);
                }
            }
        };

        return {
            touch: (at, now) => {
                const block = blockAt(at);

                if (!block) return;

                hits.set(block, now);

                if (block.pays && coins.length < COIN.most)
                    coins.push({ from: { x: block.x + BLOCK / 2, y: block.y - 2 }, to: middle(), began: now });
            },
            draw: (now) => {
                const landed = coins.filter(({ began }) => now - began >= lasts);
                coins = coins.filter(({ began }) => now - began < lasts);

                if (landed.length && !calm) operate();

                for (const { from, to, began } of coins) {
                    const age = now - began;
                    const risen = 1 - (1 - clamp01(age / COIN.rises)) ** 2;
                    const above = { x: from.x, y: from.y - (calm ? 6 : risen * COIN.high) };
                    const flown = calm ? 0 : clamp01((age - COIN.rises - COIN.waits) / COIN.flies) ** 1.6;

                    drawCoin(
                        {
                            x: interpolate(above.x, to.x, flown),
                            y: interpolate(above.y, to.y, flown) - Math.sin(flown * Math.PI) * 26,
                        },
                        calm ? 0 : age * 14,
                    );
                }

                for (const [block, began] of hits) {
                    const share = (now - began) / BUMP.lasts;

                    if (share >= 1 || calm) {
                        hits.delete(block);
                        continue;
                    }

                    const { x, y, sky } = block;
                    const high = Math.round(Math.sin(share * Math.PI) * BUMP.high);
                    ctx.drawImage(drawing, sky, y, BLOCK, BLOCK, x, y, BLOCK, BLOCK);
                    ctx.drawImage(drawing, x, y, BLOCK, BLOCK, x, y - high, BLOCK, BLOCK);
                }

                return coins.length > 0 || hits.size > 0;
            },
        };
    },
};

/** The bottom of the valley where the light comes from, and the highest row of the mountains. */
const VENT = { x: 360, y: 245, peaks: 184 };

const ERUPTION = { lasts: 2.8, quakes: 0.85, shakes: 0.35, drops: 120 };

/** What the fire lights up: the evening sky in the valley and the edges of the mountains, and how far away. */
const LIT = [
    { colors: [0xb9533c, 0x753248, 0xf08a3c], reach: 46 },
    { colors: [0x8d4a44], reach: 120 },
];

const LAVA = ['#fff3c4', '#ffd76a', '#ff9d3c', '#f0581f', '#a8321c'];

const SMOKE = ['#3a1c38', '#4a2740', '#5d3048'];

const litBy = (drawing: HTMLImageElement) => {
    const { reach } = LIT[1];
    const [left, top] = [VENT.x - reach, VENT.peaks];
    const colorAt = colorsIn(drawing, left, top, reach * 2, SIZE.height - top);

    return Array.from({ length: reach * 2 * (SIZE.height - top) }, (_, i) => ({
        x: left + (i % (reach * 2)),
        y: top + Math.floor(i / (reach * 2)),
    })).flatMap(({ x, y }) => {
        const color = colorAt(x, y);
        const kind = LIT.find(({ colors }) => color !== undefined && colors.includes(color));
        const near = kind ? 1 - Math.hypot(x - VENT.x, y - VENT.y) / kind.reach : 0;

        return near > 0 ? [{ x, y, near }] : [];
    });
};

/** The valley is a volcano. When it goes off the ground shakes, and with it the can. */
const volcano: Scene = {
    answers: ({ y }) => y > VENT.peaks + 8,
    create: ({ ctx, drawing, calm, operate }) => {
        let began = -Infinity;
        let hasShaken = true;

        const fill = (x: number, y: number, side: number, color: string) => {
            ctx.fillStyle = color;
            ctx.fillRect(Math.round(x), Math.round(y), side, side);
        };

        const lit = litBy(drawing);

        const glow = (strength: number) => {
            for (const { x, y, near } of lit)
                if (near * strength > bayer(x, y) * 0.8) fill(x, y, 1, LAVA[near > 0.8 ? 1 : near > 0.55 ? 2 : 3]);
        };

        const smoke = (age: number) => {
            for (let i = 0; i < 9; i++) {
                const own = (age - 0.2 - i * 0.16) / 1.5;

                if (own <= 0 || own >= 1) continue;

                const radius = 3 + own * 12;
                const x = VENT.x + (chanceOf(i, 3) - 0.35) * 34 * own;
                const y = VENT.y - 8 - (1 - (1 - own) ** 2) * 74;

                for (let dy = -radius; dy <= radius; dy++) {
                    for (let dx = -radius; dx <= radius; dx++) {
                        if (
                            Math.hypot(dx, dy) > radius ||
                            bayer(Math.round(x + dx), Math.round(y + dy)) > (1 - own) * 1.6
                        )
                            continue;

                        fill(x + dx, y + dy, 1, SMOKE[dx - dy > radius * 0.5 ? 2 : dy > 0 ? 0 : 1]);
                    }
                }
            }
        };

        const throwLava = (age: number) => {
            for (let i = 0; i < ERUPTION.drops; i++) {
                const flown = age - 0.12 - (i / ERUPTION.drops) * 1.5;
                const lasts = 1 + chanceOf(i) * 0.4;

                if (flown <= 0 || flown >= lasts) continue;

                const share = flown / lasts;

                fill(
                    VENT.x + (chanceOf(i, 1) - 0.5) * 96 * flown,
                    VENT.y - (96 + chanceOf(i, 2) * 72) * flown + 110 * flown ** 2,
                    share < 0.6 && i % 3 ? 2 : 1,
                    LAVA[Math.floor(share * LAVA.length)],
                );
            }
        };

        return {
            touch: (_, now) => {
                if (now - began < ERUPTION.lasts) return;

                began = now;
                hasShaken = calm;
            },
            draw: (now) => {
                const age = now - began;

                if (age >= ERUPTION.lasts) return false;

                if (calm) {
                    glow(0.9);

                    return true;
                }

                if (age < ERUPTION.quakes) {
                    const { width, height } = SIZE;
                    const tall = height - VENT.peaks;
                    const aside = Math.round(Math.sin(age * 58) * 1.9 * (1 - age / ERUPTION.quakes));
                    ctx.drawImage(drawing, 0, VENT.peaks, width, tall, aside, VENT.peaks, width, tall);
                }

                if (age > ERUPTION.shakes && !hasShaken) {
                    hasShaken = true;
                    operate();
                }

                glow(Math.min(1, age * 6, (ERUPTION.lasts - age) * 1.4) * (0.85 + Math.sin(age * 31) * 0.1));
                smoke(age);
                throwLava(age);

                return true;
            },
        };
    },
};

const SCENES = new Map([
    ['chill-flow', city],
    ['bettergaming', blocks],
    ['griffin-energy', volcano],
]);

type Open = { ctx: CanvasRenderingContext2D; player: Player };

const opened = new Map<HTMLElement, Promise<Open | undefined>>();

/** The corner of the drawing on the screen. It hangs from the lower edge of its card, as Projects.astro has it. */
const cornerOf = (card: HTMLElement) => {
    const { left, bottom, width } = card.getBoundingClientRect();
    const style = getComputedStyle(card);
    const cell = parseFloat(style.backgroundSize) / SIZE.width;
    const sinks = parseFloat(style.getPropertyValue('--sinks'));

    return { cell, left: left + width / 2 - (SIZE.width / 2) * cell, top: bottom + sinks - SIZE.height * cell };
};

const open = async (card: HTMLElement, { create }: Scene): Promise<Open | undefined> => {
    const drawing = new Image();
    drawing.src = card.dataset.drawing ?? '';
    await drawing.decode();
    const canvas = Object.assign(document.createElement('canvas'), { ...SIZE, className: 'scenery pixels' });
    canvas.setAttribute('aria-hidden', 'true');
    const ctx = canvas.getContext('2d');
    const picture = card.querySelector<HTMLElement>('[data-operate]');

    if (!ctx) return undefined;

    card.prepend(canvas);

    const middle = () => {
        const { cell, left, top } = cornerOf(card);
        const box = (card.querySelector('[data-toy-stand]') ?? card).getBoundingClientRect();

        return { x: (box.left + box.width / 2 - left) / cell, y: (box.top + box.height / 2 - top) / cell };
    };

    const operate = () => {
        if (picture && !picture.hasAttribute('data-busy')) picture.click();
    };

    return { ctx, player: create({ ctx, drawing, calm: prefersReducedMotion(), operate, middle }) };
};

const playing = new Set<Open>();

const FRAMES_PER_SECOND = 30;

let lastFrame = 0;

const play = (now: number) => {
    const frame = Math.floor(now * FRAMES_PER_SECOND);

    if (frame === lastFrame) return;

    lastFrame = frame;

    for (const scene of playing) {
        scene.ctx.clearRect(0, 0, SIZE.width, SIZE.height);

        if (!scene.player.draw(now)) playing.delete(scene);
    }

    if (!playing.size) gsap.ticker.remove(play);
};

const letAct = async (card: HTMLElement, scene: Scene, act: (player: Player, now: number) => void) => {
    const opens = opened.get(card) ?? open(card, scene);
    opened.set(card, opens);
    const ready = await opens;

    if (!ready) return;

    act(ready.player, gsap.ticker.time);
    playing.add(ready);
    gsap.ticker.add(play);
};

/** Lets what is drawn behind a project answer at a place on the screen, and says whether there is anything. */
export function touchScenery(target: Element, { x, y }: Point) {
    const card = target.closest<HTMLElement>('[data-card]');
    const scene = SCENES.get(card?.dataset.card ?? '');

    if (!card || !scene) return false;

    const { cell, left, top } = cornerOf(card);
    const at = { x: (x - left) / cell, y: (y - top) / cell };

    if (!scene.answers(at)) return false;

    letAct(card, scene, (player, now) => player.touch(at, now)).catch(() => {});

    return true;
}

/** Some of the drawings take part when somebody operates the picture in front of them. */
export function letSceneryPlayAlong() {
    for (const card of document.querySelectorAll<HTMLElement>('[data-card]')) {
        const scene = SCENES.get(card.dataset.card ?? '');

        if (scene !== city) continue;

        card.querySelector('[data-operate]')?.addEventListener('click', () => {
            letAct(card, scene, (player, now) => player.operated?.(now)).catch(() => {});
        });
    }
}
