import { describe, expect, test } from 'bun:test';
import { readingStats } from '../src/lib/reading';
import { postMarkdown } from '../src/lib/postMarkdown';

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
        const markdown = postMarkdown(post);

        expect(markdown.startsWith('Two words.')).toBe(true);
        expect(markdown).toContain("import { ignored } from 'code-is-not-prose';");
        expect(markdown).toContain('~~~mermaid\nsequenceDiagram');
        expect(markdown).not.toContain('<Figure');
    });

    test('a fenced sample inside a quotation does not count toward reading time', () => {
        expect(readingStats('> ~~~ts\n> this is not prose\n> ~~~\n\nTwo words.').words).toBe(2);
    });

    test('a custom figure exports its caption and preserves the surrounding Unicode text', () => {
        const body = 'Café 𐐀\n\n<Figure caption="Build once.">\n    <BuildPipeline />\n</Figure>\n\nFin.';
        expect(postMarkdown(body)).toBe('Café 𐐀\n\nBuild once.\n\nFin.');
    });

    test('exports one caption for a wide and narrow Diagram pair', () => {
        const body =
            '<Figure caption="The same diagram at two widths.">\n    <Diagram only="wide" />\n    <Diagram only="narrow" />\n</Figure>';

        expect(postMarkdown(body)).toBe('The same diagram at two widths.');
    });

    test('drops MDX comments while keeping the surrounding Markdown and code examples', () => {
        const body = 'Before{/* inline */}.\n\n{/* block */}\n\n~~~mdx\n{/* example */}\n~~~';
        const markdown = postMarkdown(body);

        expect(markdown).toStartWith('Before.');
        expect(markdown).not.toContain('/* block */');
        expect(markdown).toContain('~~~mdx\n{/* example */}\n~~~');
    });

    test('exports the cooked contents of a Mermaid template with escapes', () => {
        const body = '<Figure><Mermaid chart={`sequenceDiagram\\nA->>B: Line \\\\ path`} /></Figure>';

        expect(postMarkdown(body)).toBe('~~~mermaid\nsequenceDiagram\nA->>B: Line \\ path\n~~~');
    });

    test.each([
        ['<Figure>\n    <BuildPipeline />\n</Figure>', '<Figure>'],
        ['<Figure caption="   "><BuildPipeline /></Figure>', '<Figure>'],
        ['<Figure caption="Two charts"><Diagram only="wide" /><Diagram only="wide" /></Figure>', '<Figure>'],
        ['<Figure caption="Sequence"><Mermaid chart={chart} /></Figure>', '<Figure>'],
        ['> <Figure caption="Diagram"><BuildPipeline /></Figure>', '<Figure>'],
        ['<Table />', '<Table>'],
    ])('rejects unsupported MDX instead of publishing incomplete Markdown (%s)', (body, element) => {
        expect(() => postMarkdown(body, 'example.mdx')).toThrow(`example.mdx:1: Cannot export ${element}`);
    });
});
