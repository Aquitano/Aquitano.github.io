import type { Act } from './acts';
import { bayer } from './balloon';
import { gsap } from './gsap';
import type { Operation } from './operations';
import { isInside, type Box } from './quiet';
import { movedAt, pairUp, type Block, type Way } from './turning';

export type Pixel = { x: number; y: number; color: string };

/** The coloured pixels of an image. `x` counts from its middle and `y` from its top edge. */
export type Art = { pixels: Pixel[]; width: number; height: number };

export async function readArt(image: HTMLImageElement): Promise<Art> {
    await image.decode();
    const canvas = document.createElement('canvas');
    const width = (canvas.width = image.naturalWidth);
    const height = (canvas.height = image.naturalHeight);
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    const pixels: Pixel[] = [];

    if (!ctx) return { pixels, width, height };

    ctx.drawImage(image, 0, 0);
    const { data } = ctx.getImageData(0, 0, width, height);

    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            const [red, green, blue, alpha] = data.subarray((y * width + x) * 4);

            if (alpha >= 128) pixels.push({ x: x - width / 2, y, color: `rgb(${red} ${green} ${blue})` });
        }
    }

    return { pixels, width, height };
}

const ACT_SECONDS = 1.8;

/** What an act or a visitor throws around stays this far away from texts, in CSS pixels. */
const CLEARANCE = 10;

/** The pointer gives white this much of the colour of the sun, within so many CSS pixels. Darker colours take less. */
const SUNSHINE = { color: [255, 206, 92], share: 0.7, reach: 130 };

const lit = new Map<string, string>();

const inSunshine = (color: string) => {
    const known = lit.get(color);

    if (known) return known;

    const channels = (color.match(/\d+/g) ?? []).map(Number);
    const brightness = (channels[0] + channels[1] + channels[2]) / 765;

    const sunny = channels
        .slice(0, 3)
        .map((own, i) => Math.round(gsap.utils.interpolate(own, SUNSHINE.color[i], SUNSHINE.share * brightness ** 2)));

    const sunlit = `rgb(${sunny.join(' ')})`;
    lit.set(color, sunlit);

    return sunlit;
};

/**
 * The column that a rope from above holds a picture by. It meets the picture near its middle and near its top, and on
 * an edge that goes on to both sides, so that it never ends on a single loose pixel.
 */
const ropeColumn = ({ pixels }: Art) => {
    const filled = new Set(pixels.map(({ x, y }) => `${x},${y}`));
    const tops = new Map<number, Pixel>();

    for (const pixel of pixels) {
        const { x, y } = pixel;
        const isEdge = filled.has(`${x - 1},${y}`) && filled.has(`${x + 1},${y}`);

        if (isEdge && y < (tops.get(x)?.y ?? Infinity)) tops.set(x, pixel);
    }

    const depth = ({ x, y }: Pixel) => Math.abs(x + 0.5) + y;
    const hook = [...tops.values()].toSorted((a, b) => depth(a) - depth(b)).at(0);
    const x = hook?.x ?? 0;
    const top = hook?.y ?? 0;

    return { x, top, pixels: pixels.filter((pixel) => pixel.x === x && pixel.y >= top) };
};

export type Cast = {
    art: Art;
    act: Act;
    operation?: Operation;
    /** Starts a picture off the way its act leaves it. */
    played?: boolean;
    /** What has to fit in its place, for pictures that should all have pixels of one size. */
    fits?: { width: number; height: number };
};

/** Where a picture hangs, in CSS pixels: the middle of its top edge and the room below it. */
export type Frame = { x: number; top: number; width: number; height: number };

/** A picture in its frame. */
export type Placed = { index: number; frame: Frame };

type Point = { x: number; y: number };

/** What is around a picture: texts that loose pixels keep off, and the pointer, which shines on the picture. */
export type Surroundings = { clearOf?: Box[]; pointer?: Point };

/** The corner that a picture's own pixels are counted from, and the size of one of them, in CSS pixels. */
type Corner = { left: number; top: number; size: number };

const placeIn = ({ left, top, size }: Corner, { x, y }: Point): Point => ({ x: left + x * size, y: top + y * size });

/** Where a block is with its picture in one of these corners. A loose one is where it says. */
const placeWith =
    (corners: Map<number, Corner>) =>
    ({ index, pixel }: Block) => {
        const corner = corners.get(index);

        return corner ? placeIn(corner, pixel) : pixel;
    };

const secondsNow = () => performance.now() / 1000;

/** What is left between two blocks of a size. */
const gapAt = (size: number) => (size >= 5 ? 1 : 0);

const isSunny = (pointer: Point, { x, y }: Point, pixel: Pixel) =>
    (1 - Math.hypot(pointer.x - x, pointer.y - y) / SUNSHINE.reach) * 1.4 > bayer(Math.floor(pixel.x), pixel.y);

/** Draws the pictures the balloon carries, and turns each of them into the next one. */
export function createCargo(canvas: HTMLCanvasElement, cast: Cast[]) {
    const ctx = canvas.getContext('2d');

    if (!ctx) return undefined;

    const pictures = cast.map(({ art, act, operation, played = false, fits = art }) => ({
        ...art,
        act,
        operation,
        fits,
        rope: ropeColumn(art),
        first: Math.min(...art.pixels.map(({ y }) => y)),
        last: Math.max(...art.pixels.map(({ y }) => y)),
        /** An odd number of pixels has half of one on each side of its middle. */
        half: (art.pixels[0]?.x ?? 0) % 1,
        played,
        /** When its act began. It may be out of sight by the time the act is over. */
        began: -Infinity,
    }));

    /** Every picture at rest as one image for each size it has had, so that thousands of blocks cost no more than one. */
    const prints = new Map<string, HTMLCanvasElement>();

    /** The ways of all blocks between two sets of pictures. */
    const ways = new Map<string, Way[]>();

    /** Every block as it was last drawn on its way, and the ones that a change has begun with. */
    const inAir: { x: number; y: number; side: number; color: string }[] = [];
    let loose: Block[] | undefined;
    let looseWays: Way[] | undefined;
    let scale = 1;
    let isClear = true;

    const resize = () => {
        scale = Math.min(2, window.devicePixelRatio || 1);
        canvas.width = Math.round(canvas.clientWidth * scale);
        canvas.height = Math.round(canvas.clientHeight * scale);
        ways.clear();
        prints.clear();
        looseWays = undefined;
    };

    /** The largest whole number of screen pixels that is not above a size. */
    const wholeSize = (size: number) => Math.max(1, Math.floor(size * scale + 0.001)) / scale;

    const sizeIn = ({ width, height }: Frame, index: number) => {
        const { fits } = pictures[index];

        return wholeSize(Math.min(width / fits.width, height / fits.height));
    };

    const snap = (value: number) => Math.round(value * scale) / scale;

    const rowsOf = (index: number) => pictures[index].last - pictures[index].first + 1;

    const actedFor = (index: number) => (secondsNow() - pictures[index].began) / ACT_SECONDS;

    const isOperating = (index: number) => pictures[index].operation?.isBusy(secondsNow()) ?? false;

    const isActing = (index: number) => actedFor(index) < 1 || isOperating(index);

    /** What a picture draws for each of its pixels right now: what somebody does with it, or its own act. */
    const drawnNow = (index: number) => {
        const { act, operation, played } = pictures[index];
        const now = secondsNow();
        const share = played ? Math.min(1, actedFor(index)) : 0;

        return (pixel: Pixel) => (operation?.isBusy(now) ? operation.show(pixel, now) : act(pixel, share));
    };

    const cornerIn = (frame: Frame, index: number): Corner => {
        const size = sizeIn(frame, index);
        const half = pictures[index].half * size;

        return { size, left: snap(frame.x + half) - half, top: snap(frame.top) };
    };

    const cornersOf = (placed: Placed[]) => new Map(placed.map(({ index, frame }) => [index, cornerIn(frame, index)]));

    const printOf = (index: number, size: number) => {
        const key = `${index} ${size}`;
        const known = prints.get(key);

        if (known) return known;

        const { width, height, pixels } = pictures[index];
        const print = document.createElement('canvas');
        const cell = size * scale;
        const side = (size - gapAt(size)) * scale;
        print.width = width * cell;
        print.height = height * cell;
        const paint = print.getContext('2d');

        for (const { x, y, color } of paint ? pixels : []) {
            if (paint) paint.fillStyle = color;

            paint?.fillRect((x + width / 2) * cell, y * cell, side, side);
        }

        prints.set(key, print);

        return print;
    };

    const drawAtRest = (index: number, corner: Corner, pointer?: Point) => {
        const { left, top, size } = corner;
        const { width, height, pixels } = pictures[index];
        const box = { x: left - (width / 2) * size, y: top, width: width * size, height: height * size };
        ctx.drawImage(printOf(index, size), box.x, box.y, box.width, box.height);

        if (!pointer || !isInside(box, pointer.x, pointer.y, SUNSHINE.reach)) return;

        const side = size - gapAt(size);

        for (const pixel of pixels) {
            const at = placeIn(corner, pixel);

            if (Math.abs(at.y - pointer.y) > SUNSHINE.reach || !isSunny(pointer, at, pixel)) continue;

            ctx.fillStyle = inSunshine(pixel.color);
            ctx.fillRect(at.x, at.y, side, side);
        }
    };

    /** Every block of a picture while it plays, or while somebody plays with it. */
    const drawAlive = (index: number, corner: Corner, { clearOf = [], pointer }: Surroundings) => {
        const drawn = drawnNow(index);
        const side = corner.size - gapAt(corner.size);
        let color = '';

        for (const pixel of pictures[index].pixels) {
            for (const seen of drawn(pixel)) {
                const at = placeIn(corner, seen);

                if (seen.y !== pixel.y && clearOf.some((box) => isInside(box, at.x, at.y, CLEARANCE))) continue;

                const own = pointer && isSunny(pointer, at, pixel) ? inSunshine(seen.color) : seen.color;

                if (own !== color) ctx.fillStyle = color = own;

                ctx.fillRect(at.x, at.y, side, side);
            }
        }
    };

    const blocksOf = (placed: Placed[]): Block[] =>
        placed.flatMap(({ index }) => pictures[index].pixels.map((pixel) => ({ index, pixel })));

    const waysBetween = (from: Placed[], to: Placed[], corners: Map<number, Corner>) => {
        const key = [from, to].map((side) => side.map(({ index }) => index).join()).join(' ');

        const known = ways.get(key) ?? pairUp(blocksOf(from), blocksOf(to), placeWith(corners));

        ways.set(key, known);

        return known;
    };

    resize();

    return {
        resize,
        clear: () => {
            ctx.setTransform(scale, 0, 0, scale, 0, 0);

            // It covers the screen in its own pixels, and an untouched canvas costs the browser nothing.
            if (isClear) return;

            ctx.clearRect(0, 0, canvas.width, canvas.height);
            isClear = true;
        },
        draw: ({ index, frame }: Placed, surroundings: Surroundings = {}) => {
            const corner = cornerIn(frame, index);
            isClear = false;

            if (isActing(index)) drawAlive(index, corner, surroundings);
            else drawAtRest(index, corner, surroundings.pointer);
        },
        /** Takes the blocks as they are in the middle of a change. The next one begins with them. */
        cut: () => {
            loose = inAir.map(({ x, y, side, color }) => ({ index: -1, pixel: { x, y, color }, side }));
            looseWays = undefined;
        },
        /**
         * Draws what is between two sets of pictures when `share` of the change is over. With nothing on one side all
         * blocks come out of `hook`, where the rope ends, or go in there. A change that has cut another one short begins
         * with loose blocks, which have been `carried` along with the rope since then.
         */
        turn: (from: Placed[] | { carried: Point }, to: Placed[], share: number, hook: Point, pointer?: Point) => {
            const carried = 'carried' in from ? from.carried : undefined;
            isClear = false;
            const placed = 'carried' in from ? to : [...from, ...to];
            const corners = cornersOf(placed);

            // Somebody can scroll on while a picture still plays. It turns into the next one from wherever it is.
            const alive = new Map(
                placed.flatMap(({ index }) => (isActing(index) ? [[index, drawnNow(index)] as const] : [])),
            );

            // These are written over for every block. New ones by the thousand in each frame would have to be cleared away.
            const [own, next] = [
                { x: 0, y: 0, side: 1 },
                { x: 0, y: 0, side: 1 },
            ];

            const find = (block: Block | undefined, spot: typeof own) => {
                if (carried && block?.side) {
                    spot.x = block.pixel.x + carried.x;
                    spot.y = block.pixel.y + carried.y;
                    spot.side = block.side;

                    return;
                }

                const corner = block && corners.get(block.index);
                const seen = block && (alive.get(block.index)?.(block.pixel).at(0) ?? block.pixel);
                spot.x = corner && seen ? corner.left + seen.x * corner.size : hook.x;
                spot.y = corner && seen ? corner.top + seen.y * corner.size : hook.y;
                spot.side = corner ? corner.size - gapAt(corner.size) : 1;
            };

            let color = '';
            let count = 0;

            const all =
                'carried' in from
                    ? (looseWays ??= pairUp(loose ?? [], blocksOf(to), placeWith(corners)))
                    : waysBetween(from, to, corners);

            for (const { from: start, to: end, lag, colors } of all) {
                const moved = movedAt(share, lag, carried !== undefined);
                find(start, own);
                find(end, next);
                const x = snap(own.x + (next.x - own.x) * moved);
                const y = snap(own.y + (next.y - own.y) * moved);
                const side = Math.max(1, snap(own.side + (next.side - own.side) * moved));
                const { pixel } = (moved < 0.5 ? (start ?? end) : (end ?? start)) ?? {};
                const shade = colors[Math.round(moved * (colors.length - 1))];
                const seen = pointer && pixel && isSunny(pointer, { x, y }, pixel) ? inSunshine(shade) : shade;

                if (seen !== color) ctx.fillStyle = color = seen;

                ctx.fillRect(x, y, side, side);
                const flying = (inAir[count++] ??= { x, y, side, color: shade });
                flying.x = x;
                flying.y = y;
                flying.side = side;
                flying.color = shade;
            }

            inAir.length = count;
        },
        /** Works out ahead of time what the first frame of a change would otherwise have to wait for. */
        prepare: (from: Placed[], to: Placed[]) => {
            const placed = [...from, ...to];
            const corners = cornersOf(placed);
            waysBetween(from, to, corners);

            for (const { index } of placed) printOf(index, corners.get(index)?.size ?? 1);
        },
        /** Starts the act of a picture, unless it has had it: a picture that is back looks the way its act left it. */
        play: (index: number) => {
            if (!pictures[index].played) Object.assign(pictures[index], { played: true, began: secondsNow() });
        },
        isActing: () => pictures.some((_, index) => isActing(index)),
        isOperating,
        sweeps: (index: number) => pictures[index].operation?.sweeps ?? false,
        /** Does with a picture what there is to do with it, at a place on the screen if somebody has pointed at one. */
        operate: (index: number, frame: Frame, at?: Point) => {
            const { size, left, top } = cornerIn(frame, index);
            Object.assign(pictures[index], { played: true, began: -Infinity });
            pictures[index].operation?.press(secondsNow(), at && { x: (at.x - left) / size, y: (at.y - top) / size });
        },
        /**
         * The places for pictures side by side, as large as all of them fit into `room` with pixels of one size. A single
         * one hangs from the rope that ends at the room's `x`, and several hang around it. The middle of the tallest one
         * is at the height `middle`, where the room allows that.
         */
        hang: (indices: number[], room: Frame, gap: number, middle: number): Frame[] => {
            const across = indices.reduce(
                (sum, index) => sum + (indices.length > 1 ? pictures[index].width : pictures[index].fits.width),
                gap * (indices.length - 1),
            );

            const tallest = Math.max(...indices.map((index) => pictures[index].fits.height));
            const size = wholeSize(Math.min(room.width / across, room.height / tallest));
            const height = Math.max(...indices.map(rowsOf)) * size;
            const top = Math.max(room.top, Math.min(room.top + room.height - height, middle - height / 2));
            let left = room.x - (across * size) / 2;

            return indices.map((index) => {
                const { rope, first, width, fits } = pictures[index];
                const x = indices.length > 1 ? left + (width * size) / 2 : room.x - (rope.x + 0.5) * size;
                left += (width + gap) * size;

                return { x, top: top - first * size, width: fits.width * size, height: fits.height * size };
            });
        },
        /** What can be seen of a picture in its frame, and where a rope from above meets it and goes on below it. */
        placeOf: (index: number, frame: Frame) => {
            const { rope, first, width: across } = pictures[index];
            const size = sizeIn(frame, index);
            const width = across * size;

            const box: Box = {
                x: frame.x - width / 2,
                y: frame.top + first * size,
                width,
                height: rowsOf(index) * size,
            };

            return {
                box,
                rope: {
                    x: frame.x + (rope.x + 0.5) * size,
                    top: frame.top + rope.top * size,
                    bottom: frame.top + (Math.max(rope.top, ...rope.pixels.map(({ y }) => y)) + 1) * size,
                },
            };
        },
        /** Paints below whatever is drawn after it, in CSS pixels. */
        fill: (x: number, y: number, width: number, height: number, color: string) => {
            isClear = false;
            ctx.fillStyle = color;
            ctx.fillRect(x, y, width, height);
        },
    };
}

export type Cargo = NonNullable<ReturnType<typeof createCargo>>;
