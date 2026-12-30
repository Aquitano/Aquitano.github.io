export type PageType = 'home' | 'case_study' | 'privacy' | 'not_found' | 'showcase' | 'other';

export type ViewportBucket = 'mobile' | 'tablet' | 'desktop' | 'wide';

export type PointerType = 'fine' | 'coarse';

export type ExitType = 'internal_nav' | 'outbound_link' | 'mailto' | 'tab_hidden_or_closed';

export type EngagementTier = 'bounce' | 'skim' | 'engaged' | 'deep';

export type LinkKind = 'email' | 'social' | 'repo' | 'demo' | 'external';

export type PageClassification = {
    page_type: PageType;
    project_slug?: string;
};

export type PageContext = {
    build_sha?: string;
    page_type: PageType;
    project_slug?: string;
    landing_hash?: string;
    viewport_bucket: ViewportBucket;
    pointer_type: PointerType;
    reduced_motion: boolean;
    connection_type?: string;
    navigation_type?: string;
};

export type WarmCacheAssessment = {
    warm_cache_visit?: boolean;
    cached_asset_ratio?: number;
};

export type PageExitProperties = {
    active_ms: number;
    total_ms: number;
    max_scroll_pct: number;
    sections_viewed: string[];
    sections_viewed_count: number;
    section_dwell_ms: Record<string, number>;
    last_visible_section?: string;
    reached_end: boolean;
    had_interaction: boolean;
    interaction_count: number;
    first_interaction_ms?: number;
    engagement_tier: EngagementTier;
    exit_type: ExitType;
    exit_target?: string;
    warm_cache_visit?: boolean;
    is_final_exit: boolean;
    sdk_loaded: boolean;
};

export type NavigationTimingSample = {
    responseStart: number;
    domInteractive: number;
    domComplete: number;
    loadEventEnd: number;
    transferSize: number;
    decodedBodySize: number;
    nextHopProtocol: string;
};

export type ResourceTimingSample = {
    name: string;
    duration: number;
    transferSize: number;
    decodedBodySize: number;
};

export type PerformanceSummaryProperties = {
    ttfb_ms?: number;
    dom_interactive_ms?: number;
    dom_complete_ms?: number;
    load_ms?: number;
    page_transfer_kb?: number;
    resource_count: number;
    slow_resource_count: number;
    slowest_resource_ms?: number;
    slowest_resource_url?: string;
    protocol?: string;
    cache_hit?: boolean;
    warm_cache_visit?: boolean;
    cached_asset_ratio?: number;
    long_task_count: number;
    max_long_task_ms: number;
    total_blocking_ms: number;
};

export type UtmParams = {
    utm_source?: string;
    utm_medium?: string;
    utm_campaign?: string;
    utm_term?: string;
    utm_content?: string;
};

export type TelemetryPropertyValue = string | number | boolean | string[] | Record<string, number> | undefined;

export type TelemetryEventRecord = {
    event: string;
    properties: Record<string, TelemetryPropertyValue>;
    timestamp: string;
};

export type CookielessBatchPayload = {
    api_key: string;
    batch: Array<{
        event: string;
        distinct_id: '$posthog_cookieless';
        timestamp: string;
        properties: Record<string, TelemetryPropertyValue>;
    }>;
};

export const OPT_OUT_KEY = 'analytics-opt-out';

const SLOW_RESOURCE_MS = 500;

const MAX_UA_LENGTH = 1000;

const SOCIAL_HOSTS = new Set([
    'github.com',
    'www.github.com',
    'linkedin.com',
    'www.linkedin.com',
    'x.com',
    'twitter.com',
    'www.twitter.com',
]);

const BOT_PATTERN =
    /bot|crawler|spider|lighthouse|headlesschrome|playwright|puppeteer|cypress|vercel-screenshot|vercelbot|slurp|facebookexternal|slackbot|whatsapp|linkpreview|pagepreview|bingpreview|gptbot|chatgpt-user|perplexitybot|oai-searchbot|bytespider|ahrefs|semrush/i;

export function classifyPage(pathname: string, markedNotFound = false): PageClassification {
    if (markedNotFound) return { page_type: 'not_found' };

    const normalized = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;

    if (normalized === '/' || normalized === '') return { page_type: 'home' };

    if (normalized === '/privacy') return { page_type: 'privacy' };

    if (normalized === '/404') return { page_type: 'not_found' };

    if (normalized.startsWith('/work/')) {
        const slug = normalized.slice('/work/'.length).split('/')[0];

        return slug ? { page_type: 'case_study', project_slug: slug } : { page_type: 'other' };
    }

    if (normalized.startsWith('/showcase')) return { page_type: 'showcase' };

    return { page_type: 'other' };
}

export function classifyViewport(width: number): ViewportBucket {
    if (width < 640) return 'mobile';

    if (width < 1024) return 'tablet';

    if (width < 1440) return 'desktop';

    return 'wide';
}

export function extractHost(rawUrl: string): string | undefined {
    try {
        return new URL(rawUrl).hostname.toLowerCase();
    } catch {
        return undefined;
    }
}

export function classifyLinkKind(href: string): LinkKind {
    if (/^mailto:/i.test(href)) return 'email';

    let parsed: URL;

    try {
        parsed = new URL(href);
    } catch {
        return 'external';
    }

    const host = parsed.hostname.toLowerCase();

    if (host === 'github.com' || host === 'www.github.com') {
        const segments = parsed.pathname.split('/').filter(Boolean);

        return segments.length >= 2 ? 'repo' : 'social';
    }

    if (SOCIAL_HOSTS.has(host)) return 'social';

    if (
        host.endsWith('.thomasbreindl.me') ||
        host === 'aquitano.me' ||
        host.endsWith('.aquitano.me') ||
        host.includes('demo') ||
        host.includes('vercel.app') ||
        parsed.pathname.startsWith('/showcase/')
    ) {
        return 'demo';
    }

    return 'external';
}

export function sanitizeUrlForTelemetry(rawUrl: string, currentOrigin: string): string {
    try {
        const parsed = new URL(rawUrl, currentOrigin);

        if (parsed.origin === currentOrigin) return parsed.pathname;

        return `${parsed.origin}${parsed.pathname}`;
    } catch {
        return rawUrl.split(/[?#]/, 1)[0] ?? rawUrl;
    }
}

export function sanitizeLandingHash(rawHash: string): string | undefined {
    if (!rawHash || rawHash.length < 2 || rawHash.length > 40) return undefined;

    if (!/^#[a-z0-9_-]+$/i.test(rawHash)) return undefined;

    return rawHash.toLowerCase();
}

export function cleanLinkLabel(rawText: string | null | undefined): string | undefined {
    if (!rawText) return undefined;

    const cleaned = rawText
        .replace(/\(opens in new tab\)/gi, '')
        .replace(/\s+/g, ' ')
        .trim();

    return cleaned ? cleaned.slice(0, 80) : undefined;
}

export function truncateUserAgent(userAgent: string): string {
    if (userAgent.length <= MAX_UA_LENGTH) return userAgent;

    return `${userAgent.slice(0, MAX_UA_LENGTH - 3)}...`;
}

export function parseAnalyticsToggle(search: string): 'off' | 'on' | undefined {
    const value = new URLSearchParams(search).get('analytics')?.toLowerCase();

    if (value === 'off' || value === '0' || value === 'false') return 'off';

    if (value === 'on' || value === '1' || value === 'true') return 'on';

    return undefined;
}

export function stripAnalyticsParam(url: URL): string {
    const next = new URL(url.href);
    next.searchParams.delete('analytics');
    const search = next.searchParams.toString();

    return `${next.pathname}${search ? `?${search}` : ''}${next.hash}`;
}

export function isLikelyBot(userAgent: string, webdriver: boolean): boolean {
    if (webdriver) return true;

    if (!userAgent) return true;

    return BOT_PATTERN.test(userAgent);
}

export function extractUtmParams(search: string): UtmParams {
    const params = new URLSearchParams(search);
    const utm: UtmParams = {};

    const source = params.get('utm_source');

    if (source) utm.utm_source = source;

    const medium = params.get('utm_medium');

    if (medium) utm.utm_medium = medium;

    const campaign = params.get('utm_campaign');

    if (campaign) utm.utm_campaign = campaign;

    const term = params.get('utm_term');

    if (term) utm.utm_term = term;

    const content = params.get('utm_content');

    if (content) utm.utm_content = content;

    return utm;
}

export function detectWarmCacheVisit(
    navigationType: string | undefined,
    sameOriginReferrer: boolean,
    resources: readonly ResourceTimingSample[],
    currentOrigin: string,
): WarmCacheAssessment {
    // Only evaluate on fresh external/direct landings; internal hops and reloads naturally have warm caches.
    if (navigationType !== 'navigate' || sameOriginReferrer) return {};

    let measured = 0;
    let cached = 0;
    let warmFont = false;

    for (const resource of resources) {
        if (resource.decodedBodySize <= 0) continue;

        let parsed: URL;

        try {
            parsed = new URL(resource.name, currentOrigin);
        } catch {
            continue;
        }

        if (parsed.origin !== currentOrigin) continue;

        const isFont = parsed.pathname.endsWith('.woff2');
        const isStaticAsset = isFont || parsed.pathname.startsWith('/_astro/');

        if (!isStaticAsset) continue;

        measured += 1;

        if (resource.transferSize === 0) {
            cached += 1;

            if (isFont) warmFont = true;
        }
    }

    if (measured === 0) return {};

    const ratio = cached / measured;

    return {
        warm_cache_visit: warmFont || ratio >= 0.5,
        cached_asset_ratio: Math.round(ratio * 100) / 100,
    };
}

export function classifyEngagementTier(
    activeMs: number,
    maxScrollPct: number,
    reachedEnd: boolean,
    hadInteraction: boolean,
    exitType: ExitType,
): EngagementTier {
    if (activeMs < 5000 && maxScrollPct < 25 && !hadInteraction && exitType === 'tab_hidden_or_closed') {
        return 'bounce';
    }

    if (
        (activeMs >= 30_000 && maxScrollPct >= 60) ||
        reachedEnd ||
        exitType === 'mailto' ||
        exitType === 'internal_nav'
    ) {
        return 'deep';
    }

    if (activeMs >= 10_000 || maxScrollPct >= 50 || hadInteraction) {
        return 'engaged';
    }

    return 'skim';
}

export function summarizePerformance(
    nav: NavigationTimingSample | undefined,
    resources: readonly ResourceTimingSample[],
    longTasksMs: readonly number[],
    currentOrigin: string,
    warmCache: WarmCacheAssessment = {},
): PerformanceSummaryProperties {
    let totalTransferBytes = nav ? Math.max(0, nav.transferSize) : 0;
    let slowCount = 0;
    let slowestMs = 0;
    let slowestUrl: string | undefined;

    for (const resource of resources) {
        totalTransferBytes += Math.max(0, resource.transferSize);

        if (resource.duration >= SLOW_RESOURCE_MS) slowCount += 1;

        if (resource.duration > slowestMs) {
            slowestMs = resource.duration;
            slowestUrl = sanitizeUrlForTelemetry(resource.name, currentOrigin);
        }
    }

    let maxLongTaskMs = 0;
    let totalBlockingMs = 0;

    for (const duration of longTasksMs) {
        if (duration > maxLongTaskMs) maxLongTaskMs = duration;

        if (duration > 50) totalBlockingMs += duration - 50;
    }

    const summary: PerformanceSummaryProperties = {
        resource_count: resources.length,
        slow_resource_count: slowCount,
        long_task_count: longTasksMs.length,
        max_long_task_ms: Math.round(maxLongTaskMs),
        total_blocking_ms: Math.round(totalBlockingMs),
    };

    if (nav) {
        if (nav.responseStart > 0) summary.ttfb_ms = Math.round(nav.responseStart);

        if (nav.domInteractive > 0) summary.dom_interactive_ms = Math.round(nav.domInteractive);

        if (nav.domComplete > 0) summary.dom_complete_ms = Math.round(nav.domComplete);

        if (nav.loadEventEnd > 0) summary.load_ms = Math.round(nav.loadEventEnd);

        if (nav.nextHopProtocol) summary.protocol = nav.nextHopProtocol;

        if (nav.decodedBodySize > 0) summary.cache_hit = nav.transferSize === 0;
    }

    if (warmCache.warm_cache_visit !== undefined) summary.warm_cache_visit = warmCache.warm_cache_visit;

    if (warmCache.cached_asset_ratio !== undefined) summary.cached_asset_ratio = warmCache.cached_asset_ratio;

    if (totalTransferBytes > 0) summary.page_transfer_kb = Math.round(totalTransferBytes / 1024);

    if (slowestMs > 0 && slowestUrl) {
        summary.slowest_resource_ms = Math.round(slowestMs);
        summary.slowest_resource_url = slowestUrl;
    }

    return summary;
}

export class EngagementTracker {
    private readonly startedAt: number;
    private visible: boolean;
    private visibleSince: number | undefined;
    private activeMs = 0;
    private maxScrollPct = 0;
    private reachedEnd = false;
    private readonly viewedOrder: string[] = [];
    private readonly viewedSet = new Set<string>();
    private readonly activeSections = new Map<string, number>();
    private readonly sectionDwell = new Map<string, number>();
    private lastVisibleSection: string | undefined;
    private interactionCount = 0;
    private firstInteractionMs: number | undefined;
    private exitType: ExitType = 'tab_hidden_or_closed';
    private exitTarget: string | undefined;

    constructor(startedAt: number, initiallyVisible: boolean) {
        this.startedAt = startedAt;
        this.visible = initiallyVisible;
        this.visibleSince = initiallyVisible ? startedAt : undefined;
    }

    setVisibility(visible: boolean, at: number) {
        if (visible === this.visible) return;

        if (!visible) {
            this.flushActive(at);
            this.visible = false;
            this.visibleSince = undefined;

            return;
        }

        this.visible = true;
        this.visibleSince = at;
        this.clearNavigationExit();

        for (const section of this.activeSections.keys()) {
            this.activeSections.set(section, at);
            this.markViewed(section);
        }
    }

    setSectionVisibility(section: string, isVisible: boolean, at: number) {
        if (isVisible) {
            if (this.visible) this.markViewed(section);

            if (!this.activeSections.has(section)) {
                this.activeSections.set(section, at);
            }

            return;
        }

        const enteredAt = this.activeSections.get(section);

        if (enteredAt === undefined) return;

        if (this.visible) {
            const elapsed = Math.max(0, at - enteredAt);
            this.sectionDwell.set(section, (this.sectionDwell.get(section) ?? 0) + elapsed);
        }

        this.activeSections.delete(section);

        if (this.lastVisibleSection === section && this.activeSections.size > 0) {
            this.lastVisibleSection = [...this.activeSections.keys()].at(-1);
        }
    }

    recordScroll(scrollPct: number, reachedEnd: boolean) {
        const clamped = Math.max(0, Math.min(100, Math.round(scrollPct)));

        if (clamped > this.maxScrollPct) this.maxScrollPct = clamped;

        if (reachedEnd) this.reachedEnd = true;
    }

    recordInteraction(at: number) {
        this.interactionCount += 1;
        this.clearNavigationExit();

        if (this.firstInteractionMs === undefined) {
            this.firstInteractionMs = Math.max(0, Math.round(at - this.startedAt));
        }
    }

    recordNavigationExit(exitType: Exclude<ExitType, 'tab_hidden_or_closed'>, target?: string) {
        this.exitType = exitType;
        this.exitTarget = target;
    }

    clearNavigationExit() {
        this.exitType = 'tab_hidden_or_closed';
        this.exitTarget = undefined;
    }

    snapshot(at: number, sdkLoaded: boolean, isFinalExit = true, warmCacheVisit?: boolean): PageExitProperties {
        this.flushActive(at);

        const dwellMs: Record<string, number> = {};

        for (const [section, ms] of this.sectionDwell) {
            const rounded = Math.round(ms);

            if (rounded > 0) dwellMs[section] = rounded;
        }

        const roundedActiveMs = Math.round(this.activeMs);
        const hadInteraction = this.interactionCount > 0;

        const result: PageExitProperties = {
            active_ms: roundedActiveMs,
            total_ms: Math.max(0, Math.round(at - this.startedAt)),
            max_scroll_pct: this.maxScrollPct,
            sections_viewed: [...this.viewedOrder],
            sections_viewed_count: this.viewedOrder.length,
            section_dwell_ms: dwellMs,
            reached_end: this.reachedEnd,
            had_interaction: hadInteraction,
            interaction_count: this.interactionCount,
            engagement_tier: classifyEngagementTier(
                roundedActiveMs,
                this.maxScrollPct,
                this.reachedEnd,
                hadInteraction,
                this.exitType,
            ),
            exit_type: this.exitType,
            is_final_exit: isFinalExit,
            sdk_loaded: sdkLoaded,
        };

        if (this.lastVisibleSection) result.last_visible_section = this.lastVisibleSection;

        if (this.firstInteractionMs !== undefined) result.first_interaction_ms = this.firstInteractionMs;

        if (this.exitTarget) result.exit_target = this.exitTarget;

        if (warmCacheVisit !== undefined) result.warm_cache_visit = warmCacheVisit;

        return result;
    }

    private markViewed(section: string) {
        if (!this.viewedSet.has(section)) {
            this.viewedSet.add(section);
            this.viewedOrder.push(section);
        }

        this.lastVisibleSection = section;
    }

    private flushActive(at: number) {
        if (!this.visible || this.visibleSince === undefined) return;

        this.activeMs += Math.max(0, at - this.visibleSince);
        this.visibleSince = at;

        for (const [section, enteredAt] of this.activeSections) {
            const elapsed = Math.max(0, at - enteredAt);
            this.sectionDwell.set(section, (this.sectionDwell.get(section) ?? 0) + elapsed);
            this.activeSections.set(section, at);
        }
    }
}

export function buildCookielessBatchPayload(
    apiKey: string,
    events: readonly TelemetryEventRecord[],
    baseProperties: Record<string, TelemetryPropertyValue>,
): CookielessBatchPayload {
    return {
        api_key: apiKey,
        batch: events.map((entry) => ({
            event: entry.event,
            distinct_id: '$posthog_cookieless',
            timestamp: entry.timestamp,
            properties: {
                $cookieless_mode: true,
                $process_person_profile: false,
                $lib: 'web-beacon-fallback',
                ...baseProperties,
                ...entry.properties,
            },
        })),
    };
}
