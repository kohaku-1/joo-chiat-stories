import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: { 'node-fetch': '/src/vendor/mindar/node-fetch-stub.js' },
  },
  build: {
    rollupOptions: {
      // The 3D gallery and the AR tracker test ship as preview pages so the team can check them on a phone.
      input: {
        main: 'index.html',
        gallery: 'devtools/gallery.html',
        artest: 'devtools/ar-test.html',
        inside: 'devtools/inside.html',
      },
    },
  },
})
