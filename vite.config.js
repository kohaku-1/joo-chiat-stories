import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'

// Serves the Vercel function api/calendar.js during `npm run dev`.
const apiInDev = {
  name: 'api-in-dev',
  configureServer(server) {
    server.middlewares.use('/api/calendar', async (req, res) => {
      const { default: handler } = await server.ssrLoadModule('/api/calendar.js')
      await handler(req, res)
    })
  },
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  Object.assign(process.env, loadEnv(mode, process.cwd(), 'VITE_'))
  return {
    plugins: [react(), apiInDev],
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
  }
})
