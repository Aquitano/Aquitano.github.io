# Thomas Breindl

I build backend systems that keep working when things break. I study computer science in Passau, Germany.

## Stack

- Go, Java, Kotlin, Quarkus, Spring Boot, Jakarta Batch, ActiveMQ/JMS, and SQL
- TypeScript, React, Next.js, SolidJS, Astro, and Tailwind CSS
- Legacy modernization, distributed systems, event-driven architecture, performance, and observability
- Docker, Linux, GitHub Actions, Cloudflare Workers, PostgreSQL, ClickHouse, Prometheus, Grafana, and self-hosted infrastructure

## Experience

- During my 2026 internship on Cloudflare's Analytics and Alerts team, I added compaction to an analytics pipeline that handles 100 million events a second. When downstream systems fail, it combines event summaries. In controlled outage tests with Docker, the pipeline kept 77% of events, up from 51%.
- At itestra, I worked as an intern and then as a working student in 2025 and 2026. I rewrote about 31,000 lines of COBOL in Java with Quarkus. The same health insurance rules took 40% less code.
- During my 2025 internship at CHECK24, I used JMS to queue noncritical provider calls in ActiveMQ. In production, the p95 time to first response fell by half to about 150 ms. The system handles 1.5 million events a day.
- During my 2024 internship at 4process, I wrote a Java tool that checks more than 5,000 edits a second during bulk updates.

## Selected work

- I wrote [aqt-sync](/work/aqt-sync) in Go to sync encrypted files. To test recovery, I started a fresh server from a backup. I restored the files on a clean client and compared them byte for byte.
- I built [aqt-health](/work/aqt-health) in Kotlin to combine my Google Health and Withings data in PostgreSQL. If both track my sleep, the API uses the Withings records, including naps.
- I wrote [ChillFlow](/work/chill-flow) in Rust to mix lo-fi music and ambient sound in the terminal.
- For [FrontiersToSpace](/work/frontiers-to-space), I built the flight map in Leaflet and helped program the probe that reached 37,117.9 metres.
- I built [BetterGaming](/work/bettergaming) with PHP and MySQL. I used Ajax to show games as you type.
- I modelled the [Griffin Energy](/work/griffin-energy) can in Blender and animated it on the website for a fictional energy drink.

## My own cloud

I run NixOS and Proxmox at home. I set up my servers with Ansible and connect over WireGuard.

## Trust and contact

- [About](/about.md)
- [Contact](/contact.md)
- [Privacy](/privacy.md)
- Email: contact@thomasbreindl.me
- [Agent instructions](/llms.txt)
- [Sitemap](/sitemap-index.xml)
