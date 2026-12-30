import { PUBLIC_POSTHOG_KEY } from 'astro:env/client';
import type { PostHog } from 'posthog-js/dist/module.slim';
import { isExternalHref } from './links';
import type { Season } from './seasons';
import {
    buildCookielessBatchPayload,
    classifyLinkKind,
    classifyPage,
    classifyViewport,
    cleanLinkLabel,
    detectWarmCacheVisit,
    EngagementTracker,
    extractHost,
    extractUtmParams,
    isLikelyBot,
    OPT_OUT_KEY,
    parseAnalyticsToggle,
    sanitizeLandingHash,
    sanitizeUrlForTelemetry,
    stripAnalyticsParam,
    summarizePerformance,
    truncateUserAgent,
    type LinkKind,
    type NavigationTimingSample,
    type PageContext,
    type PageExitProperties,
    type PerformanceSummaryProperties,
    type ResourceTimingSample,
    type TelemetryEventRecord,
    type TelemetryPropertyValue,
    type WarmCacheAssessment,
} from './telemetry';

type ProjectOpenSource = 'card_overlay' | 'case_study_cta' | 'next_project' | 'showcase_back';

type KeyboardNavAction = 'open_help' | 'next' | 'prev' | 'top' | 'bottom';

type MinimapAction = 'label_click' | 'track_click' | 'track_drag';

type NotFoundProperties = {
    missing_path: string;
    referrer?: string;
    referrer_host?: string;
};

type FallbackBaseProperties = PageContext & {
    utm_source?: string;
    utm_medium?: string;
    utm_campaign?: string;
    utm_term?: string;
    utm_content?: string;
    $current_url: string;
    $pathname: string;
    $host: string;
    $raw_user_agent: string;
    $viewport_width: number;
    $viewport_height: number;
    $timezone?: string;
    $timezone_offset: number;
    $referrer?: string;
    $referring_domain?: string;
};

type AnalyticsEvents = {
    section_viewed: { section: string };
    email_copied: undefined;
    email_copy_failed: undefined;
    keyboard_shortcuts_toggled: { enabled: boolean };
    link_clicked: { href: string; host?: string; label?: string; kind?: LinkKind; section?: string };
    seasonal_effects_toggled: { season: Season; enabled: boolean };
    contact_initiated: { channel: 'email_copy' | 'mailto'; source: string };
    project_opened: { slug: string; source: ProjectOpenSource };
    cta_clicked: { name: string; target: string; section?: string };
    case_study_demo_interacted: { project: string; demo: string; option: string };
    minimap_used: { action: MinimapAction; section?: string };
    keyboard_nav_used: { action: KeyboardNavAction };
    page_exit: PageExitProperties;
    performance_summary: PerformanceSummaryProperties;
    resource_error: { tag: string; url: string };
    page_not_found: NotFoundProperties;
    bfcache_restored: undefined;
};

type NetworkConnectionLike = {
    effectiveType?: string;
};

type NavigatorWithConnection = Navigator & {
    connection?: NetworkConnectionLike;
};

const MAX_EARLY_ERRORS = 10;

const MAX_RESOURCE_ERRORS = 10;

const MAX_KEYBOARD_NAV_EVENTS = 15;

const MAX_PENDING_EVENTS = 40;

const readOptOutFlag = (): boolean => {
    try {
        return localStorage.getItem(OPT_OUT_KEY) === '1';
    } catch {
        return false;
    }
};

let optedOut = readOptOutFlag();

let pageStartedIso = new Date().toISOString();

const initialLandingHash = sanitizeLandingHash(location.hash);

let initialized = false;

let loadedClient: PostHog | undefined;

let engagement: EngagementTracker | undefined;

let exitFlushed = false;

let fallbackPageviewSent = false;

let perfReported = false;

let cachedWarmVisit: WarmCacheAssessment | undefined;

let keyboardNavCount = 0;

let sectionElements: HTMLElement[] = [];

let dwellObserver: IntersectionObserver | undefined;

const earlyErrors: Error[] = [];

const pendingEvents: TelemetryEventRecord[] = [];

const pendingVisibleSections = new Set<string>();

const emittedSections = new Set<string>();

const longTasksMs: number[] = [];

const seenResourceErrors = new Set<string>();

let earlyErrorCleanup: (() => void) | undefined;

const syncOptOutPreference = (): boolean => {
    const toggle = parseAnalyticsToggle(location.search);

    if (toggle === 'off') {
        try {
            localStorage.setItem(OPT_OUT_KEY, '1');
        } catch {
            /* storage blocked */
        }

        optedOut = true;
    } else if (toggle === 'on') {
        try {
            localStorage.removeItem(OPT_OUT_KEY);
        } catch {
            /* storage blocked */
        }

        optedOut = false;
    } else {
        optedOut = readOptOutFlag();
    }

    if (toggle) {
        try {
            history.replaceState(history.state, '', stripAnalyticsParam(new URL(location.href)));
        } catch {
            /* history unavailable */
        }
    }

    return optedOut;
};

const getNavigationEntry = (): PerformanceNavigationTiming | undefined => {
    const [entry] = performance.getEntriesByType('navigation');

    return entry instanceof PerformanceNavigationTiming ? entry : undefined;
};

const getPageContext = (): PageContext => {
    const markedNotFound = document.documentElement.dataset.pageType === 'not_found';
    const page = classifyPage(location.pathname, markedNotFound);
    const buildSha = document.documentElement.dataset.build;
    const coarse = window.matchMedia('(pointer: coarse)').matches;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    // SAFETY: Navigator.connection is a Chromium-only Network Information API extension accessed optionally.
    const connection = (navigator as NavigatorWithConnection).connection;
    const nav = getNavigationEntry();

    const context: PageContext = {
        page_type: page.page_type,
        viewport_bucket: classifyViewport(window.innerWidth),
        pointer_type: coarse ? 'coarse' : 'fine',
        reduced_motion: reducedMotion,
    };

    if (buildSha) context.build_sha = buildSha;

    if (page.project_slug) context.project_slug = page.project_slug;

    if (initialLandingHash) context.landing_hash = initialLandingHash;

    if (connection?.effectiveType) context.connection_type = connection.effectiveType;

    if (nav?.type) context.navigation_type = nav.type;

    return context;
};

const hasToolbarLaunchIntent = (): boolean => {
    if (location.hash.includes('__posthog=') || location.hash.includes('state=')) return true;

    try {
        return localStorage.getItem('_postHogToolbarParams') !== null;
    } catch {
        return false;
    }
};

// The SDK chunk (~240 KB raw / ~84 KB gzip) is the site's only long task, so it waits until the
// visitor interacts, or until a visitor who only reads has been on the page for a few seconds.
const firstInteractionOrTimeout = (ms: number, immediate: boolean) =>
    new Promise<void>((resolve) => {
        if (immediate) {
            resolve();

            return;
        }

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

const load = async (key: string, enableToolbar: boolean): Promise<PostHog> => {
    await firstInteractionOrTimeout(3500, enableToolbar);
    await nextIdle();
    const { initPostHog } = await import('./posthog');
    const instance = initPostHog(key, getPageContext, () => optedOut, enableToolbar);
    loadedClient = instance;

    earlyErrorCleanup?.();
    earlyErrorCleanup = undefined;

    if (!optedOut) {
        if (!fallbackPageviewSent) {
            fallbackPageviewSent = true;
            instance.capture('$pageview', undefined, { timestamp: new Date(pageStartedIso) });
        }

        for (const entry of pendingEvents.splice(0)) {
            instance.capture(entry.event, entry.properties, { timestamp: new Date(entry.timestamp) });
        }

        for (const err of earlyErrors.splice(0)) {
            instance.captureException(err, { early_boot_error: true });
        }
    } else {
        pendingEvents.length = 0;
        earlyErrors.length = 0;
    }

    return instance;
};

const findSectionName = (el: Element): string | undefined => {
    const section = el.closest<HTMLElement>('[data-section], [data-minimap]');

    return section?.dataset.section ?? section?.dataset.minimap;
};

const currentScrollState = () => {
    const doc = document.documentElement;
    const maxScrollable = Math.max(0, doc.scrollHeight - window.innerHeight);

    if (maxScrollable <= 0) return { pct: 100, reachedEnd: true };

    const pct = ((window.scrollY + window.innerHeight) / doc.scrollHeight) * 100;
    const reachedEnd = window.scrollY + window.innerHeight >= doc.scrollHeight - 4;

    return { pct, reachedEnd };
};

const emitSectionViewed = (name: string) => {
    if (emittedSections.has(name)) return;

    if (document.hidden) {
        pendingVisibleSections.add(name);

        return;
    }

    emittedSections.add(name);
    track('section_viewed', { section: name });
};

const flushPendingSectionViews = () => {
    if (document.hidden) return;

    for (const name of pendingVisibleSections) {
        if (emittedSections.has(name)) continue;
        emittedSections.add(name);
        track('section_viewed', { section: name });
    }

    pendingVisibleSections.clear();
};

const readResourceSamples = (): ResourceTimingSample[] => {
    const samples: ResourceTimingSample[] = [];

    for (const entry of performance.getEntriesByType('resource')) {
        if (!(entry instanceof PerformanceResourceTiming)) continue;

        if (entry.name.includes('/ingest/')) continue;

        samples.push({
            name: entry.name,
            duration: entry.duration,
            transferSize: entry.transferSize,
            decodedBodySize: entry.decodedBodySize,
        });
    }

    return samples;
};

const assessWarmCache = (resources: readonly ResourceTimingSample[]): WarmCacheAssessment => {
    if (cachedWarmVisit) return cachedWarmVisit;

    const nav = getNavigationEntry();
    const referrerHost = document.referrer ? extractHost(document.referrer) : undefined;
    const sameOriginReferrer = referrerHost === location.hostname.toLowerCase();
    const assessment = detectWarmCacheVisit(nav?.type, sameOriginReferrer, resources, location.origin);

    if (assessment.warm_cache_visit !== undefined) cachedWarmVisit = assessment;

    return assessment;
};

const buildPerformanceSummary = (): PerformanceSummaryProperties => {
    const navEntry = getNavigationEntry();
    const resources = readResourceSamples();
    const warmCache = assessWarmCache(resources);

    const navSample: NavigationTimingSample | undefined = navEntry
        ? {
              responseStart: navEntry.responseStart,
              domInteractive: navEntry.domInteractive,
              domComplete: navEntry.domComplete,
              loadEventEnd: navEntry.loadEventEnd,
              transferSize: navEntry.transferSize,
              decodedBodySize: navEntry.decodedBodySize,
              nextHopProtocol: navEntry.nextHopProtocol,
          }
        : undefined;

    return summarizePerformance(navSample, resources, longTasksMs, location.origin, warmCache);
};

const flushPerformanceSummary = () => {
    if (perfReported || optedOut || !PUBLIC_POSTHOG_KEY) return;
    perfReported = true;
    track('performance_summary', buildPerformanceSummary());
};

const resolveTimezone = (): string | undefined => {
    try {
        return Intl.DateTimeFormat().resolvedOptions().timeZone || undefined;
    } catch {
        return undefined;
    }
};

const sendFallbackBeacon = (exitProperties: PageExitProperties) => {
    if (!PUBLIC_POSTHOG_KEY || optedOut || !navigator.sendBeacon) return;

    if (isLikelyBot(navigator.userAgent, navigator.webdriver)) return;

    const nowIso = new Date().toISOString();
    const utm = extractUtmParams(location.search);
    const referrerHost = document.referrer ? extractHost(document.referrer) : undefined;
    const currentUrl = `${location.origin}${location.pathname}${location.search}`;
    const timezone = resolveTimezone();

    const baseProperties: FallbackBaseProperties = {
        ...getPageContext(),
        ...utm,
        $current_url: currentUrl,
        $pathname: location.pathname,
        $host: location.host,
        $raw_user_agent: truncateUserAgent(navigator.userAgent),
        $viewport_width: window.innerWidth,
        $viewport_height: window.innerHeight,
        $timezone_offset: new Date().getTimezoneOffset(),
    };

    if (timezone) baseProperties.$timezone = timezone;

    if (document.referrer) baseProperties.$referrer = document.referrer;

    if (referrerHost) baseProperties.$referring_domain = referrerHost;

    const batchEvents: TelemetryEventRecord[] = [];

    if (!fallbackPageviewSent) {
        fallbackPageviewSent = true;
        batchEvents.push({ event: '$pageview', properties: {}, timestamp: pageStartedIso });
    }

    for (const entry of pendingEvents.splice(0)) {
        batchEvents.push(entry);
    }

    for (const err of earlyErrors.splice(0)) {
        batchEvents.push({
            event: '$exception',
            properties: {
                $exception_type: err.name || 'Error',
                $exception_message: err.message || 'Uncaught error before telemetry loaded',
                early_boot_error: true,
            },
            timestamp: nowIso,
        });
    }

    if (!perfReported) {
        perfReported = true;
        batchEvents.push({
            event: 'performance_summary',
            properties: buildPerformanceSummary(),
            timestamp: nowIso,
        });
    }

    batchEvents.push({ event: 'page_exit', properties: exitProperties, timestamp: nowIso });

    const payload = buildCookielessBatchPayload(PUBLIC_POSTHOG_KEY, batchEvents, baseProperties);
    navigator.sendBeacon('/ingest/batch/', new Blob([JSON.stringify(payload)], { type: 'text/plain' }));
};

const flushExit = (isFinalExit: boolean) => {
    if (exitFlushed || optedOut || !PUBLIC_POSTHOG_KEY || !engagement) return;
    exitFlushed = true;

    const { pct, reachedEnd } = currentScrollState();
    engagement.recordScroll(pct, reachedEnd);

    const warmCache = assessWarmCache(readResourceSamples());

    const properties = engagement.snapshot(
        performance.now(),
        Boolean(loadedClient),
        isFinalExit,
        warmCache.warm_cache_visit,
    );

    if (loadedClient) {
        if (!perfReported) {
            perfReported = true;
            loadedClient.capture('performance_summary', buildPerformanceSummary(), {
                transport: 'sendBeacon',
                send_instantly: true,
            });
        }

        loadedClient.capture('page_exit', properties, {
            transport: 'sendBeacon',
            send_instantly: true,
        });

        return;
    }

    sendFallbackBeacon(properties);
};

const onWindowError = (event: ErrorEvent) => {
    if (earlyErrors.length >= MAX_EARLY_ERRORS) return;

    const err =
        event.error instanceof Error
            ? event.error
            : new Error(event.message || 'Uncaught error before telemetry loaded');

    earlyErrors.push(err);
};

const onUnhandledRejection = (event: PromiseRejectionEvent) => {
    if (earlyErrors.length >= MAX_EARLY_ERRORS) return;

    const err =
        event.reason instanceof Error
            ? event.reason
            : new Error(
                  event.reason === undefined || event.reason === null
                      ? 'Unhandled promise rejection'
                      : String(event.reason),
              );

    earlyErrors.push(err);
};

const initEarlyErrorCapture = () => {
    window.addEventListener('error', onWindowError);
    window.addEventListener('unhandledrejection', onUnhandledRejection);

    earlyErrorCleanup = () => {
        window.removeEventListener('error', onWindowError);
        window.removeEventListener('unhandledrejection', onUnhandledRejection);
    };

    // PostHog does not capture failed <img>, <script>, or <link> loads, so keep this listener for the full visit.
    window.addEventListener(
        'error',
        (event) => {
            if (seenResourceErrors.size >= MAX_RESOURCE_ERRORS) return;

            const target = event.target;

            if (
                !(target instanceof HTMLImageElement) &&
                !(target instanceof HTMLScriptElement) &&
                !(target instanceof HTMLLinkElement)
            ) {
                return;
            }

            const rawUrl =
                target instanceof HTMLLinkElement
                    ? target.href
                    : target instanceof HTMLImageElement
                      ? target.currentSrc || target.src
                      : target.src;

            if (!rawUrl || rawUrl.includes('/ingest/')) return;

            const cleanUrl = sanitizeUrlForTelemetry(rawUrl, location.origin);
            const dedupeKey = `${target.tagName}:${cleanUrl}`;

            if (seenResourceErrors.has(dedupeKey)) return;
            seenResourceErrors.add(dedupeKey);

            track('resource_error', { tag: target.tagName.toLowerCase(), url: cleanUrl });
        },
        true,
    );
};

const schedulePerformanceSummary = () => {
    void nextIdle().then(flushPerformanceSummary);
};

const initPerformanceTracking = () => {
    if (typeof PerformanceObserver !== 'undefined') {
        try {
            const observer = new PerformanceObserver((list) => {
                for (const entry of list.getEntries()) {
                    if (longTasksMs.length < 100) longTasksMs.push(entry.duration);
                }
            });

            observer.observe({ type: 'longtask', buffered: true });
        } catch {
            /* longtask unsupported in this browser */
        }
    }

    if (document.readyState === 'complete') {
        schedulePerformanceSummary();
    } else {
        window.addEventListener('load', schedulePerformanceSummary, { once: true });
    }
};

const initEngagementTracking = () => {
    engagement = new EngagementTracker(performance.now(), !document.hidden);

    const initialScroll = currentScrollState();
    engagement.recordScroll(initialScroll.pct, initialScroll.reachedEnd);

    let scrollQueued = false;

    const recordScroll = () => {
        scrollQueued = false;
        const state = currentScrollState();
        engagement?.recordScroll(state.pct, state.reachedEnd);

        if (state.reachedEnd) {
            const last = sectionElements.at(-1);
            const lastName = last?.dataset.section ?? last?.dataset.minimap;

            if (lastName) emitSectionViewed(lastName);
        }
    };

    window.addEventListener(
        'scroll',
        () => {
            if (scrollQueued) return;
            scrollQueued = true;
            requestAnimationFrame(recordScroll);
        },
        { passive: true },
    );

    const onInteraction = () => {
        engagement?.recordInteraction(performance.now());
    };

    for (const type of ['pointerdown', 'keydown']) {
        window.addEventListener(type, onInteraction, { passive: true });
    }

    const isCoarsePointer = window.matchMedia('(pointer: coarse)').matches;

    document.addEventListener('visibilitychange', () => {
        const now = performance.now();

        if (document.hidden) {
            engagement?.setVisibility(false, now);

            // Mobile browsers often terminate backgrounded tabs without firing pagehide.
            if (isCoarsePointer) flushExit(false);
        } else {
            exitFlushed = false;
            engagement?.setVisibility(true, now);
            flushPendingSectionViews();
        }
    });

    window.addEventListener('pagehide', () => flushExit(true));

    window.addEventListener('pageshow', (event) => {
        if (!event.persisted) return;

        pageStartedIso = new Date().toISOString();
        exitFlushed = false;
        fallbackPageviewSent = false;
        perfReported = false;
        emittedSections.clear();
        pendingVisibleSections.clear();

        engagement = new EngagementTracker(performance.now(), !document.hidden);
        const restoredScroll = currentScrollState();
        engagement.recordScroll(restoredScroll.pct, restoredScroll.reachedEnd);

        if (dwellObserver) {
            dwellObserver.disconnect();

            for (const section of sectionElements) dwellObserver.observe(section);
        }

        if (loadedClient && !optedOut) {
            fallbackPageviewSent = true;
            loadedClient.capture('$pageview', undefined, { timestamp: new Date(pageStartedIso) });
        }

        track('bfcache_restored');
    });
};

const trackNotFoundIfApplicable = () => {
    if (document.documentElement.dataset.pageType !== 'not_found') return;

    const referrer = document.referrer || undefined;
    const referrerHost = referrer ? extractHost(referrer) : undefined;

    const payload: NotFoundProperties = {
        missing_path: location.pathname,
    };

    if (referrer) payload.referrer = sanitizeUrlForTelemetry(referrer, location.origin);

    if (referrerHost) payload.referrer_host = referrerHost;

    track('page_not_found', payload);
};

export function initAnalytics() {
    if (initialized) return;
    initialized = true;

    const isOptedOut = syncOptOutPreference();

    if (!PUBLIC_POSTHOG_KEY) return;

    const enableToolbar = hasToolbarLaunchIntent();

    // Allow the PostHog Toolbar to load for the site owner even when capture is opted out; before_send still drops events.
    if (isOptedOut && !enableToolbar) return;

    // Start SDK loading first so any synchronous track() calls below join the single ordered queue.
    void load(PUBLIC_POSTHOG_KEY, enableToolbar).catch(() => undefined);

    if (isOptedOut) return;

    initEarlyErrorCapture();
    initEngagementTracking();
    initPerformanceTracking();
    trackNotFoundIfApplicable();
}

export function track<E extends keyof AnalyticsEvents>(
    event: E,
    ...[properties]: AnalyticsEvents[E] extends undefined ? [] : [AnalyticsEvents[E]]
) {
    if (optedOut || !PUBLIC_POSTHOG_KEY) return;

    if (loadedClient) {
        loadedClient.capture(event, properties);

        return;
    }

    if (pendingEvents.length < MAX_PENDING_EVENTS) {
        // SAFETY: Every AnalyticsEvents payload is a flat object whose fields satisfy TelemetryPropertyValue.
        const recordProperties = (properties ?? {}) as Record<string, TelemetryPropertyValue>;
        pendingEvents.push({
            event,
            properties: recordProperties,
            timestamp: new Date().toISOString(),
        });
    }
}

export function trackKeyboardNav(action: KeyboardNavAction) {
    if (keyboardNavCount >= MAX_KEYBOARD_NAV_EVENTS) return;
    keyboardNavCount += 1;
    track('keyboard_nav_used', { action });
}

export function trackSectionViews() {
    if (optedOut || !PUBLIC_POSTHOG_KEY) return;

    sectionElements = Array.from(document.querySelectorAll<HTMLElement>('[data-section], [data-minimap]'));

    if (!sectionElements.length) return;

    // A center viewport band is height-independent, so tall sections like Work on mobile still register dwell.
    dwellObserver = new IntersectionObserver(
        (entries) => {
            const now = performance.now();

            for (const entry of entries) {
                if (!(entry.target instanceof HTMLElement)) continue;
                const name = entry.target.dataset.section ?? entry.target.dataset.minimap ?? 'unknown';
                engagement?.setSectionVisibility(name, entry.isIntersecting, now);

                if (entry.isIntersecting) emitSectionViewed(name);
            }
        },
        { threshold: 0, rootMargin: '-20% 0px -20% 0px' },
    );

    for (const section of sectionElements) {
        dwellObserver.observe(section);
    }
}

// Autocapture misses the click that triggers the SDK load. Queued clicks replay after $pageview,
// and links leaving the page flush via the exit beacon if the SDK has not booted yet.
export function trackLinkClicks() {
    if (optedOut || !PUBLIC_POSTHOG_KEY) return;

    document.addEventListener('click', (event) => {
        if (!(event.target instanceof Element)) return;

        const link = event.target.closest('a');

        if (!link) return;

        const rawHref = link.getAttribute('href') ?? '';
        const section = findSectionName(link);
        const label = link.dataset.trackLabel ?? cleanLinkLabel(link.textContent);

        const opensInCurrentTab =
            !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey && link.target !== '_blank';

        if (rawHref.startsWith('mailto:')) {
            engagement?.recordNavigationExit('mailto', 'email');
            track('contact_initiated', {
                channel: 'mailto',
                source: link.dataset.trackSource ?? section ?? 'unknown',
            });
            track('link_clicked', { href: link.href, kind: 'email', label, section });

            return;
        }

        if (isExternalHref(rawHref) || rawHref.startsWith('/showcase/')) {
            const kind = classifyLinkKind(link.href);
            const host = extractHost(link.href);
            engagement?.recordNavigationExit('outbound_link', sanitizeUrlForTelemetry(link.href, location.origin));
            track('link_clicked', { href: link.href, host, kind, label, section });

            return;
        }

        const projectSlug = link.dataset.trackProject;
        const projectSource = link.dataset.trackProjectSource;

        if (
            projectSlug &&
            (projectSource === 'card_overlay' ||
                projectSource === 'case_study_cta' ||
                projectSource === 'next_project' ||
                projectSource === 'showcase_back')
        ) {
            track('project_opened', { slug: projectSlug, source: projectSource });
        }

        const ctaName = link.dataset.trackCta;

        if (ctaName) {
            track('cta_clicked', {
                name: ctaName,
                target: rawHref || '/',
                section,
            });
        }

        if (opensInCurrentTab && rawHref && !rawHref.startsWith('#')) {
            engagement?.recordNavigationExit('internal_nav', sanitizeUrlForTelemetry(link.href, location.origin));
        }
    });
}
