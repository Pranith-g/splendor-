import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  define: {
    // Static hosts such as Vercel can't run the Socket.IO server, so builds there run the table in
    // the browser (play vs computer) unless VITE_SERVER_URL points at a running game server.
    // Force either way with GEMCREST_LOCAL=1 or GEMCREST_LOCAL=0.
    __GEMCREST_LOCAL__: JSON.stringify(
      process.env.GEMCREST_LOCAL === '1' ||
        (process.env.GEMCREST_LOCAL !== '0' && process.env.VERCEL === '1' && !process.env.VITE_SERVER_URL),
    ),
  },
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
