import { describe, expect, test } from 'bun:test';
import { readingStats, withoutImports } from '../src/lib/reading';

const post = `
import Figure from '../../components/blog/Figure.astro';
import {
    Mermaid,
} from '../../components/blog/Mermaid.astro';

Two words.

\`\`\`\`mdx title="a fence that quotes a fence"
\`\`\`ts
import { ignored } from 'code-is-not-prose';
\`\`\`
\`\`\`\`

<Figure caption="Captions are props, not prose.">
    <Mermaid chart={\`
        sequenceDiagram
            A->>B: also ignored
    \`} />
</Figure>

A [link](https://example.com/not/counted) and \`inline\` code.

- Listed.

    \`\`\`sh
    ignored --in-a-list
    \`\`\`
`;

describe('reading stats', () => {
    test('count prose only, leaving out imports, fences, component props and link targets', () => {
        expect(readingStats(post)).toEqual({ words: 8, minutes: 1 });
    });

    test('the Markdown copy of a post drops its import block and keeps imports inside code', () => {
        const markdown = withoutImports(post);

        expect(markdown.startsWith('Two words.')).toBe(true);
        expect(markdown).toContain("import { ignored } from 'code-is-not-prose';");
    });
});
