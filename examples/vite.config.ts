import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// PAGES_BASE is set by the GitHub Pages build (.github/workflows/pages.yml).
export default defineConfig({
    base: process.env.PAGES_BASE ?? '/',
    plugins: [react()],
});
