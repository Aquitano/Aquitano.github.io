import {
    COLORS,
    STAGE,
    clamp01,
    drawSprite,
    interpolate,
    smooth,
    type Fill,
    type Point,
    type Scene,
    type Way,
} from './scene';

/**
 * Seconds of a request: there, the work, and back again. The call to the provider goes there and back as well, and
 * makes the answer take twice as long for whoever has to wait for it.
 */
const TAKES = { leg: 0.6, works: 0.2, call: 0.7 };

const ANSWERED: Record<Way, number> = {
    after: TAKES.leg * 2 + TAKES.works,
    before: (TAKES.leg * 2 + TAKES.works) * 2,
};

/** Seconds that the queue takes for a call, and that a call needs to get to its place in it. */
const SERVES = 0.8;

const MOVES = 0.35;

/** Seconds for which an answer that has just come is lit. */
const FRESH = 0.25;

const BROWSER = { x: 5, y: 14, width: 46, height: 34 };

const SERVICE = { x: 82, y: 11, units: 10 };

const PROVIDER = { x: 128, y: 57 };

const PLACES = { x: 76, y: 75, pitch: 8, most: 6 };

const CLOCK = { x: 6, y: 98, width: 148 };

const LANE = 28;

const SPRITES = {
    rack: [
        'wwwwwwwwwwwwwwwwwwwwwwwwww',
        'wddddddddddddddddddddddddw',
        'wdppppppppppddddddddddddsw',
        'wddddddddddddddddddddddddw',
    ],
    house: [
        '............ww............',
        '..........wwwwww..........',
        '........wwwwwwwwww........',
        '......wwwwwwwwwwwwww......',
        '....wwwwwwwwwwwwwwwwww....',
        '..wwwwwwwwwwwwwwwwwwwwww..',
        ...Array.from({ length: 5 }, () => '..pddpddpddppppddpddpddp..'),
        '..pppppppppppppppppppppp..',
        ...Array.from({ length: 5 }, () => '..pddpddpddppppddpddpddp..'),
        '..pppppppppppppppppppppp..',
        ...Array.from({ length: 7 }, () => '..ppppppppppddpppppppppp..'),
    ],
};

const KEYS = new Map([
    ['w', COLORS.ink],
    ['p', COLORS.pale],
    ['s', COLORS.soft],
    ['d', COLORS.dark],
]);

const BROWSER_DOOR = { x: BROWSER.x + BROWSER.width, y: LANE };

const SERVICE_DOOR = { x: SERVICE.x - 4, y: LANE };

const PROVIDER_DOOR = { x: PROVIDER.x + 11, y: PROVIDER.y + 20 };

const SERVICE_FOOT = { x: SERVICE.x + 11, y: SERVICE.y + SERVICE.units * 4 + 2 };

type Request = { asked: number; way: Way; served: number };

const move = (fill: Fill, from: Point, to: Point, share: number, color: string, size = 5) => {
    if (share <= 0 || share >= 1) return;

    const gone = smooth(share);
    fill(interpolate(from.x, to.x, gone), interpolate(from.y, to.y, gone), size, size, color);
};

/** Requests get their answer at once, while the calls that nobody waits for take their turn in a queue. */
export const createQueue = (calm: boolean): Scene => {
    let way: Way = 'after';
    let requests: Request[] = [];
    let last: Pick<Request, 'asked' | 'way'> = { asked: -Infinity, way };

    const ask = (now: number) => {
        requests = requests.filter((request) => endOf(request) > now);
        const queued = requests.filter((request) => request.way === 'after');
        const ready = now + TAKES.leg + TAKES.works + MOVES;
        const served = Math.max(ready + 0.9, (queued.at(-1)?.served ?? -Infinity) + SERVES);
        last = { asked: now, way };
        requests.push({ ...last, served });
    };

    const endOf = (request: Request) =>
        request.way === 'after' ? request.served + TAKES.call + 0.2 : request.asked + ANSWERED.before + FRESH + 0.1;

    const waitingAt = (now: number) =>
        requests.filter(
            (request) =>
                request.way === 'after' && now > request.asked + TAKES.leg + TAKES.works && now < request.served,
        );

    const drawRequest = (fill: Fill, request: Request, now: number) => {
        const age = now - request.asked;
        const back = ANSWERED[request.way] - TAKES.leg;
        move(fill, BROWSER_DOOR, SERVICE_DOOR, age / TAKES.leg, COLORS.sign);
        move(fill, SERVICE_DOOR, BROWSER_DOOR, (age - back) / TAKES.leg, COLORS.ink);

        if (request.way === 'before') {
            const starts = TAKES.leg + TAKES.works;
            move(fill, SERVICE_FOOT, PROVIDER_DOOR, (age - starts) / TAKES.call, COLORS.lost);
            move(fill, PROVIDER_DOOR, SERVICE_FOOT, (age - starts - TAKES.call) / TAKES.call, COLORS.lost);

            return;
        }

        const joined = (age - TAKES.leg - TAKES.works) / MOVES;
        const place = waitingAt(now).indexOf(request);

        if (place >= 0) {
            const slot = {
                x: PLACES.x + (PLACES.most - 1 - Math.min(PLACES.most - 1, place)) * PLACES.pitch,
                y: PLACES.y - Math.floor(place / PLACES.most) * 7,
            };

            const share = smooth(clamp01(joined));
            const at = { x: interpolate(SERVICE_FOOT.x, slot.x, share), y: interpolate(SERVICE_FOOT.y, slot.y, share) };
            fill(at.x, at.y, 5, 5, COLORS.lost);
        } else {
            const end = { x: PLACES.x + (PLACES.most - 1) * PLACES.pitch, y: PLACES.y };
            move(fill, end, PROVIDER_DOOR, (now - request.served) / TAKES.call, COLORS.lost);
        }
    };

    const drawBrowser = (fill: Fill, age: number) => {
        const { x, y, width, height } = BROWSER;
        fill(x, y, width, height, COLORS.ink);
        fill(x + 1, y + 5, width - 2, height - 6, COLORS.dark);

        for (let i = 0; i < 3; i++) fill(x + 2 + i * 4, y + 1, 2, 2, COLORS.soft);

        if (age < ANSWERED[last.way]) {
            for (let i = 0; i < 3; i++) {
                const isLit = Math.floor(age * 9) % 3 === i;
                fill(x + 15 + i * 6, y + 17, 4, 4, isLit ? COLORS.sign : COLORS.soft);
            }

            return;
        }

        const isFresh = age - ANSWERED[last.way] < FRESH;
        fill(x + 5, y + 9, 16, 12, isFresh ? COLORS.sign : COLORS.soft);

        for (const [i, wide] of [15, 11, 14].entries()) fill(x + 25, y + 9 + i * 5, wide, 2, COLORS.pale);

        for (const [i, wide] of [35, 28].entries()) fill(x + 5, y + 25 + i * 4, wide, 2, COLORS.pale);
    };

    const drawClock = (fill: Fill, age: number) => {
        const { x, y, width } = CLOCK;
        const share = Math.min(age, ANSWERED[last.way]) / ANSWERED.before;
        fill(x, y, width, 3, 'rgb(3 4 15 / 0.4)');
        fill(x, y, Math.round(width * share), 3, last.way === 'before' ? COLORS.lost : COLORS.sign);
        fill(x + width / 2 - 1, y - 3, 1, 9, COLORS.ink);
    };

    return {
        size: STAGE,
        way: () => way,
        choose: (next, now) => {
            way = next;
            ask(now);
        },
        greet: ask,
        press: ask,
        isBusy: (now) => requests.some((request) => endOf(request) > now),
        tells: (now) => {
            const waiting = waitingAt(now).length;
            const age = calm ? Infinity : now - last.asked;
            const isServing = !calm && requests.some((request) => endOf(request) > now);

            const caption = () => {
                if (age < TAKES.leg) return 'A visitor asks for a page';

                if (last.way === 'before')
                    return age < ANSWERED.before ? 'The page waits for the call' : 'The page had to wait for the call';

                if (age < ANSWERED.after) return 'The call goes into the queue';

                return isServing ? 'The page is there, the call runs later' : 'The page did not wait for the call';
            };

            return [caption(), waiting > 1 ? `${waiting} queued` : '', way === 'after' ? 'Queue' : ''];
        },
        says: () =>
            last.way === 'after'
                ? 'With the queue, the response came after 150 ms, before the provider call ran.'
                : 'Without the queue, the response had to wait for the provider call and took about 300 ms.',
        draw: (fill, now) => {
            const age = calm ? Infinity : now - last.asked;

            for (let x = BROWSER_DOOR.x + 3; x < SERVICE.x - 2; x += 4) fill(x, LANE + 2, 2, 1, COLORS.soft);

            if (way === 'after') {
                for (let y = SERVICE_FOOT.y - 1; y < PLACES.y - 4; y += 4)
                    fill(SERVICE_FOOT.x + 2, y, 1, 2, COLORS.soft);

                fill(PLACES.x - 2, PLACES.y + 6, PLACES.most * PLACES.pitch + 2, 1, COLORS.pale);
                fill(PLACES.x - 2, PLACES.y - 2, 1, 8, COLORS.pale);
            } else {
                // The same way that the call takes there and back
                for (let i = 1; i < 12; i += 1) {
                    const at = i / 12;
                    fill(
                        interpolate(SERVICE_FOOT.x, PROVIDER_DOOR.x, at) + 2,
                        interpolate(SERVICE_FOOT.y, PROVIDER_DOOR.y, at) + 2,
                        1,
                        1,
                        COLORS.soft,
                    );
                }
            }

            drawBrowser(fill, age);

            for (let i = 0; i < SERVICE.units; i++) drawSprite(fill, SPRITES.rack, SERVICE.x, SERVICE.y + i * 4, KEYS);

            fill(SERVICE.x, SERVICE.y + SERVICE.units * 4, 26, 1, COLORS.ink);
            drawSprite(fill, SPRITES.house, PROVIDER.x, PROVIDER.y, KEYS);

            for (const request of calm ? [] : requests) drawRequest(fill, request, now);

            drawClock(fill, age);
        },
    };
};
