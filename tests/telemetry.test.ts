import { describe, expect, test } from 'bun:test';
import {
    buildCookielessBatchPayload,
    classifyEngagementTier,
    classifyLinkKind,
    classifyPage,
    classifyViewport,
    cleanLinkLabel,
    detectWarmCacheVisit,
    EngagementTracker,
    extractUtmParams,
    isLikelyBot,
    parseAnalyticsToggle,
    sanitizeLandingHash,
    sanitizeUrlForTelemetry,
    stripAnalyticsParam,
    summarizePerformance,
    truncateUserAgent,
} from '../src/lib/telemetry';

describe('page and viewport classification', () => {
    test('classifies site routes and case study slugs', () => {
        expect(classifyPage('/')).toEqual({ page_type: 'home' });
        expect(classifyPage('/work/aqt-sync')).toEqual({ page_type: 'case_study', project_slug: 'aqt-sync' });
        expect(classifyPage('/work/aqt-health/')).toEqual({ page_type: 'case_study', project_slug: 'aqt-health' });
        expect(classifyPage('/privacy')).toEqual({ page_type: 'privacy' });
        expect(classifyPage('/showcase/griffin/index.html')).toEqual({ page_type: 'showcase' });
        expect(classifyPage('/missing-route', true)).toEqual({ page_type: 'not_found' });
        expect(classifyPage('/404')).toEqual({ page_type: 'not_found' });
        expect(classifyPage('/unexpected')).toEqual({ page_type: 'other' });
    });

    test('buckets viewport widths cleanly', () => {
        expect(classifyViewport(375)).toBe('mobile');
        expect(classifyViewport(768)).toBe('tablet');
        expect(classifyViewport(1280)).toBe('desktop');
        expect(classifyViewport(1920)).toBe('wide');
    });
});

describe('link, URL, and opt-out helpers', () => {
    test('classifies outbound and showcase links by destination kind', () => {
        expect(classifyLinkKind('mailto:contact@thomasbreindl.me')).toBe('email');
        expect(classifyLinkKind('https://github.com/Aquitano')).toBe('social');
        expect(classifyLinkKind('https://github.com/Aquitano/aqt-sync')).toBe('repo');
        expect(classifyLinkKind('https://www.linkedin.com/in/thomas-breindl/')).toBe('social');
        expect(classifyLinkKind('https://x.com/breindlthomas')).toBe('social');
        expect(classifyLinkKind('https://space.thomasbreindl.me/dashboard')).toBe('demo');
        expect(classifyLinkKind('https://web.sync.aquitano.me')).toBe('demo');
        expect(classifyLinkKind('https://thomasbreindl.me/showcase/griffin/')).toBe('demo');
        expect(classifyLinkKind('https://example.org/docs')).toBe('external');
    });

    test('sanitizes URLs, anchor hashes, link labels, and long user agents', () => {
        expect(
            sanitizeUrlForTelemetry(
                'https://thomasbreindl.me/assets/app.js?token=secret#top',
                'https://thomasbreindl.me',
            ),
        ).toBe('/assets/app.js');
        expect(sanitizeUrlForTelemetry('https://cdn.example.com/img.webp?sig=123', 'https://thomasbreindl.me')).toBe(
            'https://cdn.example.com/img.webp',
        );
        expect(sanitizeLandingHash('#Work')).toBe('#work');
        expect(sanitizeLandingHash('#__posthog=secret_toolbar_token')).toBeUndefined();
        expect(sanitizeLandingHash('')).toBeUndefined();
        expect(cleanLinkLabel('  Documented rules\n  ↗  (opens in new tab) ')).toBe('Documented rules ↗');
        expect(truncateUserAgent('a'.repeat(1200))).toBe(`${'a'.repeat(997)}...`);
    });

    test('parses and strips analytics opt-out toggle parameters', () => {
        expect(parseAnalyticsToggle('?analytics=off')).toBe('off');
        expect(parseAnalyticsToggle('?utm_source=hn&analytics=on')).toBe('on');
        expect(parseAnalyticsToggle('?utm_source=hn')).toBeUndefined();

        const cleaned = stripAnalyticsParam(new URL('https://thomasbreindl.me/?utm_source=hn&analytics=off#work'));
        expect(cleaned).toBe('/?utm_source=hn#work');

        const cleanedSingle = stripAnalyticsParam(new URL('https://thomasbreindl.me/privacy?analytics=on'));
        expect(cleanedSingle).toBe('/privacy');
    });

    test('extracts UTM parameters and filters obvious bots without false positives', () => {
        expect(extractUtmParams('?utm_source=github&utm_medium=readme&foo=bar')).toEqual({
            utm_source: 'github',
            utm_medium: 'readme',
        });

        expect(isLikelyBot('Mozilla/5.0 (compatible; Googlebot/2.1)', false)).toBe(true);
        expect(isLikelyBot('Mozilla/5.0 Chrome-Lighthouse', false)).toBe(true);
        expect(isLikelyBot('Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36', true)).toBe(true);
        expect(
            isLikelyBot(
                'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
                false,
            ),
        ).toBe(false);
        expect(isLikelyBot('Mozilla/5.0 CustomPreviewBrowser/1.0', false)).toBe(false);
    });
});

describe('EngagementTracker and engagement tiers', () => {
    test('classifies bounce, skim, engaged, and deep visits accurately', () => {
        expect(classifyEngagementTier(2500, 12, false, false, 'tab_hidden_or_closed')).toBe('bounce');
        expect(classifyEngagementTier(7000, 30, false, false, 'tab_hidden_or_closed')).toBe('skim');
        expect(classifyEngagementTier(12_000, 45, false, false, 'tab_hidden_or_closed')).toBe('engaged');
        expect(classifyEngagementTier(4000, 20, false, true, 'outbound_link')).toBe('engaged');
        expect(classifyEngagementTier(35_000, 65, false, true, 'tab_hidden_or_closed')).toBe('deep');
        expect(classifyEngagementTier(8000, 40, false, true, 'internal_nav')).toBe('deep');
        expect(classifyEngagementTier(6000, 25, false, true, 'mailto')).toBe('deep');
    });

    test('excludes backgrounded tab time from active time and section dwell', () => {
        const tracker = new EngagementTracker(1000, true);
        tracker.setSectionVisibility('Intro', true, 1000);
        tracker.recordInteraction(1450);
        tracker.recordScroll(42.4, false);

        // Switch away after 3s active; leave tab hidden for 60s.
        tracker.setVisibility(false, 4000);
        tracker.setVisibility(true, 64000);

        // Read Work for 5s, scroll to end, then navigate to case study.
        tracker.setSectionVisibility('Intro', false, 64000);
        tracker.setSectionVisibility('Work', true, 64000);
        tracker.recordScroll(100, true);
        tracker.recordNavigationExit('internal_nav', '/work/aqt-sync');

        const exit = tracker.snapshot(69000, true, true, true);

        expect(exit).toEqual({
            active_ms: 8000,
            total_ms: 68000,
            max_scroll_pct: 100,
            sections_viewed: ['Intro', 'Work'],
            sections_viewed_count: 2,
            section_dwell_ms: { Intro: 3000, Work: 5000 },
            last_visible_section: 'Work',
            reached_end: true,
            had_interaction: true,
            interaction_count: 1,
            first_interaction_ms: 450,
            engagement_tier: 'deep',
            exit_type: 'internal_nav',
            exit_target: '/work/aqt-sync',
            warm_cache_visit: true,
            is_final_exit: true,
            sdk_loaded: true,
        });
    });

    test('defers background-tab views, updates last_visible_section on scroll up, and clears stale exit_type', () => {
        const tracker = new EngagementTracker(0, false);
        tracker.setSectionVisibility('Intro', true, 0);

        // Tab was never brought to foreground.
        const backgroundExit = tracker.snapshot(5000, false, true);
        expect(backgroundExit).toMatchObject({
            active_ms: 0,
            sections_viewed: [],
            engagement_tier: 'bounce',
        });
        expect(backgroundExit.last_visible_section).toBeUndefined();

        // User activates tab, views Intro, scrolls to Work and Stack, then scrolls back up to Work.
        tracker.setVisibility(true, 5000);
        tracker.setSectionVisibility('Work', true, 6000);
        tracker.setSectionVisibility('Stack', true, 7000);
        tracker.setSectionVisibility('Stack', false, 8000);

        // User clicks an outbound new-tab link, then later returns and interacts on the page.
        tracker.recordNavigationExit('outbound_link', 'https://github.com/Aquitano');
        tracker.recordInteraction(9000);

        const afterReturn = tracker.snapshot(10000, true, false);
        expect(afterReturn).toMatchObject({
            active_ms: 5000,
            sections_viewed: ['Intro', 'Work', 'Stack'],
            last_visible_section: 'Work',
            engagement_tier: 'engaged',
            exit_type: 'tab_hidden_or_closed',
            is_final_exit: false,
        });
        expect(afterReturn.exit_target).toBeUndefined();
    });
});

describe('warm-cache returning proxy, performance summary, and cookieless beacon fallback', () => {
    test('detects likely returning visits from warm static font/asset caches on external landings only', () => {
        const origin = 'https://thomasbreindl.me';

        const coldResources = [
            { name: `${origin}/_astro/archivo-display.woff2`, duration: 40, transferSize: 5800, decodedBodySize: 5664 },
            { name: `${origin}/_astro/Layout.js`, duration: 60, transferSize: 3800, decodedBodySize: 9500 },
        ];

        expect(detectWarmCacheVisit('navigate', false, coldResources, origin)).toEqual({
            warm_cache_visit: false,
            cached_asset_ratio: 0,
        });

        // A returning visitor after a new deploy still has cached fonts (transferSize === 0, decodedBodySize > 0).
        const warmFontAfterDeploy = [
            { name: `${origin}/_astro/archivo-display.woff2`, duration: 4, transferSize: 0, decodedBodySize: 5664 },
            { name: `${origin}/_astro/Layout.new.js`, duration: 55, transferSize: 3800, decodedBodySize: 9500 },
            { name: `${origin}/_astro/index.new.js`, duration: 45, transferSize: 3000, decodedBodySize: 7300 },
        ];

        expect(detectWarmCacheVisit('navigate', false, warmFontAfterDeploy, origin)).toEqual({
            warm_cache_visit: true,
            cached_asset_ratio: 0.33,
        });

        // Internal hops and reloads are ignored so they never pollute the returning-visit signal.
        expect(detectWarmCacheVisit('navigate', true, warmFontAfterDeploy, origin)).toEqual({});
        expect(detectWarmCacheVisit('reload', false, warmFontAfterDeploy, origin)).toEqual({});
    });

    test('summarizes navigation, slow resources, warm-cache status, and main-thread blocking time', () => {
        const summary = summarizePerformance(
            {
                responseStart: 120.4,
                domInteractive: 310.2,
                domComplete: 640.8,
                loadEventEnd: 690.1,
                transferSize: 18_432,
                decodedBodySize: 45_000,
                nextHopProtocol: 'h3',
            },
            [
                {
                    name: 'https://thomasbreindl.me/_astro/app.js?v=1',
                    duration: 95,
                    transferSize: 20_480,
                    decodedBodySize: 60_000,
                },
                {
                    name: 'https://thomasbreindl.me/_astro/hero.avif',
                    duration: 640.6,
                    transferSize: 81_920,
                    decodedBodySize: 81_920,
                },
            ],
            [62, 130, 45],
            'https://thomasbreindl.me',
            { warm_cache_visit: false, cached_asset_ratio: 0 },
        );

        expect(summary).toEqual({
            ttfb_ms: 120,
            dom_interactive_ms: 310,
            dom_complete_ms: 641,
            load_ms: 690,
            page_transfer_kb: 118,
            resource_count: 2,
            slow_resource_count: 1,
            slowest_resource_ms: 641,
            slowest_resource_url: '/_astro/hero.avif',
            protocol: 'h3',
            cache_hit: false,
            warm_cache_visit: false,
            cached_asset_ratio: 0,
            long_task_count: 3,
            max_long_task_ms: 130,
            total_blocking_ms: 92,
        });
    });

    test('builds a cookieless PostHog batch payload with $raw_user_agent and ordered timestamps', () => {
        const payload = buildCookielessBatchPayload(
            'phc_test_key',
            [
                { event: '$pageview', properties: {}, timestamp: '2026-12-30T14:00:00.000Z' },
                {
                    event: 'page_exit',
                    properties: { active_ms: 1200, sdk_loaded: false },
                    timestamp: '2026-12-30T14:00:01.200Z',
                },
            ],
            {
                page_type: 'home',
                build_sha: '2a08a36',
                $pathname: '/',
                $raw_user_agent: 'Mozilla/5.0',
            },
        );

        expect(payload.api_key).toBe('phc_test_key');
        expect(payload.batch).toHaveLength(2);
        expect(payload.batch[0]?.distinct_id).toBe('$posthog_cookieless');
        expect(payload.batch[0]?.timestamp).toBe('2026-12-30T14:00:00.000Z');
        expect(payload.batch[0]?.properties.$cookieless_mode).toBe(true);
        expect(payload.batch[0]?.properties.$process_person_profile).toBe(false);
        expect(payload.batch[0]?.properties.$raw_user_agent).toBe('Mozilla/5.0');
        expect(payload.batch[1]?.properties.active_ms).toBe(1200);
        expect(payload.batch[1]?.properties.build_sha).toBe('2a08a36');
    });
});
