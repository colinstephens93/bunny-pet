import { defineConfig } from 'vite';

export default defineConfig(({ command }) => ({
  // GitHub Pages serves this site from /bunny-pet/. Keep the dev server at /
  // so local URLs stay simple.
  base: command === 'build' ? '/bunny-pet/' : '/',
  server: {
    watch: {
      ignored: [
        '**/verification/**',
        '**/.*',
        '**/*.tmp',
        '**/*.md',
        '**/dist/**',
        '**/_research/**',
        '**/node_modules/**',
        '**/.git/**',
      ],
    },
  },
}));
