import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// Tailwind CSS v4: plugin de Vite + @import "tailwindcss" en index.css (sin tailwind.config.js).
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: { port: 5173 },
});
