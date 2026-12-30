import { posthog, type PostHog } from 'posthog-js/dist/module.slim';
import { AnalyticsExtensions, ErrorTrackingExtensions, ToolbarExtensions } from 'posthog-js/dist/extension-bundles';
import type { PageContext } from './telemetry';

export function initPostHog(
    key: string,
    getContext: () => PageContext,
    isOptedOut: () => boolean,
    enableToolbar: boolean,
): PostHog {
    const extensionClasses = enableToolbar
        ? {
              ...AnalyticsExtensions,
              ...ErrorTrackingExtensions,
              ...ToolbarExtensions,
          }
        : {
              ...AnalyticsExtensions,
              ...ErrorTrackingExtensions,
          };

    // Cookieless and EU-hosted so the site needs no cookie banner; /ingest is proxied in vercel.json.
    // Pageviews are emitted explicitly so queued early events always order after the initial $pageview.
    posthog.init(key, {
        api_host: '/ingest',
        ui_host: 'https://eu.posthog.com',
        defaults: '2026-08-30',
        cookieless_mode: 'always',
        person_profiles: 'never',
        internal_or_test_user_hostname: null,
        capture_pageview: false,
        capture_pageleave: true,
        advanced_disable_flags: true,
        disable_session_recording: true,
        disable_surveys: true,
        capture_heatmaps: true,
        capture_dead_clicks: true,
        capture_exceptions: {
            capture_unhandled_errors: true,
            capture_unhandled_rejections: true,
            capture_console_errors: true,
        },
        capture_performance: {
            web_vitals: true,
            web_vitals_attribution: true,
        },
        before_send: (event) => {
            if (isOptedOut()) return null;

            return {
                ...event,
                properties: {
                    ...getContext(),
                    ...event.properties,
                },
            };
        },
        extensionClasses,
    });

    return posthog;
}
