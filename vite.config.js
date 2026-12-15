import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  build: {
    // У приложения один клиентский бандл. Директивы MUI для React Server Components не нужны.
    rolldownOptions: { checks: { moduleLevelDirective: false } },
  },
  plugins: [{
    name: 'production-metadata',
    apply: 'build',
    transformIndexHtml() {
      return [
        {
          tag: 'meta',
          attrs: {
            'http-equiv': 'Content-Security-Policy',
            content: "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; base-uri 'none'; form-action 'none'; object-src 'none'",
          },
          injectTo: 'head-prepend',
        },
        {
          tag: 'meta',
          attrs: { name: 'tropa-release', content: process.env.GITHUB_SHA ?? 'local' },
        },
      ];
    },
  }],
});
