import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig} from 'vite';
import {VitePWA} from 'vite-plugin-pwa';
import {
  resolveViteApiProxyTarget,
  writeViteProxyOfflineFallbackResponse,
} from './server/kalshiProxyFallback';

const FIREBASE_CDN_URLS: Record<string, string> = {
  'firebase/app': 'https://www.gstatic.com/firebasejs/11.6.1/firebase-app.js',
  'firebase/auth': 'https://www.gstatic.com/firebasejs/11.6.1/firebase-auth.js',
  'firebase/firestore': 'https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js',
};

const FIREBASE_CDN_URL_LIST = Object.values(FIREBASE_CDN_URLS);

export default defineConfig(() => {
  const apiProxyTarget = resolveViteApiProxyTarget(process.env.PORT);

  const createApiProxyEntry = () => ({
    target: apiProxyTarget,
    changeOrigin: true,
    timeout: 10_000,
    proxyTimeout: 10_000,
    configure(proxy: {
      on: (
        event: string,
        listener: (
          err: unknown,
          req: { url?: string },
          res: {
            headersSent: boolean;
            writableEnded: boolean;
            writeHead: (status: number, headers: Record<string, string>) => void;
            end: (body?: string) => void;
          }
        ) => void
      ) => void;
    }) {
      proxy.on('error', (err, req, res) => {
        if (res && typeof res.writeHead === 'function' && typeof res.end === 'function') {
          writeViteProxyOfflineFallbackResponse(req, res, err);
        }
      });
    },
  });

  return {
    plugins: [
      {
        name: 'firebase-cdn-external',
        enforce: 'pre',
        resolveId(id) {
          const cdnUrl = FIREBASE_CDN_URLS[id];
          if (cdnUrl) {
            return {id: cdnUrl, external: true};
          }
          if (FIREBASE_CDN_URL_LIST.includes(id)) {
            return {id, external: true};
          }
          return null;
        },
      },
      react(),
      tailwindcss(),
      VitePWA({
        registerType: 'autoUpdate',
        injectRegister: 'auto',
        manifest: false,
        includeAssets: [
          'favicon.ico',
          'favicon.svg',
          'apple-touch-icon.png',
          'quorum-icon.svg',
          'icon-192.png',
          'icon-512.png',
          'icon-maskable-512.png',
          'pwa-192x192.png',
          'pwa-512x512.png',
          'pwa-maskable-512x512.png',
          'manifest.json',
          '.well-known/assetlinks.json',
        ],
        workbox: {
          maximumFileSizeToCacheInBytes: 8 * 1024 * 1024,
          globPatterns: ['**/*.{js,css,html,ico,png,svg,woff,woff2,json}'],
          globIgnores: [
            '**/markets-live.json',
            '**/whales-live.json',
            '**/margin-status.json',
            '**/control-status.json',
            '**/krypt-data.json',
            '**/council-votes.json',
            '**/kalshi-stats.json',
          ],
          navigateFallback: '/index.html',
          navigateFallbackDenylist: [/^\/api\//, /^\/\.well-known\//, /^\/downloads\//],
          runtimeCaching: [
            {
              urlPattern: ({url}: {url: URL}) =>
                /^\/api\//i.test(url.pathname) ||
                /\/(markets-live|whales-live|margin-status|control-status|krypt-data|council-votes|kalshi-stats)\.json$/i.test(
                  url.pathname
                ),
              handler: 'NetworkOnly',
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
          enabled: true,
          type: 'module',
        },
      }),
    ],
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
        'lucide-react': path.resolve(import.meta.dirname, 'src/components/LucideIcons.tsx'),
      },
    },
    optimizeDeps: {
      exclude: ['firebase/app', 'firebase/auth', 'firebase/firestore'],
    },
    esbuild: {
      drop: ['console', 'debugger'],
      legalComments: 'none',
    },
    build: {
      sourcemap: false,
      chunkSizeWarningLimit: 3500,
      rollupOptions: {
        external: [
          'firebase/app',
          'firebase/auth',
          'firebase/firestore',
          ...FIREBASE_CDN_URL_LIST,
        ],
        output: {
          manualChunks(id: string): string | undefined {
            if (!id.includes('node_modules')) return undefined;
            if (id.includes('/three/') || id.includes('/cannon-es/')) {
              return 'vendor-3d';
            }
            if (
              id.includes('/recharts/') ||
              id.includes('/d3-') ||
              id.includes('/d3/') ||
              id.includes('/victory-vendor/')
            ) {
              return 'vendor-charts';
            }
            if (id.includes('/firebase/') || id.includes('/@firebase/')) {
              return 'vendor-firebase';
            }
            if (
              id.includes('/framer-motion/') ||
              id.includes('/motion-dom/') ||
              id.includes('/motion-utils/')
            ) {
              return 'vendor-motion';
            }
            if (
              id.includes('/react-dom/') ||
              id.includes('/react/') ||
              id.includes('/scheduler/')
            ) {
              return 'vendor-react';
            }
            if (id.includes('/react-grid-layout/') || id.includes('/react-resizable/')) {
              return 'vendor-layout';
            }
            return undefined;
          },
        },
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
      // Proxy /api/kalshi/* and /api/* to Express when Vite runs standalone;
      // when mounted via Express middlewareMode in server.ts, Express handles /api/* first.
      proxy: {
        '/api/kalshi': createApiProxyEntry(),
        '/api': createApiProxyEntry(),
      },
    },
  };
});
