import { createAgents } from './agents';
import { createOutage } from './outage';
import { createQueue } from './queue';
import { createRewrite } from './rewrite';
import type { Scene } from './scene';
import { createSheet } from './sheet';

/**
 * What a visitor can do beside a job or a text, by its id. `calm` leaves out everything that flies, and `isUpright` is
 * for a screen that is higher than wide.
 */
export const scenes = new Map<string, (calm: boolean, isUpright?: boolean) => Scene>([
    ['agents', createAgents],
    ['cloudflare', createOutage],
    ['itestra', createRewrite],
    ['check24', createQueue],
    ['4process', createSheet],
]);
