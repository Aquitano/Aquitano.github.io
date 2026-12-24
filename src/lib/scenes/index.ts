import { createOutage } from './outage';
import { createQueue } from './queue';
import { createRewrite } from './rewrite';
import type { Scene } from './scene';
import { createSheet } from './sheet';

/** What a visitor can do beside a job, by its id. `calm` leaves out everything that flies. */
export const scenes = new Map<string, (calm: boolean) => Scene>([
    ['cloudflare', createOutage],
    ['itestra', createRewrite],
    ['check24', createQueue],
    ['4process', createSheet],
]);
