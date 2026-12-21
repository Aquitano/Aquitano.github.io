type Palette = Record<string, string>;

/** Turns rows of characters into an SVG of square pixels. Characters without a colour in the palette stay empty. */
export function pixelSvg(rows: string[], palette: Palette) {
    const pixels = rows.flatMap((row, y) =>
        row.split('').map((key, x) => (palette[key] ? `<path fill="${palette[key]}" d="M${x} ${y}h1v1h-1z"/>` : '')),
    );

    return `<svg width="100%" height="100%" viewBox="0 0 ${rows[0].length} ${rows.length}" shape-rendering="crispEdges">${pixels.join('')}</svg>`;
}

/** The same picture as an element that keeps to the page's pixel grid. */
export function pixelSprite(rows: string[], palette: Palette, styles: Partial<CSSStyleDeclaration> = {}) {
    const el = document.createElement('span');
    Object.assign(
        el.style,
        {
            display: 'block',
            width: `calc(${rows[0].length} * var(--cell))`,
            height: `calc(${rows.length} * var(--cell))`,
        },
        styles,
    );
    el.innerHTML = pixelSvg(rows, palette);

    return el;
}

/** Single-colour art for the season's button. */
export const pixelIcon = (rows: string[]) => pixelSvg(rows, { '#': 'currentColor' });
