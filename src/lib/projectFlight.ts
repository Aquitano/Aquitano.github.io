/*
 * A project's drawing flies from its tile to its case study while the tile grows until it is the whole screen, and back.
 * Everything that moves is a `transform`, which the graphics card does by itself: the page it goes to sets up its scripts
 * meanwhile, and a width or a height would wait for them. It is part of the page, because `pagereveal` comes before the
 * first frame, and the styles are in src/components/ProjectFlight.astro.
 */

type Box = { x: number; y: number; width: number; height: number };

/** What the page that somebody leaves tells the next one. The tile is only there on the way to a case study. */
type Flight = { slug: string; drawing: Box; tile?: Box };

const KEY = 'flight';

const OPENS = { duration: 520, delay: 0 };

/** The case study has to leave before the tile can be seen. */
const RETURNS = { duration: 480, delay: 140 };

/** How far the grown tile reaches beyond each side of the screen, as a share of it. */
const OVER = 0.04;

const EASE = 'cubic-bezier(0.3, 0.02, 0.08, 1)';

/** In milliseconds. Without it a flight that never ends would leave the next page without its sky. */
const AT_THE_LATEST = 3000;

const root = document.documentElement;

const slugOf = (url: string) => /^\/work\/([^/]+)/.exec(new URL(url).pathname)?.[1];

const isHome = (url: string) => new URL(url).pathname === '/';

const head = () => document.querySelector<HTMLElement>('[data-detail-head]');

const tileOf = (slug: string) => document.querySelector<HTMLElement>(`[data-card="${slug}"] [data-toy]`);

const boxOf = (element: Element): Box => {
    const { x, y, width, height } = element.getBoundingClientRect();

    return { x, y, width, height };
};

/** The drawing of a project on this page, if it is in sight. */
const drawingOf = (slug: string) => {
    const element = slugOf(location.href)
        ? head()?.querySelector<HTMLElement>('[data-project-art]')
        : tileOf(slug)?.querySelector<HTMLElement>('[data-toy-stand]');

    const box = element?.getBoundingClientRect();

    return element && box?.width && box.bottom > 0 && box.top < innerHeight ? element : undefined;
};

const take = (): Flight | undefined => {
    try {
        const flight: Flight | null = JSON.parse(sessionStorage.getItem(KEY) ?? 'null');
        sessionStorage.removeItem(KEY);

        return flight ?? undefined;
    } catch {
        return undefined;
    }
};

const leave = (flight: Flight) => {
    try {
        sessionStorage.setItem(KEY, JSON.stringify(flight));
    } catch {
        /* The pages change without a flight. */
    }
};

const isComing = () => {
    try {
        return sessionStorage.getItem(KEY) !== null;
    } catch {
        return false;
    }
};

/** Gives something its name for as long as the pages change. */
const giveName = (element: HTMLElement, as: string, { finished }: ViewTransition) => {
    element.style.viewTransitionName = as;
    const land = () => (element.style.viewTransitionName = '');
    finished.then(land, land);
};

const nameBoth = (drawing: HTMLElement, tile: HTMLElement | null | undefined, transition: ViewTransition) => {
    giveName(drawing, 'project-drawing', transition);

    if (tile) giveName(tile, 'project-tile', transition);
};

let land = () => {};

if (isComing()) {
    window.drawingLanded = new Promise((resolve) => {
        land = resolve;
        setTimeout(resolve, AT_THE_LATEST);
    });

    // The page waits with its first frame until what the drawing flies to is there.
    const expected = document.createElement('link');
    expected.rel = 'expect';
    expected.href = isHome(location.href) ? '#stack' : '#detail-head';
    expected.setAttribute('blocking', 'render');
    document.head.append(expected);
}

window.addEventListener('pageswap', ({ viewTransition, activation }) => {
    take();
    const url = activation?.entry?.url;

    if (!viewTransition || !url) return;

    const from = slugOf(location.href);
    const to = slugOf(url);
    const slug = isHome(location.href) ? to : isHome(url) ? from : undefined;

    if (!slug) return;

    // The image is what flies, so it takes the place of the canvas again.
    const detail = head();

    if (detail?.hasAttribute('data-staged')) {
        detail.removeAttribute('data-staged');
        detail.setAttribute('data-was-staged', '');
    }

    const drawing = drawingOf(slug);

    if (!drawing) return;

    const tile = to ? tileOf(slug) : undefined;
    nameBoth(drawing, tile, viewTransition);
    leave({ slug, drawing: boxOf(drawing), tile: tile ? boxOf(tile) : undefined });
});

window.addEventListener('pagereveal', async ({ viewTransition }) => {
    const flight = take();
    const drawing = flight && drawingOf(flight.slug);

    const arrive = () => {
        delete root.dataset.flight;

        const detail = head();

        if (detail?.hasAttribute('data-was-staged')) {
            detail.removeAttribute('data-was-staged');
            detail.setAttribute('data-staged', '');
        }

        land();
    };

    if (!viewTransition || !drawing) {
        arrive();

        return;
    }

    const isOpening = slugOf(location.href) !== undefined;
    const tile = isOpening ? undefined : tileOf(flight.slug);
    const there = boxOf(drawing);
    const small = flight.tile ?? (tile ? boxOf(tile) : undefined);
    root.dataset.flight = isOpening ? 'opens' : 'returns';
    nameBoth(drawing, tile, viewTransition);
    viewTransition.finished.then(arrive, arrive);

    try {
        await viewTransition.ready;
    } catch {
        // The browser has given up, and the page just shows.
        return;
    }

    const timing: KeyframeAnimationOptions = { ...(isOpening ? OPENS : RETURNS), easing: EASE, fill: 'both' };

    const move = (pseudoElement: string, transform: string[]) => {
        const animation = root.animate({ transform }, { ...timing, pseudoElement });
        const end = () => animation.cancel();
        // The browser keeps this page, and a later change of pages would find its last frame again.
        viewTransition.finished.then(end, end);
    };

    const group = '::view-transition-group(project-drawing)';
    // On a phone the picture of the page starts above the page, behind the address bar.
    const { e, f } = new DOMMatrix(getComputedStyle(root, group).transform);
    const above = { x: e - there.x, y: f - there.y };

    const place = ({ x, y }: Box, across: number, down: number) =>
        `translate(${x + above.x}px, ${y + above.y}px) scale(${across}, ${down})`;

    move(group, [
        place(flight.drawing, flight.drawing.width / there.width, flight.drawing.height / there.height),
        place(there, 1, 1),
    ]);

    if (!small) return;

    const rests = place(small, 1, 1);

    // A little more than the screen, which then is full before the page behind the tile changes
    const fills = place(
        { ...small, x: -OVER * innerWidth - above.x, y: -OVER * innerHeight - above.y },
        ((1 + 2 * OVER) * innerWidth + above.x) / small.width,
        ((1 + 2 * OVER) * innerHeight + above.y) / small.height,
    );

    move('::view-transition-group(project-tile)', isOpening ? [rests, fills] : [fills, rests]);
});

// "All work" returns to the exact place in the list, as the browser's own button does.
document.addEventListener('click', (event) => {
    const { target } = event;
    const isPlain = !event.button && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;

    if (!isPlain || !(target instanceof Element) || !target.closest('[data-back]') || !('navigation' in window)) return;

    const before = navigation.entries()[(navigation.currentEntry?.index ?? 0) - 1];

    if (!before?.url || !isHome(before.url)) return;

    event.preventDefault();
    history.back();
});
