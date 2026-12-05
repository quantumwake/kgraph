import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// PAGES_BASE is set by the GitHub Pages build (.github/workflows/pages.yml).
export default defineConfig({
    base: process.env.PAGES_BASE ?? '/',
    plugins: [react()],
    // @quantumwake/kgraph is linked from `..`, which has its own React (a devDependency);
    // without this a production build bundles two Reacts and hooks fail.
    resolve: { dedupe: ['react', 'react-dom'] },
});
