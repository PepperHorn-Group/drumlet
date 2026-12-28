import { defineConfig } from 'vite'

export default defineConfig({
  publicDir: false,
  build: {
    outDir: 'dist/sheet-trial',
    rollupOptions: { input: 'sheet-trial.html' },
  },
})
