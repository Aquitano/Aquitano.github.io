import { getCollection } from 'astro:content';

/** What the blog is about, on its page and in its Markdown copy. */
export const about = 'Notes on backend systems and the tools I build.';

/** Published posts, newest first. Drafts only show up in `astro dev`. */
export async function getPosts() {
    const posts = await getCollection('blog', ({ data }) => import.meta.env.DEV || !data.draft);

    return posts.toSorted((a, b) => b.data.date.valueOf() - a.data.date.valueOf() || a.id.localeCompare(b.id));
}

/** The calendar day of a date, as YYYY-MM-DD. */
export const isoDate = (date: Date) => date.toISOString().slice(0, 10);

/** The same day as the pages write it, such as 7 November 2026. */
export const longDate = (date: Date) =>
    date.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
