import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {fileURLToPath} from 'url';
import {defineConfig} from 'vite';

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
      // Passive buildId meta tag only (no blocking fetch or auto-reload script)
      {
        name: 'inject-build-meta',
        apply: 'build',
        transformIndexHtml(html: string): string {
          return html.replace('</head>', `    <meta name="app-build-id" content="${buildId}" />\n  </head>`);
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
