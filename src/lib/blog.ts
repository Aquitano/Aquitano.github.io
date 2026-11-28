import { getCollection, type CollectionEntry } from 'astro:content';
import { readingStats } from './reading';

type Post = CollectionEntry<'blog'>;

/** Published posts, newest first. Drafts only show up in `astro dev`. */
export async function getPosts() {
    const posts = await getCollection('blog', ({ data }) => import.meta.env.DEV || !data.draft);

    return posts.toSorted((a, b) => b.data.date.valueOf() - a.data.date.valueOf() || a.id.localeCompare(b.id));
}

export const isoDate = (date: Date) => date.toISOString().slice(0, 10);

export const postStats = (post: Post) => readingStats(post.body ?? '');

export const formatCount = (count: number) => count.toLocaleString('en-US');

/** Staggers the `intro-fade` entrance of the elements in a page header. */
export const introDelay = (step: number) => `--intro-delay: ${150 + step * 70}ms`;
