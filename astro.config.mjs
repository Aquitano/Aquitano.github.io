import { writeFile } from 'node:fs/promises';
import mdx from '@astrojs/mdx';
import sitemap from '@astrojs/sitemap';
import tailwindcss from '@tailwindcss/vite';
import expressiveCode from 'astro-expressive-code';
import { defineConfig, envField } from 'astro/config';

export default defineConfig({
    site: 'https://thomasbreindl.me',

    env: {
        schema: {
            PUBLIC_POSTHOG_KEY: envField.string({ context: 'client', access: 'public', optional: true }),
        },
    },

    // Expressive Code attaches to the Markdown processor and has to be registered before mdx().
    integrations: [
        expressiveCode(),
        mdx(),
        sitemap({
            filter: (page) => !page.includes('/showcase/'),
            // Internal links have no trailing slash, and the sitemap and canonical URLs match them.
            serialize: (item) => ({ ...item, url: item.url.replace(/(?<=[^/:]\/.*)\/$/, '') }),
        }),
        {
            name: 'blog-markdown-routes',
            hooks: {
                'astro:build:done': async ({ pages }) => {
                    const paths = pages.flatMap(({ pathname }) => {
                        const path = pathname.replace(/\/$/, '');

                        return path.startsWith('blog/') ? [encodeURI(`/${path}`)] : [];
                    });

                    await writeFile(new URL('./.astro/blog-routes.json', import.meta.url), JSON.stringify(paths));
                },
            },
        },
    ],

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
