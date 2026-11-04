import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

// In dev, /api calls are proxied to the Express server so there are no CORS headaches.
// The target port is read from server/.env (PORT) so changing it in one place is enough.
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, '../server', '');
  const port = Number(env.PORT) || 5000;
  return {
    plugins: [react()],
    server: { port: 5173, proxy: { '/api': `http://localhost:${port}` } },
  };
});
