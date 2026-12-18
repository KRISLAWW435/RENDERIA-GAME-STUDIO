import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';

export function resolveBasePath(env: NodeJS.ProcessEnv = process.env): string {
  const explicit = (env.VITE_BASE_PATH || '').trim();
  if (explicit) {
    const withLeading = explicit.startsWith('/') ? explicit : `/${explicit}`;
    return withLeading.endsWith('/') ? withLeading : `${withLeading}/`;
  }
  if (env.GITHUB_ACTIONS === 'true' && env.GITHUB_REPOSITORY) {
    const [owner = '', repo = ''] = env.GITHUB_REPOSITORY.split('/');
    if (!repo) return '/';
    if (repo.toLowerCase() === `${owner.toLowerCase()}.github.io`) {
      return '/';
    }
    return `/${repo}/`;
  }
  return '/';
}

export default defineConfig(() => {
  return {
    base: resolveBasePath(),
    plugins: [
      react(),
      tailwindcss(),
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
          const distDir = path.resolve(import.meta.dirname, 'dist');
          const srcAssets = path.resolve(import.meta.dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
          const distWasm = path.resolve(distDir, 'ffmpeg/ffmpeg-core.wasm');
          const nodeWasm = path.resolve(
            import.meta.dirname,
            'node_modules/@ffmpeg/core/dist/esm/ffmpeg-core.wasm',
          );
          if (fs.existsSync(distDir) && !fs.existsSync(distWasm) && fs.existsSync(nodeWasm)) {
            fs.mkdirSync(path.dirname(distWasm), {recursive: true});
            fs.copyFileSync(nodeWasm, distWasm);
          }
        },
      },
      // Serve ffmpeg-core.wasm from node_modules in dev/preview when not copied into public/ffmpeg
      // (it is omitted from git and staged in dist/ during production builds).
      {
        name: 'serve-ffmpeg-wasm-from-node-modules',
        configureServer(server) {
          server.middlewares.use((req, res, next) => {
            const urlPath = (req.url || '').split('?')[0];
            if (!urlPath.endsWith('/ffmpeg/ffmpeg-core.wasm')) {
              next();
              return;
            }
            const publicWasm = path.resolve(
              import.meta.dirname,
              'public/ffmpeg/ffmpeg-core.wasm',
            );
            if (fs.existsSync(publicWasm)) {
              next();
              return;
            }
            const nodeWasm = path.resolve(
              import.meta.dirname,
              'node_modules/@ffmpeg/core/dist/esm/ffmpeg-core.wasm',
            );
            if (!fs.existsSync(nodeWasm)) {
              next();
              return;
            }
            res.setHeader('Content-Type', 'application/wasm');
            res.setHeader('Cache-Control', 'public, max-age=3600');
            fs.createReadStream(nodeWasm).pipe(res);
          });
        },
        configurePreviewServer(server) {
          server.middlewares.use((req, res, next) => {
            const urlPath = (req.url || '').split('?')[0];
            if (!urlPath.endsWith('/ffmpeg/ffmpeg-core.wasm')) {
              next();
              return;
            }
            const distWasm = path.resolve(
              import.meta.dirname,
              'dist/ffmpeg/ffmpeg-core.wasm',
            );
            if (fs.existsSync(distWasm)) {
              next();
              return;
            }
            const nodeWasm = path.resolve(
              import.meta.dirname,
              'node_modules/@ffmpeg/core/dist/esm/ffmpeg-core.wasm',
            );
            if (!fs.existsSync(nodeWasm)) {
              next();
              return;
            }
            res.setHeader('Content-Type', 'application/wasm');
            res.setHeader('Cache-Control', 'public, max-age=3600');
            fs.createReadStream(nodeWasm).pipe(res);
          });
        },
      },
    ],
    optimizeDeps: {
      exclude: ['@ffmpeg/ffmpeg', '@ffmpeg/util'],
    },
    worker: {
      format: 'es' as const,
    },
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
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
