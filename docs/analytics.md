# Analytics

PostHog EU, cookieless, proxied through `/ingest`. Most events are PostHog's own; the site adds only what those miss.

Open `/?analytics=off` once in each of your own browsers so your visits stay out of the numbers.

| Question                       | Where to look                                                          |
| ------------------------------ | ---------------------------------------------------------------------- |
| Where do visitors come from?   | `$pageview` by `$referring_domain` and `utm_source`                    |
| Which projects get opened?     | `$pageview` where `$pathname` starts with `/work/`                     |
| How far do they read?          | last `section_viewed` on the home page, scroll depth on `$pageleave`   |
| How long do they stay?         | `$prev_pageview_duration` on `$pageleave`                              |
| Who leaves right away?         | bounce rate in Web Analytics                                           |
| Who wants to get in touch?     | `email_copied`, and `link_clicked` where `href` starts with `mailto:`  |
| Who checks my code or profile? | `link_clicked` by `href`                                               |
| Which links are broken?        | `$pageview` where `title` starts with `Page Not Found`, by `$referrer` |
| Is it slow or broken?          | `$web_vitals` and `$exception`                                         |

Links you post elsewhere need a tag, or the visit may show up as direct: `https://thomasbreindl.me/?utm_source=linkedin`.

Cookieless mode forgets visitors every day, so nobody can be recognised as returning.

`left_early` marks a `$pageview` from someone who hid or left the page before the SDK loaded. Those visits have no duration or scroll depth.
