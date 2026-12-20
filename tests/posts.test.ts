import { describe, expect, test } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import { postMarkdown } from '../src/lib/postMarkdown';
import { readingStats } from '../src/lib/reading';

const postsDirectory = `${import.meta.dir}/../src/content/blog`;

const post = `
import BuildPipeline from './figures/BuildPipeline.astro';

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

    test('leave out text written into a figure, which the rail does not count either', () => {
        expect(readingStats('<Figure caption="A drawing.">\n\nA label.\n\n</Figure>\n\nTwo words.').words).toBe(2);
    });
});

describe('the Markdown copy of a post', () => {
    test('drops the imports, keeps code as it is and turns a Mermaid figure into its caption and a fence', () => {
        const markdown = postMarkdown(post);

        expect(markdown).toStartWith('Two words.');
        expect(markdown).toContain("import { ignored } from 'code-is-not-prose';");
        expect(markdown).toContain(
            'Captions are props, not prose.\n\n~~~mermaid\nsequenceDiagram\n    A->>B: also ignored\n~~~',
        );
    });

    test('puts the caption in place of a custom drawing and keeps the Unicode text around it', () => {
        const body = 'Café 𐐀\n\n<Figure caption="Build once.">\n    <BuildPipeline />\n</Figure>\n\nFin.';

        expect(postMarkdown(body)).toBe('Café 𐐀\n\nBuild once.\n\nFin.');
    });

    test('drops MDX comments, but not the ones inside code', () => {
        const markdown = postMarkdown('Before{/* inline */}.\n\n{/* block */}\n\n~~~mdx\n{/* example */}\n~~~');

        expect(markdown).toStartWith('Before.');
        expect(markdown).not.toContain('/* block */');
        expect(markdown).toContain('~~~mdx\n{/* example */}\n~~~');
    });

    test('allows a comment next to the drawing in a figure', () => {
        const body = '<Figure caption="Build once.">\n{/* drawn by hand */}\n<BuildPipeline />\n</Figure>';

        expect(postMarkdown(body)).toBe('Build once.');
    });

    test.each([
        ['<Figure>\n    <BuildPipeline />\n</Figure>', '<Figure>'],
        ['<Figure caption="   "><BuildPipeline /></Figure>', '<Figure>'],
        ['<Figure caption="Sequence"><Mermaid chart={chart} /></Figure>', '<Figure>'],
        ['<Figure caption="Sequence"><Mermaid chart={`A->>B: ${name}`} /></Figure>', '<Figure>'],
        ['<Figure caption="Escaped"><Mermaid chart={`A-->B: a\\nb`} /></Figure>', '<Figure>'],
        ['<Figure caption="Two"><Mermaid chart={`A-->B`} /><BuildPipeline /></Figure>', '<Figure>'],
        ['<Figure caption="Nested">\n<div>\n<Mermaid chart={`A-->B`} />\n</div>\n</Figure>', '<Figure>'],
        ['<Figure caption="Output">\n\n~~~\nnot a drawing\n~~~\n\n</Figure>', '<Figure>'],
        ['<Figure caption="Output"><div>\n\nNot a drawing.\n\n</div></Figure>', '<Figure>'],
        ['> <Figure caption="Diagram"><BuildPipeline /></Figure>', '<Figure>'],
        ['<Table />', '<Table>'],
        ['A count of {1 + 1}.', 'an MDX expression'],
        ['A count of {/* one */ 1 + 1 /* two */}.', 'an MDX expression'],
        ['![A screenshot](./screenshot.png)', 'the image ./screenshot.png'],
        ['![A screenshot][shot]\n\n[shot]: ./screenshot.png', 'the image [shot]'],
    ])('fails the build instead of publishing an incomplete copy (%s)', (body, subject) => {
        expect(() => postMarkdown(body, { file: 'example.mdx', firstLine: 1 })).toThrow(
            `example.mdx:1: Cannot export ${subject}`,
        );
    });

    test('names the line in the file, counting the frontmatter above the body', () => {
        expect(() => postMarkdown('Fine.\n\n<Table />', { file: 'example.mdx', firstLine: 9 })).toThrow(
            'example.mdx:11:',
        );
    });

    // A draft is left out of the production build, so without this nothing exports it before it is published.
    test.each(readdirSync(postsDirectory).filter((name) => name.endsWith('.mdx')))('%s exports', (name) => {
        const body = readFileSync(`${postsDirectory}/${name}`, 'utf8').replace(/^---\n[\s\S]*?\n---\n/, '');

        expect(postMarkdown(body, { file: name, firstLine: 1 })).not.toBe('');
        expect(readingStats(body).words).toBeGreaterThan(0);
    });
});
