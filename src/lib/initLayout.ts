import { initAnalytics, track, trackLinkClicks, trackSectionViews } from './analytics';
import { initSmoothScroll } from './lenis';
import { prefersReducedMotion } from './media';
import {
    isPreview,
    isSwitchedOff,
    rememberSwitch,
    seasonForThisPage,
    seasons,
    type Season,
    type SeasonConfig,
    type SeasonalEffect,
} from './seasons';
import { runAsTasks } from './tasks';

const contentTop = (el: HTMLElement, paddingTop: number) => el.getBoundingClientRect().top + paddingTop;

const isOffscreen = (el: HTMLElement) => el.getBoundingClientRect().top >= window.innerHeight;

const copy = async (text: string) => {
    if (!navigator.clipboard?.writeText) return false;
    await navigator.clipboard.writeText(text);

    return true;
};

const initHeader = () => {
    const header = document.querySelector<HTMLElement>('[data-header]');
    const inner = document.querySelector<HTMLElement>('[data-header-inner]');
    const sentinel = document.querySelector<HTMLElement>('[data-header-sentinel]');

    if (header && inner && sentinel) {
        const apply = (scrolled: boolean) => {
            header.classList.toggle('border-line/70', scrolled);
            header.classList.toggle('bg-bg', scrolled);
            header.classList.toggle('border-transparent', !scrolled);
            header.classList.toggle('bg-transparent', !scrolled);
            header.classList.toggle('mix-blend-difference', !scrolled);
            inner.classList.toggle('py-3', scrolled);
            inner.classList.toggle('md:py-3.5', scrolled);
            inner.classList.toggle('py-4', !scrolled);
            inner.classList.toggle('md:py-5', !scrolled);
        };

        new IntersectionObserver(([entry]) => apply(!entry.isIntersecting)).observe(sentinel);
    }

    const links = Array.from(document.querySelectorAll<HTMLAnchorElement>('[data-nav-link]'));
    const byId = new Map(links.map((link) => [new URL(link.href).hash.slice(1), link]));

    // An unmatched id clears every link.
    const setActive = (id: string) => {
        for (const [linkId, link] of byId) {
            const on = linkId === id;
            link.classList.toggle('nav-active', on);

            if (on) link.setAttribute('aria-current', 'true');
            else link.removeAttribute('aria-current');
        }
    };

    if (location.pathname === '/') {
        const sections = Array.from(document.querySelectorAll<HTMLElement>('[data-minimap]')).map((el) => ({
            el,
            navId: el.dataset.nav ?? el.id,
            paddingTop: 0,
        }));

        let lineOffset = 0;

        // Jumps land a section's content, not its top padding, under the header; cache computed offsets on init & resize.
        const refreshMetrics = () => {
            // Section jumps land content at scroll-margin-top (5.5rem in global.css); 4px absorbs subpixel rounding.
            lineOffset = parseFloat(getComputedStyle(document.documentElement).fontSize) * 5.5 + 4;

            for (const section of sections) {
                section.paddingTop = parseFloat(getComputedStyle(section.el).paddingTop);
            }
        };

        let current: string | undefined;
        let queued = false;

        const update = () => {
            queued = false;
            const line = window.scrollY + lineOffset;
            const atEnd = window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2;
            let id = '';

            for (const { el, navId, paddingTop } of sections) {
                if (contentTop(el, paddingTop) + window.scrollY <= line) id = navId;
            }

            // The last sections can't reach the reading line. At the end, honour a jump to one still on screen, else the last.
            if (atEnd) {
                const jumpedTo = sections.find(
                    ({ el, paddingTop }) => el.id && `#${el.id}` === location.hash && contentTop(el, paddingTop) >= 0,
                );

                id = (jumpedTo ?? sections.at(-1))?.navId ?? id;
            }

            if (id === current) return;
            current = id;
            setActive(id);
        };

        const onResize = () => {
            refreshMetrics();
            update();
        };

        window.addEventListener(
            'scroll',
            () => {
                if (queued) return;
                queued = true;
                requestAnimationFrame(update);
            },
            { passive: true },
        );
        window.addEventListener('hashchange', update);
        window.addEventListener('resize', onResize);
        refreshMetrics();
        update();
    } else if (location.pathname.startsWith('/work')) {
        setActive('work');
    }
};

const initFooter = () => {
    const root = document.querySelector<HTMLElement>('[data-footer]');

    if (root && !prefersReducedMotion()) {
        const headline = root.querySelector<HTMLElement>('[data-footer-headline]');
        const hiddenHeadline = headline && isOffscreen(headline) ? headline : null;
        const reveals = Array.from(root.querySelectorAll<HTMLElement>('[data-footer-reveal]')).filter(isOffscreen);
        const animations: Animation[] = [];

        const queue = (el: HTMLElement, keyframes: Keyframe[], options: KeyframeAnimationOptions) => {
            const anim = el.animate(keyframes, { ...options, fill: 'both' });
            anim.pause();
            anim.onfinish = () => anim.cancel();
            animations.push(anim);
        };

        if (hiddenHeadline) {
            queue(hiddenHeadline, [{ transform: 'translateY(110%)' }, { transform: 'translateY(0)' }], {
                duration: 1100,
                easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
            });
        }

        reveals.forEach((el, i) => {
            queue(
                el,
                [
                    { opacity: 0, transform: 'translateY(48px)' },
                    { opacity: 1, transform: 'none' },
                ],
                { duration: 1000, delay: i * 80, easing: 'cubic-bezier(0.25, 1, 0.5, 1)' },
            );
        });

        if (animations.length) {
            const waiting = new AbortController();

            // A short footer never climbs past the lower quarter of a tall window, so the end of the page counts too.
            const revealWhenReached = () => {
                const reached = root.getBoundingClientRect().top <= window.innerHeight * 0.75;
                const atEnd = window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2;

                if (!reached && !atEnd) return;
                waiting.abort();

                for (const anim of animations) anim.play();
            };

            window.addEventListener('scroll', revealWhenReached, { passive: true, signal: waiting.signal });
            window.addEventListener('resize', revealWhenReached, { signal: waiting.signal });
            revealWhenReached();

            // Tabbing into the footer does not always scroll far enough to fire the reveal, which would leave a focused link invisible.
            root.addEventListener(
                'focusin',
                () => {
                    waiting.abort();

                    for (const anim of animations) anim.cancel();
                },
                { once: true },
            );
        }
    }

    const btn = document.querySelector<HTMLButtonElement>('[data-copy-email]');
    const def = btn?.querySelector<HTMLElement>('[data-copy-default]');
    const done = btn?.querySelector<HTMLElement>('[data-copy-done]');
    const fail = btn?.querySelector<HTMLElement>('[data-copy-fail]');
    const emailText = btn?.querySelector<HTMLElement>('[data-copy-text]');

    if (btn && def && done && fail) {
        let timer: ReturnType<typeof setTimeout> | undefined;

        const selectEmail = () => {
            if (!emailText) return;
            const range = document.createRange();
            range.selectNodeContents(emailText);
            const sel = window.getSelection();
            sel?.removeAllRanges();
            sel?.addRange(range);
        };

        const flash = (ok: boolean) => {
            def.classList.add('hidden');
            done.classList.toggle('hidden', !ok);
            fail.classList.toggle('hidden', ok);
            clearTimeout(timer);
            timer = setTimeout(() => {
                done.classList.add('hidden');
                fail.classList.add('hidden');
                def.classList.remove('hidden');
            }, 2000);
        };

        const handleCopy = async () => {
            let ok = false;

            try {
                ok = await copy(btn.dataset.email ?? '');
            } catch {
                ok = false;
            }

            if (ok) {
                track('email_copied');
                track('contact_initiated', { channel: 'email_copy', source: 'footer' });
            } else {
                track('email_copy_failed');
                selectEmail();
            }

            flash(ok);
        };

        btn.addEventListener('click', () => {
            void handleCopy();
        });
    }
};

const mountSeason = (season: Season, effect: SeasonalEffect, toggle: HTMLButtonElement) => {
    const config: SeasonConfig = seasons[season];
    const { label } = config;
    let running: AbortController | undefined;
    let shown = false;

    const show = (delay: number) => {
        if (shown) return;

        shown = true;
        setTimeout(() => toggle.classList.add('is-shown'), delay);
    };

    const turn = (on: boolean, onLoad: boolean) => {
        running?.abort();
        running = on ? new AbortController() : undefined;

        if (running) effect.start(running.signal, { onLoad, reveal: () => show(0) });

        toggle.setAttribute('aria-pressed', String(on));
        toggle.title = `${label}: ${on ? 'on' : 'off'}`;
    };

    const icon = toggle.querySelector('[data-season-icon]');
    const name = toggle.querySelector('[data-season-label]');

    if (icon) icon.innerHTML = effect.icon;

    // The pill's labels are set in capitals, but hex like 0x100 reads wrong as 0X100.
    name?.replaceChildren(
        ...label.split(/(0x\w+)/).map((part) => {
            if (!part.startsWith('0x')) return part;

            const hex = document.createElement('span');
            hex.className = 'normal-case';
            hex.textContent = part;

            return hex;
        }),
    );

    toggle.setAttribute('aria-label', `Seasonal effect: ${label}`);

    const onAtLoad = isPreview() || !isSwitchedOff(season);
    turn(onAtLoad, true);
    toggle.addEventListener('click', () => {
        const on = toggle.getAttribute('aria-pressed') !== 'true';
        turn(on, false);

        if (!isPreview()) rememberSwitch(season, on);

        track('seasonal_effects_toggled', { season, enabled: on });
    });

    // Past the first screen the pill steps aside like the shortcuts hint, so it never covers the text below.
    const hero = document.querySelector('[data-hero]');

    if (hero) {
        new IntersectionObserver(([entry]) => toggle.classList.toggle('is-away', !entry.isIntersecting)).observe(hero);
    } else {
        const stepAside = () => toggle.classList.toggle('is-away', window.scrollY > window.innerHeight);
        window.addEventListener('scroll', stepAside, { passive: true });
        stepAside();
    }

    // Waits out the hero intro so the pill arrives after the page has settled. A surprise waits for its reveal,
    // unless the visitor switched it off before and it never plays.
    if (!config.surprise || !onAtLoad) show(1600);
};

const initSeasonToggle = (season: Season | undefined) => {
    const toggle = document.querySelector<HTMLButtonElement>('[data-season-toggle]');

    if (season && toggle) {
        // A chunk that fails to load (offline, or a deploy replaced it) only costs the visitor the seasonal extras.
        void seasons[season].loadEffect().then(
            (effect) => mountSeason(season, effect, toggle),
            () => {},
        );
    }
};

const initPageChrome = (season: Season | undefined) => {
    // Read from the pill when the tab hides, so switching the season off also retires its title.
    const awayTitle = () =>
        season && document.querySelector('[data-season-toggle]')?.getAttribute('aria-pressed') === 'true'
            ? seasons[season].awayTitle
            : '[ still shipping ] — TB';

    // Restore the title the current page shipped with, not a hardcoded home title.
    const onPageTitle = document.title;

    // Navigating away also hides the page; swapping then would save the joke title into history.
    let leaving = false;

    window.addEventListener('pagehide', () => {
        leaving = true;
    });

    window.addEventListener('pageshow', () => {
        leaving = false;
        document.title = onPageTitle;
    });

    document.addEventListener('visibilitychange', () => {
        if (leaving) return;
        document.title = document.hidden ? awayTitle() : onPageTitle;
    });

    const signature = [
        '%cThomas Breindl%c  Software Engineer\n',
        '%cYou opened the console — good instinct.\n',
        'Hand-built, no template: Astro · GSAP · Tailwind · no framework runtime.\n',
        `Some days bring extras. Preview one with ?season=${Object.keys(seasons).join('|')}\n`,
        'Like the build? %ccontact@thomasbreindl.me',
    ].join('');

    const mono = '"Geist Mono Variable", ui-monospace, monospace';

    console.log(
        signature,
        `color:#e8874a;font:700 15px/1.5 ${mono};letter-spacing:.04em`,
        `color:#88888f;font:400 12px/1.7 ${mono}`,
        `color:#88888f;font:400 12px/1.7 ${mono}`,
        `color:#e8874a;font:400 12px/1.7 ${mono}`,
    );
};

export function initLayout() {
    const season = seasonForThisPage();

    runAsTasks([
        initHeader,
        initSmoothScroll,
        initAnalytics,
        trackSectionViews,
        trackLinkClicks,
        initFooter,
        () => initSeasonToggle(season),
        () => initPageChrome(season),
    ]);
}
