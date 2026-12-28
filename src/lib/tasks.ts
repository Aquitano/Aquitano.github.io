/**
 * Runs each step as a task of its own. In one go they block the first paint, and one that throws takes the rest with it.
 */
export function runAsTasks(steps: (() => void)[]) {
    for (const step of steps) setTimeout(step);
}
