import type { ImageMetadata } from 'astro';

const files = import.meta.glob<{ default: ImageMetadata }>('../assets/pixel/*.png', { eager: true });

/** The pixel drawing that stands for a project, by its slug. */
export const pixelArtFor = (slug: string) => files[`../assets/pixel/${slug}.png`]?.default;
