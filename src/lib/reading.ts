const WORDS_PER_MINUTE = 220;

// A fence closes on a run of the same character at least as long as the one that opened it,
// so a longer fence can quote a shorter one. A fence inside a list item is indented.
const FENCE = /^[^\S\n]*(`{3,}|~{3,}).*\n[\s\S]*?^[^\S\n]*\1[`~]*[^\S\n]*$/gm;

const NOT_PROSE = [FENCE, /\{`[\s\S]*?`\}/g, /<\/?[A-Za-z][^>]*>/g, /\]\([^)]*\)/g];

/** An MDX body without the import block at its top. Component tags stay in place. */
export const withoutImports = (body: string) =>
    body.replace(/^(?:\s*import\b[^'"]*['"][^'"\n]*['"];?[^\S\n]*\n)+/, '').trim();

/** Counts the prose of an MDX body. Imports, code fences, component tags and link targets are not read as words. */
export function readingStats(body: string) {
    const prose = NOT_PROSE.reduce((text, pattern) => text.replace(pattern, ' '), withoutImports(body));
    const words = prose.match(/[\p{L}\p{N}][\p{L}\p{N}'’./-]*/gu)?.length ?? 0;

    return { words, minutes: Math.max(1, Math.round(words / WORDS_PER_MINUTE)) };
}
