const landscape = window.matchMedia('(orientation: landscape)');

/** Pictures stand beside the text, or below it where the screen is held upright. */
export const isWide = () => landscape.matches;
