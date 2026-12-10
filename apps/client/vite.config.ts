import { defineConfig } from 'vite';

export default defineConfig({
  server: {
    host: true,
    // Puerto fijo: Google solo permite iniciar sesión desde las direcciones registradas. Si está ocupado, avisa en vez de cambiarlo.
    port: 5173,
    strictPort: true,
    allowedHosts: ['.trycloudflare.com', 'officewarfare.foodiesmx.com'],
    proxy: {
      // Cuentas: sin changeOrigin para que el servidor vea el mismo sitio que el navegador.
      '^/api(?:/|$)': { target: 'http://127.0.0.1:2575' },
      '^/game(?:/|$)': {
        target: 'http://127.0.0.1:2567',
        ws: true,
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/game(?=\/|$)/, ''),
      },
    },
  },
});
