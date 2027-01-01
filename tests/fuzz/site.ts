/*
 * What is true of the site at every moment, whatever somebody does. Bombadil does something at random, looks at the page and
 * checks all of it: `bun run fuzz` while `bun run preview` shows the build. Everything exported here is a property or
 * something to do.
 */
import { always, eventually, next, now } from '@antithesishq/bombadil';
import { isAction } from '@antithesishq/bombadil/actions';
import { actions, extract, getFingerprint, weighted, type Action } from '@antithesishq/bombadil/browser';
import {
    clicks,
    hovers,
    lastAction,
    navigation,
    scroll,
    viewports,
} from '@antithesishq/bombadil/browser/defaults/actions';

export {
    noConsoleErrors,
    noHttpErrorCodes,
    noUncaughtExceptions,
    noUnhandledPromiseRejections,
} from '@antithesishq/bombadil/browser/defaults';

const KEYS = {
    escape: 27,
    tab: 9,
    enter: 13,
    space: 32,
    pageDown: 34,
    end: 35,
    home: 36,
    left: 37,
    right: 39,
    g: 71,
    j: 74,
    k: 75,
    x: 88,
    question: 191,
};

const pressed = (action: Action | null, code: number) =>
    action !== null && isAction(action, 'PressKey') && action.PressKey.code === code;

/** What somebody has clicked on is called, or nothing if they did something else. */
const clicked = (action: Action | null) =>
    action !== null && isAction(action, 'Click') ? action.Click.fingerprint : undefined;

/* What the page looks like */

const page = extract(({ document, window }) => ({
    path: window.location.pathname,
    width: window.innerWidth,
    height: window.innerHeight,
    y: Math.round(window.scrollY),
    isWider: document.documentElement.scrollWidth - window.innerWidth,
    at: Date.now(),
}));

export const nothingIsWiderThanTheScreen = always(() => page.current.isWider <= 0);

/* Projects */

const names = extract(({ document, window }) =>
    [...document.querySelectorAll('.card .title')].map((title) => ({
        name: title.textContent.trim(),
        size: parseFloat(window.getComputedStyle(title).fontSize),
    })),
);

export const everyProjectNameCanBeRead = always(() => names.current.every(({ size }) => size >= 12));

/** A drawing is an image until its canvas takes its place, and one of them is always there. */
const missing = extract(({ document, window }) => {
    const isSeen = (element: Element | null) => element && window.getComputedStyle(element).visibility === 'visible';

    const tiles = [...document.querySelectorAll<HTMLElement>('[data-toy]')].flatMap((toy) =>
        toy.hasAttribute('data-ready') || isSeen(toy.querySelector('img')) ? [] : [toy.dataset.toy ?? ''],
    );

    const head = document.querySelector('[data-detail-head]');
    const art = head?.querySelector('[data-project-art]') ?? null;
    const canvas = head?.querySelector('canvas') ?? null;
    const isStaged = canvas && window.getComputedStyle(canvas).display !== 'none' && canvas.width > 1;

    return art && !isSeen(art) && !isStaged ? [...tiles, 'case study'] : tiles;
});

export const everyDrawingIsThere = always(() => missing.current.length === 0);

const flight = extract(({ document }) => ({
    isOn: document.documentElement.dataset.flight !== undefined,
    named: document.querySelectorAll('[style*="view-transition-name: project"]').length,
}));

export const everyFlightLands = always(
    now(() => flight.current.isOn || flight.current.named > 0).implies(
        eventually(() => !flight.current.isOn && flight.current.named === 0).within(8, 'seconds'),
    ),
);

/** Only those in sight, because a drawing that nobody sees waits until somebody does. */
const games = extract(({ document, window }) =>
    [...document.querySelectorAll<HTMLElement>('[data-operate][data-busy]')].flatMap((game) => {
        const { left, top, right, bottom } = game.getBoundingClientRect();
        const hasFocus = game === document.activeElement;

        return bottom > 0 && top < window.innerHeight ? [{ left, top, right, bottom, hasFocus }] : [];
    }),
);

/** Whoever plays on while a game still runs makes it start over. */
const playsOn = () => {
    const action = lastAction.current;

    if (action === null) return false;

    const isOnGame = ({ x, y }: { x: number; y: number }) =>
        games.current.some(({ left, top, right, bottom }) => x >= left && x <= right && y >= top && y <= bottom);

    if (isAction(action, 'Click')) return isOnGame(action.Click.point);

    if (isAction(action, 'MouseDrag')) return isOnGame(action.MouseDrag.from) || isOnGame(action.MouseDrag.to);

    return isAction(action, 'PressKey') && games.current.some(({ hasFocus }) => hasFocus);
};

export const everyGameEnds = always(
    now(() => games.current.length > 0).implies(
        eventually(() => games.current.length === 0 || playsOn()).within(20, 'seconds'),
    ),
);

/* Switches */

const switches = extract(({ document, window }) => {
    const stateOf = (selector: string, attribute: string) =>
        document.querySelector(selector)?.getAttribute(attribute) ?? null;

    return {
        sounds: stateOf('[data-sounds]', 'aria-checked'),
        shortcuts: stateOf('[data-kbd-toggle]', 'aria-checked'),
        savedSounds: window.localStorage.getItem('sounds'),
        savedShortcuts: window.localStorage.getItem('kbd-shortcuts'),
    };
});

export const theSoundSwitchShowsWhatIsRemembered = always(
    () =>
        switches.current.sounds === null ||
        (switches.current.sounds === 'false') === (switches.current.savedSounds === 'off'),
);

export const theShortcutSwitchShowsWhatIsRemembered = always(
    () =>
        switches.current.shortcuts === null ||
        (switches.current.shortcuts === 'false') === (switches.current.savedShortcuts === 'off'),
);

/* What opens on top of the page */

const layers = extract(({ document }) => ({
    dialog: document.querySelector('dialog[open]') !== null,
    menu: document.querySelector('#menu:popover-open') !== null,
}));

export const escapeClosesWhatIsOpen = always(
    now(() => pressed(lastAction.current, KEYS.escape)).implies(() => !layers.current.dialog && !layers.current.menu),
);

export const thePageStaysStillBehindTheDialog = always(
    now(() => {
        const { dialog } = layers.current;
        const { y, path, width, height } = page.current;

        return next(
            now(
                () =>
                    dialog &&
                    layers.current.dialog &&
                    // The browser goes where it was before, whatever is open.
                    lastAction.current !== 'Back' &&
                    lastAction.current !== 'Forward' &&
                    page.current.path === path &&
                    page.current.width === width &&
                    page.current.height === height,
            ).implies(() => Math.abs(page.current.y - y) <= 2),
        );
    }),
);

/* Ways around the page */

/** Where the focus is, the places that j and k go to, and how far a place that the address names is from the top. */
const place = extract(({ document, window }) => {
    const stops = [...document.querySelectorAll('[data-stop]')];
    const focused = document.activeElement;
    const box = focused && focused !== document.body ? focused.getBoundingClientRect() : null;
    const target = window.location.hash ? document.getElementById(window.location.hash.slice(1)) : null;
    const atX = box ? box.x + box.width / 2 : 0;
    const atY = box ? box.y + box.height / 2 : 0;
    const onTop = box ? document.elementFromPoint(atX, atY) : null;

    return {
        stop: focused ? stops.findLastIndex((stop) => stop.contains(focused)) : -1,
        isGliding: document.documentElement.classList.contains('lenis-smooth'),
        stops: stops.length,
        focused: focused ? focused.outerHTML.slice(0, 90) : '',
        isFocusSeen:
            !box ||
            !focused ||
            (box.width > 0 &&
                box.bottom > 0 &&
                box.top < window.innerHeight &&
                box.right > 0 &&
                box.left < window.innerWidth &&
                (!onTop || atY < 0 || atY > window.innerHeight || focused.contains(onTop) || onTop.contains(focused))),
        targetTop: target ? Math.round(target.getBoundingClientRect().top) : null,
        isAtEnd: window.scrollY >= document.documentElement.scrollHeight - window.innerHeight - 4,
    };
});

const stepsBy = (code: number, by: number) =>
    always(
        now(() => {
            const { stop, stops } = place.current;
            const wasStep = pressed(lastAction.current, KEYS.j) || pressed(lastAction.current, KEYS.k);
            const isFree = !layers.current.dialog && switches.current.shortcuts === 'true';
            const { path } = page.current;

            return next(
                now(
                    () =>
                        wasStep &&
                        isFree &&
                        stop >= 0 &&
                        page.current.path === path &&
                        pressed(lastAction.current, code),
                ).implies(() => place.current.stop === Math.max(0, Math.min(stops - 1, stop + by))),
            );
        }),
    );

export const jGoesToTheNextPlace = stepsBy(KEYS.j, 1);

export const kGoesToThePlaceBefore = stepsBy(KEYS.k, -1);

const hasArrived = {
    tab: () => place.current.isFocusSeen && !place.current.isGliding,
    link: () =>
        place.current.targetTop === null ||
        (place.current.isAtEnd && place.current.targetTop > 0) ||
        Math.abs(place.current.targetTop) < page.current.height * 0.5,
};

/** The last thing somebody did moves the page: the Tab key, or a link to a place on it. */
const journey = () => {
    if (pressed(lastAction.current, KEYS.tab)) return 'tab';

    const link = clicked(lastAction.current);

    // That one goes back to where somebody has come from, which is a place of its own.
    if (link?.textContent === 'All work') return undefined;

    return link?.href?.includes('#') && place.current.targetTop !== null ? 'link' : undefined;
};

export const theTabKeyNeverGoesOutOfSight = always(
    now(() => journey() === 'tab').implies(eventually(hasArrived.tab).within(4, 'seconds')),
);

export const linksWithinThePageArriveThere = always(
    now(() => journey() === 'link').implies(eventually(hasArrived.link).within(6, 'seconds')),
);

let travels: { as: keyof typeof hasArrived; since: number } | undefined;

/** Whoever does something else meanwhile never arrives, so everybody waits for that, but not for longer than it may take. */
const isTravelling = () => {
    const begun = journey();

    if (begun) travels = { as: begun, since: page.current.at };
    else if (lastAction.current !== 'Wait') travels = undefined;

    return travels !== undefined && page.current.at - travels.since < 7000 && !hasArrived[travels.as]();
};

/** What somebody has broken or sent away. All of it comes back by itself. */
const loose = extract(({ document }) => document.querySelectorAll('.rider, [data-loose]').length);

export const whatFliesAwayComesBack = always(
    now(() => loose.current > 0).implies(eventually(() => loose.current === 0).within(25, 'seconds')),
);

/* What somebody does */

/** The old page of the energy drink is on the same address, but not a part of this design. */
const clicksHere = clicks.filter(
    (action) => !(isAction(action, 'Click') && action.Click.fingerprint.href?.includes('/showcase/')),
);

/** Drawings and words that answer without being a link or a button */
const playthings = extract(({ document, window }) =>
    [
        ...document.querySelectorAll(
            '[data-heading], [data-breaks], [data-sky-words], [data-town], [data-demo] canvas, [data-operate], [data-cloud]',
        ),
    ].flatMap((element) => {
        const { left, top, right, bottom } = element.getBoundingClientRect();

        const box = {
            left: Math.max(1, Math.ceil(left)),
            top: Math.max(1, Math.ceil(top)),
            right: Math.min(window.innerWidth - 1, Math.floor(right)),
            bottom: Math.min(window.innerHeight - 1, Math.floor(bottom)),
        };

        return box.right - box.left > 4 && box.bottom - box.top > 4
            ? [{ ...box, isGame: element.hasAttribute('data-operate'), fingerprint: getFingerprint(element) }]
            : [];
    }),
);

const play = actions(() =>
    playthings.current.map(({ left, top, right, bottom, fingerprint }) => ({
        Click: { fingerprint, point: { x: [left, right], y: [top, bottom] } },
    })),
);

const drag = actions(() =>
    playthings.current.map(({ left, top, right, bottom }) => ({
        MouseDrag: {
            from: { x: Math.round((left * 3 + right) / 4), y: Math.round((top + bottom) / 2) },
            to: { x: Math.round((left + right * 3) / 4), y: Math.round((top * 2 + bottom) / 3) },
            steps: [2, 12],
            delayMillis: [0, 30],
        },
    })),
);

/** Whoever has walked to a place with j or k goes on like that. Two of them in a row would hardly ever happen otherwise. */
const walk = actions(() => [{ PressKey: { code: KEYS.j } }, { PressKey: { code: KEYS.k } }]);

const walkOn = walk.when(() => place.current.stop >= 0);

/** Into a project and out of it again, which every flight needs */
const visit = clicks.filter((action) => {
    if (!isAction(action, 'Click')) return false;

    const { href, textContent } = action.Click.fingerprint;

    return href?.startsWith('/work/') === true || textContent === 'All work';
});

const shortcuts = actions(() => [
    { PressKey: { code: KEYS.g } },
    { PressKey: { code: KEYS.g, shift: true } },
    { PressKey: { code: KEYS.x } },
    { PressKey: { code: KEYS.question, shift: true } },
]);

const keys = actions(() => [
    { PressKey: { code: KEYS.tab } },
    { PressKey: { code: KEYS.tab, shift: true } },
    { PressKey: { code: KEYS.enter } },
    { PressKey: { code: KEYS.space } },
    { PressKey: { code: KEYS.escape } },
    { PressKey: { code: KEYS.left } },
    { PressKey: { code: KEYS.right } },
    { PressKey: { code: KEYS.pageDown } },
    { PressKey: { code: KEYS.home } },
    { PressKey: { code: KEYS.end } },
]);

/** What is open gets closed or switched, which hardly ever happens among everything else there is to click on. */
const useWhatIsOpen = weighted([
    [2, actions(() => [{ PressKey: { code: KEYS.escape } }])],
    [1, clicks.filter((action) => isAction(action, 'Click') && action.Click.fingerprint.role === 'switch')],
]).when(() => layers.current.dialog || layers.current.menu);

/** Plays with the drawings of the projects, once they are in sight */
const playProjects = actions(() =>
    playthings.current.flatMap(({ left, top, right, bottom, isGame, fingerprint }) =>
        isGame ? [{ Click: { fingerprint, point: { x: [left, right], y: [top, bottom] } } }] : [],
    ),
);

const wait = actions(() => ['Wait']);

export const watchesThePageMove = wait.when(isTravelling);

export const somebody = weighted([
    [10, clicksHere],
    [6, play],
    [6, scroll],
    [3, shortcuts],
    [2, walk],
    [15, walkOn],
    [8, visit],
    [8, useWhatIsOpen],
    [4, playProjects],
    [5, keys],
    [3, navigation],
    [2, viewports],
    [2, drag],
    [2, hovers],
    [3, wait],
]).when(() => !isTravelling());
