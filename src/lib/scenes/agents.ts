import {
    BIRD,
    HEIGHT,
    HOUSE,
    OUTLINE,
    PIECES,
    WIDTH,
    cloudUnder,
    drawAgent,
    drawBasket,
    drawBrief,
    drawHouse,
    drawMe,
    drawOwl,
    drawPaper,
} from './agentsArt';
import { bayer } from '../balloon';
import { clamp, clamp01, interpolate, smooth, type Fill, type Point, type Scene, type Size } from './scene';

type Layout = {
    size: Size;
    /** What stands on the cloud of whoever hands out the work. `surface` is where its feet are. */
    mine: { x: number; surface: number };
    /** The middle of each house, and the top of the cloud below it. */
    houses: Point[];
};

/** Beside each other, and one above the other where the screen is higher than wide. src/lib/data.ts has the labels. */
const LAYOUTS: Record<'wide' | 'upright', Layout> = {
    wide: {
        size: { columns: 318, rows: 98 },
        mine: { x: 2, surface: 73 },
        houses: [
            { x: 186, y: 71 },
            { x: 240, y: 62 },
            { x: 292, y: 74 },
        ],
    },
    upright: {
        size: { columns: 160, rows: 170 },
        mine: { x: 4, surface: 146 },
        houses: [
            { x: 27, y: 58 },
            { x: 80, y: 52 },
            { x: 133, y: 60 },
        ],
    },
};

/** Where everything on that cloud is, from its left end. */
const MINE = { brief: 3, me: 40, balloon: 53, shown: 91, owl: 132, width: 151 };

/**
 * What an agent is doing. It fetches its part of the brief, leaves with it, works at its own house, brings its piece,
 * waits for its turn, shows it, and fits it into the balloon or returns with it and mends it.
 */
type Step =
    | 'home'
    | 'fetches'
    | 'leaves'
    | 'works'
    | 'brings'
    | 'waits'
    | 'shows'
    | 'returns'
    | 'mends'
    | 'fits'
    | 'goes'
    | 'comes';

/** Seconds that each step takes, and what is left of them for visitors who have asked for less motion. */
const TAKES: Record<Step, { full: number; calm: number }> = {
    home: { full: Infinity, calm: Infinity },
    fetches: { full: 0.8, calm: 0 },
    leaves: { full: 1, calm: 0 },
    works: { full: 1.5, calm: 1 },
    brings: { full: 1, calm: 0 },
    waits: { full: Infinity, calm: Infinity },
    shows: { full: 1.5, calm: 1.4 },
    returns: { full: 0.9, calm: 0 },
    mends: { full: 1, calm: 1 },
    fits: { full: 0.55, calm: 0 },
    goes: { full: 0.9, calm: 0 },
    comes: { full: 1.4, calm: 0.8 },
};

/** The seconds by which one agent sets off after the other, and by which its work takes longer. */
const PACES = [
    { late: 0, longer: 0 },
    { late: 0.25, longer: 0.7 },
    { late: 0.5, longer: 1.9 },
];

/** The agent that gets it wrong the first time. */
const ERRS = 1;

/** Seconds until the owl has seen that a piece is broken, and that it takes a piece from the queue to the owl. */
const NOTICES = 0.5;

const STEPS_UP = 0.35;

/** Seconds until the owl says what it thinks of the piece in front of it. */
const JUDGES = 0.55;

/** How far a hit reaches into a piece, and the seconds its shards fall for. */
const DENT = { reach: 3.7, falls: 0.8 };

const LAUNCH_SECONDS = 1.5;

const HOP_SECONDS = 0.9;

type Agent = {
    step: Step;
    since: number;
    /** Where it was when that began. */
    from: Point;
    /** Who has its piece. */
    holder: 'nobody' | 'agent' | 'balloon';
    /** The pixels that are missing in it, by their place in the piece. */
    holes: Set<number>;
    isWrong: boolean;
};

type Shard = Point & { color: string; at: number; aside: number };

/** From the corner of a pigeon to that of the piece in its feet. */
const HOLDS = { x: (BIRD.width - WIDTH) / 2, y: BIRD.stands };

const isStill = (step: Step) => step === 'home' || step === 'works' || step === 'mends';

const isFlawed = ({ holes, isWrong }: Agent) => holes.size > 0 || isWrong;

/** One brief, three agents in houses of their own, and an owl that looks at every piece before it fits into the whole. */
export const createAgents = (calm: boolean, isUpright = false): Scene => {
    const { size, mine, houses } = LAYOUTS[isUpright ? 'upright' : 'wide'];
    const balloon = { x: mine.x + MINE.balloon, y: mine.surface - HEIGHT - 8 };
    const shown = { x: mine.x + MINE.shown, y: mine.surface - 39 };
    const ridges = houses.map(({ x, y }) => ({ x, y: y - HOUSE.height + 3 }));

    const clouds = [
        ...houses.flatMap(({ x, y }, i) => cloudUnder(x, y, HOUSE.width + 9, i * 17)),
        ...cloudUnder(mine.x + MINE.width / 2, mine.surface, MINE.width + 4, 60),
    ];

    const roofOf = (i: number, rows: number): Point => ({
        x: ridges[i].x - (BIRD.width - 1) / 2,
        y: ridges[i].y - BIRD.stands - rows,
    });

    const agents = PIECES.map((_, i): Agent => ({
        step: 'home',
        since: 0,
        from: roofOf(i, 0),
        holder: 'balloon',
        holes: new Set(),
        isWrong: false,
    }));

    let shards: Shard[] = [];
    let launchedAt = -Infinity;
    let wholeAt = -Infinity;
    let sentBack = 0;
    /** Somebody wants to break a piece, and there is none yet. */
    let isPending = false;
    let turn = 0;

    const secondsOf = (i: number, step: Step) => {
        const { full, calm: rests } = TAKES[step];

        if (calm) return rests;

        return full + (step === 'fetches' ? PACES[i].late : step === 'works' ? PACES[i].longer : 0);
    };

    const goalOf = (i: number, step: Step): Point => {
        const { rows, top } = PIECES[i];

        switch (step) {
            case 'fetches':
                return { x: mine.x + MINE.brief + i * 5 - 2, y: mine.surface - 45 - i * 4 };
            case 'brings':
            case 'waits':
                return { x: shown.x - 12 - (2 - i) * 22, y: shown.y - 24 - (i % 2) * 5 };
            case 'shows':
                return shown;
            case 'fits':
            case 'comes':
                return { x: balloon.x - HOLDS.x, y: balloon.y + top - HOLDS.y };
            case 'returns':
            case 'mends':
                return roofOf(i, rows);
            case 'home':
            case 'leaves':
            case 'works':
            case 'goes':
                break;
        }

        return roofOf(i, 0);
    };

    /** How much of its step an agent has behind it, from 0 to 1. */
    const shareOf = (i: number, now: number) => {
        const { step, since } = agents[i];
        const late = calm ? 0 : step === 'fetches' ? PACES[i].late : step === 'comes' ? NOTICES : 0;
        const takes = step === 'shows' && !calm ? STEPS_UP : secondsOf(i, step) - late;

        return takes ? clamp01((now - since - late) / takes) : 1;
    };

    /** Rows of its piece that an agent has built and stands on. */
    const builtBy = (i: number, now: number) => (calm ? 1 : shareOf(i, now)) * PIECES[i].rows;

    const placeOf = (i: number, now: number): Point => {
        const { step, from } = agents[i];

        if (step === 'works') return roofOf(i, Math.ceil(builtBy(i, now)));

        const goal = goalOf(i, step);

        if (isStill(step) || calm) return goal;

        const share = smooth(shareOf(i, now));
        const arc = Math.min(16, Math.hypot(goal.x - from.x, goal.y - from.y) * 0.14);

        return {
            x: interpolate(from.x, goal.x, share),
            y: Math.max(0, interpolate(from.y, goal.y, share) - Math.sin(share * Math.PI) * arc),
        };
    };

    const cornerOf = (i: number, now: number): Point => {
        if (agents[i].holder === 'balloon') return { x: balloon.x, y: balloon.y + PIECES[i].top };

        if (agents[i].step === 'works') return { x: ridges[i].x - (WIDTH - 1) / 2, y: ridges[i].y - PIECES[i].rows };

        const { x, y } = placeOf(i, now);

        return { x: Math.round(x) + HOLDS.x, y: Math.round(y) + HOLDS.y };
    };

    const isWhole = () => agents.every((agent) => agent.holder === 'balloon' && !isFlawed(agent));

    const isRunning = () => agents.some(({ step }) => step !== 'home');

    const go = (i: number, step: Step, at: number) =>
        Object.assign(agents[i], { from: placeOf(i, at), step, since: at });

    /** Knocks a hole into a piece, at a place in it. */
    const dent = (i: number, { x, y }: Point, now: number) => {
        const agent = agents[i];
        const corner = cornerOf(i, now);

        for (const [index, pixel] of PIECES[i].pixels.entries()) {
            if (agent.holes.has(index) || Math.hypot(pixel.x - x, pixel.y - y) > DENT.reach) continue;

            agent.holes.add(index);

            if (index % 3 === 0 && !calm) {
                const color = agent.isWrong ? pixel.wrong : pixel.color;
                shards.push({ x: corner.x + pixel.x, y: corner.y + pixel.y, color, at: now, aside: pixel.x - x });
            }
        }

        if (agent.holder === 'balloon') go(i, 'comes', now);
    };

    const middleOf = (i: number): Point => ({ x: 7 + ((turn * 5) % 13), y: PIECES[i].rows / 2 });

    const judge = (i: number, at: number) => {
        const isBad = isFlawed(agents[i]);

        if (isBad) sentBack++;

        go(i, isBad ? 'returns' : 'fits', at);
        const next = agents.filter(({ step }) => step === 'waits').toSorted((a, b) => a.since - b.since);

        if (next.length) go(agents.indexOf(next[0]), 'shows', at);
    };

    /** What comes after a step that is over. */
    const advance = (i: number, at: number) => {
        const agent = agents[i];

        switch (agent.step) {
            case 'fetches':
                return go(i, 'leaves', at);
            case 'leaves':
                Object.assign(agent, { holder: 'agent', isWrong: i === ERRS });

                return go(i, 'works', at);
            case 'works':
                go(i, 'brings', at);

                if (isPending) dent(i, middleOf(i), at);

                isPending = false;

                return undefined;
            case 'brings':
                return go(i, agents.some(({ step }) => step === 'shows') ? 'waits' : 'shows', at);
            case 'shows':
                return judge(i, at);
            case 'comes':
                agent.holder = 'agent';
                sentBack++;

                return go(i, 'returns', at);
            case 'returns':
                return go(i, 'mends', at);
            case 'mends':
                agent.holes.clear();
                agent.isWrong = false;

                return go(i, 'brings', at);
            case 'fits':
                agent.holder = 'balloon';

                if (isWhole()) wholeAt = at;

                return go(i, 'goes', at);
            case 'home':
            case 'waits':
            case 'goes':
                return go(i, 'home', at);
        }
    };

    /** Lets everything happen that is due, one thing after the other. */
    const settle = (now: number) => {
        shards = shards.filter(({ at }) => now - at < DENT.falls);

        for (;;) {
            const ends = agents.map(({ step, since }, i) => since + secondsOf(i, step));
            const first = Math.min(...ends);

            if (!(first <= now)) return;

            advance(ends.indexOf(first), first);
        }
    };

    const run = (now: number) => {
        if (isRunning()) return;

        launchedAt = now;
        sentBack = 0;

        for (const [i, agent] of agents.entries()) {
            Object.assign(agent, { holder: 'nobody', isWrong: false });
            agent.holes.clear();
            go(i, 'fetches', now);
        }
    };

    /** Breaks the piece at a place in the picture. Everywhere else it hands out the brief. */
    const breakAt = (at: Point, now: number) => {
        const i = agents.findIndex(({ holder }, index) => {
            const { x, y } = cornerOf(index, now);

            return (
                holder !== 'nobody' &&
                at.x >= x - 2 &&
                at.x < x + WIDTH + 2 &&
                at.y >= y &&
                at.y < y + PIECES[index].rows
            );
        });

        if (i < 0) return run(now);

        const { x, y } = cornerOf(i, now);

        if (!isRunning()) sentBack = 0;

        dent(i, { x: clamp(5, WIDTH - 6, at.x - x), y: at.y - y }, now);
    };

    /** Breaks one of the pieces that there are, and rather one that is still in order. */
    const spoil = (now: number) => {
        settle(now);
        turn++;

        if (!isRunning()) sentBack = 0;

        const there = agents.flatMap(({ holder }, i) => (holder === 'nobody' ? [] : [i]));
        const good = there.filter((i) => !isFlawed(agents[i]));
        const from = good.length ? good : there;

        if (from.length) {
            const i = from[turn % from.length];
            dent(i, middleOf(i), now);
        } else {
            isPending = true;
        }
    };

    const drawPiece = (fill: Fill, i: number, now: number) => {
        const { step, holes, isWrong } = agents[i];
        const { rows, pixels } = PIECES[i];
        const corner = cornerOf(i, now);
        const built = step === 'works' ? builtBy(i, now) : rows;
        const mended = step === 'mends' && !calm ? shareOf(i, now) * WIDTH : 0;

        for (const [index, { x, y, color, wrong }] of pixels.entries()) {
            const isMended = x < mended;

            if ((holes.has(index) && !isMended) || rows - 1 - y + x / WIDTH >= built) continue;

            fill(corner.x + x, corner.y + y, 1, 1, isWrong && !isMended ? wrong : color);
        }
    };

    const drawBird = (fill: Fill, i: number, now: number) => {
        const { step, from, since } = agents[i];
        const at = placeOf(i, now);
        const waitsAtHome = step === 'fetches' || step === 'comes' ? shareOf(i, now) === 0 : false;
        const isUp = !isStill(step) && !waitsAtHome;
        const pecks = !calm && (step === 'works' || step === 'mends') && Math.floor((now - since) * 7 + i) % 2 === 0;
        const isAtTheOwl = step === 'shows' || step === 'waits' || step === 'brings';
        const isLeft = isUp ? !isAtTheOwl && goalOf(i, step).x < from.x : ridges[i].x > balloon.x + 20;

        if (step === 'leaves') drawPaper(fill, { x: Math.round(at.x), y: Math.round(at.y) });

        drawAgent(fill, i, at, {
            stands: isUp ? undefined : pecks ? 'down' : 'ahead',
            beat: calm ? 1 : Math.floor(now * 12 + i),
            isLeft: step === 'brings' ? goalOf(i, step).x < from.x : isLeft,
        });
    };

    /** The balloon that was whole before takes off. It is gone before it gets to the upper edge. */
    const drawLaunch = (fill: Fill, now: number) => {
        const age = (now - launchedAt) / LAUNCH_SECONDS;

        if (calm || age >= 1) return;

        const up = Math.round(age * age * (balloon.y + 24));

        const thins: Fill = (x, y, width, height, color) => {
            if (y > 14 || bayer(x, y) < y / 14) fill(x, y, width, height, color);
        };

        for (const { top, pixels } of PIECES)
            for (const { x, y, color } of pixels) thins(balloon.x + x, balloon.y + top + y - up, 1, 1, color);

        drawBasket(thins, balloon.x, balloon.y - up);
    };

    /** What the owl says about the piece in front of it, or about one that broke in the balloon. */
    const verdictAt = (now: number) => {
        const isShown = agents.find(({ step }) => step === 'shows');

        if (isShown && now - isShown.since >= JUDGES) return isFlawed(isShown) ? 'Found a bug' : 'Looks good';

        return agents.some(({ step, since }) => step === 'comes' && now - since >= NOTICES) ? 'Found a bug' : '';
    };

    const isOwlNeeded = () =>
        !isRunning() || agents.some(({ step }) => ['brings', 'waits', 'shows', 'comes', 'fits'].includes(step));

    return {
        size,
        greet: run,
        press: (now, at) => {
            settle(now);

            if (at) breakAt(at, now);
            else run(now);
        },
        spoil,
        isRunning,
        isBusy: (now) => {
            settle(now);

            return isRunning() || now - launchedAt < LAUNCH_SECONDS || now - wholeAt < HOP_SECONDS || shards.length > 0;
        },
        tells: (now) => [verdictAt(now)],
        says: () => {
            const back = sentBack === 1 ? 'one piece' : `${sentBack} pieces`;

            return `${sentBack ? `The reviewer sent ${back} back. ` : ''}All three pieces fit together.`;
        },
        draw: (fill, now) => {
            settle(now);
            const sinceWhole = now - wholeAt;

            const hop =
                !calm && sinceWhole < HOP_SECONDS
                    ? Math.abs(Math.sin((sinceWhole / HOP_SECONDS) * Math.PI * 2)) * 3
                    : 0;

            drawLaunch(fill, now);

            for (const [i, { x, y }] of ridges.entries()) {
                drawHouse(fill, i, x, y, agents[i].step === 'works' || agents[i].step === 'mends');
            }

            drawBrief(fill, mine.x + MINE.brief, mine.surface);
            drawMe(fill, mine.x + MINE.me, mine.surface, Math.round(hop), isWhole());
            drawBasket(fill, balloon.x, balloon.y);

            drawOwl(fill, mine.x + MINE.owl, mine.surface, {
                isAwake: isOwlNeeded(),
                looks: agents.some(({ step }) => step === 'shows' || step === 'comes') ? -1 : 0,
            });

            for (const { x, y, width, color } of clouds) fill(x, y, width, 1, color);

            if (!isWhole()) for (const { x, y } of OUTLINE) fill(balloon.x + x, balloon.y + y, 1, 1, '#bbd6fe');

            for (const [i, { holder }] of agents.entries()) if (holder === 'balloon') drawPiece(fill, i, now);

            for (const [i, { holder }] of agents.entries()) {
                if (holder === 'agent') drawPiece(fill, i, now);

                drawBird(fill, i, now);
            }

            for (const { x, y, color, at, aside } of shards) {
                const age = now - at;
                fill(x + aside * age * 5, y - age * 24 + age ** 2 * 110, 1, 1, color);
            }
        },
    };
};
