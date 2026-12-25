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

const load = async (key: string): Promise<PostHog> => {
    await firstInteractionOrTimeout(5000);
    await nextIdle();
    const { initPostHog } = await import('./posthog');

    return initPostHog(key);
};

let client: Promise<PostHog | undefined> | undefined;

export function initAnalytics() {
    // A blocker or a failed chunk load leaves analytics off for the visit instead of rejecting on every track().
    if (PUBLIC_POSTHOG_KEY) client ??= load(PUBLIC_POSTHOG_KEY).catch(() => undefined);
}

export function track<E extends keyof AnalyticsEvents>(
    event: E,
    ...[properties]: AnalyticsEvents[E] extends undefined ? [] : [AnalyticsEvents[E]]
) {
    void client?.then((posthog) => posthog?.capture(event, properties));
}

export function trackSectionViews() {
    const observer = new IntersectionObserver(
        (entries) => {
            for (const entry of entries) {
                if (!entry.isIntersecting || !(entry.target instanceof HTMLElement)) continue;
                observer.unobserve(entry.target);
                track('section_viewed', { section: entry.target.dataset.section ?? 'unknown' });
            }
        },
        { rootMargin: '0px 0px -50% 0px' },
    );

    for (const section of document.querySelectorAll('[data-section]')) observer.observe(section);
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
