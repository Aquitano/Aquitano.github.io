import { mdxToMdast, type MdastNode, type MdxJsxFlowElement } from 'satteri';
import { createScanner, LanguageVariant, ScriptTarget, SyntaxKind } from 'typescript';

function literalProp(element: MdxJsxFlowElement, name: string) {
    const attribute = element.attributes.find((attr) => attr.type === 'mdxJsxAttribute' && attr.name === name);

    if (attribute?.type !== 'mdxJsxAttribute' || !attribute.value) return undefined;

    if (!(attribute.value instanceof Object)) return attribute.value;

    let invalid = false;

    const scanner = createScanner(ScriptTarget.Latest, true, LanguageVariant.Standard, attribute.value.value, () => {
        invalid = true;
    });

    const kind = scanner.scan();

    if (kind === SyntaxKind.NoSubstitutionTemplateLiteral) scanner.reScanTemplateToken(false);
    else if (kind !== SyntaxKind.StringLiteral) return undefined;

    const literal = scanner.getTokenValue();

    if (scanner.isUnterminated() || scanner.scan() !== SyntaxKind.EndOfFileToken || invalid) return undefined;

    const indent = literal.match(/^([ \t]*)\S/m)?.[1] ?? '';

    return literal
        .split('\n')
        .map((line) => (line.startsWith(indent) ? line.slice(indent.length) : line))
        .join('\n')
        .trim();
}

function figureMarkdown(element: MdxJsxFlowElement) {
    const caption = literalProp(element, 'caption')?.trim() || undefined;
    const [drawing, alternative, ...extra] = element.children;

    if (drawing?.type !== 'mdxJsxFlowElement') return undefined;

    if (alternative) {
        if (
            extra.length ||
            drawing.name !== 'Diagram' ||
            alternative.type !== 'mdxJsxFlowElement' ||
            alternative.name !== 'Diagram'
        )
            return undefined;

        const sizes = new Set([literalProp(drawing, 'only'), literalProp(alternative, 'only')]);

        return sizes.has('wide') && sizes.has('narrow') ? caption : undefined;
    }

    if (drawing.name !== 'Mermaid' && drawing.name !== 'MermaidText') return caption;

    const chart = literalProp(drawing, 'chart');
    const description = caption ?? literalProp(drawing, 'label');

    if (!chart) return undefined;

    const fence = '~'.repeat(Math.max(3, ...Array.from(chart.matchAll(/^ {0,3}(~+)/gm), ([, run]) => run.length + 1)));

    return [description, `${fence}mermaid\n${chart}\n${fence}`].filter(Boolean).join('\n\n');
}

export function postMarkdown(body: string, source = 'post') {
    let markdown = body;
    const edits: { start: number; end: number; text: string }[] = [];

    const visit = (node: MdastNode, topLevel: boolean) => {
        const { start, end } = node.position ?? {};
        let replacement: string | undefined;

        if (node.type === 'mdxjsEsm') {
            replacement = '';
        } else if (node.type === 'mdxTextExpression' || node.type === 'mdxFlowExpression') {
            const scanner = createScanner(ScriptTarget.Latest, true, LanguageVariant.Standard, node.value);

            if (scanner.scan() === SyntaxKind.EndOfFileToken) replacement = '';
        } else if (node.type === 'mdxJsxFlowElement' && node.name === 'Figure' && topLevel) {
            replacement = figureMarkdown(node);
        }

        if (replacement !== undefined && start?.offset !== undefined && end?.offset !== undefined) {
            edits.push({ start: start.offset, end: end.offset, text: replacement });

            return;
        }

        if (node.type.startsWith('mdx')) {
            const location = `${source}:${start?.line ?? 1}`;
            const element = 'name' in node && node.name ? `<${node.name}>` : 'MDX expression';

            throw new Error(
                `${location}: Cannot export ${element} to Markdown. Use Markdown or a top-level Figure with one drawing or a wide/narrow Diagram pair. Provide a caption for custom drawings or a literal chart for Mermaid.`,
            );
        }

        if ('children' in node) for (const child of node.children) visit(child, false);
    };

    for (const node of mdxToMdast(body).children) visit(node, true);

    // Work backwards so every offset still points into the original MDX.
    for (const { start, end, text } of edits.toReversed()) {
        markdown = markdown.slice(0, start) + text + markdown.slice(end);
    }

    return markdown.trim();
}
