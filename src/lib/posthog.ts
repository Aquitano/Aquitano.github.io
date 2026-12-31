import { posthog, type PostHog } from 'posthog-js/dist/module.slim';
import { AnalyticsExtensions, ErrorTrackingExtensions } from 'posthog-js/dist/extension-bundles';

export function initPostHog(key: string, hasOptedOut: () => boolean): PostHog {
    // Cookieless and EU-hosted so the site needs no consent banner; /ingest is proxied in vercel.json.
    posthog.init(key, {
        api_host: '/ingest',
        ui_host: 'https://eu.posthog.com',
        defaults: '2026-08-30',
        cookieless_mode: 'always',
        person_profiles: 'never',
        // analytics.ts sends the pageview, because some visitors leave before this file loads.
        capture_pageview: false,
        before_send: (event) => (hasOptedOut() ? null : event),
        capture_pageleave: true,
        advanced_disable_flags: true,
        disable_session_recording: true,
        disable_surveys: true,
        capture_heatmaps: false,
        capture_dead_clicks: false,
        capture_exceptions: true,
        capture_performance: { web_vitals: true, network_timing: false },
        extensionClasses: {
            ...AnalyticsExtensions,
            ...ErrorTrackingExtensions,
        },
    });

    return posthog;
}
