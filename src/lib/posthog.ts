import { posthog, type PostHog } from 'posthog-js/dist/module.slim';
import { AnalyticsExtensions, ErrorTrackingExtensions } from 'posthog-js/dist/extension-bundles';

export function initPostHog(key: string): PostHog {
    // Cookieless and EU-hosted so the site needs no consent banner; /ingest is proxied in vercel.json.
    posthog.init(key, {
        api_host: '/ingest',
        ui_host: 'https://eu.posthog.com',
        defaults: '2026-08-30',
        cookieless_mode: 'always',
        person_profiles: 'never',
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
