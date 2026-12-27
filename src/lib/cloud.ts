import { bottomOf, boxOf } from './places';
import { view } from './view';

/** The cloud that the jobs, the projects and the stack are written on, between the town and the ground. */
const cloud = document.querySelector<HTMLElement>('[data-cloud]');

/** From the top of the page's cloud up to where nothing can be seen through its edge any more, in cells. */
const DENSE = 56;

/** The same at its lower end. */
const DENSE_BELOW = 44;

/** Where the cloud has risen to and where it ends, in CSS pixels from the top of the screen. */
export const cloudEdges = () =>
    cloud ? { top: boxOf(cloud).y - DENSE * view.cell, bottom: bottomOf(cloud) + DENSE_BELOW * view.cell } : undefined;

/** Whether the cloud fills the screen, so that nothing behind it has to be drawn. */
export const hidesSky = () => {
    const edges = cloudEdges();

    return edges !== undefined && edges.top <= 0 && edges.bottom >= view.height;
};

/** How far the page has scrolled away from the town, in screens. */
export const awayFromTown = () => view.y / Math.max(1, view.height);

/** How much faster than the page the first bank of fog comes up behind the town, as Hero.astro has it. */
const FOG = Number(document.querySelector<HTMLElement>('[data-fog]')?.dataset.fog ?? 1);

/** Where the top of that bank is so many screens away from the town, in CSS pixels from the top of the screen. */
export const fogTop = (away = awayFromTown()) => view.height * (1 - away * FOG);
