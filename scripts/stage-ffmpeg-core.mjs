#!/usr/bin/env node
/**
 * Stages or verifies the single-threaded @ffmpeg/core ESM runtime files
 * (ffmpeg-core.js + ffmpeg-core.wasm) from node_modules/@ffmpeg/core/dist/esm.
 *
 * Usage:
 *   node scripts/stage-ffmpeg-core.mjs [targetDir]          # default: public/ffmpeg
 *   node scripts/stage-ffmpeg-core.mjs --verify [targetDir] # default: dist/ffmpeg
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const SOURCE_PKG_DIR = path.join(ROOT_DIR, 'node_modules', '@ffmpeg', 'core');
const SOURCE_ESM_DIR = path.join(SOURCE_PKG_DIR, 'dist', 'esm');

const FILES = [
  { name: 'ffmpeg-core.js', minBytes: 1024, requireWasmMagic: false },
  { name: 'ffmpeg-core.wasm', minBytes: 1_000_000, requireWasmMagic: true },
];

const WASM_MAGIC = [0x00, 0x61, 0x73, 0x6d];

function sha256File(filePath) {
  const hash = crypto.createHash('sha256');
  hash.update(fs.readFileSync(filePath));
  return hash.digest('hex');
}

function hasValidWasmMagic(filePath) {
  const fd = fs.openSync(filePath, 'r');
  try {
    const head = Buffer.alloc(4);
    const read = fs.readSync(fd, head, 0, 4, 0);
    return read === 4 && WASM_MAGIC.every((b, idx) => head[idx] === b);
  } finally {
    fs.closeSync(fd);
  }
}

function fail(message) {
  console.error(`[stage-ffmpeg-core] ERROR: ${message}`);
  process.exit(1);
}

function readCorePackageMeta() {
  const pkgPath = path.join(SOURCE_PKG_DIR, 'package.json');
  if (!fs.existsSync(pkgPath)) {
    fail(
      `Package @ffmpeg/core is not installed at ${SOURCE_PKG_DIR}. Run npm install (or npm ci) first.`,
    );
  }
  return JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
}

function validateSourceFiles() {
  const meta = readCorePackageMeta();
  const resolved = [];
  for (const spec of FILES) {
    const srcPath = path.join(SOURCE_ESM_DIR, spec.name);
    if (!fs.existsSync(srcPath)) {
      fail(`Missing source file ${srcPath} in @ffmpeg/core@${meta.version}.`);
    }
    const stat = fs.statSync(srcPath);
    if (stat.size < spec.minBytes) {
      fail(
        `Source file ${srcPath} is unexpectedly small (${stat.size} bytes < ${spec.minBytes}).`,
      );
    }
    if (spec.requireWasmMagic && !hasValidWasmMagic(srcPath)) {
      fail(`Source file ${srcPath} does not start with valid WASM magic bytes (\\0asm).`);
    }
    resolved.push({ ...spec, srcPath, size: stat.size });
  }
  return { meta, resolved };
}

function filesMatch(srcPath, dstPath, srcSize) {
  if (!fs.existsSync(dstPath)) return false;
  const dstStat = fs.statSync(dstPath);
  if (dstStat.size !== srcSize) return false;
  return sha256File(srcPath) === sha256File(dstPath);
}

function main() {
  const args = process.argv.slice(2);
  const verifyOnly = args.includes('--verify');
  const positional = args.filter((a) => !a.startsWith('--'));
  const relTarget = positional[0] || (verifyOnly ? 'dist/ffmpeg' : 'public/ffmpeg');
  const targetDir = path.resolve(ROOT_DIR, relTarget);

  const { meta, resolved } = validateSourceFiles();

  if (verifyOnly) {
    for (const item of resolved) {
      const dstPath = path.join(targetDir, item.name);
      if (!fs.existsSync(dstPath)) {
        fail(`Missing staged file ${dstPath}.`);
      }
      if (item.requireWasmMagic && !hasValidWasmMagic(dstPath)) {
        fail(`Staged file ${dstPath} has invalid WASM magic bytes.`);
      }
      if (!filesMatch(item.srcPath, dstPath, item.size)) {
        fail(
          `Staged file ${dstPath} does not match @ffmpeg/core@${meta.version} (${item.srcPath}). Run npm run sync:ffmpeg.`,
        );
      }
    }
    console.log(
      `[stage-ffmpeg-core] Verified ${relTarget} against @ffmpeg/core@${meta.version} (${meta.license || 'unknown license'}).`,
    );
    return;
  }

  fs.mkdirSync(targetDir, { recursive: true });
  let copied = 0;
  for (const item of resolved) {
    const dstPath = path.join(targetDir, item.name);
    if (filesMatch(item.srcPath, dstPath, item.size)) {
      continue;
    }
    const tmpPath = `${dstPath}.tmp-${process.pid}`;
    fs.copyFileSync(item.srcPath, tmpPath);
    fs.renameSync(tmpPath, dstPath);
    copied += 1;
  }

  if (copied > 0) {
    console.log(
      `[stage-ffmpeg-core] Copied ${copied} file(s) from @ffmpeg/core@${meta.version} to ${relTarget}.`,
    );
  } else {
    console.log(
      `[stage-ffmpeg-core] ${relTarget} is already up to date with @ffmpeg/core@${meta.version}.`,
    );
  }
}

main();
