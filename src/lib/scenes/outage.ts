import {
    COLORS,
    STAGE,
    chanceOf,
    clamp01,
    interpolate,
    smooth,
    type Fill,
    type Point,
    type Scene,
    type Way,
} from './scene';

/** One block for each hundredth of the events that arrive while the systems behind the pipeline are down. */
const EVENTS = 100;

/** The buffer has room for as many blocks as were kept without compaction. A summary of two events takes the room of one. */
const SLOTS = { across: 3, count: 51 };

const KEPT: Record<Way, number> = { before: 51, after: 77 };

/** Seconds that the parts of a test take, one after the other, and the way of a single block. */
const TEST = { clears: 0.3, arrives: 1.9, mends: 0.3, delivers: 0.8, flies: 0.3 };

const MENDS_AT = TEST.clears + TEST.arrives + TEST.flies;

const DELIVERS_AT = MENDS_AT + TEST.mends;

const OVER_AT = DELIVERS_AT + TEST.delivers + TEST.flies;

const BUFFER = { x: 20, y: 13, pitch: 5 };

const ARRIVED = { x: 70, y: 18, pitch: 8, across: 10 };

const GROUND = 98;

const LANE = 5;

const slotAt = (slot: number): Point => ({
    x: BUFFER.x + (slot % SLOTS.across) * BUFFER.pitch,
    y: GROUND - 4 - Math.floor(slot / SLOTS.across) * BUFFER.pitch,
});

const placeOf = (event: number): Point => ({
    x: ARRIVED.x + (event % ARRIVED.across) * ARRIVED.pitch,
    y: GROUND - 7 - Math.floor(event / ARRIVED.across) * ARRIVED.pitch,
});

/** The first events fill the buffer. With compaction the next ones are combined with those that are already there. */
const slotOf = (event: number) => event % SLOTS.count;

const arrivesAt = (event: number) => TEST.clears + (event / EVENTS) * TEST.arrives;

const drawConnection = (fill: Fill, age: number) => {
    const isDown = age > TEST.clears * 0.5 && age < MENDS_AT;
    const apart = isDown ? 4 : 0;
    const [left, right] = [BUFFER.x + SLOTS.across * BUFFER.pitch + 1, ARRIVED.x - 3];
    const middle = Math.round((left + right) / 2);
    fill(left, GROUND - 5, middle - left - apart, 3, isDown ? COLORS.lost : COLORS.pale);
    fill(middle + apart, GROUND - 5, right - middle - apart, 3, isDown ? COLORS.lost : COLORS.pale);

    if (!isDown || Math.floor(age * 9) % 3 === 0) return;

    const spark = Math.floor(age * 18);

    for (let i = 0; i < 3; i++) {
        const at = chanceOf(spark + i);
        fill(middle - 3 + at * 6, GROUND - 11 + chanceOf(spark * 3 + i) * 14, 1, 1, COLORS.sign);
    }
};

const drawBuffer = (fill: Fill) => {
    const width = SLOTS.across * BUFFER.pitch + 1;

    for (let slot = 0; slot < SLOTS.count; slot++) {
        const { x, y } = slotAt(slot);
        fill(x, y, 4, 4, 'rgb(3 4 15 / 0.3)');
    }

    fill(BUFFER.x - 3, BUFFER.y - 2, 1, GROUND - BUFFER.y + 3, COLORS.pale);
    fill(BUFFER.x + width, BUFFER.y - 2, 1, GROUND - BUFFER.y - 5, COLORS.pale);
    fill(BUFFER.x - 3, GROUND, width + 4, 1, COLORS.pale);
};

/** Events pile up in a buffer while the connection is down, and what did not fit is lost. */
export const createOutage = (calm: boolean): Scene => {
    let way: Way = 'after';
    let began = -Infinity;
    /** The events that compaction would have kept are being added to the ones that were. */
    let isMending = false;

    const ageAt = (now: number) => (calm ? Infinity : now - began);

    const drawArrived = (fill: Fill, age: number) => {
        for (let event = 0; event < EVENTS; event++) {
            const { x, y } = placeOf(event);
            fill(x, y, 7, 7, 'rgb(3 4 15 / 0.3)');

            const isLost = event >= KEPT[way];
            const share = (age - DELIVERS_AT - (event / KEPT[way]) * TEST.delivers) / TEST.flies;

            if (isLost && age > MENDS_AT) fill(x + 2, y + 2, 3, 3, COLORS.lost);
            else if (!isLost && share >= 1) fill(x, y, 7, 7, x + y > 160 ? COLORS.ink : '#e6eefe');
        }
    };

    /** An event on its way in, in the buffer, or on its way out of it to the other side. */
    const drawEvent = (fill: Fill, event: number, age: number) => {
        const comes = (age - arrivesAt(event)) / TEST.flies;
        const isKept = event < KEPT[way];
        const slot = slotAt(slotOf(event));
        const top = { x: BUFFER.x + 5, y: LANE };

        if (comes < 0) {
            const x = top.x + comes * 40;

            if (x > -20) fill(x, LANE, 4, 4, COLORS.ink);

            return;
        }

        if (!isKept) {
            const away = chanceOf(event) - 0.62;
            const y = LANE + (comes ** 2 * 26 - comes * 10);

            if (y < 130) fill(top.x + away * comes * 34, y, 4, 4, COLORS.lost);

            return;
        }

        const isSummary = event >= SLOTS.count;
        const leaves = (age - DELIVERS_AT - (event / KEPT[way]) * TEST.delivers) / TEST.flies;

        if (leaves >= 1) return;

        if (leaves > 0) {
            const goal = placeOf(event);
            const share = smooth(leaves);
            const low = Math.sin(share * Math.PI) * 6;
            fill(interpolate(slot.x, goal.x, share), interpolate(slot.y, goal.y, share) + low, 4, 4, COLORS.ink);

            return;
        }

        const fallen = Math.min(1, comes) ** 2;
        const x = interpolate(top.x, slot.x, Math.min(1, comes));

        if (comes >= 1 && isSummary) {
            const flash = comes < 1.6;
            fill(slot.x, slot.y, 4, 4, flash ? COLORS.ink : COLORS.sign);
            fill(slot.x + 1, slot.y + 1, 2, 2, flash ? COLORS.sign : '#ffffff');
        } else {
            fill(x, interpolate(top.y, slot.y, fallen), 4, 4, COLORS.ink);
        }
    };

    const run = (now: number) => {
        began = now;
        isMending = false;
    };

    return {
        size: STAGE,
        way: () => way,
        choose: (next, now) => {
            way = next;
            run(now);
        },
        greet: run,
        press: (now) => {
            if (ageAt(now) >= OVER_AT) run(now);
        },
        mend: (now) => {
            way = 'after';
            isMending = true;
            began = now - DELIVERS_AT - (KEPT.before / KEPT.after) * TEST.delivers;
        },
        isBusy: (now) => ageAt(now) < OVER_AT,
        reads: (now) => {
            const age = ageAt(now);
            const arrived = Math.floor(clamp01((age - TEST.clears) / TEST.arrives) * EVENTS);
            const delivered = Math.floor(clamp01((age - DELIVERS_AT) / TEST.delivers) * KEPT[way]);

            return `${isMending ? delivered : Math.min(KEPT[way], arrived)}%`;
        },
        draw: (fill, now) => {
            const age = ageAt(now);
            drawBuffer(fill);
            drawConnection(fill, age);
            drawArrived(fill, age);

            if (age >= OVER_AT) return;

            for (let event = 0; event < EVENTS; event++) drawEvent(fill, event, age);
        },
    };
};
