const landscape = window.matchMedia('(orientation: landscape)');

/** Pictures stand beside the text, or below it where the screen is held upright. */
export const isWide = () => landscape.matches;

/** One pixel of the page's pixel art, in CSS pixels. */
export const cellNow = () => parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--cell')) || 3;
