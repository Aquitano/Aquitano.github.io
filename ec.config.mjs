// @ts-check
import { defineEcConfig, definePlugin, pluginFramesTexts } from 'astro-expressive-code';
import { select } from 'astro-expressive-code/hast';

// Expressive Code computes contrast from literal colours, so these copy the ones in src/styles/global.css.
const deep = '#0f2466';

const white = '#ffffff';

const line = '#3f5596';

const soft = '#a9b7ea';

const accent = '#ff8a4c';

const yellow = '#ffd75e';

const sky = '#93bdfb';

const green = '#9ee6b4';

const red = '#ff9d8a';

/** @type {[string, string[]][]} */
const tokens = [
    [soft, ['comment', 'punctuation', 'keyword.operator', 'meta.brace', 'storage.type.function.arrow']],
    [accent, ['keyword', 'storage', 'entity.name.tag', 'markup.heading', 'punctuation.definition.heading']],
    [green, ['string', 'markup.inline.raw', 'markup.inserted']],
    [
        yellow,
        ['constant', 'support.constant', 'entity.name.type', 'entity.name.class', 'support.type', 'support.class'],
    ],
    [sky, ['entity.name.function', 'support.function', 'entity.other.attribute-name', 'meta.function-call']],
    [
        white,
        [
            'variable',
            'meta.embedded',
            'meta.object-literal.key',
            'string.unquoted.plain.out.yaml',
            'entity.name.tag.yaml',
        ],
    ],
];

// The site's labels have no exclamation marks.
pluginFramesTexts.overrideTexts('en', { copyButtonCopied: 'Copied' });

/** @param {import('astro-expressive-code').ExpressiveCodeLine} codeLine */
const isRemoved = (codeLine) =>
    codeLine
        .getAnnotations()
        .some((annotation) => 'markerType' in annotation && annotation.markerType === 'del' && !annotation.inlineRange);

/** Leaves removed lines out of what the copy button copies, so a copied diff is the new code. */
const copyWithoutRemovedLines = definePlugin({
    name: 'copy-without-removed-lines',
    hooks: {
        postprocessRenderedBlock: ({ codeBlock, renderData }) => {
            const lines = codeBlock.getLines();
            const button = lines.some(isRemoved) && select('[data-code]', renderData.blockAst);

            if (!button) return;

            // The frames plugin joins the lines it stores on the button with this character.
            button.properties.dataCode = lines
                .filter((codeLine) => !isRemoved(codeLine))
                .map((codeLine) => codeLine.text)
                .join('\x7f');
        },
    },
});

export default defineEcConfig({
    themes: [
        {
            name: 'night-sky',
            type: 'dark',
            colors: {
                'editor.background': deep,
                'editor.foreground': white,
                'editorGroupHeader.tabsBackground': deep,
                'tab.activeForeground': soft,
                'titleBar.activeBackground': deep,
                'titleBar.activeForeground': soft,
                'terminal.background': deep,
                focusBorder: white,
            },
            tokenColors: tokens.map(([foreground, scope]) => ({ scope, settings: { foreground } })),
        },
    ],
    plugins: [copyWithoutRemovedLines],
    styleOverrides: {
        borderRadius: '0',
        borderWidth: '0',
        borderColor: line,
        codeFontFamily: 'var(--font-mono)',
        codeFontSize: '0.875rem',
        codeLineHeight: '1.7',
        codePaddingInline: '1rem',
        uiFontFamily: 'var(--font-sans)',
        uiFontSize: '0.9375rem',
        uiPaddingBlock: '0.5rem',
        uiPaddingInline: '1rem',
        scrollbarThumbColor: line,
        scrollbarThumbHoverColor: soft,
        frames: {
            frameBoxShadowCssValue: 'none',
            editorActiveTabBackground: 'transparent',
            editorActiveTabIndicatorHeight: '0',
            inlineButtonBorderOpacity: '0',
            tooltipSuccessBackground: yellow,
            tooltipSuccessForeground: '#1b2140',
        },
        textMarkers: {
            markBackground: `${white}1f`,
            markBorderColor: white,
            insBackground: `${green}26`,
            insBorderColor: green,
            insDiffIndicatorColor: green,
            delBackground: `${red}26`,
            delBorderColor: red,
            delDiffIndicatorColor: red,
        },
    },
});
