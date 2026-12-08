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

    const facts = [`**Published:** ${isoDate(date)}`, tags.length > 0 && `**Tags:** ${tags.join(', ')}`];

    const markdown = [
        `# ${title}`,
        `> ${description}`,
        facts.filter(Boolean).join('  \n'),
        postMarkdown(post.body ?? '', `${post.id}.mdx`),
    ];

    return new Response(`${markdown.join('\n\n')}\n`, { headers: { 'content-type': 'text/markdown; charset=utf-8' } });
};
