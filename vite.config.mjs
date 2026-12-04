import { defineConfig } from 'vite';

export default defineConfig({
  base: '/dist/',
  publicDir: false,
  build: {
    rollupOptions: {
      input: 'client/dashboard/main.jsx',
      output: { entryFileNames: 'dashboard.js', assetFileNames: asset =>
        asset.names.some(name => name.endsWith('.css')) ? 'dashboard.css' : 'assets/[name]-[hash][extname]' }
    }
  }
});
