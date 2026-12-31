import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { tinted, TINTS } from './tint';
import { findWindows, lampsOf } from './windows';

/** A drawing in src/assets/land in the evening, or at night with its lamps on. Only for the build. */
export const landAt = async (name: string, light: keyof typeof TINTS) => {
    const { data, info } = await sharp(
        fileURLToPath(new URL(`src/assets/land/${name}.png`, `file://${process.cwd()}/`)),
    )
        .ensureAlpha()
        .raw()
        .toBuffer({ resolveWithObject: true });

    const windows = light === 'night' ? findWindows({ data, width: info.width, height: info.height }) : [];

    for (let i = 0; i < data.length; i += 4) data.set(tinted([data[i], data[i + 1], data[i + 2]], TINTS[light]), i);

    for (const window of windows) {
        if (window.from === Infinity) continue;

        for (const { x, y, color } of lampsOf(window)) data.set(color, (y * info.width + x) * 4);
    }

    return sharp(data, { raw: info }).webp({ lossless: true, exact: true, effort: 6 }).toBuffer();
};
