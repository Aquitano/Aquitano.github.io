import { chromium, type Browser } from 'playwright';
import sharp from 'sharp';
import { seeded, shrink } from '../random';
import { faultsAtRest, faultsOf, open, pass, watchFirstSky, type Opened } from './page';

const PORT = 4399;

const { UI_BASE_URL, UI_RUNS = '4', UI_SEED = '1', UI_ONLY = '' } = process.env;

/** Everything that somebody can touch here without leaving the page. */
const TOUCHES =
    '[data-breaks], [data-sky-words], [data-heading], [data-job] summary, [data-demo] :is(canvas, button), [data-season-toggle], [popovertarget], [data-menu-row], [data-sounds], [data-tethered], [data-header] .name, [data-nav-link][href*="#"], [data-tile], [data-cue-sign]';

type Step =
    | { does: 'touch'; share: number; x: number; y: number; times: number }
    | { does: 'scroll'; by: number }
    | { does: 'press'; key: string }
    | { does: 'back' }
    | { does: 'resize'; width: number; height: number };

type Timed = Step & { waits: number };

const KEYS = ['j', 'k', 'x', 'End', 'Home', 'PageDown', 'Tab', 'Enter', 'Escape'];

const stepOf = (random: () => number): Timed => {
    const kind = random();
    const waits = random() < 0.6 ? random() * 300 : random() * 2500;

    if (kind < 0.6)
        return { does: 'touch', share: random(), x: random(), y: random(), times: random() < 0.3 ? 6 : 1, waits };

    if (kind < 0.78) return { does: 'scroll', by: Math.round((random() - 0.35) * 3000), waits };

    if (kind < 0.92) return { does: 'press', key: KEYS[Math.floor(random() * KEYS.length)], waits };

    if (kind < 0.95) return { does: 'back', waits };

    return {
        does: 'resize',
        width: 340 + Math.round(random() * 1600),
        height: 420 + Math.round(random() * 700),
        waits,
    };
};

const take = async ({ page }: Opened, step: Timed) => {
    if (step.does === 'scroll') await page.mouse.wheel(0, step.by);
    else if (step.does === 'press') await page.keyboard.press(step.key);
    else if (step.does === 'back') await page.evaluate(() => navigation.canGoBack && history.back());
    else if (step.does === 'resize') await page.setViewportSize({ width: step.width, height: step.height });
    else {
        // Only what can be seen and is not behind something else
        const place = await page.evaluate(
            ({ touches, share, x, y }) => {
                const places = [...document.querySelectorAll(touches)].flatMap((element) => {
                    const box = element.getBoundingClientRect();
                    const at = { x: box.x + box.width * x, y: box.y + box.height * y };
                    const hit = document.elementFromPoint(at.x, at.y);

                    return hit && element.contains(hit) ? [at] : [];
                });

                return places[Math.floor(share * places.length)];
            },
            { touches: TOUCHES, ...step },
        );

        if (place) {
            for (let i = 0; i < step.times; i++) {
                await page.mouse.click(place.x, place.y);
                await pass(page, step.times > 1 ? 1400 : 0);
            }
        }
    }

    await pass(page, step.waits);
};

const faultsAfter = async (browser: Browser, url: string, steps: Timed[]) => {
    const opened = await open(browser, url, { date: '2026-12-31T20:00:00' });

    try {
        for (const step of steps) await take(opened, step);

        return await faultsAtRest(opened);
    } catch (error) {
        return [String(error)];
    } finally {
        await opened.page.context().close();
    }
};

/** How bright and how blue a picture is on average, from 0 to 255. */
const lightOf = async (png: Buffer) => {
    const { channels } = await sharp(png).stats();

    return channels.slice(0, 3).map(({ mean }) => mean);
};

/** The list of posts, and every post that is in the build. */
const blogPages = async (url: string) => {
    const list = await fetch(`${url}blog`).then((response) => response.text());

    return ['blog', ...new Set(Array.from(list.matchAll(/href="\/(blog\/[^"]+)"/g), ([, path]) => path))];
};

/** Where the page and the focus have ended up */
const whereIs = ({ page }: Opened) =>
    page.evaluate(() => {
        const { top, bottom } = document.activeElement?.getBoundingClientRect() ?? { top: 0, bottom: 0 };

        return {
            hash: location.hash,
            left: Math.round(document.documentElement.scrollHeight - innerHeight - scrollY),
            isFocusSeen: bottom > 0 && top < innerHeight,
        };
    });

type Property = (browser: Browser, url: string) => Promise<string[]>;

const properties = {
    'all that falls down comes back from above': async (browser, url) => {
        const opened = await open(browser, url);
        const word = opened.page.locator('[data-breaks]');

        const links = () =>
            opened.page.evaluate(() =>
                [...document.querySelectorAll('[data-header-links] > a')].map((link) => ({
                    hangs: Math.abs(parseFloat(getComputedStyle(link).rotate)) > 1,
                    isGone: link.getBoundingClientRect().top > innerHeight,
                })),
            );

        // The pointer cracks the word on its way, and the fifth click brings everything down.
        for (let i = 0; i < 4; i++) {
            await word.click();
            await pass(opened.page, 1800);
        }

        await word.click();
        await pass(opened.page, 100);
        const before = await links();
        await pass(opened.page, 1300);
        const after = await links();

        return [
            ...(before.length && before.every(({ hangs }) => hangs)
                ? []
                : ['the links do not fall from where they hang']),
            ...(after.length && after.every(({ isGone }) => isGone) ? [] : ['the links do not fall down']),
            ...(await faultsAtRest(opened)),
        ];
    },

    'the balloon takes the visitor to the top and flies on': async (browser, url) => {
        const opened = await open(browser, url);
        const { page } = opened;
        await page.keyboard.press('End');

        // The browser scrolls for this key in its own time, and nobody can reach the balloon before it has.
        while (!(await page.evaluate(() => scrollY))) await Bun.sleep(20);

        await pass(page, 2500);
        await page.locator('[data-tethered] .sign').click();
        await pass(page, 1500);
        const rides = await page.locator('.rider').count();
        await pass(page, 4000);
        const scrolled = await page.evaluate(() => scrollY);

        return [
            ...(rides ? [] : ['nobody takes the visitor along']),
            ...(scrolled ? [`the page stops ${scrolled} px below its top`] : []),
            ...(await faultsAtRest(opened)),
        ];
    },

    'the wheel comes to rest where all jobs can be seen, and is free after that': async (browser, url) => {
        const faults: string[] = [];
        const random = seeded(Number(UI_SEED));
        const opened = await open(browser, url);
        const { page } = opened;
        await page.mouse.move(600, 400);

        const lookAt = () =>
            page.evaluate(() => {
                const header = document.querySelector('[data-header]')?.getBoundingClientRect().bottom ?? 0;
                const heading = document.querySelector('#experience h2')?.getBoundingClientRect().top ?? 0;
                const last = [...document.querySelectorAll('[data-job]')].at(-1)?.getBoundingClientRect().bottom ?? 0;

                return { showsAll: heading >= header && last <= innerHeight, scrolled: scrollY, heading };
            });

        for (let i = 0; i < 4; i++) {
            const { heading } = await lookAt();
            const by = Math.round(heading + (random() * 0.3 - 0.06) * 720);
            await page.mouse.wheel(0, by);
            await pass(page, 2500);
            const rests = await lookAt();

            if (!rests.showsAll)
                faults.push(`${by} px of the wheel leave the heading at ${Math.round(rests.heading)} px`);

            await page.mouse.wheel(0, 240);
            await pass(page, 2500);
            const { scrolled } = await lookAt();

            if (Math.abs(scrolled - rests.scrolled - 240) > 2) faults.push('the page holds on to whoever scrolls on');

            await page.mouse.wheel(0, -9000);
            await pass(page, 2000);
        }

        return [...faults, ...(await faultsAtRest(opened))];
    },

    'whoever goes back finds the page where it was': async (browser, url) => {
        const opened = await open(browser, url);
        const { page } = opened;
        const scrolled = () => page.evaluate(() => Math.round(scrollY));

        const before = await page.evaluate(() => {
            const top = Math.round((document.querySelector('#experience')?.getBoundingClientRect().top ?? 0) + 140);
            scrollTo(0, top);

            return top;
        });

        await pass(page, 1000);
        await page.locator('[data-header] .name').click();
        await pass(page, 2500);
        await page.goBack();
        await pass(page, 2500);
        const after = await scrolled();

        return [
            ...(Math.abs(after - before) > 2 ? [`from ${before} to ${after} px`] : []),
            ...(await faultsOf(opened)),
        ];
    },

    'a project opens from its card, and the way back ends at that card': async (browser, url) => {
        const faults: string[] = [];

        for (const reducedMotion of ['no-preference', 'reduce'] as const) {
            const opened = await open(browser, url, { reducedMotion });
            const { page } = opened;

            const look = () =>
                page.evaluate(() => ({
                    path: location.pathname,
                    scrolled: Math.round(scrollY),
                    isFlying: document.documentElement.dataset.flight !== undefined,
                    isDrawn: [...document.querySelectorAll('[data-project-art], [data-detail-stage]')].some((element) =>
                        element.checkVisibility({ visibilityProperty: true }),
                    ),
                }));

            // How soon the browser begins with it depends on the machine.
            const land = async () => {
                await pass(page, 1500);

                for (let i = 0; i < 20 && (await look()).isFlying; i++) await pass(page, 500);

                await pass(page, 1000);
            };

            await page.locator('[data-card="griffin-energy"]').scrollIntoViewIfNeeded();
            await pass(page, 1500);
            const before = await look();
            await page.locator('[data-card="griffin-energy"] .big-link').click();
            await page.waitForURL('**/work/griffin-energy');
            await land();
            const there = await look();
            await page.locator('[data-back]').click();
            await page.waitForURL((to) => to.pathname === '/');
            await land();
            const after = await look();

            if (there.isFlying || after.isFlying) faults.push(`${reducedMotion}: the flight does not end`);

            if (!there.isDrawn) faults.push(`${reducedMotion}: the case study has no drawing`);

            if (Math.abs(after.scrolled - before.scrolled) > 2)
                faults.push(`${reducedMotion}: from ${before.scrolled} to ${after.scrolled} px`);

            faults.push(...(await faultsOf(opened)));
            await page.context().close();
        }

        return faults;
    },

    'j and k go to every place on the page, also to those side by side': async (browser, url) => {
        const opened = await open(browser, url, { reducedMotion: 'reduce' });
        const { page } = opened;

        const stops = await page.evaluate(() =>
            [...document.querySelectorAll<HTMLElement>('[data-stop]')].map(({ dataset }) => dataset.stop ?? ''),
        );

        const walk = async (key: string) => {
            const reached: string[] = [];

            for (let i = 1; i < stops.length; i++) {
                await page.keyboard.press(key);
                await pass(page, 300);
                reached.push(
                    await page.evaluate(
                        () => document.activeElement?.closest<HTMLElement>('[data-stop]')?.dataset.stop ?? '',
                    ),
                );
            }

            return reached;
        };

        const down = await walk('j');
        const up = await walk('k');

        // From a link in the first of the cards that are side by side
        await page.locator('#project-aqt-sync').evaluate((card) => card.scrollIntoView());
        await page.locator('#project-aqt-sync .big-link').focus();
        await pass(page, 300);
        await page.keyboard.press('j');
        await pass(page, 300);
        const beside = await page.evaluate(() => document.activeElement?.id);

        return [
            ...(down.join() === stops.slice(1).join() ? [] : [`j goes to ${down.join(', ')}`]),
            ...(beside === 'project-aqt-health' ? [] : [`j goes from a link in the first project to ${beside}`]),
            ...(up.join() === stops.slice(0, -1).toReversed().join() ? [] : [`k goes to ${up.join(', ')}`]),
            ...(await faultsOf(opened)),
        ];
    },

    'whoever is faster than the page still gets where they want': async (browser, url) => {
        const faults: string[] = [];

        const tabs = await open(browser, url, { path: '#agents' });
        await tabs.page.locator('[data-nav-link][href*="#contact"]').click();
        await pass(tabs.page, 300);
        await tabs.page.keyboard.press('Shift+Tab');
        await pass(tabs.page, 3000);

        if (!(await whereIs(tabs)).isFocusSeen) faults.push('Tab leads out of sight while the page is on its way');

        const wheels = await open(browser, url, { path: '#stack' });
        await wheels.page.locator('[data-tile]').first().focus();
        await pass(wheels.page, 1000);
        await wheels.page.mouse.move(600, 400);
        await wheels.page.mouse.wheel(0, -2500);
        await pass(wheels.page, 100);
        await wheels.page.keyboard.press('Tab');
        await pass(wheels.page, 3000);

        if (!(await whereIs(wheels)).isFocusSeen) faults.push('Tab leads out of sight while the wheel still turns');

        // A job that has just opened makes the page longer.
        const opens = await open(browser, url, { path: '#agents' });
        await opens.page.locator('[popovertarget="menu"]').click();
        await opens.page.locator('[data-menu-row][href="#itestra"]').click();
        await opens.page.locator('[data-nav-link][href*="#contact"]').click();
        await pass(opens.page, 3000);
        const { left } = await whereIs(opens);

        if (left > 4) faults.push(`the way to the contact ends ${left} px too early`);

        const walks = await open(browser, url, { path: '#agents' });
        await walks.page.keyboard.press('j');
        await pass(walks.page, 200);
        await walks.page.locator('[data-nav-link][href*="#work"]').click();
        await pass(walks.page, 2000);
        const { hash } = await whereIs(walks);

        if (hash !== '#work') faults.push(`the address says "${hash}" instead of "#work"`);

        // The page is there already, but the wheel is about to take it away.
        const stays = await open(browser, url, { path: '#contact' });
        await stays.page.mouse.move(600, 400);
        await stays.page.mouse.wheel(0, -2500);
        await stays.page.locator('[data-nav-link][href*="#contact"]').click();
        await pass(stays.page, 3000);

        if ((await whereIs(stays)).left > 4) faults.push('the wheel goes on after a click on a link');

        for (const opened of [tabs, wheels, opens, walks, stays]) {
            faults.push(...(await faultsOf(opened)));
            await opened.page.context().close();
        }

        return faults;
    },

    'the page opens in the light that it stays in': async (browser, url) => {
        const faults: string[] = [];

        for (const date of ['2026-12-31T20:00:00', '2027-03-10T12:00:00']) {
            const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
            const page = await context.newPage();
            const { promise: isSeen, resolve: goOn } = Promise.withResolvers<void>();
            await page.clock.install({ time: new Date(date) });
            await page.route('**/*.js', async (route) => {
                await isSeen;
                await route.continue();
            });
            await page.goto(url, { waitUntil: 'commit' });
            await page.locator('[data-town]').waitFor({ state: 'attached' });
            // The town below the words, where nothing else moves much
            const clip = { x: 0, y: 440, width: 1280, height: 200 };
            const first = await lightOf(await page.screenshot({ clip }));
            goOn();
            await page.waitForFunction(() => document.documentElement.dataset.sky !== undefined);
            await page.clock.runFor(4000);
            const last = await lightOf(await page.screenshot({ clip }));
            const apart = Math.max(...first.map((mean, i) => Math.abs(mean - last[i])));

            if (apart > 14)
                faults.push(
                    `on ${date.slice(0, 10)} from ${first.map(Math.round).join()} to ${last.map(Math.round).join()}`,
                );

            await context.close();
        }

        return faults;
    },

    'every page opens with the sky that is drawn right after it': async (browser, url) => {
        const random = seeded(Number(UI_SEED));

        const sizeOf = () => ({
            width: 320 + Math.round(random() ** 2 * 2200),
            height: 480 + Math.round(random() * 700),
        });

        const pages = [
            { path: '', date: '2027-03-10T12:00:00', viewport: { width: 390, height: 844 } },
            { path: '', date: '2027-03-10T12:00:00', viewport: { width: 844, height: 390 } },
            { path: '', date: '2027-03-10T12:00:00', viewport: sizeOf() },
            { path: '', date: '2026-12-31T20:00:00', viewport: sizeOf() },
            { path: 'privacy', date: '2027-03-10T12:00:00', viewport: sizeOf() },
            { path: 'work/aqt-health', date: '2027-03-10T12:00:00', viewport: sizeOf() },
            ...(await blogPages(url)).map((path) => ({ path, date: '2027-03-10T12:00:00', viewport: sizeOf() })),
        ];

        const faults: string[] = [];

        for (const { path, date, viewport } of pages) {
            const context = await browser.newContext({ viewport });
            const page = await context.newPage();
            await page.clock.install({ time: new Date(date) });
            await page.addInitScript(watchFirstSky);
            await page.goto(url + path, { waitUntil: 'commit' });
            const apart = await page.waitForFunction(() => window.firstSky).then((found) => found.jsonValue());

            // Neither do two graphics cards agree on every cell. A sun that is one line too low already changes a quarter of them.
            if (apart === undefined || apart > 0.06)
                faults.push(
                    `/${path} on ${date.slice(0, 10)} at ${viewport.width}×${viewport.height}: ${Math.round((apart ?? 1) * 100)} % of it change`,
                );

            await context.close();
        }

        return faults;
    },

    'no text lies on another or beside the screen, whatever its size': async (browser, url) => {
        const random = seeded(Number(UI_SEED));

        const sizes = [
            [320, 640],
            [390, 844],
            [400, 300],
            [1366, 650],
            [3440, 1440],
            ...Array.from({ length: 8 }, () => [
                320 + Math.round(random() ** 2 * 3100),
                480 + Math.round(random() * 1000),
            ]),
        ];

        const faultsIn = async (path: string) => {
            const faults: string[] = [];
            const opened = await open(browser, url, { path, reducedMotion: 'reduce' });
            const { page } = opened;

            for (const [width, height] of sizes) {
                await page.setViewportSize({ width, height });
                await pass(page, 300);

                const found = await page.evaluate(() => {
                    const wrong: string[] = [];

                    if (document.documentElement.scrollWidth > innerWidth)
                        wrong.push('the page is wider than the screen');

                    for (const title of document.querySelectorAll('.card .title')) {
                        if (parseFloat(getComputedStyle(title).fontSize) < 12)
                            wrong.push(`"${title.textContent.trim()}" is too small to read`);
                    }

                    for (const group of document.querySelectorAll(
                        '[data-header], [data-job] summary, .part-name, [data-posts] > li, [data-contents]',
                    )) {
                        const texts = document.createTreeWalker(group, NodeFilter.SHOW_TEXT);
                        const boxes: { text: string; box: DOMRect }[] = [];

                        while (texts.nextNode()) {
                            const { currentNode: node } = texts;
                            const text = node.textContent?.trim() ?? '';
                            const range = document.createRange();
                            range.selectNodeContents(node);

                            if (!text || !node.parentElement?.checkVisibility({ visibilityProperty: true })) continue;

                            // Text for screen readers is one pixel large.
                            if (node.parentElement.clientWidth === 1) continue;

                            // The boxes of a font are higher than its lines.
                            const line = parseFloat(getComputedStyle(node.parentElement).lineHeight);

                            for (const { x, y, width: wide, height: tall } of range.getClientRects())
                                boxes.push({ text, box: new DOMRect(x, y + (tall - line) / 2, wide, line) });
                        }

                        for (const [i, { text, box }] of boxes.entries()) {
                            if (box.left < 0 || box.right > innerWidth) wrong.push(`"${text}" leaves the screen`);

                            for (const other of boxes.slice(i + 1)) {
                                const across =
                                    Math.min(box.right, other.box.right) - Math.max(box.left, other.box.left);

                                const down = Math.min(box.bottom, other.box.bottom) - Math.max(box.top, other.box.top);

                                if (across > 1 && down > Math.min(box.height, other.box.height) * 0.2)
                                    wrong.push(`"${text}" lies on "${other.text}"`);
                            }
                        }
                    }

                    return [...new Set(wrong)];
                });

                faults.push(...found.map((says) => `/${path} at ${width}×${height}: ${says}`));
            }

            faults.push(...(await faultsOf(opened)));
            await page.context().close();

            return faults;
        };

        return (await Promise.all(['', ...(await blogPages(url))].map(faultsIn))).flat();
    },

    'the page comes to rest whole, whatever somebody does': async (browser, url) => {
        for (let i = 0; i < Number(UI_RUNS); i++) {
            const seed = Number(UI_SEED) + i;
            const random = seeded(seed);
            const steps = Array.from({ length: 14 }, () => stepOf(random));
            const faults = await faultsAfter(browser, url, steps);

            if (!faults.length) continue;

            // A fault that depends on how fast the machine is does not come back, and then all steps are worth more than few.
            const again = await faultsAfter(browser, url, steps);

            const least = again.length
                ? await shrink(steps, async (fewer) => (await faultsAfter(browser, url, fewer)).length > 0)
                : steps;

            return [
                ...faults,
                `${again.length ? 'each time' : 'once'} with seed ${seed}, after ${JSON.stringify(least)}`,
            ];
        }

        return [];
    },
} satisfies Record<string, Property>;

/** The build in `dist`, unless another one is asked for. */
const serve = async () => {
    if (UI_BASE_URL) return { url: UI_BASE_URL.replace(/\/?$/, '/'), stop: () => {} };

    const url = `http://127.0.0.1:${PORT}/`;

    const answers = () =>
        fetch(url).then(
            ({ ok }) => ok,
            () => false,
        );

    if (await answers()) throw new Error(`Something else already answers at ${url}, which may be another build.`);

    const server = Bun.spawn(
        ['bun', 'astro', 'preview', '--host', '127.0.0.1', '--port', String(PORT), '--ignore-lock'],
        { stdout: 'ignore', stderr: 'inherit' },
    );

    for (let i = 0; i < 100; i++) {
        if (await answers()) return { url, stop: () => server.kill() };

        await Bun.sleep(200);
    }

    server.kill();
    throw new Error('Nothing answers. Has the page been built?');
};

const chosen = Object.entries(properties).filter(([name]) => name.includes(UI_ONLY));

if (!chosen.length) throw new Error(`No property is called "${UI_ONLY}".`);

// The browser first: without one there is no server that has to be stopped.
const browser = await chromium.launch();

const { url, stop } = await serve();

/** All of them together would make the machine so slow that the browser gives up. */
const AT_ONCE = 6;

const waiting = [...chosen];

let hasFaults = false;

const check = async () => {
    for (let next = waiting.shift(); next; next = waiting.shift()) {
        const [name, holds] = next;
        const began = Date.now();
        const faults = await holds(browser, url).catch((error) => [String(error)]);
        console.log(`${faults.length ? '✗' : '✓'} ${name} (${Math.round((Date.now() - began) / 1000)} s)`);

        for (const fault of faults.slice(0, 8)) console.log(`    ${fault}`);

        hasFaults ||= faults.length > 0;
    }
};

await Promise.all(Array.from({ length: AT_ONCE }, check));

await browser.close();

stop();

process.exit(hasFaults ? 1 : 0);
