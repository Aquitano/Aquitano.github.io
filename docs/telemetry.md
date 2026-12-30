# Telemetry & Hill-Climbing Playbook

This site uses **PostHog (EU, 100% cookieless mode)** proxied through `/ingest` in [`vercel.json`](../vercel.json) so visitors never see a cookie banner while still giving deep, actionable telemetry across acquisition, engagement, drop-off, likely returning visits, UX friction, real-user speed, and errors.

---

## 1. PostHog Project Checklist (Verify Once)

In your EU PostHog project (`https://eu.posthog.com`):

1. **Cookieless server hash mode:** Project Settings -> Web Analytics -> enable **Cookieless server hash mode** (required when `cookieless_mode: 'always'` is set, otherwise events are dropped).
2. **Heatmaps & Dead Clicks:** Project Settings -> Product Analytics -> ensure **Heatmaps** and **Dead clicks autocapture** are enabled.
3. **Web Vitals:** Project Settings -> Web Analytics -> ensure **Web vitals autocapture** is enabled.
4. **Error Tracking:** Project Settings -> Error Tracking -> ensure **Exception autocapture** is enabled.
5. **PostHog Toolbar (for live clickmaps & scrollmaps):** Project Settings -> Authorized URLs -> add `https://thomasbreindl.me`. Launching the toolbar from PostHog appends `#__posthog=...` (or `#state=...`), which loads `ToolbarExtensions` on demand — normal visitors never load the toolbar extension or probe `localStorage` for it. Even if you opted out via `/?analytics=off`, launching the Toolbar still works while `before_send` drops your events.
6. **Exclude your own visits:** Open `https://thomasbreindl.me/?analytics=off` on each of your browsers/devices. This writes `localStorage['analytics-opt-out'] = '1'` and strips the query param. Reverse anytime with `/?analytics=on`. Local development omits `PUBLIC_POSTHOG_KEY` by default so localhost sends nothing.

---

## 2. Telemetry Schema

### Global Properties (attached to every event via `before_send`)

| Property          | Values / Example                                                  | Purpose                                                        |
| :---------------- | :---------------------------------------------------------------- | :------------------------------------------------------------- |
| `build_sha`       | `2a08a36`                                                         | Exact deploy/commit for before/after hill-climbing comparisons |
| `page_type`       | `home`, `case_study`, `privacy`, `not_found`, `showcase`, `other` | Clean page grouping without URL regexes                        |
| `project_slug`    | `aqt-sync`, `aqt-health`, ...                                     | Case study breakdown                                           |
| `landing_hash`    | `#work`, `#contact`, `#about`                                     | Detects direct anchor deep-links                               |
| `viewport_bucket` | `mobile`, `tablet`, `desktop`, `wide`                             | Responsive UX & performance segmentation                       |
| `pointer_type`    | `fine`, `coarse`                                                  | Mouse/trackpad vs touch devices                                |
| `reduced_motion`  | `boolean`                                                         | Accessibility & animation cohort                               |
| `connection_type` | `4g`, `3g`, `slow-2g`                                             | Network-adjusted speed analysis                                |
| `navigation_type` | `navigate`, `reload`, `back_forward`, `prerender`                 | Repeat/U-turn navigation detection                             |

### Automatic PostHog Events

- **`$pageview` / `$pageleave`**: Acquisition (`$referrer`, `$referring_domain`, `utm_*`), scroll percentages, page duration. Pageviews are emitted explicitly with the page-start timestamp before any queued events replay, and fast bounces (< 3.5s before SDK init) flush `$pageview` + queued events + `performance_summary` + `page_exit` via a cookieless `sendBeacon` fallback to `/ingest/batch/`.
- **`$web_vitals`**: `LCP`, `INP`, `CLS`, `FCP` with full attribution (`web_vitals_attribution: true`) naming the slow element/resource/load phase or shifting layout element.
- **`$$heatmap`**: Click coordinates, mouse movement, rageclick coordinates, and scroll depth maps (inspect via PostHog Toolbar).
- **`$dead_click` / `$dead_swipe`**: Clicks or touch swipes that produce no observable scroll, DOM, focus, or selection response.
- **`$rageclick`**: Rapid repeated clicks on the same spot (excluding text selection and steppers).
- **`$exception`**: Unhandled JS errors, unhandled promise rejections, `console.error` calls, plus early-boot errors captured before the lazy SDK loaded (`early_boot_error: true`).

### Custom Events

| Event                        | Key Properties                                                                                                                                                                                                                                                                                                     | Question Answered                                                                                                                                                                                                                       |
| :--------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `section_viewed`             | `section`                                                                                                                                                                                                                                                                                                          | How deep do visitors read on home (`Intro`, `Focus`, `About`, `Experience`, `Work`, `Stack`, `Contact`) and case studies (`detail_header`, `detail_banner`, `detail_demo_banner`, `detail_prose`, `detail_evidence_*`, `detail_next`)?  |
| `page_exit`                  | `active_ms`, `total_ms`, `max_scroll_pct`, `sections_viewed`, `sections_viewed_count`, `section_dwell_ms`, `last_visible_section`, `reached_end`, `had_interaction`, `interaction_count`, `first_interaction_ms`, `engagement_tier`, `exit_type`, `exit_target`, `warm_cache_visit`, `is_final_exit`, `sdk_loaded` | **When, where, and why do people leave?** Active time excludes background tabs; `engagement_tier` buckets visits into `bounce` / `skim` / `engaged` / `deep`; `warm_cache_visit` flags likely returning visits via cached fonts/assets. |
| `project_opened`             | `slug`, `source` (`card_overlay`, `case_study_cta`, `next_project`, `showcase_back`)                                                                                                                                                                                                                               | Which projects attract clicks, and do visitors click the card surface or the explicit CTA?                                                                                                                                              |
| `contact_initiated`          | `channel` (`mailto`, `email_copy`), `source`                                                                                                                                                                                                                                                                       | Primary North Star conversion: contact intent.                                                                                                                                                                                          |
| `email_copied`               | _(none)_                                                                                                                                                                                                                                                                                                           | Legacy compatibility event alongside `contact_initiated`.                                                                                                                                                                               |
| `email_copy_failed`          | _(none)_                                                                                                                                                                                                                                                                                                           | Clipboard write blocked/unsupported (fell back to text selection).                                                                                                                                                                      |
| `link_clicked`               | `href`, `host`, `kind` (`email`, `social`, `repo`, `demo`, `external`), `label`, `section`                                                                                                                                                                                                                         | Outbound conversion to GitHub, LinkedIn, X, live demos, and evidence links.                                                                                                                                                             |
| `cta_clicked`                | `name`, `target`, `section`                                                                                                                                                                                                                                                                                        | Internal navigation CTAs (`hero_view_work`, `hero_scroll`, `header_*`, `detail_all_work`, `404_*`, `footer_*`, `privacy_home`).                                                                                                         |
| `case_study_demo_interacted` | `project`, `demo`, `option`                                                                                                                                                                                                                                                                                        | Engagement with interactive case-study demos (e.g., `aqt-health` reconciliation policy switcher).                                                                                                                                       |
| `minimap_used`               | `action` (`label_click`, `track_click`, `track_drag`), `section`                                                                                                                                                                                                                                                   | Whether desktop visitors actually use the minimap.                                                                                                                                                                                      |
| `keyboard_nav_used`          | `action` (`open_help`, `next`, `prev`, `top`, `bottom`)                                                                                                                                                                                                                                                            | Keyboard navigation adoption (capped at 15/page).                                                                                                                                                                                       |
| `keyboard_shortcuts_toggled` | `enabled`                                                                                                                                                                                                                                                                                                          | Shortcut opt-out rate.                                                                                                                                                                                                                  |
| `seasonal_effects_toggled`   | `season`, `enabled`                                                                                                                                                                                                                                                                                                | Seasonal effect opt-out rate.                                                                                                                                                                                                           |
| `performance_summary`        | `ttfb_ms`, `dom_interactive_ms`, `dom_complete_ms`, `load_ms`, `page_transfer_kb`, `resource_count`, `slow_resource_count`, `slowest_resource_ms`, `slowest_resource_url`, `protocol`, `cache_hit`, `warm_cache_visit`, `cached_asset_ratio`, `long_task_count`, `max_long_task_ms`, `total_blocking_ms`           | Real-user speed, cache warmth (returning-visit proxy), slowest assets, and main-thread jank.                                                                                                                                            |
| `resource_error`             | `tag`, `url`                                                                                                                                                                                                                                                                                                       | Broken `<img>`, `<script>`, or `<link>` loads.                                                                                                                                                                                          |
| `page_not_found`             | `missing_path`, `referrer`, `referrer_host`                                                                                                                                                                                                                                                                        | Broken URLs and which sites/pages linked to them.                                                                                                                                                                                       |
| `bfcache_restored`           | _(none)_                                                                                                                                                                                                                                                                                                           | Back/forward cache returns (U-turn signal).                                                                                                                                                                                             |

---

## 3. Core PostHog Decision Dashboard (6 Insights)

Create one PostHog dashboard named **Site Hill-Climb** with these six insights:

1. **Portfolio Funnel (North Star)**
    - Funnel steps: `$pageview` (`page_type = home`) -> `section_viewed` (`section = Work`) -> `project_opened` -> `contact_initiated` OR `link_clicked` (`kind in ['social', 'repo', 'demo']`)
    - Breakdown by `viewport_bucket` and `$referring_domain`.
2. **Where & Why Visitors Leave (+ Likely Returning Split)**
    - Insight A: `page_exit` broken down by `last_visible_section` (filter `page_type = home`, compare `mobile` vs `desktop`).
    - Insight B: `page_exit` broken down by `engagement_tier` (`bounce` / `skim` / `engaged` / `deep`) and `warm_cache_visit` (`true` = likely returning visit via cached fonts/assets vs `false` = cold first visit).
3. **Real-User Speed vs. Bounce Rate (Guardrails)**
    - p75 `$web_vitals` (`$web_vitals_LCP_value`, `$web_vitals_INP_value`, `$web_vitals_CLS_value`) and p75 `performance_summary` (`ttfb_ms`, `total_blocking_ms`, `max_long_task_ms`), broken down by `page_type` and `viewport_bucket`.
    - Table of top `slowest_resource_url` where `slow_resource_count > 0`.
4. **Friction & Error Inbox**
    - Trends/tables for `$exception`, `resource_error` (by `url`), `page_not_found` (by `missing_path` + `referrer_host`), `$dead_click`, `$dead_swipe`, and `$rageclick`.
    - Launch the **PostHog Toolbar** on `https://thomasbreindl.me` weekly to inspect live click, scroll, and rageclick heatmaps overlaid on your UI.
5. **Acquisition & Channel Quality**
    - Breakdown of `$pageview` (`page_type = home`), `page_exit.engagement_tier`, median `page_exit.active_ms`, and `project_opened` rate by `$referring_domain` and `utm_source`.
6. **Deploy-Over-Deploy Progress**
    - Breakdown of North Star conversion rate, `engagement_tier`, median `active_ms`, and p75 `LCP` / `INP` by `build_sha` so every ship has a clear before/after readout.

---

## 4. Hill-Climbing Cadence

Always fix issues in strict priority order:

1. **Broken** — `$exception`, `resource_error`, `page_not_found`, broken mobile interactions, `$dead_click` / `$dead_swipe` hotspots.
2. **Slow** — p75 `LCP > 2500ms`, `INP > 200ms`, `CLS > 0.1`, high `total_blocking_ms`, or heavy `slowest_resource_url`.
3. **Leaky** — High `bounce` tier or drop-off cliffs in `page_exit.last_visible_section` (e.g., mobile visitors exiting at `Intro` before reaching `Work`) or low `project_opened` rate.
4. **Unconvincing** — Messaging, project ordering, case study depth, and contact CTA clarity.

### Experiment Rule

Because a personal portfolio has low-to-medium traffic, make **high-contrast, single-hypothesis changes** rather than micro-tweaks, and compare cohorts by `build_sha` segmented by `$referring_domain` (so a single Reddit/HN spike doesn't distort averages):

```markdown
| Date       | Build SHA | Hypothesis                                                                                                                            | Change                      | Before -> After                       | Decision      |
| :--------- | :-------- | :------------------------------------------------------------------------------------------------------------------------------------ | :-------------------------- | :------------------------------------ | :------------ |
| YYYY-MM-DD | `abc1234` | Because 60% of mobile visitors exit at `Intro`, tightening hero vertical spacing will raise `Work` section views without hurting LCP. | Reduced mobile hero padding | Work views: X% -> Y%, LCP p75: A -> B | Keep / Revert |
```
