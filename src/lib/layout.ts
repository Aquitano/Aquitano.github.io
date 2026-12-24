import { forgetPlaces } from './places';

const landscape = window.matchMedia('(orientation: landscape)');

/** Pictures stand beside the text, or above it where the screen is held upright. */
export const isWide = () => landscape.matches;

/** The heights on the screen that every stop shares, in CSS pixels. */
type Stage = {
    /** The middle of what a stop shows between the header and the sign. */
    middle: number;
    /** Where the picture of a job ends, and that of a project. */
    floors: { job: number; project: number };
};

/** Free pixels of the small type above the sign, and between a picture and the title below it. */
const GAP = { sign: 8, title: 12 };

/** The share of the space around the longest text that is above it, so that shorter ones do not hang low. */
const LIES = 0.42;

/** The share of an upright screen that the pictures get at least, before the list of projects says less. */
const PICTURES = 0.46;

const BRIEF = ['', '1', '2'];

const heightOf = (element: HTMLElement | null) => element?.offsetHeight ?? 0;

let stage: Stage | undefined;

/** The height of a text without the switch at its end, which can stand beside the sign on an upright screen. */
const heightAbove = (text: HTMLElement) =>
    text.querySelector<HTMLElement>('[data-beside-sign]')?.offsetTop ?? heightOf(text);

/**
 * Finds one height for the titles of all stops: the one at which the longest text still ends above the sign. It is
 * measured, because it depends on how the texts break into lines. On an upright screen that would take the room from the
 * pictures, and there the jobs, which have more to say, have a height of their own.
 */
const measure = (): Stage => {
    const root = document.documentElement;
    const styles = getComputedStyle(root);
    const [cell, dot] = ['--cell', '--dot'].map((name) => parseFloat(styles.getPropertyValue(name)));
    const sign = document.querySelector<HTMLElement>('[data-next-stop]');
    const screen = heightOf(document.querySelector('[data-axis]')) || window.innerHeight;
    const header = heightOf(document.querySelector('[data-header]'));
    const signHeight = heightOf(sign);
    const floor = screen - (signHeight ? signHeight + 4 * cell : 0) - GAP.sign * dot;
    const texts = [...document.querySelectorAll<HTMLElement>('.stop-text')];
    const list = texts.find((text) => text.matches('.shared'));
    const all = texts.find((text) => text.matches('.all'));
    const single = texts.filter((text) => text !== list && text !== all);

    const [jobs, projects] = [true, false].map((isJob) =>
        single.filter((text) => (text.closest('[data-job]') !== null) === isJob),
    );

    const longestOf = (group: HTMLElement[], measured: (text: HTMLElement) => number = heightOf) =>
        Math.max(0, ...group.map(measured));

    const titlesFor = (height: number) =>
        isWide() ? header + Math.max(GAP.sign * dot, (floor - header - height) * LIES) : floor - height;

    let titles = titlesFor(longestOf(isWide() ? single : projects));
    const jobTitles = isWide() ? titles : titlesFor(longestOf(jobs, signHeight ? heightAbove : heightOf));

    for (const brief of list ? BRIEF : []) {
        if (brief) list?.setAttribute('data-brief', brief);
        else list?.removeAttribute('data-brief');

        const height = heightOf(list ?? null);

        if (isWide() ? titles + height <= floor : floor - height >= screen * PICTURES) {
            if (!isWide()) titles = Math.min(titles, floor - height);

            break;
        }
    }

    root.style.setProperty('--titles', `${Math.round(titles)}px`);
    root.style.setProperty('--job-titles', `${Math.round(jobTitles)}px`);
    root.style.setProperty('--list-titles', `${Math.round(titlesFor(heightOf(all ?? null)))}px`);
    const floorAbove = (top: number) => (isWide() ? floor : Math.round(top) - GAP.title * dot);

    return { middle: (header + floor) / 2, floors: { job: floorAbove(jobTitles), project: floorAbove(titles) } };
};

export const measureStage = () => {
    stage = measure();
    forgetPlaces();

    return stage;
};

export const stageNow = () => stage ?? measureStage();
