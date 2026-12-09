import { defineConfig } from 'vite';

export default defineConfig({
  server: {
    host: true,
    allowedHosts: ['.trycloudflare.com'],
    proxy: {
      '^/game(?:/|$)': {
        target: 'http://127.0.0.1:2567',
        ws: true,
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/game(?=\/|$)/, ''),
      },
    },
  },
});
