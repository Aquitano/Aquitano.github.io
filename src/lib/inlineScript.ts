import { build } from 'vite';

/** The code of a script that is part of the page, because it has to run before the browser paints for the first time. */
export const inlineScript = async (entry: string, name: string) => {
    const built = await build({
        configFile: false,
        logLevel: 'silent',
        build: { write: false, minify: true, lib: { entry, formats: ['iife'], name } },
    });

    return [built].flat().find((made) => 'output' in made)?.output[0].code;
};
