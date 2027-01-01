import { setUpDemos } from './demos';
import { prefersReducedMotion } from './gsap';
import { letHeadingsAnswer } from './headings';
import { setUpToys } from './toys';
import { letWordBreakAll } from './wreck';

/** Everything on the home page that somebody can play with below its first screen. */
export function setUpBelow() {
    setUpDemos();
    setUpToys();
    letHeadingsAnswer();

    if (!prefersReducedMotion()) letWordBreakAll();
}
