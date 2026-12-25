import { gsap } from 'gsap';

gsap.defaults({ ease: 'power3.out', duration: 0.8 });

const prefersReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const clamp01 = gsap.utils.clamp(0, 1);

export { gsap, clamp01, prefersReducedMotion };
