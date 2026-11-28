import { mdxToMdast, type MdxJsxFlowElement } from 'satteri';

function literalProp(element: MdxJsxFlowElement, name: string) {
    const attribute = element.attributes.find((attr) => attr.type === 'mdxJsxAttribute' && attr.name === name);

    if (attribute?.type !== 'mdxJsxAttribute' || !attribute.value) return undefined;

    if (!(attribute.value instanceof Object)) return attribute.value;

    // Copy a literal template without evaluating JavaScript from the post.
    const literal = /^`([^`\\]*)`$/s.exec(attribute.value.value)?.[1];

    if (!literal || literal.includes('${')) return undefined;

    const indent = literal.match(/^([ \t]*)\S/m)?.[1] ?? '';

    return literal
        .split('\n')
        .map((line) => (line.startsWith(indent) ? line.slice(indent.length) : line))
        .join('\n')
        .trim();
}

function figureMarkdown(element: MdxJsxFlowElement) {
    const caption = literalProp(element, 'caption');
    const drawing = element.children[0];

    if (element.children.length !== 1 || drawing?.type !== 'mdxJsxFlowElement') return undefined;

    if (drawing.name !== 'Mermaid' && drawing.name !== 'MermaidText') return caption;

    const chart = literalProp(drawing, 'chart');
    const description = caption ?? literalProp(drawing, 'label');

    if (!chart) return description;

    const fence = '~'.repeat(Math.max(3, ...Array.from(chart.matchAll(/^ {0,3}(~+)/gm), ([, run]) => run.length + 1)));

    return [description, `${fence}mermaid\n${chart}\n${fence}`].filter(Boolean).join('\n\n');
}

export function postMarkdown(body: string) {
    let markdown = body;
    const { children } = mdxToMdast(body);

    // Work backwards so every offset still points into the original MDX.
    for (const node of children.toReversed()) {
        const { start, end } = node.position ?? {};

        if (start?.offset === undefined || end?.offset === undefined) continue;

        let replacement: string | undefined;

        if (node.type === 'mdxjsEsm') replacement = '';

        if (node.type === 'mdxJsxFlowElement' && node.name === 'Figure') replacement = figureMarkdown(node);

        if (replacement !== undefined) {
            markdown = markdown.slice(0, start.offset) + replacement + markdown.slice(end.offset);
        }
    }

    return markdown.trim();
}
