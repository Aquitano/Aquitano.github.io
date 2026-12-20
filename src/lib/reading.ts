import { mdxToMdast, type MdastNode } from 'satteri';
import { wordsIn } from './words';

const WORDS_PER_MINUTE = 220;

function countWords(node: MdastNode): number {
    if (node.type === 'text' || node.type === 'inlineCode') return wordsIn(node.value);

    // The rail counts no words inside a figure either, so a label written into a drawing adds none.
    if (node.type === 'mdxJsxFlowElement' && node.name === 'Figure') return 0;

    return 'children' in node ? node.children.reduce((total, child) => total + countWords(child), 0) : 0;
}

/** Words of prose in a post's MDX body, and the minutes it takes to read them. */
export function readingStats(body = '') {
    const words = countWords(mdxToMdast(body, { position: false }));

    return { words, minutes: Math.max(1, Math.round(words / WORDS_PER_MINUTE)) };
}
