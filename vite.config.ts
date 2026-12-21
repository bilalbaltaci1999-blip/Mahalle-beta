import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {fileURLToPath} from 'url';
import {defineConfig} from 'vite';
import {VitePWA} from 'vite-plugin-pwa';

const configDir = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig(({command}) => {
  const isBuild = command === 'build';
  const buildId = isBuild ? `${Date.now().toString(36)}` : 'dev';
  const builtAt = new Date().toISOString();

  return {
    define: {
      __APP_BUILD_ID__: JSON.stringify(buildId),
    },
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        registerType: 'autoUpdate',
        manifest: {
          id: '/',
          lang: 'tr',
          name: 'Mahalle Simülatör',
          short_name: 'Mahalle Simülatör',
          description: '3D Türk mahalle yaşamı, motosiklet fiziği, modifiye, görevler ve açık dünya simülasyonu.',
          categories: ['games'],
          prefer_related_applications: false,
          theme_color: '#020617',
          background_color: '#020617',
          display: 'fullscreen',
          display_override: ['fullscreen', 'standalone'],
          orientation: 'landscape',
          start_url: '/',
          scope: '/',
          icons: [
            {
              src: '/pwa-192x192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-maskable-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
        workbox: {
          skipWaiting: true,
          clientsClaim: true,
          cleanupOutdatedCaches: true,
          maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
          navigateFallback: null,
          globPatterns: ['**/*.{js,css,ico,png,jpg,jpeg,webp,svg,woff,woff2}'],
          globIgnores: [
            'assets/aistudio/**',
            'src/assets/**',
            'version.json',
            'index.html',
            'pwa-192x192.png',
            'pwa-512x512.png',
            'pwa-maskable-512x512.png',
          ],
          runtimeCaching: [
            {
              urlPattern: ({url}) => url.pathname === '/version.json',
              handler: 'NetworkOnly',
            },
            {
              urlPattern: ({request}) => request.mode === 'navigate',
              handler: 'NetworkFirst',
              options: {
                cacheName: 'mahalle-html-cache',
                networkTimeoutSeconds: 3,
                expiration: {
                  maxEntries: 4,
                  maxAgeSeconds: 60 * 60 * 24,
                },
                cacheableResponse: {
                  statuses: [200],
                },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'google-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'gstatic-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
          ],
        },
        devOptions: {
          enabled: false,
        },
      }),
      // Inject embedded buildId + pre-bundle boot check so stale cached PWAs immediately reload to the latest GitHub deploy
      {
        name: 'inject-build-boot-guard',
        apply: 'build',
        transformIndexHtml(html: string): string {
          const guard = `<meta name="app-build-id" content="${buildId}" />
    <script>(function(){try{var id=${JSON.stringify(buildId)};if(!navigator.onLine||!window.fetch)return;var curU='';try{curU=new URL(location.href).searchParams.get('_u')||'';}catch(e){}fetch('/version.json?b='+Date.now(),{cache:'no-store'}).then(function(r){return r.ok?r.json():null;}).then(function(d){try{if(!d||!d.buildId||d.buildId===id)return;if(curU===d.buildId)return;try{if(sessionStorage.getItem('mahalle_boot_sync')===d.buildId)return;sessionStorage.setItem('mahalle_boot_sync',d.buildId);}catch(e){if(window.name==='mahalle_boot_'+d.buildId)return;window.name='mahalle_boot_'+d.buildId;}var cleanup=[];if('serviceWorker'in navigator&&navigator.serviceWorker.getRegistrations){cleanup.push(navigator.serviceWorker.getRegistrations().then(function(rs){return Promise.all(rs.map(function(rg){return rg.unregister().catch(function(){});}));}).catch(function(){}));}if(window.caches&&caches.keys){cleanup.push(caches.keys().then(function(ks){return Promise.all(ks.map(function(k){return caches.delete(k).catch(function(){});}));}).catch(function(){}));}Promise.all(cleanup).finally(function(){try{localStorage.setItem('mahalle_krali_just_updated','1');}catch(e){}try{var u=new URL(location.href);u.searchParams.set('_u',d.buildId);location.replace(u.toString());}catch(e){}});}catch(e){}}).catch(function(){});}catch(e){}})();</script>`;
          return html.replace('</head>', `    ${guard}\n  </head>`);
        },
      },
      // Auto-stamp dist/version.json with a fresh buildId on every production build
      // so deployed updates trigger automatic save-and-route update detection even without manual version edits.
      {
        name: 'emit-version-manifest',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) return;
          const distDir = path.resolve(configDir, 'dist');
          const srcVersion = path.resolve(configDir, 'public/version.json');
          const distVersion = path.resolve(distDir, 'version.json');
          if (!fs.existsSync(distDir) || !fs.existsSync(srcVersion)) return;
          try {
            const parsed = JSON.parse(fs.readFileSync(srcVersion, 'utf8'));
            const stamped = {
              ...parsed,
              buildId,
              builtAt,
            };
            fs.writeFileSync(distVersion, JSON.stringify(stamped, null, 2) + '\n', 'utf8');
          } catch {
            // Leave copied public/version.json untouched if malformed
          }
        },
      },
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(configDir, 'dist');
          const srcAssets = path.resolve(configDir, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
          // Strip unreferenced chat attachment screenshots (~73 MB) from production dist/
          const distAiStudio = path.resolve(distDir, 'assets/aistudio');
          if (fs.existsSync(distAiStudio)) {
            fs.rmSync(distAiStudio, {recursive: true, force: true});
          }
        },
      },
    ],
    // Pre-bundle pre-installed libraries at boot so lazy discovery
    // with HMR disabled cannot split React or Three.js across mismatched .vite/deps hashes.
    optimizeDeps: {
      include: ['react', 'react-dom', 'react-dom/client', 'lucide-react', 'three'],
    },
    resolve: {
      dedupe: ['react', 'react-dom', 'three'],
      alias: {
        '@': path.resolve(configDir, '.'),
      },
    },
    server: {
      host: '0.0.0.0',
      port: 3000,
      allowedHosts: true as const,
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
