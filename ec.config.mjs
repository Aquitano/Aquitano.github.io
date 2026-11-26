// @ts-check
import { defineEcConfig, definePlugin, pluginFramesTexts } from 'astro-expressive-code';
import { select } from 'astro-expressive-code/hast';

// Expressive Code computes contrast and marker tints from literal colours, so CSS variables can't be
// used here. The first six are hex copies of the palette in src/styles/global.css. The rest exist
// only for syntax and diff markers.
const palette = {
    bg: '#0a0a0b',
    raise: '#111113',
    fg: '#e9e9e4',
    muted: '#88888f',
    line: '#232328',
    accent: '#e8874a',
    sage: '#a8c59a',
    sand: '#dcc48e',
    sky: '#9dbfe0',
    silver: '#b4b4b9',
    red: '#e06c5a',
};

const tokens = [
    [palette.muted, ['comment', 'punctuation.definition.comment']],
    [palette.accent, ['keyword', 'storage', 'entity.name.tag', 'punctuation.definition.heading', 'markup.heading']],
    [palette.sage, ['string', 'markup.inline.raw', 'markup.inserted']],
    [
        palette.sand,
        [
            'constant',
            'support.constant',
            'entity.name.type',
            'entity.name.class',
            'support.type',
            'support.class',
            'entity.other.inherited-class',
        ],
    ],
    [palette.sky, ['entity.name.function', 'support.function', 'entity.other.attribute-name', 'meta.function-call']],
    [palette.silver, ['punctuation', 'keyword.operator', 'meta.brace', 'meta.embedded', 'storage.type.function.arrow']],
    [palette.fg, ['variable', 'meta.object-literal.key', 'string.unquoted.plain.out.yaml', 'entity.name.tag.yaml']],
];

const theme = {
    name: 'tb-terminal',
    type: 'dark',
    colors: {
        'editor.background': palette.raise,
        'editor.foreground': palette.fg,
        'editorGroupHeader.tabsBackground': palette.raise,
        'tab.activeForeground': palette.muted,
        'titleBar.activeBackground': palette.raise,
        'titleBar.activeForeground': palette.muted,
        'terminal.background': palette.raise,
        focusBorder: palette.accent,
    },
    tokenColors: tokens.map(([foreground, scope]) => ({ scope, settings: { foreground } })),
};

// The site's labels have no exclamation marks.
pluginFramesTexts.overrideTexts('en', { copyButtonCopied: 'Copied' });

/** @param {import('astro-expressive-code').ExpressiveCodeLine} line */
const isRemovedLine = (line) =>
    line
        .getAnnotations()
        .some((annotation) => 'markerType' in annotation && annotation.markerType === 'del' && !annotation.inlineRange);

/** Leaves removed lines out of what the copy button copies, so a copied diff is the new code. */
const copyWithoutRemovedLines = definePlugin({
    name: 'copy-without-removed-lines',
    hooks: {
        postprocessRenderedBlock: ({ codeBlock, renderData }) => {
            const lines = codeBlock.getLines();
            const button = lines.some(isRemovedLine) && select('[data-code]', renderData.blockAst);

            if (!button) return;

            // The frames plugin joins the lines it stores on the button with this character.
            button.properties.dataCode = lines
                .filter((line) => !isRemovedLine(line))
                .map((line) => line.text)
                .join('\x7f');
        },
    },
});

export default defineEcConfig({
    themes: [theme],
    plugins: [copyWithoutRemovedLines],
    styleOverrides: {
        borderRadius: '0',
        borderColor: palette.line,
        codeFontFamily: 'var(--font-mono)',
        codeFontSize: '0.8125rem',
        codeLineHeight: '1.7',
        codePaddingBlock: '1rem',
        codePaddingInline: '1.35rem',
        uiFontFamily: 'var(--font-mono)',
        uiFontSize: '0.6875rem',
        scrollbarThumbColor: palette.line,
        scrollbarThumbHoverColor: palette.muted,
        frames: {
            frameBoxShadowCssValue: 'none',
            editorActiveTabBackground: 'transparent',
            editorActiveTabIndicatorHeight: '0',
            editorActiveTabBorderColor: 'transparent',
            editorTabBarBorderBottomColor: palette.line,
            terminalTitlebarBorderBottomColor: palette.line,
            inlineButtonForeground: palette.fg,
            inlineButtonBorderOpacity: '0',
            tooltipSuccessBackground: palette.accent,
            tooltipSuccessForeground: palette.bg,
        },
        textMarkers: {
            markBackground: '#e8874a1f',
            markBorderColor: palette.accent,
            insBackground: '#a8c59a1c',
            insBorderColor: palette.sage,
            insDiffIndicatorColor: palette.sage,
            delBackground: '#e06c5a1c',
            delBorderColor: palette.red,
            delDiffIndicatorColor: palette.red,
        },
    },
});
