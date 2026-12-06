import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  optimizeDeps: {
    include: ['three', '@react-three/fiber', '@react-three/drei/core/Environment',
      '@react-three/drei/core/Lightformer',
      '@react-three/drei/core/OrbitControls',
      '@react-three/drei/web/Html', 'zustand', 'socket.io-client'],
  },
  server: {
    port: 5173,
    proxy: {
      '/socket.io': { target: 'http://localhost:3001', ws: true },
    },
  },
  build: {
    chunkSizeWarningLimit: 1500,
  },
});
