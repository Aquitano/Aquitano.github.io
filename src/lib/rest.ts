/** Asks for the pictures that nobody misses on the first screen, and for what a visitor can play with below it. */
export function askForTheRest() {
    for (const image of document.querySelectorAll<HTMLImageElement>('img[data-later]')) image.loading = 'eager';

    document.documentElement.toggleAttribute('data-rest', true);

    // The page sets it up once the sky is there. On its way it can already be.
    if (document.querySelector('[data-cloud]')) import('./below').catch(() => {});
}
