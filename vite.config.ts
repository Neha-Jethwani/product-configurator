import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  build: {
    target: 'es2020',
    rollupOptions: {
      output: {
        // keep heavy, rarely-changing libs out of the app chunk so they cache well
        manualChunks: { three: ['three'], r3f: ['@react-three/fiber', '@react-three/drei'], pdf: ['jspdf'] },
      },
    },
  },
});
