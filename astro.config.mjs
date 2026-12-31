import { globSync, readFileSync, writeFileSync } from 'node:fs';
import mdx from '@astrojs/mdx';
import sitemap from '@astrojs/sitemap';
import tailwindcss from '@tailwindcss/vite';
import expressiveCode from 'astro-expressive-code';
import { defineConfig, envField } from 'astro/config';

/** Names every script that the scripts of a page import in its head. A browser would find them only once it has read those. */
const preloadImports = () => ({
    name: 'preload-imports',
    hooks: {
        'astro:build:done': ({ dir }) => {
            const imports = /(?:\bfrom|\bimport)\s*["']\.\/([^"']+)["']/g;

            for (const path of globSync(['*.html', '{blog,privacy,work}/**/*.html'], { cwd: dir })) {
                const page = new URL(path, dir);
                const html = readFileSync(page, 'utf8');

                const entries = [...html.matchAll(/<script type="module" src="\/_astro\/([^"]+)"/g)].map(
                    ([, name]) => name,
                );

                const files = new Set(entries);

                for (const file of files) {
                    const code = readFileSync(new URL(`_astro/${file}`, dir), 'utf8');

                    for (const [, name] of code.matchAll(imports)) files.add(name);
                }

                const links = [...files.difference(new Set(entries))].map(
                    (name) => `<link rel="modulepreload" href="/_astro/${name}">`,
                );

                writeFileSync(
                    page,
                    html.replace(/<meta charset=[^>]*>/, (charset) => charset + links.join('')),
                );
            }
        },
    },
});

export default defineConfig({
    site: 'https://thomasbreindl.me',

    env: {
        schema: {
            PUBLIC_POSTHOG_KEY: envField.string({ context: 'client', access: 'public', optional: true }),
        },
    },

    // Expressive Code has to come before mdx().
    integrations: [
        expressiveCode({ emitExternalStylesheet: false }),
        mdx(),
        sitemap({
            filter: (page) => !page.includes('/showcase/'),
            // Internal links have no trailing slash, and the sitemap and canonical URLs match them.
            serialize: (item) => ({ ...item, url: item.url.replace(/(?<=[^/:]\/.*)\/$/, '') }),
        }),
        preloadImports(),
    ],

    build: {
        inlineStylesheets: 'always',
    },

    prefetch: {
        prefetchAll: true,
    },

    vite: {
        plugins: [tailwindcss()],
        build: {
            // Astro minifies page CSS in its SSR environment, which targets esnext and
            // would strip the -webkit-backdrop-filter that Safari 17 and older need.
            cssTarget: 'safari16.4',
        },
    },
});
