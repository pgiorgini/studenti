import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// base relativo: funziona sia su GitHub Pages (/studenti/) sia in locale
export default defineConfig({
  plugins: [react()],
  base: './',
})
