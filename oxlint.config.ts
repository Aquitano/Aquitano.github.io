import { defineConfig } from 'oxlint';

export default defineConfig({
    plugins: ['typescript', 'import', 'unicorn', 'promise', 'oxc'],
    categories: {
        correctness: 'error',
        suspicious: 'warn',
        perf: 'warn',
    },
    env: { browser: true, node: true },
    ignorePatterns: [
        '.astro/**',
        'dist/**',
        'public/**',
        'src/pages/showcase/griffin/**',
        '.claude/**',
        'tools/oxlint/anti-slop/**',
    ],
    jsPlugins: [{ name: 'anti-slop', specifier: './tools/oxlint/anti-slop/index.ts' }],
    rules: {
        'typescript/no-explicit-any': 'error',
        'typescript/no-non-null-assertion': 'warn',
        'typescript/switch-exhaustiveness-check': 'warn',
        'typescript/no-floating-promises': 'error',
        'import/no-unassigned-import': ['warn', { allow: ['**/*.css'] }],
        'oxc/no-accumulating-spread': 'error',
        'anti-slop/no-array-filter-map': 'error',
        'anti-slop/no-reduce-accumulator-copy': 'error',
        'anti-slop/no-chained-type-assertions': 'error',
        'anti-slop/no-conditional-empty-object-spread': 'error',
        'anti-slop/no-known-value-widening': 'error',
        'anti-slop/no-module-mocking': 'error',
        'anti-slop/no-object-parameters': 'error',
        'anti-slop/no-reflect-apply': 'error',
        'anti-slop/no-reflect-get': 'error',
        'anti-slop/no-runtime-typeof': 'error',
        'anti-slop/no-shape-in-symbol-names': 'error',
        'anti-slop/no-unknown-parameters': 'error',
        'anti-slop/no-unknown-returns': 'error',
        'anti-slop/no-unknown-type-aliases': 'error',
        'anti-slop/no-unsafe-dictionary-type': 'error',
        'anti-slop/no-widen-then-assert': 'error',
        'anti-slop/require-readable-spacing': 'error',
        'anti-slop/require-safety-comment-for-type-assertion': 'error',
    },
    overrides: [
        // Somebody at a screen does one thing after the other.
        { files: ['tests/**/*.ts'], rules: { 'eslint/no-await-in-loop': 'off' } },
        // What the page is told to run has to bring all of its functions along.
        { files: ['tests/ui/page.ts'], rules: { 'unicorn/consistent-function-scoping': 'off' } },
    ],
    options: {
        typeAware: true,
    },
});
