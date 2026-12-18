import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import JSZip from 'jszip';

import {
  classifyFfmpegLogsAndError,
  countAudioStreamsInFfmpegLogs,
  extractAudioFromVideoFile,
  formatAudioDuration,
  formatAudioFileSize,
  MP4_EXTRACTION_ERROR_MESSAGES,
  Mp4AudioExtractionError,
  resolveLocalFfmpegAssetUrls,
  type Mp4FfmpegRunner,
} from '../src/audio/mp4AudioExtractor.ts';
import { introVoice } from '../src/audio/introVoiceEngine.ts';
import {
  GOOGLE_VIDS_GUIDE_STEPS,
  GOOGLE_VIDS_URL,
  resolveGuideImageUrl,
} from '../src/data/googleVidsGuide.ts';
import { buildStandaloneGameHtml } from '../src/storage/htmlExport.ts';
import {
  createMemoryStoreSnapshotForTests,
  deleteAssetBlob,
  getAllProjectBlobs,
  getAssetBlob,
  getProjectRecord,
  listProjectsByProfile,
  saveAssetBlob,
  saveProfileRecord,
  saveProjectRecord,
  setMemoryStoreForTests,
} from '../src/storage/indexeddb.ts';
import {
  buildLesson1TestLevelForTheme,
  createNewProject,
  normalizeLoadedProject,
} from '../src/storage/projectFactory.ts';
import { buildProjectZipBlob } from '../src/storage/zipExport.ts';
import { getMissionById } from '../src/data/missionsCatalog.ts';
import type { StudentProfile } from '../src/types/project.ts';
import { evaluateStepRequirements } from '../src/utils/stepGating.ts';

function mockMinimalCanvasDocument() {
  return {
    createElement: () => ({
      width: 64,
      height: 64,
      toDataURL: () => 'data:image/png;base64,AA==',
      getContext: () => ({
        save: () => {},
        restore: () => {},
        clearRect: () => {},
        fillRect: () => {},
        strokeRect: () => {},
        fillText: () => {},
        beginPath: () => {},
        closePath: () => {},
        moveTo: () => {},
        lineTo: () => {},
        quadraticCurveTo: () => {},
        arc: () => {},
        ellipse: () => {},
        fill: () => {},
        stroke: () => {},
        translate: () => {},
        scale: () => {},
        rotate: () => {},
        clip: () => {},
        rect: () => {},
        drawImage: () => {},
        createLinearGradient: () => ({ addColorStop: () => {} }),
        createRadialGradient: () => ({ addColorStop: () => {} }),
        measureText: (txt: string) => ({ width: (txt || '').length * 8 }),
      }),
    }),
  };
}

function createSystemFfmpegRunner(tmpDir: string): Mp4FfmpegRunner {
  let terminated = false;
  return {
    async extractAudio({ inputBytes, inputExt, mode, audioStreamCount, signal, onRatio }) {
      if (signal?.aborted || terminated) {
        throw new Mp4AudioExtractionError('cancelled');
      }
      const id = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const inPath = path.join(tmpDir, `in_${id}.${inputExt || 'mp4'}`);
      const outPath = path.join(
        tmpDir,
        mode === 'transcode-mp3' ? `out_${id}.mp3` : `out_${id}.m4a`,
      );
      fs.writeFileSync(inPath, inputBytes);
      onRatio?.(0.35);

      const multiMix =
        audioStreamCount && audioStreamCount > 1
          ? [
              '-filter_complex',
              `[0:a]amix=inputs=${audioStreamCount}:duration=longest:dropout_transition=0:normalize=0,aresample=async=1`,
            ]
          : ['-map', '0:a:0', '-af', 'aresample=async=1'];

      const args =
        mode === 'transcode-mp3'
          ? ['-y', '-i', inPath, '-vn', ...multiMix, '-c:a', 'libmp3lame', '-b:a', '192k', outPath]
          : mode === 'transcode-aac'
            ? ['-y', '-i', inPath, '-vn', ...multiMix, '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', outPath]
            : ['-y', '-i', inPath, '-vn', '-map', '0:a:0', '-c:a', 'copy', '-movflags', '+faststart', outPath];

      try {
        const logs: string[] = [];
        const { spawnSync } = await import('node:child_process');
        const res = spawnSync('ffmpeg', args, { encoding: 'utf8' });
        if (res.stderr) logs.push(...res.stderr.split('\n'));
        if (res.status !== 0) {
          return {
            exitCode: typeof res.status === 'number' ? res.status : 1,
            logs,
          };
        }
        onRatio?.(1);
        const outputData = fs.existsSync(outPath)
          ? new Uint8Array(fs.readFileSync(outPath))
          : undefined;
        return { exitCode: 0, outputData, logs };
      } finally {
        try {
          if (fs.existsSync(inPath)) fs.unlinkSync(inPath);
          if (fs.existsSync(outPath)) fs.unlinkSync(outPath);
        } catch {
          // ignore cleanup failure
        }
      }
    },
    terminate() {
      terminated = true;
    },
  };
}

test('Google Vids 5-step guide assets & local FFmpeg WASM runtime files exist offline', () => {
  assert.equal(GOOGLE_VIDS_URL, 'https://vids.google.com/');
  assert.equal(GOOGLE_VIDS_GUIDE_STEPS.length, 5);
  assert.equal(
    GOOGLE_VIDS_GUIDE_STEPS.filter((s) => s.hasCopyStoryAction).length,
    1,
  );

  for (const step of GOOGLE_VIDS_GUIDE_STEPS) {
    const absImg = path.resolve(process.cwd(), 'public', step.imagePath);
    assert.ok(fs.existsSync(absImg), `Missing guide illustration: ${absImg}`);
    assert.ok(resolveGuideImageUrl(step.imagePath).endsWith(step.imagePath));
  }

  const publicJsPath = path.resolve(process.cwd(), 'public/ffmpeg/ffmpeg-core.js');
  const pkgJsPath = path.resolve(
    process.cwd(),
    'node_modules/@ffmpeg/core/dist/esm/ffmpeg-core.js',
  );
  const workerPath = path.resolve(
    process.cwd(),
    'node_modules/@ffmpeg/ffmpeg/dist/esm/worker.js',
  );
  assert.ok(fs.existsSync(pkgJsPath), 'Missing @ffmpeg/core ESM ffmpeg-core.js in node_modules');
  assert.ok(fs.existsSync(workerPath), 'Missing @ffmpeg/ffmpeg ESM worker.js in node_modules');
  assert.ok(fs.existsSync(publicJsPath), 'Missing local ffmpeg-core.js');
  assert.equal(
    Buffer.compare(fs.readFileSync(publicJsPath), fs.readFileSync(pkgJsPath)),
    0,
    'public/ffmpeg/ffmpeg-core.js must match node_modules/@ffmpeg/core/dist/esm/ffmpeg-core.js',
  );

  const publicWasmPath = path.resolve(process.cwd(), 'public/ffmpeg/ffmpeg-core.wasm');
  const pkgWasmPath = path.resolve(
    process.cwd(),
    'node_modules/@ffmpeg/core/dist/esm/ffmpeg-core.wasm',
  );
  assert.ok(fs.existsSync(pkgWasmPath), 'Missing @ffmpeg/core ESM ffmpeg-core.wasm in node_modules');
  const wasmPath = fs.existsSync(publicWasmPath) ? publicWasmPath : pkgWasmPath;
  assert.ok(fs.existsSync(wasmPath), 'Missing local ffmpeg-core.wasm');
  const wasmBytes = fs.readFileSync(wasmPath);
  assert.ok(
    wasmBytes.byteLength > 1_000_000,
    `ffmpeg-core.wasm is too small (${wasmBytes.byteLength} bytes) — must be the real WASM binary, not a stub`,
  );
  assert.deepEqual(
    Array.from(wasmBytes.subarray(0, 4)),
    [0x00, 0x61, 0x73, 0x6d],
    'ffmpeg-core.wasm must start with valid WASM magic bytes',
  );
  assert.equal(
    WebAssembly.validate(wasmBytes),
    true,
    'ffmpeg-core.wasm must pass WebAssembly.validate()',
  );
  if (fs.existsSync(publicWasmPath)) {
    assert.equal(
      Buffer.compare(wasmBytes, fs.readFileSync(pkgWasmPath)),
      0,
      'public/ffmpeg/ffmpeg-core.wasm must match node_modules/@ffmpeg/core/dist/esm/ffmpeg-core.wasm',
    );
  }

  // Verify single-threaded @ffmpeg/core & @ffmpeg/ffmpeg 0.12.x compatibility
  const corePkg = JSON.parse(
    fs.readFileSync(path.resolve(process.cwd(), 'node_modules/@ffmpeg/core/package.json'), 'utf8'),
  ) as { version: string; license: string };
  const ffmpegPkg = JSON.parse(
    fs.readFileSync(path.resolve(process.cwd(), 'node_modules/@ffmpeg/ffmpeg/package.json'), 'utf8'),
  ) as { version: string };
  assert.ok(corePkg.version.startsWith('0.12.'), `Expected @ffmpeg/core 0.12.x, got ${corePkg.version}`);
  assert.ok(ffmpegPkg.version.startsWith('0.12.'), `Expected @ffmpeg/ffmpeg 0.12.x, got ${ffmpegPkg.version}`);
  assert.ok(corePkg.license.includes('GPL'), `Unexpected @ffmpeg/core license: ${corePkg.license}`);

  // Verify FFmpeg URL resolution strictly respects Vite BASE_URL (dev, GitHub Pages subpath, relative)
  const devUrls = resolveLocalFfmpegAssetUrls('/', 'http://localhost:3000/');
  assert.equal(devUrls.coreURL, 'http://localhost:3000/ffmpeg/ffmpeg-core.js');
  assert.equal(devUrls.wasmURL, 'http://localhost:3000/ffmpeg/ffmpeg-core.wasm');

  const ghPagesUrls = resolveLocalFfmpegAssetUrls(
    '/RENDERIA-GAME-STUDIO/',
    'https://krislaww435.github.io/RENDERIA-GAME-STUDIO/',
  );
  assert.equal(
    ghPagesUrls.coreURL,
    'https://krislaww435.github.io/RENDERIA-GAME-STUDIO/ffmpeg/ffmpeg-core.js',
  );
  assert.equal(
    ghPagesUrls.wasmURL,
    'https://krislaww435.github.io/RENDERIA-GAME-STUDIO/ffmpeg/ffmpeg-core.wasm',
  );

  const ghNestedUrls = resolveLocalFfmpegAssetUrls(
    '/RENDERIA-GAME-STUDIO',
    'https://krislaww435.github.io/RENDERIA-GAME-STUDIO/lesson/4',
  );
  assert.equal(
    ghNestedUrls.wasmURL,
    'https://krislaww435.github.io/RENDERIA-GAME-STUDIO/ffmpeg/ffmpeg-core.wasm',
  );

  const relUrls = resolveLocalFfmpegAssetUrls(
    './',
    'https://krislaww435.github.io/RENDERIA-GAME-STUDIO/index.html',
  );
  assert.equal(
    relUrls.wasmURL,
    'https://krislaww435.github.io/RENDERIA-GAME-STUDIO/ffmpeg/ffmpeg-core.wasm',
  );
  assert.equal(ghPagesUrls.coreURL.includes('unpkg.com'), false);
  assert.equal(ghPagesUrls.wasmURL.includes('unpkg.com'), false);
});

test('Real @ffmpeg/core WASM binary extracts playable MP3 audio from MP4 (system ffmpeg/ffprobe used only for fixture generation and probing)', async () => {
  const { pathToFileURL } = await import('node:url');
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'renderia-wasm-mp4-'));
  const g = globalThis as Record<string, unknown>;
  const prevSelf = g.self;
  const prevLocation = g.location;
  try {
    const mp4Path = path.join(tmpDir, 'speech_wasm.mp4');
    execFileSync(
      'ffmpeg',
      [
        '-y',
        '-f',
        'lavfi',
        '-i',
        'color=c=black:s=160x90:d=1.1',
        '-f',
        'lavfi',
        '-i',
        'sine=frequency=520:duration=1.1',
        '-c:v',
        'libx264',
        '-pix_fmt',
        'yuv420p',
        '-c:a',
        'aac',
        '-b:a',
        '96k',
        '-movflags',
        '+faststart',
        mp4Path,
      ],
      { stdio: 'pipe' },
    );

    const jsPath = path.resolve(process.cwd(), 'public/ffmpeg/ffmpeg-core.js');
    const publicWasm = path.resolve(process.cwd(), 'public/ffmpeg/ffmpeg-core.wasm');
    const pkgWasm = path.resolve(process.cwd(), 'node_modules/@ffmpeg/core/dist/esm/ffmpeg-core.wasm');
    const wasmBytes = fs.readFileSync(fs.existsSync(publicWasm) ? publicWasm : pkgWasm);

    g.self = globalThis;
    g.location = { href: 'https://krislaww435.github.io/RENDERIA-GAME-STUDIO/' };
    const { default: createFFmpegCore } = (await import(pathToFileURL(jsPath).href)) as {
      default: (opts: Record<string, unknown>) => Promise<{
        exec: (...args: string[]) => void;
        reset: () => void;
        ret: number;
        setLogger: (cb: (ev: { message: string }) => void) => void;
        FS: {
          writeFile: (p: string, data: Uint8Array) => void;
          readFile: (p: string) => Uint8Array;
          unlink: (p: string) => void;
          analyzePath: (p: string) => { exists: boolean };
        };
      }>;
    };

    const core = await createFFmpegCore({
      mainScriptUrlOrBlob:
        'https://krislaww435.github.io/RENDERIA-GAME-STUDIO/ffmpeg/ffmpeg-core.js#' +
        btoa(
          JSON.stringify({
            wasmURL: 'https://krislaww435.github.io/RENDERIA-GAME-STUDIO/ffmpeg/ffmpeg-core.wasm',
            workerURL: '',
          }),
        ),
      instantiateWasm(
        imports: WebAssembly.Imports,
        receiveInstance: (inst: WebAssembly.Instance) => void,
      ) {
        WebAssembly.instantiate(wasmBytes, imports).then((res) => receiveInstance(res.instance));
        return {};
      },
    });

    const wasmRunner: Mp4FfmpegRunner = {
      async extractAudio({ inputBytes, inputExt, mode }) {
        const inName = `in.${inputExt || 'mp4'}`;
        const outName = mode === 'transcode-mp3' ? 'out.mp3' : 'out.m4a';
        const logs: string[] = [];
        core.setLogger(({ message }) => {
          if (message) logs.push(message);
        });
        core.FS.writeFile(inName, new Uint8Array(inputBytes));
        try {
          core.exec(
            '-i',
            inName,
            '-vn',
            '-map',
            '0:a:0',
            '-af',
            'aresample=async=1',
            '-c:a',
            mode === 'transcode-mp3' ? 'libmp3lame' : 'aac',
            '-b:a',
            '192k',
            outName,
          );
          const exitCode = core.ret;
          core.reset();
          const outputData =
            exitCode === 0 && core.FS.analyzePath(outName).exists
              ? new Uint8Array(core.FS.readFile(outName))
              : undefined;
          return { exitCode, outputData, logs };
        } finally {
          if (core.FS.analyzePath(inName).exists) core.FS.unlink(inName);
          if (core.FS.analyzePath(outName).exists) core.FS.unlink(outName);
        }
      },
      terminate() {},
    };

    const mp4File = new File([fs.readFileSync(mp4Path)], 'narrator_real.mp4', { type: 'video/mp4' });
    const extracted = await extractAudioFromVideoFile(mp4File, {
      runner: wasmRunner,
      verifyPlayable: async (blob) => {
        const outPath = path.join(tmpDir, 'wasm_out.mp3');
        fs.writeFileSync(outPath, new Uint8Array(await blob.arrayBuffer()));
        const probe = JSON.parse(
          execFileSync(
            'ffprobe',
            ['-v', 'error', '-show_entries', 'stream=codec_name,codec_type,duration', '-of', 'json', outPath],
            { encoding: 'utf8' },
          ),
        ) as { streams: Array<{ codec_name: string; codec_type: string; duration?: string }> };
        assert.equal(probe.streams.some((s) => s.codec_type === 'video'), false);
        const audio = probe.streams.find((s) => s.codec_type === 'audio');
        assert.ok(audio, 'WASM output must contain an audio stream');
        assert.equal(audio.codec_name, 'mp3');
        return { durationSec: Number(audio.duration || 0) };
      },
    });
    assert.equal(extracted.fileName, 'narrator_real.mp3');
    assert.equal(extracted.mimeType, 'audio/mpeg');
    assert.ok(extracted.sizeBytes > 10_000);
    assert.ok(extracted.durationSec >= 0.9);
  } finally {
    if (prevSelf === undefined) delete g.self;
    else g.self = prevSelf;
    if (prevLocation === undefined) delete g.location;
    else g.location = prevLocation;
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('FFmpeg load failures return friendly engine-unavailable error without blocking text-only intro', async () => {
  const mp4Header = new Uint8Array([
    0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x6d,
    0x00, 0x00, 0x02, 0x00, 0x69, 0x73, 0x6f, 0x6d, 0x6d, 0x70, 0x34, 0x31,
  ]);
  const fakeMp4 = new File([mp4Header], 'intro.mp4', { type: 'video/mp4' });
  const failingRunner: Mp4FfmpegRunner = {
    async extractAudio() {
      throw new Error(
        'FFmpeg asset fetch failed (404): https://krislaww435.github.io/RENDERIA-GAME-STUDIO/ffmpeg/ffmpeg-core.wasm',
      );
    },
    terminate() {},
  };
  await assert.rejects(
    () => extractAudioFromVideoFile(fakeMp4, { runner: failingRunner }),
    (err: unknown) =>
      err instanceof Mp4AudioExtractionError &&
      err.code === 'engine-unavailable' &&
      err.message === MP4_EXTRACTION_ERROR_MESSAGES['engine-unavailable'],
  );
  assert.equal(
    classifyFfmpegLogsAndError([], 'FFmpeg asset returned HTML fallback instead of wasm'),
    'engine-unavailable',
  );
  assert.equal(
    classifyFfmpegLogsAndError([], 'Invalid WASM magic bytes from /RENDERIA-GAME-STUDIO/ffmpeg/ffmpeg-core.wasm'),
    'engine-unavailable',
  );
  assert.equal(
    classifyFfmpegLogsAndError([], 'FFmpeg load timeout: worker or WASM failed to initialize in time'),
    'engine-unavailable',
  );
  assert.equal(
    classifyFfmpegLogsAndError([], "Failed to construct 'Worker'"),
    'engine-unavailable',
  );

  // Lesson 4 sound step remains passable without voiceover when FFmpeg is unavailable
  const proj = createNewProject('Тест', 'Ученик');
  proj.runnerGame.introStory = {
    enabled: true,
    title: 'История',
    text: 'Только текст без озвучки.',
    voiceEnabled: false,
  };
  const mission4 = getMissionById('mission-04');
  const soundStep = mission4.steps.find((s) => s.id === 'm4-s4-sound')!;
  assert.equal(evaluateStepRequirements(proj, mission4, soundStep).canAdvance, true);
});

test('Direct audio upload (mp3/m4a/wav/ogg) works without running FFmpeg video extraction', async () => {
  const mp3File = new File(
    [new Uint8Array([0x49, 0x44, 0x33, 0x03, 0x00, 0x01, 0x02, 0x03, 0x04, 0x05, 0x06, 0x07])],
    'custom_voice.mp3',
    { type: 'audio/mpeg' },
  );
  let runnerCalled = false;
  const dummyRunner: Mp4FfmpegRunner = {
    async extractAudio() {
      runnerCalled = true;
      return { exitCode: 1, logs: [] };
    },
    terminate() {},
  };
  const res = await extractAudioFromVideoFile(mp3File, {
    runner: dummyRunner,
    verifyPlayable: async () => ({ durationSec: 5.5 }),
  });
  assert.equal(runnerCalled, false);
  assert.equal(res.extractionMode, 'copy');
  assert.equal(res.fileName, 'custom_voice.mp3');
  assert.equal(res.mimeType, 'audio/mpeg');
  assert.equal(res.durationSec, 5.5);
});

test('MP4 audio extraction: extracts audio-only from real AAC+H264 MP4, rejects silent MP4 & corrupted files, and supports cancellation + fallback', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'renderia-mp4-test-'));
  try {
    const voicedMp4Path = path.join(tmpDir, 'google_vids_narrator.mp4');
    const silentMp4Path = path.join(tmpDir, 'silent_video.mp4');

    // Generate genuine MP4 with H264 video + AAC audio track (matching Google Vids MP4 export structure)
    execFileSync(
      'ffmpeg',
      [
        '-y',
        '-f',
        'lavfi',
        '-i',
        'color=c=black:s=160x90:d=1.4',
        '-f',
        'lavfi',
        '-i',
        'sine=frequency=440:duration=1.4',
        '-c:v',
        'libx264',
        '-pix_fmt',
        'yuv420p',
        '-c:a',
        'aac',
        '-b:a',
        '96k',
        '-movflags',
        '+faststart',
        voicedMp4Path,
      ],
      { stdio: 'pipe' },
    );

    // Generate genuine video-only MP4 with ZERO audio track
    execFileSync(
      'ffmpeg',
      [
        '-y',
        '-f',
        'lavfi',
        '-i',
        'color=c=navy:s=160x90:d=1.0',
        '-c:v',
        'libx264',
        '-pix_fmt',
        'yuv420p',
        '-an',
        silentMp4Path,
      ],
      { stdio: 'pipe' },
    );

    const runner = createSystemFfmpegRunner(tmpDir);

    // 1. Valid MP4 with voice track -> full PCM transcode produces clean .mp3 with NO video track
    const voicedBytes = fs.readFileSync(voicedMp4Path);
    const voicedFile = new File([voicedBytes], 'my_story_vids.mp4', { type: 'video/mp4' });
    const stagesSeen: string[] = [];
    const extracted = await extractAudioFromVideoFile(voicedFile, {
      runner,
      onProgress: (p) => stagesSeen.push(p.stage),
      verifyPlayable: async (blob) => {
        const verifyPath = path.join(tmpDir, 'verify_out.mp3');
        fs.writeFileSync(verifyPath, new Uint8Array(await blob.arrayBuffer()));
        const probeJson = execFileSync(
          'ffprobe',
          ['-v', 'error', '-show_entries', 'stream=codec_type,duration', '-of', 'json', verifyPath],
          { encoding: 'utf8' },
        );
        const parsed = JSON.parse(probeJson) as {
          streams: Array<{ codec_type: string; duration?: string }>;
        };
        assert.equal(parsed.streams.some((s) => s.codec_type === 'video'), false);
        const audioStream = parsed.streams.find((s) => s.codec_type === 'audio');
        assert.ok(audioStream, 'Extracted output must contain an audio stream');
        return { durationSec: Number(audioStream?.duration || 1.4) };
      },
    });

    assert.equal(extracted.extractionMode, 'transcode');
    assert.equal(extracted.fileName, 'my_story_vids.mp3');
    assert.equal(extracted.mimeType, 'audio/mpeg');
    assert.ok(extracted.sizeBytes > 0);
    assert.ok(extracted.durationSec >= 1.2);
    assert.ok(stagesSeen.includes('checking'));
    assert.ok(stagesSeen.includes('extracting'));
    assert.ok(stagesSeen.includes('preparing'));
    assert.ok(stagesSeen.includes('done'));

    // 1b. Multi-track MP4 (track 1 = 1.0s, track 2 = 3.0s) -> mixes all streams so full 3.0s audio plays without cutting off
    const multiTrackMp4Path = path.join(tmpDir, 'multi_track_vids.mp4');
    execFileSync(
      'ffmpeg',
      [
        '-y',
        '-f',
        'lavfi',
        '-i',
        'color=c=black:s=160x90:d=3.2',
        '-f',
        'lavfi',
        '-i',
        'sine=frequency=440:duration=1.0',
        '-f',
        'lavfi',
        '-i',
        'sine=frequency=660:duration=3.0',
        '-map',
        '0:v:0',
        '-map',
        '1:a:0',
        '-map',
        '2:a:0',
        '-c:v',
        'libx264',
        '-pix_fmt',
        'yuv420p',
        '-c:a',
        'aac',
        '-b:a',
        '96k',
        multiTrackMp4Path,
      ],
      { stdio: 'pipe' },
    );
    const multiTrackFile = new File(
      [fs.readFileSync(multiTrackMp4Path)],
      'full_scene_vids.mp4',
      { type: 'video/mp4' },
    );
    const extractedMulti = await extractAudioFromVideoFile(multiTrackFile, {
      runner,
      verifyPlayable: async (blob) => {
        const verifyPath = path.join(tmpDir, 'verify_multi.mp3');
        fs.writeFileSync(verifyPath, new Uint8Array(await blob.arrayBuffer()));
        const probeJson = execFileSync(
          'ffprobe',
          ['-v', 'error', '-show_entries', 'stream=codec_type,duration', '-of', 'json', verifyPath],
          { encoding: 'utf8' },
        );
        const parsed = JSON.parse(probeJson) as {
          streams: Array<{ codec_type: string; duration?: string }>;
        };
        assert.equal(parsed.streams.some((s) => s.codec_type === 'video'), false);
        const audioStream = parsed.streams.find((s) => s.codec_type === 'audio');
        assert.ok(audioStream);
        return { durationSec: Number(audioStream?.duration || 0) };
      },
    });
    assert.equal(extractedMulti.extractionMode, 'transcode');
    assert.equal(extractedMulti.fileName, 'full_scene_vids.mp3');
    assert.ok(
      extractedMulti.durationSec >= 2.8,
      `Expected full multi-track duration >= 2.8s, got ${extractedMulti.durationSec}`,
    );
    assert.equal(
      countAudioStreamsInFfmpegLogs([
        'Input #0, mov,mp4, from video.mp4:',
        '  Stream #0:0: Video: h264',
        '  Stream #0:1: Audio: aac',
        'Output #0, mp3, to out.mp3:',
        '  Stream #0:0: Audio: mp3',
      ]),
      1,
    );
    assert.equal(
      countAudioStreamsInFfmpegLogs([
        'Input #0, mov,mp4, from video.mp4:',
        '  Stream #0:0: Video: h264',
        '  Stream #0:1: Audio: aac',
        '  Stream #0:2: Audio: aac',
        'Stream mapping:',
        'Output #0, mp3, to out.mp3:',
        '  Stream #0:0: Audio: mp3',
      ]),
      2,
    );

    // 2. MP4 without audio track -> friendly Russian error
    const silentBytes = fs.readFileSync(silentMp4Path);
    const silentFile = new File([silentBytes], 'no_voice.mp4', { type: 'video/mp4' });
    await assert.rejects(
      () => extractAudioFromVideoFile(silentFile, { runner }),
      (err: unknown) =>
        err instanceof Mp4AudioExtractionError &&
        err.code === 'no-audio' &&
        err.message === MP4_EXTRACTION_ERROR_MESSAGES['no-audio'],
    );

    // 3. Corrupted / non-video file -> friendly Russian error
    const corruptedFile = new File(
      [new TextEncoder().encode('not-a-valid-mp4-stream-at-all-123456')],
      'broken.mp4',
      { type: 'video/mp4' },
    );
    await assert.rejects(
      () => extractAudioFromVideoFile(corruptedFile, { runner }),
      (err: unknown) =>
        err instanceof Mp4AudioExtractionError &&
        err.code === 'corrupted' &&
        err.message === MP4_EXTRACTION_ERROR_MESSAGES.corrupted,
    );

    // 4. Cancellation terminates runner cleanly
    const abortCtrl = new AbortController();
    let terminateCalled = false;
    const slowRunner: Mp4FfmpegRunner = {
      async extractAudio({ signal }) {
        abortCtrl.abort();
        if (signal?.aborted) {
          throw new Mp4AudioExtractionError('cancelled');
        }
        return { exitCode: 1, logs: [] };
      },
      terminate() {
        terminateCalled = true;
      },
    };
    await assert.rejects(
      () =>
        extractAudioFromVideoFile(voicedFile, {
          runner: slowRunner,
          signal: abortCtrl.signal,
        }),
      (err: unknown) =>
        err instanceof Mp4AudioExtractionError && err.code === 'cancelled',
    );
    assert.equal(terminateCalled, false);
    const preAborted = new AbortController();
    preAborted.abort();
    await assert.rejects(
      () =>
        extractAudioFromVideoFile(voicedFile, {
          runner: slowRunner,
          signal: preAborted.signal,
        }),
      (err: unknown) => err instanceof Mp4AudioExtractionError && err.code === 'cancelled',
    );
    assert.equal(terminateCalled, true);

    // 5. Fallback chain: transcode-mp3 -> transcode-aac -> copy-m4a
    const modesAttempted: string[] = [];
    const fallbackToAacRunner: Mp4FfmpegRunner = {
      async extractAudio({ mode }) {
        modesAttempted.push(mode);
        if (mode === 'transcode-mp3') {
          return { exitCode: 1, logs: ['Unknown encoder libmp3lame'] };
        }
        return {
          exitCode: 0,
          outputData: new Uint8Array([0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70]),
          logs: [],
        };
      },
      terminate() {},
    };
    const aacFallback = await extractAudioFromVideoFile(voicedFile, {
      runner: fallbackToAacRunner,
      verifyPlayable: async () => ({ durationSec: 4.2 }),
    });
    assert.deepEqual(modesAttempted, ['transcode-mp3', 'transcode-aac']);
    assert.equal(aacFallback.extractionMode, 'transcode');
    assert.equal(aacFallback.fileName, 'my_story_vids.m4a');
    assert.equal(aacFallback.mimeType, 'audio/mp4');

    const copyModesAttempted: string[] = [];
    const fallbackToCopyRunner: Mp4FfmpegRunner = {
      async extractAudio({ mode }) {
        copyModesAttempted.push(mode);
        if (mode !== 'copy-m4a') {
          return { exitCode: 1, logs: ['Filter error'] };
        }
        return {
          exitCode: 0,
          outputData: new Uint8Array([0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70]),
          logs: [],
        };
      },
      terminate() {},
    };
    const copyFallback = await extractAudioFromVideoFile(voicedFile, {
      runner: fallbackToCopyRunner,
      verifyPlayable: async () => ({ durationSec: 3.1 }),
    });
    assert.deepEqual(copyModesAttempted, ['transcode-mp3', 'transcode-aac', 'copy-m4a']);
    assert.equal(copyFallback.extractionMode, 'copy');
    assert.equal(copyFallback.fileName, 'my_story_vids.m4a');
    assert.equal(copyFallback.mimeType, 'audio/mp4');

    // 6. Log classifier classifies OOM -> too-large and formatting helpers work cleanly
    assert.equal(
      classifyFfmpegLogsAndError(['Aborted(OOM): Cannot allocate Wasm memory']),
      'too-large',
    );
    assert.equal(formatAudioDuration(65), '1:05');
    assert.equal(formatAudioFileSize(512000), '500 КБ');

    // 7. IntroVoiceController tracks active URL cleanly without cutting off on stop()/idle checks
    const prevAudioCtor = (globalThis as Record<string, unknown>).Audio;
    class MockAudio {
      src: string;
      preload = 'metadata';
      duration = 6.5;
      currentTime = 0;
      ontimeupdate: (() => void) | null = null;
      onloadedmetadata: (() => void) | null = null;
      ondurationchange: (() => void) | null = null;
      onended: (() => void) | null = null;
      onerror: (() => void) | null = null;
      constructor(src: string) {
        this.src = src;
      }
      play() {
        return Promise.resolve();
      }
      pause() {}
    }
    (globalThis as Record<string, unknown>).Audio = MockAudio;
    try {
      introVoice.stop();
      assert.equal(introVoice.isPlayingAudioUrl('blob:test-voice-1'), false);
      const res = introVoice.speak({ text: 'Привет!', audioUrl: 'blob:test-voice-1' });
      assert.equal(res.ok, true);
      assert.equal(introVoice.isPlayingAudioUrl('blob:test-voice-1'), true);
      assert.equal(introVoice.isPlayingAudioUrl('blob:other-voice'), false);
      introVoice.stop();
      assert.equal(introVoice.isPlayingAudioUrl('blob:test-voice-1'), false);
    } finally {
      (globalThis as Record<string, unknown>).Audio = prevAudioCtor;
    }
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('Google Vids voiceover: IndexedDB persistence, replacement, deletion, optional progression, ZIP/HTML exports, and profile isolation', async () => {
  const snapshot = createMemoryStoreSnapshotForTests();
  setMemoryStoreForTests(snapshot);
  const prevDoc = (globalThis as Record<string, unknown>).document;
  (globalThis as Record<string, unknown>).document = mockMinimalCanvasDocument();

  try {
    const profileA: StudentProfile = {
      profileId: 'PRF-VOICE-A',
      firstName: 'Алина',
      lastName: 'Орлова',
      displayName: 'Алина Орлова',
      badgeId: 'BADGE-A',
      activeProjectId: null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    const profileB: StudentProfile = {
      profileId: 'PRF-VOICE-B',
      firstName: 'Максим',
      lastName: 'Иванов',
      displayName: 'Максим Иванов',
      badgeId: 'BADGE-B',
      activeProjectId: null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    await saveProfileRecord(profileA);
    await saveProfileRecord(profileB);

    const projA = createNewProject('Алина', 'Орлова', { ownerProfileId: profileA.profileId });
    projA.runnerGame.levels = buildLesson1TestLevelForTheme('forest');
    const projB = createNewProject('Максим', 'Иванов', { ownerProfileId: profileB.profileId });
    projB.runnerGame.levels = buildLesson1TestLevelForTheme('space');

    // Save extracted audio asset #1 (NOT an mp4 video)
    const audioAsset1 = 'intro-voice-001';
    const audioBytes1 = new Uint8Array([0x49, 0x44, 0x33, 0x03, 0x00, 0x01, 0x02, 0x03]);
    await saveAssetBlob(
      projA.projectId,
      audioAsset1,
      new Blob([audioBytes1], { type: 'audio/mp4' }),
      'story_v1.m4a',
    );

    projA.assets = [
      {
        assetId: audioAsset1,
        fileName: 'story_v1.m4a',
        mimeType: 'audio/mp4',
        size: audioBytes1.byteLength,
        purpose: 'audio',
        label: 'Озвучка вступления: story_v1.m4a',
        createdAt: new Date().toISOString(),
      },
    ];
    projA.runnerGame.introStory = {
      enabled: true,
      title: 'Тайна поляны',
      text: 'Герой выходит из леса навстречу приключениям.',
      storyDirection: 'explore',
      voiceEnabled: true,
      voiceSource: 'audio',
      audioAssetId: `blob:${audioAsset1}`,
      audioFileName: 'story_v1.m4a',
      audioDurationSec: 12.4,
      audioSizeBytes: audioBytes1.byteLength,
      audioMimeType: 'audio/mp4',
      audioStoryTextSnapshot: 'Герой выходит из леса навстречу приключениям.',
    };
    await saveProjectRecord(projA);
    await saveProjectRecord(projB);

    // Simulated reload preserves extracted audio metadata and IndexedDB blob without any video file
    const reloaded = normalizeLoadedProject((await getProjectRecord(projA.projectId))!);
    assert.equal(reloaded.runnerGame.introStory?.audioAssetId, `blob:${audioAsset1}`);
    assert.equal(reloaded.runnerGame.introStory?.audioDurationSec, 12.4);
    assert.equal(reloaded.assets.some((a) => a.purpose === 'video'), false);
    assert.ok(await getAssetBlob(projA.projectId, audioAsset1));

    // Replace extracted audio -> old blob removed, new blob stored
    const audioAsset2 = 'intro-voice-002';
    const audioBytes2 = new Uint8Array([0x66, 0x74, 0x79, 0x70, 0x4d, 0x34, 0x41, 0x20, 0xaa, 0xbb]);
    await saveAssetBlob(
      projA.projectId,
      audioAsset2,
      new Blob([audioBytes2], { type: 'audio/mp4' }),
      'story_v2.m4a',
    );
    await deleteAssetBlob(projA.projectId, audioAsset1);
    reloaded.assets = [
      {
        assetId: audioAsset2,
        fileName: 'story_v2.m4a',
        mimeType: 'audio/mp4',
        size: audioBytes2.byteLength,
        purpose: 'audio',
        label: 'Озвучка вступления: story_v2.m4a',
        createdAt: new Date().toISOString(),
      },
    ];
    reloaded.runnerGame.introStory = {
      ...reloaded.runnerGame.introStory!,
      audioAssetId: `blob:${audioAsset2}`,
      audioFileName: 'story_v2.m4a',
      audioDurationSec: 14.2,
      audioSizeBytes: audioBytes2.byteLength,
    };
    await saveProjectRecord(reloaded);

    assert.equal(await getAssetBlob(projA.projectId, audioAsset1), undefined);
    assert.ok(await getAssetBlob(projA.projectId, audioAsset2));

    // Profile isolation: profileB sees zero projects/audio from profileA
    const profileBProjects = await listProjectsByProfile(profileB.profileId);
    assert.equal(profileBProjects.length, 1);
    assert.equal(profileBProjects[0].projectId, projB.projectId);
    assert.equal((await getAllProjectBlobs(projB.projectId)).length, 0);

    // ZIP export includes assets/audio/... and ZERO assets/video/...
    const zipResult = await buildProjectZipBlob(reloaded);
    const zipArchive = await JSZip.loadAsync(await zipResult.blob.arrayBuffer());
    const zipPaths = Object.keys(zipArchive.files);
    assert.ok(
      zipPaths.some((p) => p.startsWith('assets/audio/') && p.includes('story_v2')),
      `Expected audio file in ZIP, got: ${zipPaths.join(', ')}`,
    );
    assert.equal(
      zipPaths.some((p) => p.startsWith('assets/video/')),
      false,
    );

    // Standalone HTML export embeds CUSTOM_AUDIO with data:audio/mp4 and has zero speechSynthesis
    const htmlExport = await buildStandaloneGameHtml(reloaded);
    assert.ok(htmlExport.html.includes('var CUSTOM_AUDIO'));
    assert.ok(htmlExport.html.includes(`"blob:${audioAsset2}":"data:audio/mp4;base64,`));
    assert.ok(htmlExport.html.includes('startIntroVoice'));
    assert.ok(htmlExport.html.includes('stopIntroVoice'));
    assert.equal(htmlExport.html.includes('speechSynthesis'), false);

    // Deleting audio & choosing text-only still lets child advance Lesson 3 step 0
    const textOnlyProj = normalizeLoadedProject(reloaded);
    textOnlyProj.runnerGame.introStory = {
      ...textOnlyProj.runnerGame.introStory!,
      voiceEnabled: false,
      audioAssetId: undefined,
      audioFileName: undefined,
    };
    const mission3 = getMissionById('mission-03');
    const introStep = mission3.steps.find((s) => s.id === 'm3-s0-intro')!;
    const evalTextOnly = evaluateStepRequirements(textOnlyProj, mission3, introStep);
    assert.equal(evalTextOnly.canAdvance, true);
  } finally {
    (globalThis as Record<string, unknown>).document = prevDoc;
    setMemoryStoreForTests(null);
  }
});
