import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

// dostęp do zmiennych środowiskowych w configu (bez dokładania @types/node do całego projektu)
declare const process: { env: Record<string, string | undefined> }

// base '/' = hosting w korzeniu (Netlify/Vercel/Cloudflare) i lokalny dev/preview.
// GitHub Pages serwuje z podkatalogu repo - build w CI ustawia VITE_BASE=/nazwa-repo/.
const base = process.env.VITE_BASE || '/'

export default defineConfig({
  base,
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      // Ten hosting zwraca `.webmanifest` jako application/octet-stream, mimo
      // reguły AddType. Dla `.json` poprawnie zwraca application/json, który
      // przeglądarki akceptują dla manifestu PWA.
      manifestFilename: 'manifest.json',
      includeAssets: ['favicon.svg', 'content/pl/bible/BG.bbl.mybible.zip'],
      manifest: {
        name: '#JestNadzieja',
        short_name: '#JestNadzieja',
        description: 'Czytnik studiów biblijnych (offline). Bible study reader.',
        lang: 'pl',
        theme_color: '#1f4e79',
        background_color: '#ffffff',
        display: 'standalone',
        start_url: base,
        scope: base,
        icons: [
          { src: 'pwa-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'pwa-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }
        ]
      },
      workbox: {
        navigateFallback: base + 'index.html',
        // Panel statystyk to osobna aplikacja PHP. Service worker nie może
        // zastępować jej stroną Reacta po zainstalowaniu PWA.
        // /beta/ to osobne wydanie testowe z wlasnym service workerem (deploy-beta.sh) -
        // bez tego wyjatku glowna aplikacja podstawia tam swoja strone
        navigateFallbackDenylist: [new RegExp('^' + base + 'stat/'), new RegExp('^' + base + 'beta/')],
        // nie precache'ujemy treści (bywa duża) – cache'ujemy ją w runtime; „Pobierz offline” ją rozgrzewa
        globPatterns: ['**/*.{js,css,html,svg,png,webp,woff2}'],
        // tresc dociagamy w runtime; baner w wersji 2560 tylko wtedy, gdy ekran go potrzebuje
        // grafiki do udostepniania (public/media/) tez tylko z sieci - laduja sie dopiero pod materialem
        // nagrania (public/audio/) nie ida do precache. Czlowiek Nadziei leci z sieci (przegladarka trzyma go
        // tydzien - .htaccess). Muzyka do modlitwy (decyzja Marka 2026-11-19) zostaje na telefonie: po ok. 20 s
        // sluchania lib/prayerMusic.ts pobiera caly plik do cache „muzyka-do-modlitwy”, a regula nizej gra go
        // stamtad, takze bez internetu; rangeRequests - odtwarzacz prosi o kawalki pliku (przewijanie)
        // sklad do druku (public/druk/: czcionki i grafika naglowka, ok. 1,4 MB) dociagamy dopiero przy drukowaniu
        globIgnores: ['**/content/**', '**/audio/**', '**/media/**', '**/druk/**', '**/jestnadzieja-2560.png'],
        runtimeCaching: [
          {
            urlPattern: ({ url }) => url.pathname.includes('/audio/muzyka/'),
            handler: 'CacheFirst',
            options: {
              cacheName: 'muzyka-do-modlitwy',
              rangeRequests: true,
              cacheableResponse: { statuses: [200] }
            }
          },
          {
            // audiobooki pobrane na telefon (lib/audiobookOffline.ts, decyzja Marka 2026-12-11): rozdzialy z cache
            // „audiobooki”, takze bez internetu. Nagrania z audio.pozytywneaudio.pl (naglowek CORS od 2026-12-11).
            // Odtwarzacz prosi o zakresy (206) - tych nie zapisujemy, wiec samo sluchanie nie zapelnia telefonu.
            urlPattern: ({ url }) => url.pathname.includes('/audiobooki/') && url.pathname.endsWith('.mp3'),
            handler: 'CacheFirst',
            options: {
              cacheName: 'audiobooki',
              rangeRequests: true,
              cacheableResponse: { statuses: [200] }
            }
          },
          {
            urlPattern: ({ url }) => url.pathname.includes('/content/'),
            handler: 'StaleWhileRevalidate',
            options: {
              cacheName: 'content',
              // odswiezanie w tle zawsze pyta serwer (304, gdy bez zmian) - inaczej dostaje stara
              // kopie z pamieci HTTP przegladarki i nowosci nie widac przez wiele godzin (2027-01-01)
              fetchOptions: { cache: 'no-cache' },
              expiration: { maxEntries: 2000, maxAgeSeconds: 60 * 60 * 24 * 365 }
            }
          }
        ]
      }
    })
  ]
})
