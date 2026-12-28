// The banner box is aspect-[16/9] with an h-[116%] w-full object-cover img inside .section-x (max 96rem = 1536px).
// An image wider than the rendered 16:9 / 1.16 (~1.5326) box scales horizontally to cover its height.
const BANNER_MAX_WIDTH = 1536;

const BANNER_RENDERED_RATIO = 16 / 9 / 1.16;

export function bannerSizes(width: number, height: number): string {
    const coverScale = Math.max(1, width / height / BANNER_RENDERED_RATIO);

    if (coverScale <= 1.005) {
        return `(min-width: 1616px) ${BANNER_MAX_WIDTH}px, (min-width: 768px) calc(100vw - 5rem), calc(100vw - 2.5rem)`;
    }

    const factor = Number(coverScale.toFixed(2));
    const maxWidth = Math.ceil(BANNER_MAX_WIDTH * coverScale);

    return `(min-width: 1616px) ${maxWidth}px, (min-width: 768px) calc((100vw - 5rem) * ${factor}), calc((100vw - 2.5rem) * ${factor})`;
}
