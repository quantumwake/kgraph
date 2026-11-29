import { defineConfig } from 'tsdown';

export default defineConfig({
    entry: { index: 'src/index.ts', 'ism/index': 'src/ism/index.ts', 'mermaid/index': 'src/mermaid/index.ts' },
    format: ['esm', 'cjs'],
    platform: 'neutral',
    dts: true,
    sourcemap: true,
    clean: true,
    // The addons share the core chunk instead of duplicating it.
    external: ['react', 'react-dom', 'react/jsx-runtime', 'lucide-react'],
    publint: true,
});
