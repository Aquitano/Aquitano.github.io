/** The path of an icon drawn in rows of `#`, for an SVG with one unit per pixel. */
export const pixelPath = (rows: string[]) =>
    rows
        .flatMap((row, y) =>
            [...row.matchAll(/#+/g)].map(({ index, 0: run }) => `M${index} ${y}h${run.length}v1H${index}z`),
        )
        .join('');
