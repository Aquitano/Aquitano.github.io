---
title: FrontiersToSpace
subtitle: Stratospheric balloon flight
year: '2023'
description: 'Web platform visualizing sensor data from a stratospheric balloon mission, built with the German Amateur Radio Club (DARC) and the Passau Observatory. I owned the frontend and site architecture, and helped build and program the probe itself: sensor integration and APRS data transmission on a TTGO T‑Beam.'
summary: 'I built the flight map in Leaflet and helped program the probe that reached 37,117.9 metres.'
tags:
    - React
    - TypeScript
    - Astro
    - Leaflet
    - Chart.js
tasks:
    - Frontend
    - Backend
    - Data Viz
    - Hardware
links:
    - label: Live site
      href: https://space.thomasbreindl.me
    - label: GitHub
      href: https://github.com/Aquitano/FrontiersToSpace
    - label: Press
      href: https://www.darc-u30.de/news/2023-07-08_hab_asg/index.html
accent: '#9b8cff'
image: ../../assets/work/frontiers-route.webp
# Map tiles hold far more fine detail than UI captures. At quality 35 the 2400w AVIF stays small and keeps labels sharper than 1600w at 50.
# 1600w at 35 smears small labels, so it is skipped and 1x laptops get 2400w as well.
imageQuality: 35
imageWidths: [640, 960, 1280, 2400]
imageAlt: 'Map of the recorded flight path: from Passau east into Upper Austria, back west to the burst point near Arnstorf, and down to the landing near Ortenburg.'
imageCaption: 'The recorded flight path, drawn from the mission’s 429 telemetry positions. The ring marks the burst.'
imageCredit:
    label: © OpenStreetMap contributors
    href: https://www.openstreetmap.org/copyright
evidence: frontiers-to-space
order: 6
---

As part of a geography seminar at the Adalbert Stifter Gymnasium, I developed FrontiersToSpace, a web platform that visualizes measurement data from a stratospheric balloon mission and makes the results accessible to a wider audience.

I was responsible for the entire frontend and website architecture. The stack pairs React for interactive interfaces with Astro for optimized load times and TailwindCSS for styling. Leaflet provides interactive maps tracing the balloon's flight path, and Chart.js renders the collected sensor data as explorable charts.

Beyond web development, I helped build and program the probe itself, integrating sensors and setting up data transmission via APRS technology on a TTGO T-Beam board.

The project was a collaboration with the German Amateur Radio Club (DARC) and the Passau Observatory. It culminated on July 8, 2023, with a “Science Day” event hosted jointly at the school.
