import type { Browser, BrowserContextOptions, Page } from 'playwright';

/** Something that must not be true in any frame, and when it was. */
type Fault = { at: number; says: string };

declare global {
    interface Window {
        ui: { faults: Fault[]; now: () => number };
        /** The share of the sky that has changed, from 0 to 1, once it is known */
        firstSky?: number;
    }
}

export type Opened = { page: Page; errors: string[] };

type Options = BrowserContextOptions & { date?: string; path?: string; draws?: boolean };

/** Longer than a word that somebody has broken needs until it mends itself, in milliseconds. */
const CALMS = 15_000;

/** How much of the page's time passes in one go. In between the browser can scroll and lay out. */
const STRIDE = 100;

/**
 * Watches every frame. The page's time only passes when a test lets it, and all animations of the browser go along with it, so
 * that no frame is lost on a slow machine and no test depends on how fast that is.
 */
const watch = () => {
    const faults: Fault[] = [];
    const now = () => performance.now();
    window.ui = { faults, now };

    const began = new Map<Animation, number>();

    const playAnimations = () => {
        for (const animation of document.getAnimations()) {
            const start = began.get(animation);

            if (start === undefined) {
                // It has begun since the last frame. Until now it has gone by the time of the machine, which may be busy.
                began.set(animation, now());
                animation.pause();
                animation.currentTime = 0;
                continue;
            }

            const end = Number(animation.effect?.getComputedTiming().endTime);

            if (now() - start < end) animation.currentTime = now() - start;
            else if (animation.playState !== 'finished') animation.finish();
        }
    };

    const tell = (says: string) => {
        if (faults.length < 20) faults.push({ at: Math.round(now()), says });
    };

    const isSeen = (element: Element, { width, height }: DOMRect) =>
        width > 0 && height > 0 && getComputedStyle(element).visibility === 'visible';

    const tops = new Map<Element, number>();

    let twiceFor = 0;

    /** What hangs in the header is there, or on its way down and out, and never comes back up through the screen. */
    const checkHeader = () => {
        const header = document.querySelector('[data-header]');
        const below = (header?.getBoundingClientRect().height ?? 0) + 40;

        for (const element of document.querySelectorAll(
            '[data-header-links] > *, [data-header] .name, [data-nav-link]',
        )) {
            const box = element.getBoundingClientRect();
            const last = tops.get(element) ?? box.top;
            tops.set(element, box.top);

            if (isSeen(element, box) && box.top > below && box.top < innerHeight && box.top <= last)
                tell(`"${element.textContent.trim()}" is in the middle of the screen, ${Math.round(box.top)} px down`);
        }

        const name = header?.querySelector('.name');

        const isTwice =
            name &&
            document.querySelector('[data-hero]') &&
            scrollY === 0 &&
            isSeen(name, name.getBoundingClientRect());

        twiceFor = isTwice ? twiceFor + 1 : 0;

        // After a jump to the top the header follows a frame later, which nobody sees.
        if (twiceFor > 2) tell('the name is there twice');
    };

    let rider: { element: Element; width: number; top: number; left: number } | undefined;
    let arrivedAt: number | undefined;

    /** The balloon that somebody rides on glides, keeps its size and leaves soon after the page has arrived. */
    const checkRide = () => {
        const element = document.querySelector('.rider');

        if (!element) {
            rider = undefined;
            arrivedAt = undefined;

            return;
        }

        const { width, top, left } = element.getBoundingClientRect();

        if (rider?.element === element) {
            const leap = Math.hypot(top - rider.top, left - rider.left);

            if (width !== rider.width) tell(`the balloon changes its size from ${rider.width} to ${width} px`);

            if (leap > innerHeight * 0.1) tell(`the balloon leaps by ${Math.round(leap)} px`);
        }

        rider = { element, width, top, left };

        if (scrollY > 4) arrivedAt = undefined;
        else arrivedAt ??= now();

        if (arrivedAt !== undefined && now() - arrivedAt > 1500) tell('the balloon stays at the top');
    };

    const frame = () => {
        playAnimations();

        if (document.body) {
            checkHeader();
            checkRide();
        }

        requestAnimationFrame(frame);
    };

    requestAnimationFrame(frame);
};

/** Finds out which share of the picture that the page opens with changes as soon as the sky itself is drawn. */
export const watchFirstSky = () => {
    /** So many cells at the lower edge of the home page are behind the hills, where nothing is painted. */
    const HILLS = 65;

    const read = (canvas: HTMLCanvasElement) => {
        const copy = document.createElement('canvas');
        copy.width = canvas.width;
        copy.height = canvas.height;
        const ctx = copy.getContext('2d');
        ctx?.drawImage(canvas, 0, 0);

        return ctx?.getImageData(0, 0, copy.width, copy.height).data;
    };

    // It hears of it right after the first drawing, which is gone once the browser has shown it.
    new MutationObserver((_, observer) => {
        if (document.documentElement?.dataset.sky !== 'on') return;

        observer.disconnect();
        const first = document.querySelector<HTMLCanvasElement>('canvas[data-first-sky]');
        const real = document.querySelector<HTMLCanvasElement>('canvas[data-sky]');
        window.firstSky = 1;

        if (!first || !real || first.width !== real.width || first.height !== real.height) return;

        const [before, after] = [read(first), read(real)];
        const rows = first.height - (document.querySelector('[data-hero]') ? HILLS : 0);
        const cells = first.width * rows;
        let changed = 0;

        if (!before || !after) return;

        for (let i = 0; i < cells * 4; i += 4) {
            if ([0, 1, 2].some((channel) => Math.abs(before[i + channel] - after[i + channel]) > 6)) changed++;
        }

        // Never 0, which would look as if nothing had been compared yet
        window.firstSky = Math.max(changed / cells, 1e-9);
    }).observe(document, { attributes: true, subtree: true, attributeFilter: ['data-sky'] });
};

/** Drawing the sky takes most of a frame without a graphics card, and only pictures of it need that. */
const drawNothing = () => {
    WebGL2RenderingContext.prototype.drawArrays = () => {};

    WebGL2RenderingContext.prototype.drawElements = () => {};
};

export const pass = async (page: Page, milliseconds: number) => {
    for (let left = milliseconds; left > 0; left -= STRIDE) await page.clock.runFor(Math.min(left, STRIDE));
};

export const open = async (
    browser: Browser,
    url: string,
    { date = '2027-03-10T12:00:00', path = '', draws = false, ...options }: Options = {},
): Promise<Opened> => {
    const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, ...options });
    const page = await context.newPage();
    const errors: string[] = [];
    // A browser that is too busy shows the next page without the animation in between, and says so like this.
    page.on('pageerror', ({ message }) => message.startsWith('Transition was aborted') || errors.push(message));
    await page.clock.install({ time: new Date(date) });
    // The page loads while its time stands still, so that every frame of the opening is seen.
    await page.clock.pauseAt(new Date(new Date(date).getTime() + 1000));
    await page.addInitScript(watch);

    if (!draws) await page.addInitScript(drawNothing);

    await page.goto(url + path);
    await page.waitForFunction(() => document.documentElement.dataset.sky !== undefined);
    await pass(page, 4000);

    return { page, errors };
};

/** What is wrong with the page now or was in any frame so far. */
export const faultsOf = async ({ page, errors }: Opened) => [
    ...errors.map((message) => `the page throws: ${message}`),
    ...(await page.evaluate(() => window.ui.faults.map(({ at, says }) => `${says} (at ${at} ms)`))),
];

/** Lets the page come to rest, and says what is still wrong with it. */
export const faultsAtRest = async (opened: Opened) => {
    const { page } = opened;
    await page.keyboard.press('Escape');
    await page.mouse.move(2, 300);
    await pass(page, CALMS);
    const before = await page.evaluate(() => scrollY);
    await pass(page, 1000);

    const atRest = await page.evaluate((scrolled) => {
        const wrong: string[] = [];

        if (Math.abs(scrollY - scrolled) > 1) wrong.push('the page scrolls by itself');

        if (document.documentElement.scrollWidth > innerWidth) wrong.push('the page is wider than the screen');

        if (document.querySelector('.rider, [data-loose]')) wrong.push('the balloon has not come back');

        const picture = document.querySelector('[data-tethered] .picture')?.getBoundingClientRect();

        if (picture && picture.width * picture.height < 100) wrong.push('the balloon in the meadow has no size');

        for (const control of document.querySelectorAll<HTMLElement>('[data-header-links] :is(a, button)')) {
            const { x, y, width, height } = control.getBoundingClientRect();

            if (!width) continue;

            const isOnTop = control.contains(document.elementFromPoint(x + width / 2, y + height / 2));

            if (!isOnTop) wrong.push(`"${control.textContent.trim()}" cannot be clicked`);

            if (control.style.rotate) wrong.push(`"${control.textContent.trim()}" still hangs askew`);
        }

        return wrong;
    }, before);

    return [...(await faultsOf(opened)), ...atRest];
};
