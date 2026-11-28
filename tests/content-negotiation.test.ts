import { describe, expect, test } from 'bun:test';
import { existsSync } from 'node:fs';
import { readdir } from 'node:fs/promises';
import { negotiateRequest, parseAccept, preferredType } from '../src/lib/contentNegotiation';

const origin = 'https://thomasbreindl.me';

const noPublishedPosts: ReadonlySet<string> = new Set();

const operations = () => ({
    next: (init?: ResponseInit) =>
        new Response(null, {
            status: 200,
            headers: { ...Object.fromEntries(new Headers(init?.headers)), 'x-middleware-next': '1' },
        }),
    rewrite: (destination: string | URL, init?: ResponseInit) =>
        new Response(null, {
            status: 200,
            headers: {
                ...Object.fromEntries(new Headers(init?.headers)),
                'x-middleware-rewrite': destination.toString(),
            },
        }),
});

describe('Accept parsing', () => {
    test('parses media ranges, parameters, q-values and client order', () => {
        expect(parseAccept('text/markdown; q=0.9, text/html, */*;q=0.1')).toEqual([
            { type: 'text/markdown', q: 0.9, specificity: 2, position: 0 },
            { type: 'text/html', q: 1, specificity: 2, position: 1 },
            { type: '*/*', q: 0.1, specificity: 0, position: 2 },
        ]);
    });

    test('honors q-values, client-order ties, wildcards and explicit rejection', () => {
        expect(preferredType('text/html;q=0.5, text/markdown', ['text/html', 'text/markdown'])).toBe('text/markdown');
        expect(preferredType('text/markdown, text/html', ['text/html', 'text/markdown'])).toBe('text/markdown');
        expect(preferredType('text/*', ['text/html', 'text/markdown'])).toBe('text/html');
        expect(preferredType('text/html;q=0, */*;q=1', ['text/html'])).toBeNull();
        expect(preferredType('application/pdf', ['text/html', 'text/markdown'])).toBeNull();
    });
});

describe('response negotiation', () => {
    test.skipIf(!process.env.CI && !existsSync(new URL('../.astro/blog-routes.json', import.meta.url)))(
        'the built middleware rewrites published blog URLs to their Markdown files',
        async () => {
            const { default: middleware } = await import('../middleware');
            const files = await readdir(new URL('../dist/blog/', import.meta.url), { withFileTypes: true });
            const slugs = files.flatMap((file) => (file.isDirectory() ? [file.name] : [])).toSorted();

            expect(files.flatMap(({ name }) => (name.endsWith('.md') ? [name] : [])).toSorted()).toEqual(
                slugs.map((slug) => `${slug}.md`),
            );

            for (const slug of ['', ...slugs]) {
                const url = new URL(slug ? `/blog/${slug}` : '/blog', origin);
                const response = middleware(new Request(url, { headers: { accept: 'text/markdown' } }));

                expect(response.headers.get('x-middleware-rewrite')).toBe(`${url}.md`);
                expect(response.headers.get('vary')).toBe('Accept, Accept-Encoding');
            }

            const home = middleware(new Request(origin, { headers: { accept: 'text/markdown' } }));
            expect(home.headers.get('x-middleware-rewrite')).toBe(`${origin}/index.md`);
        },
    );

    test('serves Markdown from a canonical URL with protocol headers', async () => {
        const response = negotiateRequest(
            new Request(`${origin}/`, { headers: { accept: 'text/markdown' } }),
            operations(),
            noPublishedPosts,
        );

        expect(response.status).toBe(200);
        expect(response.headers.get('content-type')).toBe('text/markdown; charset=utf-8');
        expect(response.headers.get('vary')).toBe('Accept, Accept-Encoding');
        expect(response.headers.get('x-middleware-rewrite')).toBe(`${origin}/index.md`);
    });

    test('keeps HTML and adds Vary plus a Markdown alternate', async () => {
        const response = negotiateRequest(
            new Request(`${origin}/`, { headers: { accept: 'text/html' } }),
            operations(),
            noPublishedPosts,
        );

        expect(response.headers.get('vary')).toBe('Accept, Accept-Encoding');
        expect(response.headers.get('link')).toBe('</index.md>; rel="alternate"; type="text/markdown"');
        expect(response.headers.get('x-middleware-next')).toBe('1');
    });

    test('offers Markdown for the index and published slugs, and returns 404 for unpublished slugs', () => {
        const published = new Set(['/blog/second-post']);

        const request = (path: string) =>
            negotiateRequest(
                new Request(origin + path, { headers: { accept: 'text/markdown' } }),
                operations(),
                published,
            );

        expect(request('/blog').headers.get('x-middleware-rewrite')).toBe(`${origin}/blog.md`);
        expect(request('/blog/second-post/').headers.get('x-middleware-rewrite')).toBe(`${origin}/blog/second-post.md`);
        expect(request('/blog/draft').status).toBe(404);
    });

    test('returns a real Markdown 404 with recovery content for unknown paths', async () => {
        const response = negotiateRequest(
            new Request(`${origin}/definitely-missing`, { headers: { accept: 'text/markdown' } }),
            operations(),
            noPublishedPosts,
        );

        expect(response.status).toBe(404);
        expect(response.headers.get('content-type')).toBe('text/markdown; charset=utf-8');
        expect(await response.text()).toContain('/llms.txt');
    });

    test('continues unknown browser requests to Vercel’s branded HTML 404', () => {
        const response = negotiateRequest(
            new Request(`${origin}/definitely-missing`, { headers: { accept: 'text/html' } }),
            operations(),
            noPublishedPosts,
        );

        expect(response.status).toBe(200);
        expect(response.headers.get('x-middleware-next')).toBe('1');
        expect(response.headers.get('vary')).toBe('Accept, Accept-Encoding');
    });

    test('returns 406 when the client rejects both available representations', async () => {
        const response = negotiateRequest(
            new Request(`${origin}/`, { headers: { accept: 'application/pdf' } }),
            operations(),
            noPublishedPosts,
        );

        expect(response.status).toBe(406);
        expect(response.headers.get('vary')).toBe('Accept, Accept-Encoding');
    });

    test('treats a bare or invalid Accept header as accepting anything', () => {
        for (const accept of ['*', 'nonsense']) {
            const response = negotiateRequest(new Request(`${origin}/`, { headers: { accept } }), operations());

            expect(response.headers.get('x-middleware-next')).toBe('1');
            expect(response.headers.get('link')).toBe('</index.md>; rel="alternate"; type="text/markdown"');
        }
    });

    test('continues unknown paths to the site’s 404 when no representation is acceptable', () => {
        const response = negotiateRequest(
            new Request(`${origin}/definitely-missing`, { headers: { accept: 'application/json' } }),
            operations(),
        );

        expect(response.headers.get('x-middleware-next')).toBe('1');
        expect(response.headers.get('vary')).toBe('Accept, Accept-Encoding');
    });

    test('does not mislabel an existing HTML-only route as missing', async () => {
        const response = negotiateRequest(
            new Request(`${origin}/showcase/griffin`, { headers: { accept: 'text/markdown' } }),
            operations(),
            noPublishedPosts,
        );

        expect(response.status).toBe(406);
    });

    test('does not intercept assets or non-read methods', async () => {
        expect(
            negotiateRequest(new Request(`${origin}/app.css`), operations(), noPublishedPosts).headers.get(
                'x-middleware-next',
            ),
        ).toBe('1');
        expect(
            negotiateRequest(
                new Request(`${origin}/about`, { method: 'POST' }),
                operations(),
                noPublishedPosts,
            ).headers.get('x-middleware-next'),
        ).toBe('1');
    });
});
