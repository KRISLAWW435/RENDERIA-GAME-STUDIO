import { inspectVideoContainerSignature } from '../utils/videoFrameExtractor';

export type Mp4AudioExtractionStage =
  | 'checking'
  | 'extracting'
  | 'preparing'
  | 'done';

export type Mp4AudioExtractionErrorCode =
  | 'no-audio'
  | 'corrupted'
  | 'too-large'
  | 'engine-unavailable'
  | 'cancelled';

export interface Mp4AudioExtractionProgress {
  stage: Mp4AudioExtractionStage;
  stepNumber: 1 | 2 | 3 | 4;
  label: string;
  percent: number;
}

export interface ExtractedAudioResult {
  blob: Blob;
  fileName: string;
  mimeType: string;
  durationSec: number;
  sizeBytes: number;
  extractionMode: 'copy' | 'transcode';
}

export interface Mp4FfmpegExecResult {
  exitCode: number;
  outputData?: Uint8Array;
  logs: string[];
}

export interface Mp4FfmpegRunner {
  extractAudio: (params: {
    inputBytes: Uint8Array;
    inputExt: string;
    mode: 'copy-m4a' | 'transcode-mp3' | 'transcode-aac';
    audioStreamCount?: number;
    signal?: AbortSignal;
    onRatio?: (ratio: number) => void;
  }) => Promise<Mp4FfmpegExecResult>;
  terminate: () => void;
}

export const MP4_EXTRACTION_STAGE_LABELS: Record<Mp4AudioExtractionStage, string> = {
  checking: 'Проверяем видео',
  extracting: 'Извлекаем голос',
  preparing: 'Подготавливаем аудио',
  done: 'Готово!',
};

export const MP4_EXTRACTION_ERROR_MESSAGES: Record<Mp4AudioExtractionErrorCode, string> = {
  'no-audio':
    'В этом видео мы не нашли голос. Вернись в Google Vids, проверь, что закадровая речь добавлена в сцену, и скачай MP4 ещё раз',
  corrupted: 'Не удалось прочитать видео. Попробуй скачать MP4 ещё раз',
  'too-large':
    'Видео оказалось слишком тяжёлым для обработки. Попробуй экспортировать его заново или попроси наставника помочь',
  'engine-unavailable':
    'Не удалось загрузить модуль обработки видео (FFmpeg). Проверь подключение, загрузи готовый аудиофайл MP3/M4A/WAV или продолжи только с текстовым вступлением.',
  cancelled: 'Обработка остановлена. Можно загрузить другое видео или продолжить без озвучки.',
};

const MAX_BROWSER_VIDEO_BYTES = 220 * 1024 * 1024;
const SUPPORTED_VIDEO_EXTS = ['mp4', 'm4v', 'mov', 'webm'];
const SUPPORTED_DIRECT_AUDIO_EXTS = ['mp3', 'm4a', 'wav', 'ogg', 'aac'];

export class Mp4AudioExtractionError extends Error {
  readonly code: Mp4AudioExtractionErrorCode;

  constructor(code: Mp4AudioExtractionErrorCode, customMessage?: string) {
    super(customMessage || MP4_EXTRACTION_ERROR_MESSAGES[code]);
    this.name = 'Mp4AudioExtractionError';
    this.code = code;
  }
}

export function formatAudioDuration(seconds?: number): string {
  if (typeof seconds !== 'number' || !Number.isFinite(seconds) || seconds <= 0) {
    return '0:00';
  }
  const rounded = Math.max(1, Math.round(seconds));
  const mins = Math.floor(rounded / 60);
  const secs = rounded % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function formatAudioFileSize(bytes?: number): string {
  if (typeof bytes !== 'number' || !Number.isFinite(bytes) || bytes <= 0) {
    return '0 КБ';
  }
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} КБ`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} МБ`;
}

function getFileExtension(fileName: string): string {
  const parts = (fileName || '').toLowerCase().split('.');
  return parts.length > 1 ? parts[parts.length - 1] : '';
}

function stripExtension(fileName: string): string {
  const cleaned = (fileName || '').replace(/\.[^.]+$/, '').trim();
  return cleaned || 'story_voice';
}

export function classifyFfmpegLogsAndError(
  logs: string[],
  errorMessage?: string,
): Mp4AudioExtractionErrorCode | null {
  const combined = `${logs.join('\n')}\n${errorMessage || ''}`.toLowerCase();

  if (
    /out of memory|cannot allocate|memory access out of bounds|abort\("oom|wasm memory|rangeerror: offset is outside/.test(
      combined,
    )
  ) {
    return 'too-large';
  }

  if (
    /output file does not contain any stream|stream map '0:a:0' matches no streams|does not contain any audio|matches no streams/.test(
      combined,
    )
  ) {
    return 'no-audio';
  }

  // Input stream dump showed Video: but zero Audio: streams
  if (/stream #0:\d+.*video:/.test(combined) && !/stream #0:\d+.*audio:/.test(combined)) {
    return 'no-audio';
  }

  if (
    /invalid data found when processing input|moov atom not found|error reading header|ebml header parsing failed|could not find codec parameters|end of file/.test(
      combined,
    )
  ) {
    return 'corrupted';
  }

  if (
    /ffmpeg asset|invalid wasm magic|invalid ffmpeg core|failed to import ffmpeg-core|failed to construct 'worker'|sharedarraybuffer|webassembly\.(?:instantiate|compile)|ffmpeg load timeout|failed to fetch dynamically imported module/.test(
      combined,
    )
  ) {
    return 'engine-unavailable';
  }

  return null;
}

export function countAudioStreamsInFfmpegLogs(logs: string[]): number {
  const seen = new Set<string>();
  let inInput0 = true;
  for (const rawEntry of logs) {
    for (const line of String(rawEntry).split(/\r?\n/)) {
      if (/^\s*Input #0\b/i.test(line)) {
        inInput0 = true;
        continue;
      }
      if (/^\s*(?:Input #[1-9]|Output #\d+|Stream mapping:)/i.test(line)) {
        inInput0 = false;
        continue;
      }
      if (!inInput0) continue;
      const match = line.match(/Stream #0:(\d+).*?Audio:/i);
      if (match) {
        seen.add(match[1]);
      }
    }
  }
  return seen.size;
}

async function inspectSourceVideoDurationSec(file: File): Promise<number> {
  if (
    typeof document === 'undefined' ||
    typeof URL === 'undefined' ||
    typeof URL.createObjectURL !== 'function'
  ) {
    return 0;
  }
  const url = URL.createObjectURL(file);
  try {
    return await new Promise<number>((resolve) => {
      const video = document.createElement('video');
      video.preload = 'metadata';
      const finish = (dur: number) => {
        clearTimeout(timer);
        video.onloadedmetadata = null;
        video.onerror = null;
        resolve(Number.isFinite(dur) && dur > 0 ? dur : 0);
      };
      const timer = setTimeout(() => finish(0), 2500);
      video.onloadedmetadata = () => finish(video.duration);
      video.onerror = () => finish(0);
      video.src = url;
      video.load();
    });
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function validateVideoFileForAudioExtraction(
  file: File,
): Promise<{ ext: string; detectedKind: string }> {
  if (!file || file.size < 12) {
    throw new Mp4AudioExtractionError('corrupted');
  }
  if (file.size > MAX_BROWSER_VIDEO_BYTES) {
    throw new Mp4AudioExtractionError('too-large');
  }

  const ext = getFileExtension(file.name);
  const mime = (file.type || '').toLowerCase();
  const extSupported = SUPPORTED_VIDEO_EXTS.includes(ext);
  const mimeLooksVideo = mime.startsWith('video/') || mime === 'application/mp4';

  const sig = await inspectVideoContainerSignature(file);
  if (!sig.looksLikeContainer) {
    throw new Mp4AudioExtractionError('corrupted');
  }
  if (!extSupported && !mimeLooksVideo && sig.detectedKind === 'unknown') {
    throw new Mp4AudioExtractionError('corrupted');
  }

  return {
    ext: extSupported ? ext : sig.detectedKind === 'webm/ebml' ? 'webm' : 'mp4',
    detectedKind: sig.detectedKind,
  };
}

export async function verifyPlayableAudioBlob(
  blob: Blob,
  signal?: AbortSignal,
): Promise<{ durationSec: number }> {
  if (!blob || blob.size <= 0) {
    throw new Mp4AudioExtractionError('no-audio');
  }
  if (signal?.aborted) {
    throw new Mp4AudioExtractionError('cancelled');
  }

  let decodedDuration = 0;

  // 1. Decode via Web Audio API when available to confirm genuine audio samples
  const AudioCtx =
    typeof window !== 'undefined'
      ? window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
      : undefined;

  if (AudioCtx) {
    let ctx: AudioContext | null = null;
    try {
      ctx = new AudioCtx();
      const buf = await blob.arrayBuffer();
      if (signal?.aborted) {
        throw new Mp4AudioExtractionError('cancelled');
      }
      const audioBuffer = await ctx.decodeAudioData(buf);
      decodedDuration = audioBuffer.duration || 0;
      if (!Number.isFinite(decodedDuration) || decodedDuration < 0.05) {
        throw new Mp4AudioExtractionError('no-audio');
      }
    } catch (err) {
      if (err instanceof Mp4AudioExtractionError) throw err;
      // Do not fail solely if AudioContext couldn't decode container; HTMLAudio check below decides
    } finally {
      if (ctx) {
        await ctx.close().catch(() => {});
      }
    }
  }

  // 2. Verify HTML5 <audio> can load and play this blob in browser
  if (
    typeof document !== 'undefined' &&
    typeof URL !== 'undefined' &&
    typeof URL.createObjectURL === 'function'
  ) {
    const tempUrl = URL.createObjectURL(blob);
    try {
      const htmlDuration = await new Promise<number>((resolve, reject) => {
        const audio = document.createElement('audio');
        audio.preload = 'metadata';

        const finishSuccess = () => {
          const rawDur =
            Number.isFinite(audio.duration) && audio.duration > 0
              ? audio.duration
              : decodedDuration;
          if ((!Number.isFinite(rawDur) || rawDur <= 0) && audio.readyState < 2) {
            return;
          }
          clearTimeout(timer);
          cleanup();
          resolve(rawDur > 0 ? rawDur : 1);
        };

        const cleanup = () => {
          audio.onloadedmetadata = null;
          audio.ondurationchange = null;
          audio.oncanplay = null;
          audio.oncanplaythrough = null;
          audio.onerror = null;
          signal?.removeEventListener('abort', onAbort);
        };

        const onAbort = () => {
          clearTimeout(timer);
          cleanup();
          reject(new Mp4AudioExtractionError('cancelled'));
        };

        if (signal?.aborted) {
          onAbort();
          return;
        }
        signal?.addEventListener('abort', onAbort, { once: true });

        const timer = setTimeout(() => {
          cleanup();
          if (decodedDuration >= 0.05) {
            resolve(decodedDuration);
          } else {
            reject(new Mp4AudioExtractionError('corrupted'));
          }
        }, 6000);

        audio.onloadedmetadata = finishSuccess;
        audio.ondurationchange = finishSuccess;
        audio.oncanplay = finishSuccess;
        audio.oncanplaythrough = finishSuccess;
        audio.onerror = () => {
          clearTimeout(timer);
          cleanup();
          if (decodedDuration >= 0.05) {
            resolve(decodedDuration);
          } else {
            reject(new Mp4AudioExtractionError('corrupted'));
          }
        };
        audio.src = tempUrl;
        audio.load();
      });

      const finalDuration = Math.max(decodedDuration, htmlDuration);
      if (!Number.isFinite(finalDuration) || finalDuration < 0.05) {
        throw new Mp4AudioExtractionError('no-audio');
      }
      return { durationSec: finalDuration };
    } finally {
      URL.revokeObjectURL(tempUrl);
    }
  }

  if (decodedDuration >= 0.05) {
    return { durationSec: decodedDuration };
  }
  return { durationSec: 1 };
}

const FFMPEG_LOAD_TIMEOUT_MS = 45_000;

let cachedFfmpegPromise: Promise<import('@ffmpeg/ffmpeg').FFmpeg> | null = null;
let cachedFfmpegInstance: import('@ffmpeg/ffmpeg').FFmpeg | null = null;

/**
 * Resolves local FFmpeg single-threaded runtime URLs strictly against Vite's
 * BASE_URL (so GitHub Pages subpath /RENDERIA-GAME-STUDIO/ is always honored
 * and relative base paths like "./" also resolve cleanly without external CDNs).
 */
export function resolveLocalFfmpegAssetUrls(
  baseUrlOverride?: string,
  pageHrefOverride?: string,
): { coreURL: string; wasmURL: string } {
  const rawBase =
    typeof baseUrlOverride === 'string' && baseUrlOverride.trim().length > 0
      ? baseUrlOverride.trim()
      : (typeof import.meta !== 'undefined' &&
          (import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL) ||
        '/';
  const normalizedBase = rawBase.endsWith('/') ? rawBase : `${rawBase}/`;
  const pageHref =
    typeof pageHrefOverride === 'string'
      ? pageHrefOverride
      : typeof window !== 'undefined'
        ? window.location.href
        : '';

  if (pageHref) {
    const resolvedBase = new URL(normalizedBase, pageHref);
    return {
      coreURL: new URL('ffmpeg/ffmpeg-core.js', resolvedBase).toString(),
      wasmURL: new URL('ffmpeg/ffmpeg-core.wasm', resolvedBase).toString(),
    };
  }

  return {
    coreURL: `${normalizedBase}ffmpeg/ffmpeg-core.js`,
    wasmURL: `${normalizedBase}ffmpeg/ffmpeg-core.wasm`,
  };
}

async function fetchValidatedBlobUrl(
  url: string,
  mimeType: string,
  kind: 'js' | 'wasm',
  signal?: AbortSignal,
): Promise<string> {
  const res = await fetch(url, { signal });
  if (!res.ok) {
    throw new Error(`FFmpeg asset fetch failed (${res.status}): ${url}`);
  }
  const contentType = (res.headers.get('content-type') || '').toLowerCase();
  if (contentType.includes('text/html')) {
    throw new Error(`FFmpeg asset returned HTML fallback instead of ${kind}: ${url}`);
  }
  const buf = await res.arrayBuffer();
  const bytes = new Uint8Array(buf);
  if (kind === 'wasm') {
    const isWasmMagic =
      bytes.byteLength >= 8 &&
      bytes[0] === 0x00 &&
      bytes[1] === 0x61 &&
      bytes[2] === 0x73 &&
      bytes[3] === 0x6d;
    if (!isWasmMagic) {
      throw new Error(`Invalid WASM magic bytes from ${url}`);
    }
  } else if (bytes.byteLength < 64) {
    throw new Error(`Invalid FFmpeg core script from ${url}`);
  }
  return URL.createObjectURL(new Blob([bytes], { type: mimeType }));
}

async function getLoadedFfmpeg(signal?: AbortSignal): Promise<import('@ffmpeg/ffmpeg').FFmpeg> {
  if (signal?.aborted) {
    throw new Mp4AudioExtractionError('cancelled');
  }
  if (cachedFfmpegInstance && cachedFfmpegInstance.loaded) {
    return cachedFfmpegInstance;
  }
  if (!cachedFfmpegPromise) {
    cachedFfmpegPromise = (async () => {
      const loadController = new AbortController();
      let timedOut = false;
      const timer = setTimeout(() => {
        timedOut = true;
        loadController.abort(new Error('FFmpeg load timeout'));
      }, FFMPEG_LOAD_TIMEOUT_MS);
      const onCallerAbort = () => loadController.abort(new Error('cancelled'));
      signal?.addEventListener('abort', onCallerAbort, { once: true });

      let ffmpeg: import('@ffmpeg/ffmpeg').FFmpeg | null = null;
      try {
        const { FFmpeg } = await import('@ffmpeg/ffmpeg');
        if (typeof FFmpeg !== 'function') {
          throw new Error('FFmpeg asset module unavailable in current runtime');
        }
        ffmpeg = new FFmpeg();
        const { coreURL, wasmURL } = resolveLocalFfmpegAssetUrls();
        const [blobCoreUrl, blobWasmUrl] = await Promise.all([
          fetchValidatedBlobUrl(coreURL, 'text/javascript', 'js', loadController.signal),
          fetchValidatedBlobUrl(wasmURL, 'application/wasm', 'wasm', loadController.signal),
        ]);
        try {
          await ffmpeg.load(
            {
              coreURL: blobCoreUrl,
              wasmURL: blobWasmUrl,
            },
            { signal: loadController.signal },
          );
        } finally {
          URL.revokeObjectURL(blobCoreUrl);
          URL.revokeObjectURL(blobWasmUrl);
        }
        cachedFfmpegInstance = ffmpeg;
        return ffmpeg;
      } catch (err) {
        if (ffmpeg) {
          try {
            ffmpeg.terminate();
          } catch {
            // ignore terminate failure
          }
        }
        if (signal?.aborted && !timedOut) {
          throw new Mp4AudioExtractionError('cancelled');
        }
        if (timedOut) {
          throw new Error('FFmpeg load timeout: worker or WASM failed to initialize in time');
        }
        throw err;
      } finally {
        clearTimeout(timer);
        signal?.removeEventListener('abort', onCallerAbort);
      }
    })().catch((err) => {
      cachedFfmpegPromise = null;
      cachedFfmpegInstance = null;
      throw err;
    });
  }
  return cachedFfmpegPromise;
}

function encodeAudioBufferToWavBlob(audioBuffer: AudioBuffer): Blob {
  const numChannels = Math.min(2, Math.max(1, audioBuffer.numberOfChannels || 1));
  const sampleRate = audioBuffer.sampleRate || 44100;
  const length = audioBuffer.length;
  const bytesPerSample = 2;
  const blockAlign = numChannels * bytesPerSample;
  const byteRate = sampleRate * blockAlign;
  const dataSize = length * blockAlign;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, dataSize, true);

  const channels: Float32Array[] = [];
  for (let ch = 0; ch < numChannels; ch++) {
    channels.push(audioBuffer.getChannelData(ch));
  }

  let offset = 44;
  for (let i = 0; i < length; i++) {
    for (let ch = 0; ch < numChannels; ch++) {
      const sample = Math.max(-1, Math.min(1, channels[ch][i] || 0));
      view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
      offset += 2;
    }
  }

  return new Blob([buffer], { type: 'audio/wav' });
}

async function tryDecodeAudioViaWebAudio(
  inputArrayBuffer: ArrayBuffer,
  signal?: AbortSignal,
): Promise<Blob | null> {
  if (signal?.aborted) {
    throw new Mp4AudioExtractionError('cancelled');
  }
  const AudioCtx =
    typeof window !== 'undefined'
      ? window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
      : undefined;
  if (!AudioCtx) return null;

  let ctx: AudioContext | null = null;
  try {
    ctx = new AudioCtx();
    const decoded = await ctx.decodeAudioData(inputArrayBuffer.slice(0));
    if (signal?.aborted) {
      throw new Mp4AudioExtractionError('cancelled');
    }
    if (!decoded || !Number.isFinite(decoded.duration) || decoded.duration < 0.05) {
      return null;
    }
    return encodeAudioBufferToWavBlob(decoded);
  } catch (err) {
    if (err instanceof Mp4AudioExtractionError) throw err;
    return null;
  } finally {
    if (ctx) {
      await ctx.close().catch(() => {});
    }
  }
}

function resetCachedFfmpeg(): void {
  if (cachedFfmpegInstance) {
    try {
      cachedFfmpegInstance.terminate();
    } catch {
      // ignore termination failure
    }
  }
  cachedFfmpegInstance = null;
  cachedFfmpegPromise = null;
}

export function createBrowserFfmpegRunner(): Mp4FfmpegRunner {
  return {
    async extractAudio({ inputBytes, inputExt, mode, audioStreamCount, signal, onRatio }) {
      const ffmpeg = await getLoadedFfmpeg(signal);
      if (signal?.aborted) {
        throw new Mp4AudioExtractionError('cancelled');
      }

      const nonce = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const inputPath = `input_${nonce}.${inputExt || 'mp4'}`;
      const outputPath =
        mode === 'transcode-mp3' ? `output_${nonce}.mp3` : `output_${nonce}.m4a`;

      const logs: string[] = [];
      const handleLog = ({ message }: { message: string }) => {
        if (message) logs.push(message);
      };
      const handleProgress = ({ progress }: { progress: number }) => {
        if (typeof progress === 'number' && Number.isFinite(progress)) {
          onRatio?.(Math.max(0, Math.min(1, progress)));
        }
      };

      ffmpeg.on('log', handleLog);
      ffmpeg.on('progress', handleProgress);

      const onAbort = () => {
        resetCachedFfmpeg();
      };
      signal?.addEventListener('abort', onAbort, { once: true });

      try {
        // Copy bytes before writeFile because @ffmpeg/ffmpeg transfers the underlying ArrayBuffer
        await ffmpeg.writeFile(inputPath, new Uint8Array(inputBytes), { signal });
        if (signal?.aborted) {
          throw new Mp4AudioExtractionError('cancelled');
        }

        const multiMix =
          audioStreamCount && audioStreamCount > 1
            ? [
                '-filter_complex',
                `[0:a]amix=inputs=${audioStreamCount}:duration=longest:dropout_transition=0:normalize=0,aresample=async=1`,
              ]
            : ['-map', '0:a:0', '-af', 'aresample=async=1'];

        const args =
          mode === 'transcode-mp3'
            ? ['-i', inputPath, '-vn', ...multiMix, '-c:a', 'libmp3lame', '-b:a', '192k', outputPath]
            : mode === 'transcode-aac'
              ? ['-i', inputPath, '-vn', ...multiMix, '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', outputPath]
              : ['-i', inputPath, '-vn', '-map', '0:a:0', '-c:a', 'copy', '-movflags', '+faststart', outputPath];

        const exitCode = await ffmpeg.exec(args, -1, { signal });
        if (signal?.aborted) {
          throw new Mp4AudioExtractionError('cancelled');
        }

        let outputData: Uint8Array | undefined;
        if (exitCode === 0) {
          const rawOut = await ffmpeg.readFile(outputPath, 'binary', { signal });
          if (rawOut instanceof Uint8Array && rawOut.byteLength > 0) {
            outputData = rawOut;
          }
        }
        return { exitCode, outputData, logs };
      } finally {
        signal?.removeEventListener('abort', onAbort);
        ffmpeg.off('log', handleLog);
        ffmpeg.off('progress', handleProgress);
        if (ffmpeg.loaded) {
          await ffmpeg.deleteFile(inputPath).catch(() => {});
          await ffmpeg.deleteFile(outputPath).catch(() => {});
        }
      }
    },
    terminate() {
      resetCachedFfmpeg();
    },
  };
}

export async function extractAudioFromVideoFile(
  file: File,
  options: {
    signal?: AbortSignal;
    onProgress?: (progress: Mp4AudioExtractionProgress) => void;
    runner?: Mp4FfmpegRunner;
    verifyPlayable?: (blob: Blob, signal?: AbortSignal) => Promise<{ durationSec: number }>;
  } = {},
): Promise<ExtractedAudioResult> {
  const { signal, onProgress } = options;
  const runner = options.runner ?? createBrowserFfmpegRunner();
  const verifyFn = options.verifyPlayable ?? verifyPlayableAudioBlob;

  const emit = (stage: Mp4AudioExtractionStage, percent: number) => {
    const stepMap: Record<Mp4AudioExtractionStage, 1 | 2 | 3 | 4> = {
      checking: 1,
      extracting: 2,
      preparing: 3,
      done: 4,
    };
    onProgress?.({
      stage,
      stepNumber: stepMap[stage],
      label: MP4_EXTRACTION_STAGE_LABELS[stage],
      percent: Math.max(0, Math.min(100, Math.round(percent))),
    });
  };

  const checkCancelled = () => {
    if (signal?.aborted) {
      runner.terminate();
      throw new Mp4AudioExtractionError('cancelled');
    }
  };

  try {
    checkCancelled();
    emit('checking', 12);

    if (!file || file.size < 12) {
      throw new Mp4AudioExtractionError('corrupted');
    }
    if (file.size > MAX_BROWSER_VIDEO_BYTES) {
      throw new Mp4AudioExtractionError('too-large');
    }

    const rawExt = getFileExtension(file.name);
    const rawMime = (file.type || '').toLowerCase();
    const isDirectAudio =
      rawMime.startsWith('audio/') ||
      (SUPPORTED_DIRECT_AUDIO_EXTS.includes(rawExt) && !rawMime.startsWith('video/'));

    if (isDirectAudio) {
      emit('preparing', 78);
      const { durationSec } = await verifyFn(file, signal);
      checkCancelled();
      emit('done', 100);
      const outMime =
        rawMime ||
        (rawExt === 'wav'
          ? 'audio/wav'
          : rawExt === 'ogg'
            ? 'audio/ogg'
            : rawExt === 'm4a' || rawExt === 'aac'
              ? 'audio/mp4'
              : 'audio/mpeg');
      return {
        blob: file,
        fileName: file.name || `${stripExtension(file.name)}.${rawExt || 'mp3'}`,
        mimeType: outMime,
        durationSec,
        sizeBytes: file.size,
        extractionMode: 'copy',
      };
    }

    const { ext } = await validateVideoFileForAudioExtraction(file);
    checkCancelled();
    emit('checking', 24);

    const [inputArrayBuffer, sourceVideoDurationSec] = await Promise.all([
      file.arrayBuffer(),
      inspectSourceVideoDurationSec(file),
    ]);
    const inputBytes = new Uint8Array(inputArrayBuffer);
    checkCancelled();

    emit('extracting', 32);

    // 1. Decode entire audio timeline cleanly (aresample=async=1 -> MP3) so MP4 edit-lists,
    //    delayed timestamps, and DTS discontinuities from Google Vids never cut off speech early.
    let finalBytes: Uint8Array | undefined;
    let outputMime = 'audio/mpeg';
    let outputExt = 'mp3';
    let extractionMode: 'copy' | 'transcode' = 'transcode';

    let mp3Res: Mp4FfmpegExecResult | null = null;
    try {
      mp3Res = await runner.extractAudio({
        inputBytes,
        inputExt: ext,
        mode: 'transcode-mp3',
        signal,
        onRatio: (ratio) => emit('extracting', 32 + ratio * 38),
      });
    } catch (ffmpegRunErr) {
      if (ffmpegRunErr instanceof Mp4AudioExtractionError) {
        throw ffmpegRunErr;
      }
      if (signal?.aborted) {
        throw new Mp4AudioExtractionError('cancelled');
      }
      // Browser FFmpeg WASM failed to initialize or execute — try native Web Audio decode fallback
      if (!options.runner) {
        emit('extracting', 64);
        const wavBlob = await tryDecodeAudioViaWebAudio(inputArrayBuffer, signal);
        if (wavBlob) {
          emit('preparing', 85);
          const { durationSec } = await verifyFn(wavBlob, signal);
          checkCancelled();
          emit('done', 100);
          return {
            blob: wavBlob,
            fileName: `${stripExtension(file.name)}.wav`,
            mimeType: 'audio/wav',
            durationSec,
            sizeBytes: wavBlob.size,
            extractionMode: 'transcode',
          };
        }
      }
      throw ffmpegRunErr;
    }
    checkCancelled();

    const detectedAudioStreams = countAudioStreamsInFfmpegLogs(mp3Res.logs);
    if (detectedAudioStreams > 1) {
      // Mix all audio tracks (e.g. voiceover + music) so nothing in the video is dropped
      emit('extracting', 56);
      const mixedMp3 = await runner.extractAudio({
        inputBytes,
        inputExt: ext,
        mode: 'transcode-mp3',
        audioStreamCount: detectedAudioStreams,
        signal,
        onRatio: (ratio) => emit('extracting', 56 + ratio * 22),
      });
      checkCancelled();
      if (mixedMp3.exitCode === 0 && mixedMp3.outputData && mixedMp3.outputData.byteLength > 0) {
        mp3Res = mixedMp3;
      }
    }

    if (mp3Res.exitCode === 0 && mp3Res.outputData && mp3Res.outputData.byteLength > 0) {
      finalBytes = mp3Res.outputData;
    } else {
      const classified = classifyFfmpegLogsAndError(mp3Res.logs);
      if (classified === 'no-audio' || classified === 'too-large') {
        throw new Mp4AudioExtractionError(classified);
      }

      // 2. Fallback to clean AAC re-encode (M4A)
      emit('extracting', 62);
      const aacRes = await runner.extractAudio({
        inputBytes,
        inputExt: ext,
        mode: 'transcode-aac',
        audioStreamCount: detectedAudioStreams > 1 ? detectedAudioStreams : undefined,
        signal,
        onRatio: (ratio) => emit('extracting', 62 + ratio * 16),
      });
      checkCancelled();

      if (aacRes.exitCode === 0 && aacRes.outputData && aacRes.outputData.byteLength > 0) {
        finalBytes = aacRes.outputData;
        outputMime = 'audio/mp4';
        outputExt = 'm4a';
      } else {
        const aacErr = classifyFfmpegLogsAndError(aacRes.logs);
        if (aacErr === 'no-audio' || aacErr === 'too-large') {
          throw new Mp4AudioExtractionError(aacErr);
        }

        // 3. Last-resort stream copy
        extractionMode = 'copy';
        const copyRes = await runner.extractAudio({
          inputBytes,
          inputExt: ext,
          mode: 'copy-m4a',
          signal,
          onRatio: (ratio) => emit('extracting', 72 + ratio * 10),
        });
        checkCancelled();

        if (copyRes.exitCode === 0 && copyRes.outputData && copyRes.outputData.byteLength > 0) {
          finalBytes = copyRes.outputData;
          outputMime = 'audio/mp4';
          outputExt = 'm4a';
        } else {
          const copyErr = classifyFfmpegLogsAndError(copyRes.logs);
          if (!options.runner && copyErr !== 'no-audio' && copyErr !== 'too-large') {
            emit('extracting', 80);
            const wavBlob = await tryDecodeAudioViaWebAudio(inputArrayBuffer, signal);
            if (wavBlob) {
              emit('preparing', 88);
              const { durationSec } = await verifyFn(wavBlob, signal);
              checkCancelled();
              emit('done', 100);
              return {
                blob: wavBlob,
                fileName: `${stripExtension(file.name)}.wav`,
                mimeType: 'audio/wav',
                durationSec,
                sizeBytes: wavBlob.size,
                extractionMode: 'transcode',
              };
            }
          }
          throw new Mp4AudioExtractionError(copyErr ?? classified ?? 'corrupted');
        }
      }
    }

    if (!finalBytes || finalBytes.byteLength === 0) {
      throw new Mp4AudioExtractionError('no-audio');
    }

    emit('preparing', 85);
    const audioCopy = new Uint8Array(finalBytes.byteLength);
    audioCopy.set(finalBytes);
    const extractedBlob = new Blob([audioCopy], { type: outputMime });

    const { durationSec } = await verifyFn(extractedBlob, signal);
    checkCancelled();

    // If source video duration is known and our extracted copy was severely truncated, reject partial copy
    if (
      extractionMode === 'copy' &&
      sourceVideoDurationSec > 2 &&
      durationSec < sourceVideoDurationSec * 0.5
    ) {
      throw new Mp4AudioExtractionError('corrupted');
    }

    emit('done', 100);
    return {
      blob: extractedBlob,
      fileName: `${stripExtension(file.name)}.${outputExt}`,
      mimeType: outputMime,
      durationSec,
      sizeBytes: extractedBlob.size,
      extractionMode,
    };
  } catch (err) {
    if (err instanceof Mp4AudioExtractionError) {
      throw err;
    }
    if (
      signal?.aborted ||
      (err instanceof Error && (err.name === 'AbortError' || /terminated/i.test(err.message)))
    ) {
      throw new Mp4AudioExtractionError('cancelled');
    }
    const rawMsg = err instanceof Error ? err.message : String(err || '');
    const classified = classifyFfmpegLogsAndError([], rawMsg);
    if (classified) {
      throw new Mp4AudioExtractionError(classified);
    }
    throw new Mp4AudioExtractionError('corrupted');
  }
}
