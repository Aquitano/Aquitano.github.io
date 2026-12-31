import type { APIRoute } from 'astro';
import { about, getPosts, isoDate } from '../lib/blog';

export const GET: APIRoute = async () => {
    const posts = await getPosts();

    const entries = posts.map(({ id, data }) => {
        const title = data.title
            .replace(/[\\[\]`*_~<>&]/g, '\\$&')
            .replace(/\s+/g, ' ')
            .trim();

        return `- [${title}](/blog/${encodeURIComponent(id)}.md) (${isoDate(data.date)}): ${data.description}`;
    });

    const markdown = ['# Blog', about, entries.length > 0 ? entries.join('\n') : 'Nothing published yet.'].join('\n\n');

    return new Response(`${markdown}\n`, { headers: { 'content-type': 'text/markdown; charset=utf-8' } });
};
