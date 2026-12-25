export const prefersReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export const supportsHover = () => window.matchMedia('(hover: hover) and (pointer: fine)').matches;
