import { defineConfig } from 'vitest/config';

const here = (p: string) => decodeURIComponent(new URL(p, import.meta.url).pathname);

// The examples import the package by name; the a11y tests render them against the source.
export default defineConfig({
    resolve: {
        alias: [
            { find: /^@quantumwake\/kgraph\/ism$/, replacement: here('./src/ism/index.ts') },
            { find: /^@quantumwake\/kgraph\/mermaid$/, replacement: here('./src/mermaid/index.ts') },
            { find: /^@quantumwake\/kgraph$/, replacement: here('./src/index.ts') },
            { find: /^mermaid$/, replacement: here('./test/stubs/mermaid.ts') },
        ],
        dedupe: ['react', 'react-dom'],
    },
});
