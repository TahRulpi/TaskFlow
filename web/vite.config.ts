import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// In dev, proxy API calls so the browser sees one origin (same as nginx in Docker).
const api = process.env.API_URL ?? 'http://localhost:4000';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': api,
      '/graphql': api,
    },
  },
});
