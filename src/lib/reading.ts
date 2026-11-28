import { mdxToMdast, type MdastNode } from 'satteri';

const WORDS_PER_MINUTE = 220;

function countWords(node: MdastNode): number {
    if (node.type === 'text' || node.type === 'inlineCode') {
        return node.value.match(/[\p{L}\p{N}][\p{L}\p{N}'’./-]*/gu)?.length ?? 0;
    }

    return 'children' in node ? node.children.reduce((total, child) => total + countWords(child), 0) : 0;
}

export function readingStats(body: string) {
    const words = countWords(mdxToMdast(body, { position: false }));

    return { words, minutes: Math.max(1, Math.round(words / WORDS_PER_MINUTE)) };
}
