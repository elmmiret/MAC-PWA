import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      // La versión nueva no se aplica a escondidas: el Service Worker espera y
      // la aplicación avisa con el banner «Hi ha una versió nova» (componente
      // `src/components/pwa/PwaBanners.tsx`), que es quien activa la actualización.
      registerType: 'prompt',
      // El registro lo hace el hook `useRegisterSW` (con sus avisos), no el
      // script inyectado: así no se registra dos veces.
      injectRegister: false,
      workbox: {
        globPatterns: ['**/*.{js,css,html,ico,png,svg,woff,woff2,webmanifest}'],
        maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
        // Sin caché en tiempo de ejecución: los datos de los socios (nombres,
        // IBAN, documentos) no se guardan en la caché del navegador. La
        // aplicación se abre sin conexión, pero los datos se piden al servidor.
        runtimeCaching: [],
        // Las rutas profundas (/usuaris, /remeses…) se resuelven con el index.html
        // precacheado, también sin conexión.
        navigateFallback: 'index.html',
        // /__/auth/* son las paginas de Firebase (el manejador de Google y el
        // iframe de autenticacion). Se sirven desde el propio dominio de la
        // aplicacion, asi que el Service Worker las interceptaria y les
        // devolveria el index.html de la aplicacion en vez del manejador de
        // Google: el inicio de sesion no llegaria a completarse nunca.
        navigateFallbackDenylist: [/^\/api\//, /^\/__\//],
        cleanupOutdatedCaches: true,
        // El primer Service Worker toma el control de la página abierta sin
        // necesidad de recargar.
        clientsClaim: true,
      },
      manifest: {
        id: '/',
        name: 'Martorell Atlètic Club',
        short_name: 'MAC',
        description: 'Portal del Martorell Atlètic Club per a atletes i gestió del club.',
        theme_color: '#0f2654',
        background_color: '#fffaf3',
        display: 'standalone',
        display_override: ['standalone', 'minimal-ui'],
        // Sin forzar el retrato: un administrador puede trabajar en una tableta
        // en horizontal (la Fase 7 dejó las listas adaptadas a las dos).
        orientation: 'any',
        start_url: '/',
        scope: '/',
        lang: 'ca',
        dir: 'ltr',
        categories: ['sports', 'business', 'productivity'],
        prefer_related_applications: false,
        shortcuts: [
          {
            name: 'Usuaris',
            short_name: 'Usuaris',
            description: 'Gestiona els usuaris del club',
            url: '/usuaris',
            icons: [{ src: '/icon-192x192.png', sizes: '192x192', type: 'image/png' }],
          },
          {
            name: 'Pagaments',
            short_name: 'Pagaments',
            description: 'Revisa els pagaments del club',
            url: '/pagaments',
            icons: [{ src: '/icon-192x192.png', sizes: '192x192', type: 'image/png' }],
          },
        ],
        icons: [
          {
            src: '/icon-192x192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: '/icon-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: '/icon-192x192-maskable.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'maskable',
          },
          {
            src: '/icon-512x512-maskable.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
    }),
  ],
})
