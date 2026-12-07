import { readFileSync } from 'node:fs';
import type { APIRoute, GetStaticPaths, InferGetStaticPropsType } from 'astro';
import { getPosts, isoDate } from '../../lib/blog';
import { postMarkdown } from '../../lib/postMarkdown';

export const getStaticPaths = (async () => {
    const posts = await getPosts();

    return posts.map((post) => ({ params: { slug: post.id }, props: { post } }));
}) satisfies GetStaticPaths;

type Props = InferGetStaticPropsType<typeof getStaticPaths>;

export const GET: APIRoute<Props> = ({ props: { post } }) => {
    const { title, description, date, tags } = post.data;
    const { body = '', filePath: file = `${post.id}.mdx` } = post;

    // The body starts below the frontmatter, and an export error names its line in the whole file.
    const raw = readFileSync(file, 'utf8');
    const firstLine = raw.slice(0, Math.max(0, raw.indexOf(body))).split('\n').length;

    const facts = [`**Published:** ${isoDate(date)}`, tags.length > 0 && `**Tags:** ${tags.join(', ')}`];

    const markdown = [
        `# ${title}`,
        `> ${description}`,
        facts.filter(Boolean).join('  \n'),
        postMarkdown(body, { file, firstLine }),
    ];

    return new Response(`${markdown.join('\n\n')}\n`, { headers: { 'content-type': 'text/markdown; charset=utf-8' } });
};
