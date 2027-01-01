import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';
// relative paths, so the same build works on GitHub Pages and from any folder
export default defineConfig({ base: './', plugins: [react()], build: { target: 'es2022', chunkSizeWarningLimit: 1500 }, test: { include: ['test/**/*.test.ts'] } });
