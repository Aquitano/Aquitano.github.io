import { mdxToMdast, type MdastNode, type MdxJsxFlowElement } from 'satteri';

/** Where a post's body starts in its file, so that an export error names the right line. */
interface Source {
    file: string;
    firstLine: number;
}

// A template literal without substitutions or escapes, so its source text is its value.
const PLAIN_TEMPLATE = /^\s*`([^`\\]*)`\s*$/;

const ONLY_COMMENTS = /^\s*(?:\/\*(?:[^*]|\*(?!\/))*\*\/\s*)*$/;

const ABSOLUTE_URL = /^(?:[a-z][a-z\d+.-]*:|\/)/i;

const isComment = (node: MdastNode) =>
    (node.type === 'mdxTextExpression' || node.type === 'mdxFlowExpression') && ONLY_COMMENTS.test(node.value);

/** A component with nothing but components inside it, so that leaving it out loses no Markdown. */
const isDrawing = (node: MdastNode): node is MdxJsxFlowElement =>
    node.type === 'mdxJsxFlowElement' && node.children.every((child) => isDrawing(child) || isComment(child));

const isChart = ({ name }: MdxJsxFlowElement) => name === 'Mermaid' || name === 'MermaidText';

const holdsChart = (drawing: MdxJsxFlowElement): boolean =>
    drawing.children.some((child) => child.type === 'mdxJsxFlowElement' && (isChart(child) || holdsChart(child)));

function literalProp(element: MdxJsxFlowElement, name: string) {
    const attribute = element.attributes.find((attr) => attr.type === 'mdxJsxAttribute' && attr.name === name);

    if (attribute?.type !== 'mdxJsxAttribute' || !attribute.value) return undefined;

    if (!(attribute.value instanceof Object)) return attribute.value;

    const template = attribute.value.value.match(PLAIN_TEMPLATE)?.[1];

    return template?.includes('${') ? undefined : template;
}

function dedent(text: string) {
    const indent = text.match(/^([ \t]*)\S/m)?.[1] ?? '';

    return text.replaceAll(new RegExp(`^${indent}`, 'gm'), '').trim();
}

function figureMarkdown(figure: MdxJsxFlowElement) {
    const caption = literalProp(figure, 'caption')?.trim();

    if (!caption || !isDrawing(figure)) return undefined;

    const drawings = figure.children.filter(isDrawing);
    const chart = drawings.find(isChart);

    if (!chart) return drawings.some(holdsChart) ? undefined : caption;

    const source = drawings.length === 1 && literalProp(chart, 'chart');

    if (!source) return undefined;

    const mermaid = dedent(source);

    const fence = '~'.repeat(
        Math.max(3, ...Array.from(mermaid.matchAll(/^ {0,3}(~+)/gm), ([, run]) => run.length + 1)),
    );

    return `${caption}\n\n${fence}mermaid\n${mermaid}\n${fence}`;
}

function replacementFor(node: MdastNode, topLevel: boolean) {
    if (node.type === 'mdxjsEsm') return '';

    if (isComment(node)) return '';

    return node.type === 'mdxJsxFlowElement' && node.name === 'Figure' && topLevel ? figureMarkdown(node) : undefined;
}

/** A post's MDX body as Markdown. Throws, naming the file and line, on MDX that has no Markdown form. */
export function postMarkdown(body: string, { file, firstLine }: Source = { file: 'post', firstLine: 1 }) {
    const edits: { start: number; end: number; text: string }[] = [];

    const visit = (node: MdastNode, topLevel: boolean) => {
        const { start, end } = node.position ?? {};
        const replacement = replacementFor(node, topLevel);

        if (replacement !== undefined && start?.offset !== undefined && end?.offset !== undefined) {
            edits.push({ start: start.offset, end: end.offset, text: replacement });

            return;
        }

        const location = `${file}:${firstLine + (start?.line ?? 1) - 1}`;

        if (node.type.startsWith('mdx')) {
            const element = 'name' in node && node.name ? `<${node.name}>` : 'an MDX expression';

            throw new Error(
                `${location}: Cannot export ${element} to Markdown. Write it as Markdown, or as a top-level <Figure caption="..."> that holds only drawings. A Mermaid chart has to be the only drawing in its figure and a direct child of it, with its source in a template literal that has no \${} and no backslash.`,
            );
        }

        if (node.type === 'image' && !ABSOLUTE_URL.test(node.url)) {
            throw new Error(
                `${location}: Cannot export the image ${node.url} to Markdown, because the build renames it. Put it in a <Figure> with a caption.`,
            );
        }

        if (node.type === 'imageReference') {
            throw new Error(
                `${location}: Cannot export the image [${node.label ?? node.identifier}] to Markdown, because its address is defined elsewhere and is not checked. Write it as ![alt](address).`,
            );
        }

        if ('children' in node) for (const child of node.children) visit(child, false);
    };

    for (const node of mdxToMdast(body).children) visit(node, true);

    // From the last edit to the first, so that every offset still points into the original MDX.
    return edits
        .toReversed()
        .reduce((markdown, { start, end, text }) => markdown.slice(0, start) + text + markdown.slice(end), body)
        .trim();
}
