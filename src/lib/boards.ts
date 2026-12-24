import { envelopeDrop } from './balloon';
import { way } from './course';
import { gsap, prefersReducedMotion } from './gsap';
import { isWide } from './layout';
import { comeToFocus } from './passing';
import { boxOf, forgetPlaces } from './places';
import { PROBE_HEIGHT, type Rig } from './rig';
import { view } from './view';

type Point = { x: number; y: number };

type Range = { from: number; to: number };

type Rope = { from: Point; to: Point };

/** The stretch of the way up to their stop in which the balloon brings the boards. */
const RISE = { from: 0.4, to: 0.95 };

/** The stretch of the way on in which they fall, and on the way back the one in which they are there again. */
const FALLS = { on: { from: 0.03, to: 0.6 }, back: { from: 0.3, to: 0.8 } };

/** The share of that stretch between the lowest board, which falls first, and the highest. */
const APART = 0.45;

/** Where the ropes between two boards are, as shares of their width. */
const ROPES = [0.12, 0.88];

/** A phone held sideways has no room above the boards, so there the balloon is above the picture. */
const LOW = { screen: 480, room: 2 };

const { clamp, interpolate } = gsap.utils;

const clamp01 = clamp(0, 1);

const shareOf = ({ from, to }: Range, at: number) => clamp01((at - from) / (to - from));

const rises = gsap.parseEase('power2.out');

const falls = gsap.parseEase('power2.in');

/** What is above the balloon, between it and the probe, and below that, in cells. */
const gaps = () => (isWide() ? { above: 3, rope: 5, below: 5 } : { above: 2, rope: 3, below: 3 });

/** The boards with the jobs. They hang below the balloon at their stop, come up with it and fall off as it climbs on. */
export function createBoards(list: HTMLElement, stop: HTMLElement) {
    const boards = [...list.children].filter((board) => board instanceof HTMLElement);
    let placed = '';

    comeToFocus(list, stop);

    /** How far below its place a board is, as a share of its way out of the picture. */
    const fallenAt = (index: number, passed: number) => {
        if (passed <= 0) return 1 - rises(shareOf(RISE, 1 + passed));

        const from = interpolate(FALLS.on.from, FALLS.back.from, way.back);
        const to = interpolate(FALLS.on.to, FALLS.back.to, way.back);
        const waits = ((boards.length - 1 - index) / (boards.length - 1)) * APART;

        return falls(shareOf({ from: waits, to: waits + 1 - APART }, shareOf({ from, to }, passed)));
    };

    return {
        /** Leaves room for a balloon of this size above the boards, and says how it hangs there. */
        carriedBy: (radius: number, cell: number): Omit<Rig, 'x'> => {
            const { above, rope, below } = gaps();
            const hangs = envelopeDrop(radius) + rope + PROBE_HEIGHT + below;
            const room = isWide() && view.height < LOW.screen ? LOW.room : above + radius + hangs;
            document.documentElement.style.setProperty('--train', `${room * cell}px`);
            forgetPlaces();
            // Without motion the boards scroll with their stop.
            const top = boxOf(list).y - (prefersReducedMotion() ? boxOf(stop).y : 0);

            return { y: Math.round(top / cell) - hangs, radius, rope };
        },
        /**
         * Puts the boards where they are at so many stops after their own, `moved` by whoever pulls the balloon, and says
         * where the ropes are that hold them. The first one comes from the probe.
         */
        hang: (passed: number, probe: Point, moved: Point): Rope[] => {
            const isNear = passed > -1 && passed < 1;
            const { x: left, width } = boxOf(list);
            const places = isNear ? boards.map((board) => boxOf(board)) : [];

            const drops = places.map(({ y }, i) => {
                const out = view.height - (passed <= 0 ? places[0].y : y) + 16;

                return Math.round(fallenAt(i, passed) * out + moved.y);
            });

            const state = `${isNear} ${moved.x} ${drops.join(' ')}`;

            if (state !== placed) {
                placed = state;
                list.toggleAttribute('data-hung', isNear);

                for (const [i, drop] of drops.entries()) {
                    boards[i].style.transform = `translate(${Math.round(moved.x)}px, ${drop}px)`;
                }
            }

            return places.flatMap(({ y }, i) => {
                const above = i ? places[i - 1].y + places[i - 1].height + drops[i - 1] : probe.y;
                const hasFallen = passed > 0 && drops[i] > (i ? drops[i - 1] : moved.y) + 1;

                if (hasFallen) return [];

                return (i ? ROPES : [0.5]).map((share) => {
                    const x = left + width * share + moved.x;

                    return { from: { x: i ? x : probe.x, y: above }, to: { x, y: y + drops[i] } };
                });
            });
        },
    };
}
