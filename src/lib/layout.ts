const besideQuery = window.matchMedia('(min-width: 1024px), (orientation: landscape) and (max-height: 30rem)');

/** Pictures stand beside the text on wide screens and on phones held sideways, and above it everywhere else. */
export const isWide = () => besideQuery.matches;
