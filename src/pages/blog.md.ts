import type { APIRoute } from 'astro';
import { getPosts, isoDate } from '../lib/blog';

export const GET: APIRoute = async () => {
    const posts = await getPosts();

    const entries = posts.map(
        ({ id, data }) => `- [${data.title}](/blog/${id}.md) (${isoDate(data.date)}): ${data.description}`,
    );

    const markdown = [
        '# Blog',
        'Notes on backend systems, distributed systems and the tools Thomas Breindl builds.',
        entries.length > 0 ? entries.join('\n') : 'Nothing published yet.',
    ].join('\n\n');

    return new Response(`${markdown}\n`, { headers: { 'content-type': 'text/markdown; charset=utf-8' } });
};
