# Aquitano.github.io

<p align="center">
  <h3 align="center">Readme of Portfolio</h3>
  <p align="center">✨My <a href="https://thomasbreindl.me/?utm_source=github&utm_medium=readme">portfolio website</a>. Built with Astro, TailwindCSS &amp; TypeScript. The home page is the flight of a stratospheric balloon, drawn in pixels and driven by its recorded telemetry. Hosted on Vercel. ✨</p>
</p>

<p>
  <h3 align="center">Technologies</h3>
    <li>TypeScript</li>
    <li>Astro</li>
    <li>TailwindCSS</li>
    <li>GSAP</li>
    <li>WebGL (OGL)</li>
  </p>
</p>

## 🧞 Commands

All commands are run from the root of the project, from a terminal:

| Command          | Action                                       |
| :--------------- | :------------------------------------------- |
| `bun install`    | Installs dependencies                        |
| `bun dev`        | Starts local dev server at `localhost:4321`  |
| `bun run build`  | Build your production site to `./dist/`      |
| `bun run check`  | Type-checks, lints, checks formatting, tests |
| `bun run format` | Formats with oxfmt                           |

## Project evidence

Where each capture, run and dataset on the home page and the case studies came from.

- **aqt-sync.** The banner is the aqt website, captured live on 7 November 2026. The restore record quotes [CI run 41282154931](https://github.com/Aquitano/aqt-sync/actions/runs/41282154931) at commit `5210451`, created 1 November 2026 and retrieved 6 November 2026. [`public/evidence/aqt-restore-2026-11-01.txt`](public/evidence/aqt-restore-2026-11-01.txt) keeps that excerpt after GitHub's log retention ends. It is not a new local run. The encryption figure follows the [threat model](https://github.com/Aquitano/aqt-sync/blob/31e965a9d28250ff5f29f7cb768ed5867e048dd9/docs/threat-model.md), and the recovery steps link to the [restore drill script](https://github.com/Aquitano/aqt-sync/blob/31e965a9d28250ff5f29f7cb768ed5867e048dd9/scripts/restore-drill.sh).
- **aqt-health.** The reconciliation figure uses schematic records, labelled as not real health data. Its rules in `src/lib/reconciliation.ts` follow the [canonical metrics in the project README](https://github.com/Aquitano/aqt-health/blob/6e4f4ea48a3b7616042a1f8e16c80abc2b5838e7/README.md#canonical-metrics).
- **FrontiersToSpace.** The banner plots the mission's 429 recorded positions over OpenStreetMap, credited in its caption, because the live dashboard can no longer show the route. The plots read `src/data/flight.json`, the 429 [filtered telemetry records](https://github.com/Aquitano/FrontiersToSpace/blob/2fb1b9a35821a83a70aa6f4bb118f472eaba2ae5/data/filtered_data.json) from the 8 July 2023 flight, with times in UTC.
- **BetterGaming.** The banner is a capture of the live demo, searching for "Assassin" and sorted by price.
- **Griffin Energy.** The banner is a Blender render and photo composite from the original 2020 site.
- **Project art.** Each project has a small source image in `src/assets/pixel/`, drawn from single pixels by `src/lib/cargo.ts`. What a picture does when it arrives or gets the pointer is in `src/lib/acts.ts`. Neighbouring projects marked `compact` in their front matter share one stop (`src/lib/projectStops.ts`). The FrontiersToSpace image shows the recorded flight profile.
- **Job figures.** The numbers on the home page are from the CV and live in `src/lib/data.ts`. Their drawings in `src/assets/figures/` hold one pixel for each unit they count: 770 pixels for the 77% (one per thousand events, 260 of them gained), 310 for 31K lines (one per 100 lines, 124 of them gone), 150 for 150 ms and 5,000 for 5,000 edits. `tests/figures.test.ts` checks those counts. The 77% comes from controlled outage tests, not from production.
- **Commit counts.** The commits and releases in the project summaries were counted on the default branches on 21 December 2026.
- **Home page flight.** Elements with `data-utc` say at which time of the flight the page passes them. `src/lib/flight.ts` looks up the altitude recorded at that time in `src/data/flight.json`, and the sky and the size of the balloon follow them. The balloon bursts at the time of the highest packet, and `src/lib/burst.ts` writes the second half of the tagline with its pixels. Every stop of the climb is an element with `data-stop`: `src/lib/course.ts` reads where they are, `src/lib/rig.ts` holds the balloon's path between them and `src/lib/passing.ts` moves their texts. The pointer moves the sun on the first and the last screens (`src/lib/sun.ts`), and the town and the fields in `src/lib/town.ts` turn to dusk and night with it. `src/lib/skyWords.ts` draws the name, the tagline and the clouds that pass on the right as height maps, and `src/lib/sky.ts` lights them. The texts of the home page are in `src/lib/data.ts`, and those of the projects are in `src/content/work/`. The clouds, the stars, the sun, the airliner, the landscapes in `src/assets/land/` and the landing with its crew are drawings, not data.
- **Typeface.** B612 in `src/assets/fonts/` is Fontsource's latin subset, under the SIL Open Font License.
