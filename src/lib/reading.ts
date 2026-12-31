import { mdxToMdast, type MdastNode } from 'satteri';

const WORDS_PER_MINUTE = 220;

/** Counts runs of letters and digits. An apostrophe, dot, slash or hyphen inside a run does not split it. */
const wordsIn = (text: string) => text.match(/[\p{L}\p{N}][\p{L}\p{N}'’./-]*/gu)?.length ?? 0;

/** Words of prose. Code blocks and figures have none. */
export function countWords(node: MdastNode): number {
    if (node.type === 'text' || node.type === 'inlineCode') return wordsIn(node.value);

    if (node.type === 'mdxJsxFlowElement' && node.name === 'Figure') return 0;

    return 'children' in node ? node.children.reduce((total, child) => total + countWords(child), 0) : 0;
}

/** How long it takes to read a post's MDX body. */
export const minutesToRead = (body = '') =>
    Math.max(1, Math.round(countWords(mdxToMdast(body, { position: false })) / WORDS_PER_MINUTE));
