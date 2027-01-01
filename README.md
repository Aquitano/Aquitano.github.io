# Aquitano.github.io

<p align="center">
  <h3 align="center">Readme of Portfolio</h3>
  <p align="center">✨My <a href="https://thomasbreindl.me/?utm_source=github&utm_medium=readme">portfolio website</a>. Built with Astro, TailwindCSS &amp; TypeScript. The home page begins above Passau in the evening and goes on inside a cloud, drawn in pixels. Hosted on Vercel. ✨</p>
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

| Command           | Action                                                                                            |
| :---------------- | :------------------------------------------------------------------------------------------------ |
| `bun install`     | Installs dependencies                                                                             |
| `bun dev`         | Starts local dev server at `localhost:4321`                                                       |
| `bun run build`   | Build your production site to `./dist/`                                                           |
| `bun run check`   | Type-checks, lints, checks formatting, tests                                                      |
| `bun run test:ui` | Checks every frame of the built page in Chromium, once `bunx playwright install chromium` has run |
| `bun run fuzz`    | Does things at random on the page that `bun run preview` shows, for five minutes                  |
| `bun run format`  | Formats with oxfmt                                                                                |

## Random testing

[Bombadil](https://github.com/antithesishq/bombadil) clicks, drags, presses keys, scrolls, resizes and goes back at random, and checks after each step what `tests/fuzz/site.ts` says is always true. It looks for Chrome by itself, or takes the one in `CHROME`. Add `--width 390 --height 844` for a phone, or replace the address in `package.json` to begin on another page. It is not part of CI, because a random run that finds something would stop a change that has nothing to do with it.

When it finds something, `bunx bombadil browser inspect <file>` shows each step with a picture. A real bug then gets a fixed test in `tests/ui/run.ts`, which CI runs on every change.

## Project evidence

Where each capture, run and dataset on the home page and the case studies came from.

- **aqt-sync.** The banner is the aqt website, captured live on 7 November 2026. The restore record quotes [CI run 41282154931](https://github.com/Aquitano/aqt-sync/actions/runs/41282154931) at commit `5210451`, created 1 November 2026 and retrieved 6 November 2026. [`public/evidence/aqt-restore-2026-11-01.txt`](public/evidence/aqt-restore-2026-11-01.txt) keeps that excerpt after GitHub's log retention ends. It is not a new local run. The encryption figure follows the [threat model](https://github.com/Aquitano/aqt-sync/blob/31e965a9d28250ff5f29f7cb768ed5867e048dd9/docs/threat-model.md), and the recovery steps link to the [restore drill script](https://github.com/Aquitano/aqt-sync/blob/31e965a9d28250ff5f29f7cb768ed5867e048dd9/scripts/restore-drill.sh).
- **aqt-health.** The reconciliation figure uses schematic records, labelled as not real health data. Its rules in `src/lib/reconciliation.ts` follow the [canonical metrics in the project README](https://github.com/Aquitano/aqt-health/blob/6e4f4ea48a3b7616042a1f8e16c80abc2b5838e7/README.md#canonical-metrics).
- **FrontiersToSpace.** The banner plots the mission's 429 recorded positions over OpenStreetMap, credited in its caption, because the live dashboard can no longer show the route. The plots read `src/data/flight.json` with the altitudes and `src/data/air.json` with the rest, the 429 [filtered telemetry records](https://github.com/Aquitano/FrontiersToSpace/blob/2fb1b9a35821a83a70aa6f4bb118f472eaba2ae5/data/filtered_data.json) from the 8 July 2023 flight, with times in UTC.
- **BetterGaming.** The banner is a capture of the live demo, searching for "Assassin" and sorted by price.
- **Griffin Energy.** The banner is a Blender render and photo composite from the original 2020 site.
- **Project art.** Each project has a small source image in `src/assets/pixel/`, drawn from single pixels by `src/lib/picture.ts`. What a picture does when it arrives or gets the pointer is in `src/lib/acts.ts`. What a visitor can do with it is in `src/lib/operations.ts`, and `src/lib/toys.ts` connects both to the page. `src/lib/projectFlight.ts` lets it fly from its tile to its case study and back. The FrontiersToSpace image shows the recorded flight profile.
- **Job demos.** What a visitor can try out beside each job is in `src/lib/scenes/`, and `src/lib/demos.ts` connects it to the page. They are drawings of the work, not measurements, so what they count stays inside them and never changes the number of the job.
- **Job numbers.** The numbers on the home page are from the CV and live in `src/lib/data.ts`. The 77% comes from controlled outage tests, not from production.
- **Home page.** While the first screen scrolls away, banks of fog (`src/assets/cloud/`) come up behind the town and in front of it, and the last one is the upper edge of the page's own cloud. `src/lib/cloud.ts` says where that is, so that the sky is only drawn while somebody can see it. Elements with `data-utc` say at which time of the FrontiersToSpace flight the page passes them, and `src/lib/flight.ts` looks up the altitude recorded then, which the colours of the sky follow. The pointer moves the sun on the first and the last screen (`src/lib/sun.ts`), and the town and the fields in `src/lib/town.ts` turn to dusk and night with it. `src/lib/skyWords.ts` draws the words in the sky as height maps, and `src/lib/sky.ts` lights them. What flies up where somebody touches the page is in `src/lib/answers.ts`. The texts of the home page are in `src/lib/data.ts`, and those of the projects are in `src/content/work/`. The landscapes, the scenes and the landing with its crew are drawings, not data.
- **Blog.** A post is an `.mdx` file in `src/content/blog/`. With `draft: true` it only shows in `bun dev`. `src/styles/post.css` has the look of the text and `ec.config.mjs` that of the code. The build stops if `src/lib/postMarkdown.ts` cannot write a post as Markdown.
- **Typefaces.** B612, B612 Mono and Jersey 10 in `src/assets/fonts/` are Fontsource's latin subsets. Archivo is only for the banner above the Griffin demo. All four are under the SIL Open Font License.
