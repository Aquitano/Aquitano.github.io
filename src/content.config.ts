import { glob } from 'astro/loaders';
import { z } from 'astro/zod';
import { defineCollection } from 'astro:content';

const work = defineCollection({
    loader: glob({ pattern: '**/*.md', base: './src/content/work' }),
    schema: ({ image }) =>
        z.object({
            title: z.string(),
            wrap: z.array(z.string()).optional(),
            subtitle: z.string(),
            year: z.string(),
            description: z.string(),
            tags: z.array(z.string()),
            tasks: z.array(z.string()),
            links: z
                .array(z.object({ label: z.string(), href: z.string(), external: z.boolean().optional() }))
                .default([]),
            accent: z.string(),
            image: image().optional(),
            order: z.number(),
        }),
});

const blog = defineCollection({
    loader: glob({ pattern: '*.mdx', base: './src/content/blog' }),
    schema: z.strictObject({
        title: z.string(),
        description: z.string(),
        date: z.coerce.date(),
        tags: z.array(z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)).default([]),
        draft: z.boolean().default(false),
    }),
});

// Reads the agent-facing Markdown in public/ so the HTML page and /privacy.md share one source.
const legal = defineCollection({
    loader: glob({ pattern: 'privacy.md', base: './public' }),
});

export const collections = { work, blog, legal };
