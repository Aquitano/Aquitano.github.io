import { PUBLIC_POSTHOG_KEY } from 'astro:env/client';
import type { PostHog } from 'posthog-js/dist/module.slim';
import { isExternalHref } from './links';
import type { Season } from './seasons';

type AnalyticsEvents = {
    section_viewed: { section: string };
    email_copied: undefined;
    keyboard_shortcuts_toggled: { enabled: boolean };
    link_clicked: { href: string };
    seasonal_effects_toggled: { season: Season; enabled: boolean };
};

// The SDK's ~100 KB parse is the site's only long task, so it waits until the visitor
// interacts, or until a visitor who only reads has been on the page for a few seconds.
const firstInteractionOrTimeout = (ms: number) =>
    new Promise<void>((resolve) => {
        const controller = new AbortController();

        const start = () => {
            controller.abort();
            resolve();
        };

        for (const type of ['pointerdown', 'keydown', 'wheel', 'touchstart']) {
            window.addEventListener(type, start, { passive: true, signal: controller.signal });
        }

        setTimeout(start, ms);
    });

// Let the browser paint the response to the first interaction before fetching and parsing the SDK.
const nextIdle = () =>
    new Promise<void>((resolve) => {
        if (typeof requestIdleCallback !== 'undefined') {
            requestIdleCallback(() => resolve(), { timeout: 1000 });
        } else {
            setTimeout(resolve, 0);
        }
    });

// A tab opened in the background is not a visit until someone looks at it.
const firstVisible = () =>
    new Promise<void>((resolve) => {
        if (document.hidden) document.addEventListener('visibilitychange', () => resolve(), { once: true });
        else resolve();
    });

// Counts visitors who leave before the SDK loads. Without this, quick exits go missing and a fast click
// on a project makes this site look like the visit's source. The fields copy what the SDK sends;
// PostHog drops cookieless events that lack a user agent, host or timestamp.
const sendEarlyPageview = (key: string, startedAt: Date, title: string) => {
    const { userAgent, webdriver } = navigator;

    if (webdriver || /bot\b|crawl|spider|headless|lighthouse/i.test(userAgent)) return true;

    const params = new URLSearchParams(location.search);
    const utm = [...params].filter(([name]) => name.startsWith('utm_'));

    const properties = {
        ...Object.fromEntries(utm),
        distinct_id: '$posthog_cookieless',
        $cookieless_mode: true,
        $process_person_profile: false,
        $lib: 'web',
        $current_url: location.origin + location.pathname + location.search,
        $host: location.host,
        $pathname: location.pathname,
        $referrer: document.referrer || '$direct',
        $referring_domain: document.referrer ? new URL(document.referrer).host : '$direct',
        $raw_user_agent: userAgent,
        $device_type: /Mobi/.test(userAgent) ? 'Mobile' : 'Desktop',
        $timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        title,
        left_early: true,
    };

    const event = { event: '$pageview', timestamp: startedAt.toISOString(), properties };
    const body = { api_key: key, batch: [event], sent_at: new Date().toISOString() };

    return navigator.sendBeacon('/ingest/e/', JSON.stringify(body));
};

const OPT_OUT_KEY = 'analytics';

// Somebody can opt out in another tab while this page stays open.
const hasOptedOut = () => {
    try {
        return localStorage.getItem(OPT_OUT_KEY) === 'off';
    } catch {
        return false;
    }
};

const load = async (key: string): Promise<PostHog> => {
    // Read now, because hiding the tab swaps in a joke title.
    const { title } = document;
    await firstVisible();
    const startedAt = new Date();
    const beforeSdk = new AbortController();
    let counted = false;

    document.addEventListener(
        'visibilitychange',
        () => {
            counted = hasOptedOut() || sendEarlyPageview(key, startedAt, title);
        },
        { once: true, signal: beforeSdk.signal },
    );

    await firstInteractionOrTimeout(5000);
    await nextIdle();
    const { initPostHog } = await import('./posthog').finally(() => beforeSdk.abort());
    const posthog = initPostHog(key, hasOptedOut);

    // Dated to the start of the visit, so time on page includes the wait for the SDK.
    // Sent instantly, because the visitor may already be on the way to the next page.
    if (!counted) posthog.capture('$pageview', undefined, { timestamp: startedAt, send_instantly: true });

    return posthog;
};

// ?analytics=off on any page opts this browser out, ?analytics=on opts it back in.
const isOptedOut = () => {
    const choice = new URLSearchParams(location.search).get('analytics');

    try {
        if (choice === 'off') localStorage.setItem(OPT_OUT_KEY, 'off');

        if (choice === 'on') localStorage.removeItem(OPT_OUT_KEY);

        return hasOptedOut();
    } catch {
        return choice === 'off';
    }
};

let client: Promise<PostHog | undefined> | undefined;

export function initAnalytics() {
    // A blocker or a failed chunk load leaves analytics off for the visit instead of rejecting on every track().
    if (PUBLIC_POSTHOG_KEY && !isOptedOut()) client ??= load(PUBLIC_POSTHOG_KEY).catch(() => undefined);
}

export function track<E extends keyof AnalyticsEvents>(
    event: E,
    ...[properties]: AnalyticsEvents[E] extends undefined ? [] : [AnalyticsEvents[E]]
) {
    void client?.then((posthog) => posthog?.capture(event, properties));
}

// A section counts once it stays on screen for a second, so jumping past it from the menu does not.
export function trackSectionViews() {
    const timers = new Map<Element, ReturnType<typeof setTimeout>>();

    const observer = new IntersectionObserver(
        (entries) => {
            for (const { target, isIntersecting } of entries) {
                clearTimeout(timers.get(target));

                if (!isIntersecting || !(target instanceof HTMLElement)) continue;

                const count = () => {
                    // Nobody reads it in a hidden tab.
                    if (document.hidden) {
                        timers.set(target, setTimeout(count, 1000));

                        return;
                    }

                    observer.unobserve(target);
                    track('section_viewed', { section: target.dataset.minimap ?? 'unknown' });
                };

                timers.set(target, setTimeout(count, 1000));
            }
        },
        { rootMargin: '0px 0px -50% 0px' },
    );

    for (const section of document.querySelectorAll('[data-minimap]')) observer.observe(section);
}

// Autocapture misses the click that triggers the SDK load. track() waits for the SDK, and these
// links leave the page open (new tab or mail client), so the event still gets sent.
export function trackLinkClicks() {
    document.addEventListener('click', ({ target }) => {
        if (!(target instanceof Element)) return;

        const link = target.closest('a');

        if (link && isExternalHref(link.getAttribute('href') ?? '')) track('link_clicked', { href: link.href });
    });
}
