import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig, type ResolvedConfig} from 'vite';

const FFMPEG_ESM_DIR = path.resolve(
  import.meta.dirname,
  'node_modules/@ffmpeg/core/dist/esm',
);
const FFMPEG_CORE_FILES = [
  {name: 'ffmpeg-core.js', contentType: 'text/javascript; charset=utf-8'},
  {name: 'ffmpeg-core.wasm', contentType: 'application/wasm'},
] as const;
const FFMPEG_URL_PATTERN = /(?:^|\/)ffmpeg\/(ffmpeg-core\.(?:js|wasm))$/;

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

function copyFfmpegCoreToDir(outDir: string): void {
  const targetDir = path.resolve(outDir, 'ffmpeg');
  fs.mkdirSync(targetDir, {recursive: true});
  for (const file of FFMPEG_CORE_FILES) {
    const src = path.join(FFMPEG_ESM_DIR, file.name);
    if (!fs.existsSync(src)) {
      throw new Error(
        `Missing ${file.name} in ${FFMPEG_ESM_DIR}. Ensure @ffmpeg/core is installed before building.`,
      );
    }
    const dst = path.join(targetDir, file.name);
    const srcSize = fs.statSync(src).size;
    if (file.name === 'ffmpeg-core.wasm') {
      const fd = fs.openSync(src, 'r');
      const head = Buffer.alloc(4);
      fs.readSync(fd, head, 0, 4, 0);
      fs.closeSync(fd);
      if (
        srcSize < 1_000_000 ||
        head[0] !== 0x00 ||
        head[1] !== 0x61 ||
        head[2] !== 0x73 ||
        head[3] !== 0x6d
      ) {
        throw new Error(`Invalid FFmpeg WASM binary at ${src}.`);
      }
    }
    if (!fs.existsSync(dst) || fs.statSync(dst).size !== srcSize) {
      fs.copyFileSync(src, dst);
    }
  }
}

export default defineConfig(() => {
  let resolvedOutDir = path.resolve(import.meta.dirname, 'dist');
  return {
    base: resolveBasePath(),
    plugins: [
      react(),
      tailwindcss(),
      // Copies src/assets into outDir so root-relative URLs like
      // "/src/assets/images/..." still resolve in production builds, and
      // guarantees the exact version-matched @ffmpeg/core JS+WASM pair is
      // present in outDir/ffmpeg regardless of --outDir or public/ staging.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        configResolved(config: ResolvedConfig): void {
          resolvedOutDir = path.resolve(config.root, config.build.outDir);
        },
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const srcAssets = path.resolve(import.meta.dirname, 'src/assets');
          const distAssets = path.resolve(resolvedOutDir, 'src/assets');
          if (fs.existsSync(resolvedOutDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
          if (fs.existsSync(resolvedOutDir)) {
            copyFfmpegCoreToDir(resolvedOutDir);
          }
        },
      },
      // Serve version-matched ffmpeg-core.js and ffmpeg-core.wasm across any
      // Vite base path (including /RENDERIA-GAME-STUDIO/) in dev and preview.
      {
        name: 'serve-ffmpeg-wasm-from-node-modules',
        configResolved(config: ResolvedConfig): void {
          resolvedOutDir = path.resolve(config.root, config.build.outDir);
        },
        configureServer(server) {
          server.middlewares.use((req, res, next) => {
            const urlPath = (req.url || '').split('?')[0];
            const match = urlPath.match(FFMPEG_URL_PATTERN);
            if (!match) {
              next();
              return;
            }
            const fileName = match[1];
            const spec = FFMPEG_CORE_FILES.find((f) => f.name === fileName);
            if (!spec) {
              next();
              return;
            }
            const nodeFile = path.join(FFMPEG_ESM_DIR, fileName);
            const publicFile = path.resolve(
              import.meta.dirname,
              'public/ffmpeg',
              fileName,
            );
            const target = fs.existsSync(nodeFile)
              ? nodeFile
              : fs.existsSync(publicFile)
                ? publicFile
                : null;
            if (!target) {
              next();
              return;
            }
            res.setHeader('Content-Type', spec.contentType);
            res.setHeader('Cache-Control', 'public, max-age=3600');
            fs.createReadStream(target).pipe(res);
          });
        },
        configurePreviewServer(server) {
          server.middlewares.use((req, res, next) => {
            const urlPath = (req.url || '').split('?')[0];
            const match = urlPath.match(FFMPEG_URL_PATTERN);
            if (!match) {
              next();
              return;
            }
            const fileName = match[1];
            const spec = FFMPEG_CORE_FILES.find((f) => f.name === fileName);
            if (!spec) {
              next();
              return;
            }
            const distFile = path.resolve(resolvedOutDir, 'ffmpeg', fileName);
            const nodeFile = path.join(FFMPEG_ESM_DIR, fileName);
            const target = fs.existsSync(distFile)
              ? distFile
              : fs.existsSync(nodeFile)
                ? nodeFile
                : null;
            if (!target) {
              next();
              return;
            }
            res.setHeader('Content-Type', spec.contentType);
            res.setHeader('Cache-Control', 'public, max-age=3600');
            fs.createReadStream(target).pipe(res);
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
