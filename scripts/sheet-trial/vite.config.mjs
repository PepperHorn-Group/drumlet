import { defineConfig } from 'vite'
import { homedir } from 'node:os'
import { resolve } from 'node:path'

export default defineConfig({
  publicDir: false,
  build: {
    outDir: resolve(homedir(), '.local/state/drumlet-0033-trial/site'),
    emptyOutDir: true,
    rollupOptions: { input: 'sheet-trial.html' },
  },
})
