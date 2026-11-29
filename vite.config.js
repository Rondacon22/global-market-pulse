import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  // Path-based pages need an absolute base; the deploy workflow sets VITE_BASE=/global-market-pulse/.
  base: process.env.VITE_BASE || '/',
  build: {
    chunkSizeWarningLimit: 1600,
  },
});
