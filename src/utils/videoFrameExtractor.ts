import {
  VIDEO_RUN_CONFIG,
  VIDEO_RUN_ERROR_MESSAGES,
  VIDEO_RUN_WARNING_MESSAGES,
  VideoProcessingError,
  isResourceExhaustionError,
  type VideoProcessingStage,
  type VideoStopReason,
} from './videoRunConfig';
import type { RgbaFrame } from './videoSpriteProcessor';

export interface VideoFileValidationResult {
  ok: boolean;
  errorMessage?: string;
  stopReason?: VideoStopReason;
  canPlayTypeResult?: string;
}

export interface FrameSelectionResult {
  selectedFrames: RgbaFrame[];
  distinctCount: number;
  tooSimilar: boolean;
  insufficientMotion: boolean;
  averageDiff: number;
  warning?: string;
}

export interface VideoExtractionProgress {
  percent: number;
  label: string;
  stage?: VideoProcessingStage;
}

export interface VideoExtractionTelemetry {
  canPlayTypeResult?: string;
  durationSec?: number;
  videoWidth?: number;
  videoHeight?: number;
  videoReadyState?: number;
  videoErrorCode?: number | null;
  videoErrorMessage?: string | null;
  extractedFrameCount?: number;
  nonEmptyFrameCount?: number;
  stageTimingsMs?: Partial<Record<VideoProcessingStage, number>>;
}

export interface ExtractedVideoCandidates {
  candidates: RgbaFrame[];
  nonEmptyFrameCount: number;
  durationSec: number;
  videoWidth: number;
  videoHeight: number;
  videoReadyState: number;
  canPlayTypeResult: string;
  trimStartSec: number;
  trimEndSec: number;
  lowResolutionWarning?: string;
  stageTimingsMs: Partial<Record<VideoProcessingStage, number>>;
}

export function evaluateSourceVideoResolution(
  videoWidth: number,
  videoHeight: number,
): { isLowResolution: boolean; warning?: string } {
  const minSide = Math.min(videoWidth, videoHeight);
  const maxSide = Math.max(videoWidth, videoHeight);
  const isLow =
    minSide < VIDEO_RUN_CONFIG.minRecommendedHeight ||
    maxSide < VIDEO_RUN_CONFIG.minRecommendedWidth;
  if (!isLow) return { isLowResolution: false };
  return {
    isLowResolution: true,
    warning: `Низкое разрешение видео (${videoWidth}×${videoHeight} px) — кадры сохранены без искусственного размытия. Для лучшей чёткости героя загрузи видео 720p или выше.`,
  };
}

function describeMediaError(err: MediaError | null): string {
  if (!err) return 'Неизвестная ошибка декодера';
  switch (err.code) {
    case 1:
      return 'MEDIA_ERR_ABORTED (загрузка прервана)';
    case 2:
      return 'MEDIA_ERR_NETWORK (ошибка чтения потока)';
    case 3:
      return 'MEDIA_ERR_DECODE (ошибка декодирования видеопотока)';
    case 4:
      return 'MEDIA_ERR_SRC_NOT_SUPPORTED (формат или кодек не поддерживается)';
    default:
      return err.message || `MediaError code ${err.code}`;
  }
}

/**
 * Checks container magic bytes on real Blob/File so corrupted or renamed text/image files
 * are not misclassified solely by extension.
 */
export async function inspectVideoContainerSignature(
  file: Blob,
): Promise<{ looksLikeContainer: boolean; detectedKind: string }> {
  if (typeof file.slice !== 'function' || file.size < 12) {
    return { looksLikeContainer: false, detectedKind: 'too_small' };
  }
  try {
    const headerBuf = await file.slice(0, 32).arrayBuffer();
    const bytes = new Uint8Array(headerBuf);
    // ISO Base Media File Format (MP4 / MOV / M4V): "ftyp", "moov", "mdat", "wide", "free", "skip", "pnot" at offset 4..7
    const atomTag = String.fromCharCode(
      bytes[4] || 0,
      bytes[5] || 0,
      bytes[6] || 0,
      bytes[7] || 0,
    );
    if (
      atomTag === 'ftyp' ||
      atomTag === 'moov' ||
      atomTag === 'mdat' ||
      atomTag === 'wide' ||
      atomTag === 'free' ||
      atomTag === 'skip' ||
      atomTag === 'pnot'
    ) {
      return { looksLikeContainer: true, detectedKind: 'mp4/isobmff' };
    }
    // EBML header (WebM / MKV): 0x1A 0x45 0xDF 0xA3
    const isEbml =
      bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3;
    if (isEbml) return { looksLikeContainer: true, detectedKind: 'webm/ebml' };
    // Ogg container: "OggS"
    const isOgg =
      bytes[0] === 0x4f && bytes[1] === 0x67 && bytes[2] === 0x67 && bytes[3] === 0x53;
    if (isOgg) return { looksLikeContainer: true, detectedKind: 'ogg' };
    // RIFF/AVI: "RIFF"
    const isRiff =
      bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46;
    if (isRiff) return { looksLikeContainer: true, detectedKind: 'riff' };

    // Explicitly reject known non-video files disguised with .mp4/.webm extension
    const isPng = bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;
    const isJpeg = bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
    const isGif = bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46;
    const isPdf = bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46;
    const isZip = bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04;
    if (isPng || isJpeg || isGif || isPdf || isZip) {
      return { looksLikeContainer: false, detectedKind: 'non_video_binary' };
    }
    return { looksLikeContainer: false, detectedKind: 'unknown_bytes' };
  } catch {
    return { looksLikeContainer: true, detectedKind: 'uninspected' };
  }
}

/**
 * Validates file size, extension, MIME type, and actual browser codec support (never extension alone).
 */
export function validateVideoFileBasic(
  file: { name: string; type: string; size: number },
  canPlayTypeFn?: (mime: string) => string,
): VideoFileValidationResult {
  if (!file || file.size <= 0) {
    return {
      ok: false,
      errorMessage: VIDEO_RUN_ERROR_MESSAGES.unreadable,
      stopReason: 'file_unreadable',
    };
  }
  if (file.size > VIDEO_RUN_CONFIG.maxFileSizeBytes) {
    return {
      ok: false,
      errorMessage: VIDEO_RUN_ERROR_MESSAGES.tooLarge,
      stopReason: 'too_large',
    };
  }

  const lowerName = (file.name || '').toLowerCase();
  const mime = (file.type || '').toLowerCase().split(';')[0].trim();
  const fullMime = (file.type || '').toLowerCase().trim();

  const isKnownMime =
    mime === 'video/mp4' ||
    mime === 'video/webm' ||
    mime === 'video/quicktime' ||
    mime === 'video/ogg' ||
    mime.startsWith('video/');

  const hasSupportedExt = VIDEO_RUN_CONFIG.supportedExtensions.some((ext) =>
    lowerName.endsWith(ext),
  );

  if (!isKnownMime && !hasSupportedExt) {
    return {
      ok: false,
      errorMessage: VIDEO_RUN_ERROR_MESSAGES.unreadable,
      stopReason: 'file_unreadable',
    };
  }

  // Probe actual browser codec support rather than trusting extension blindly
  let probeMime = fullMime || mime;
  if (!probeMime) {
    if (lowerName.endsWith('.mp4') || lowerName.endsWith('.m4v')) probeMime = 'video/mp4';
    else if (lowerName.endsWith('.webm')) probeMime = 'video/webm';
    else if (lowerName.endsWith('.mov')) probeMime = 'video/quicktime';
    else if (lowerName.endsWith('.ogg')) probeMime = 'video/ogg';
  }

  if (canPlayTypeFn && probeMime) {
    const canPlay = canPlayTypeFn(probeMime);
    if (canPlay === '') {
      // Fallback check for .mov/.m4v with video/mp4 H.264 before rejecting
      const fallbackPlay =
        probeMime === 'video/quicktime' ? canPlayTypeFn('video/mp4') : '';
      if (!fallbackPlay) {
        return {
          ok: false,
          errorMessage: VIDEO_RUN_ERROR_MESSAGES.unsupportedFormat,
          stopReason: 'unsupported_format',
          canPlayTypeResult: canPlay,
        };
      }
      return { ok: true, canPlayTypeResult: fallbackPlay };
    }
    return { ok: true, canPlayTypeResult: canPlay };
  }

  return { ok: true, canPlayTypeResult: canPlayTypeFn ? 'unknown' : 'not_probed' };
}

/**
 * Computes normalized pixel difference [0..1] between two equal-sized RGBA frames.
 */
export function computeFrameDifference(
  rgbaA: Uint8ClampedArray,
  rgbaB: Uint8ClampedArray,
  width: number,
  height: number,
): number {
  const totalPixels = width * height;
  if (totalPixels <= 0 || rgbaA.length < totalPixels * 4 || rgbaB.length < totalPixels * 4) {
    return 0;
  }

  // Sample grid up to ~3200 pixels for fast, deterministic comparison
  const stride = Math.max(1, Math.floor(totalPixels / 3200));
  let diffSum = 0;
  let sampled = 0;

  for (let idx = 0; idx < totalPixels; idx += stride) {
    const o = idx * 4;
    const dr = Math.abs(rgbaA[o] - rgbaB[o]);
    const dg = Math.abs(rgbaA[o + 1] - rgbaB[o + 1]);
    const db = Math.abs(rgbaA[o + 2] - rgbaB[o + 2]);
    // Ignore sub-threshold MP4 compression noise
    const pixelDiff = (dr + dg + db) / 765;
    diffSum += pixelDiff > 0.035 ? pixelDiff : 0;
    sampled++;
  }

  return sampled > 0 ? diffSum / sampled : 0;
}

/**
 * Checks whether an extracted canvas RGBA frame actually contains decoded image pixels
 * (not an uninitialized transparent or uniform zero-filled buffer).
 */
export function isCanvasFrameNonEmpty(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
): boolean {
  const totalPixels = width * height;
  if (totalPixels <= 0 || rgba.length < totalPixels * 4) return false;
  const stride = Math.max(1, Math.floor(totalPixels / 1200));
  let opaqueSamples = 0;
  let nonZeroRgbSamples = 0;
  for (let i = 0; i < totalPixels; i += stride) {
    const o = i * 4;
    if (rgba[o + 3] > 20) {
      opaqueSamples++;
      if (rgba[o] > 0 || rgba[o + 1] > 0 || rgba[o + 2] > 0) {
        nonZeroRgbSamples++;
      }
    }
  }
  return opaqueSamples > 0 && (nonZeroRgbSamples > 0 || opaqueSamples > 4);
}

/**
 * Selects up to `targetCount` genuinely distinct movement phases in chronological order
 * from a pool of candidate frames extracted from the video.
 * Never invents or keeps near-duplicate frames just to inflate frame count.
 */
export function selectDistinctRunFrames(
  candidates: RgbaFrame[],
  targetCount: number = VIDEO_RUN_CONFIG.targetFrameCount,
): FrameSelectionResult {
  if (candidates.length === 0) {
    return {
      selectedFrames: [],
      distinctCount: 0,
      tooSimilar: true,
      insufficientMotion: true,
      averageDiff: 0,
      warning: `Найдено 0 из ${targetCount} кадров движения — видео не содержит различимых кадров.`,
    };
  }

  // Filter out adjacent near-duplicates without re-adding duplicates just to reach targetCount
  const filtered: RgbaFrame[] = [candidates[0]];
  for (let i = 1; i < candidates.length; i++) {
    const prev = filtered[filtered.length - 1];
    const curr = candidates[i];
    const diff = computeFrameDifference(prev.rgba, curr.rgba, curr.width, curr.height);
    if (diff >= VIDEO_RUN_CONFIG.duplicateFrameThreshold) {
      filtered.push(curr);
    }
  }

  const distinctCount = filtered.length;
  if (distinctCount < 2) {
    return {
      selectedFrames: filtered.slice(),
      distinctCount: 1,
      tooSimilar: true,
      insufficientMotion: true,
      averageDiff: 0,
      warning: `Найдено только 1 из ${targetCount} разных кадров движения — ${VIDEO_RUN_ERROR_MESSAGES.notEnoughDistinctFrames}`,
    };
  }

  const n = filtered.length;
  const pickedIndices: number[] = [];

  if (n <= targetCount) {
    for (let i = 0; i < n; i++) pickedIndices.push(i);
  } else {
    for (let slot = 0; slot < targetCount; slot++) {
      const minIdx = slot === 0 ? 0 : pickedIndices[slot - 1] + 1;
      const maxRemainingNeeded = targetCount - 1 - slot;
      const maxIdx = n - 1 - maxRemainingNeeded;
      const idealCenter = Math.round((slot / (targetCount - 1)) * (n - 1));
      const windowRadius = Math.max(1, Math.floor(n / (targetCount * 1.4)));
      const searchStart = Math.max(minIdx, idealCenter - windowRadius);
      const searchEnd = Math.min(maxIdx, idealCenter + windowRadius);

      let bestIdx = Math.max(minIdx, Math.min(maxIdx, idealCenter));
      if (slot > 0) {
        const prevFrame = filtered[pickedIndices[slot - 1]];
        const prev2Frame = slot >= 2 ? filtered[pickedIndices[slot - 2]] : null;
        let bestScore = -1;
        for (let idx = searchStart; idx <= searchEnd; idx++) {
          const cand = filtered[idx];
          const dPrev = computeFrameDifference(prevFrame.rgba, cand.rgba, cand.width, cand.height);
          const dPrev2 = prev2Frame
            ? computeFrameDifference(prev2Frame.rgba, cand.rgba, cand.width, cand.height)
            : dPrev;
          const distFromIdeal = Math.abs(idx - idealCenter) * 0.002;
          const score = dPrev * 0.7 + dPrev2 * 0.3 - distFromIdeal;
          if (score > bestScore) {
            bestScore = score;
            bestIdx = idx;
          }
        }
      }
      pickedIndices.push(bestIdx);
    }
  }

  const selectedFrames = pickedIndices.map((idx) => filtered[idx]);

  let diffSum = 0;
  let pairCount = 0;
  let maxDiff = 0;
  let selectedDistinct = 1;
  for (let i = 1; i < selectedFrames.length; i++) {
    const d = computeFrameDifference(
      selectedFrames[i - 1].rgba,
      selectedFrames[i].rgba,
      selectedFrames[i].width,
      selectedFrames[i].height,
    );
    diffSum += d;
    if (d > maxDiff) maxDiff = d;
    if (d >= VIDEO_RUN_CONFIG.duplicateFrameThreshold) selectedDistinct++;
    pairCount++;
  }
  const averageDiff = pairCount > 0 ? diffSum / pairCount : 0;
  const tooSimilar = averageDiff < VIDEO_RUN_CONFIG.minDistinctFrameDiff;
  const insufficientMotion = maxDiff < 0.0025;
  const finalDistinct = Math.min(targetCount, Math.max(selectedDistinct, distinctCount));

  return {
    selectedFrames,
    distinctCount: finalDistinct,
    tooSimilar,
    insufficientMotion,
    averageDiff,
    warning: insufficientMotion
      ? `Найдено только ${selectedDistinct} из ${targetCount} разных кадров — ${VIDEO_RUN_ERROR_MESSAGES.notEnoughDistinctFrames}`
      : tooSimilar
        ? VIDEO_RUN_WARNING_MESSAGES.tooSimilar
        : undefined,
  };
}

export interface SampleTimestampsOptions {
  trimStartSec?: number;
  trimEndSec?: number;
}

/**
 * Computes evenly spaced timestamps across either explicit user trim bounds
 * `[trimStartSec, trimEndSec]` or an automatic edge-trimmed sub-window.
 */
export function computeSampleTimestamps(
  durationSec: number,
  sampleCount: number = VIDEO_RUN_CONFIG.sampleCandidateCount,
  options?: SampleTimestampsOptions,
): number[] {
  const safeDur = Math.max(0.2, durationSec);
  const hasExplicitTrim =
    typeof options?.trimStartSec === 'number' || typeof options?.trimEndSec === 'number';

  let start: number;
  let end: number;

  if (hasExplicitTrim) {
    const rawStart = typeof options?.trimStartSec === 'number' ? options.trimStartSec : 0;
    const rawEnd = typeof options?.trimEndSec === 'number' ? options.trimEndSec : safeDur;
    start = Math.max(0, Math.min(safeDur - 0.05, rawStart));
    end = Math.min(safeDur, Math.max(start + 0.05, rawEnd));
  } else {
    const trim = safeDur >= 2 ? safeDur * VIDEO_RUN_CONFIG.edgeTrimRatio : Math.min(0.1, safeDur * 0.04);
    start = trim;
    end = Math.max(start + 0.2, safeDur - trim);

    if (end - start > VIDEO_RUN_CONFIG.preferredSampleWindowSec) {
      const mid = (start + end) / 2;
      start = Math.max(trim, mid - VIDEO_RUN_CONFIG.preferredSampleWindowSec / 2);
      end = Math.min(safeDur - trim, start + VIDEO_RUN_CONFIG.preferredSampleWindowSec);
    }
  }

  const timestamps: number[] = [];
  const count = Math.max(2, sampleCount);
  for (let i = 0; i < count; i++) {
    const t = start + ((end - start) * i) / (count - 1);
    timestamps.push(Number(t.toFixed(3)));
  }
  return timestamps;
}

function yieldToUi(): Promise<void> {
  return new Promise((resolve) => {
    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(() => resolve());
    } else {
      setTimeout(resolve, 0);
    }
  });
}

function throwIfAborted(signal?: AbortSignal) {
  if (signal?.aborted) {
    throw new DOMException(
      typeof signal.reason === 'string' ? signal.reason : VIDEO_RUN_ERROR_MESSAGES.cancelled,
      'AbortError',
    );
  }
}

/**
 * Decodes candidate frames locally inside browser using HTMLVideoElement + offscreen Canvas.
 * Separates metadata loading, video stream decoding, and seek/draw verification,
 * handles MediaError codes explicitly, guarantees non-empty decoded pixels,
 * reports stage timings & telemetry, and cleans up all resources in finally.
 */
export async function extractCandidateFramesFromVideo(
  file: File,
  options: {
    onProgress?: (p: VideoExtractionProgress) => void;
    onTelemetry?: (t: VideoExtractionTelemetry) => void;
    signal?: AbortSignal;
    sampleCount?: number;
    trimStartSec?: number;
    trimEndSec?: number;
  } = {},
): Promise<ExtractedVideoCandidates> {
  const {
    onProgress,
    onTelemetry,
    signal,
    sampleCount = VIDEO_RUN_CONFIG.sampleCandidateCount,
    trimStartSec,
    trimEndSec,
  } = options;

  const stageTimingsMs: Partial<Record<VideoProcessingStage, number>> = {};
  const tValStart = performance.now();

  onProgress?.({ percent: 3, label: 'Проверяем файл…', stage: 'file_validation' });

  const video = document.createElement('video');
  const check = validateVideoFileBasic(file, (mime) => video.canPlayType(mime));
  onTelemetry?.({ canPlayTypeResult: check.canPlayTypeResult, stageTimingsMs });
  if (!check.ok) {
    throw new VideoProcessingError({
      stage: 'file_validation',
      stopReason: check.stopReason || 'file_unreadable',
      userMessage: check.errorMessage || VIDEO_RUN_ERROR_MESSAGES.unreadable,
      technicalReason: `validateVideoFileBasic failed (mime="${file.type}", size=${file.size}, canPlay="${check.canPlayTypeResult || ''}")`,
    });
  }

  const containerCheck = await inspectVideoContainerSignature(file);
  if (
    containerCheck.detectedKind === 'non_video_binary' ||
    (!containerCheck.looksLikeContainer && file.size > 0 && file.size < 4096)
  ) {
    throw new VideoProcessingError({
      stage: 'file_validation',
      stopReason: 'file_unreadable',
      userMessage: VIDEO_RUN_ERROR_MESSAGES.fileCorrupted,
      technicalReason: `Invalid video container signature (${containerCheck.detectedKind}) for "${file.name}"`,
    });
  }
  stageTimingsMs.file_validation = Math.round(performance.now() - tValStart);

  const tInitStart = performance.now();
  onProgress?.({ percent: 6, label: 'Готовим видеоплеер…', stage: 'video_element_init' });
  const objectUrl = URL.createObjectURL(file);
  const canvas = document.createElement('canvas');
  stageTimingsMs.video_element_init = Math.round(performance.now() - tInitStart);

  try {
    throwIfAborted(signal);

    // Stage 3: Metadata loading + Stage 4: First frame decode readiness
    const tMetaStart = performance.now();
    onProgress?.({ percent: 9, label: 'Читаем параметры видео…', stage: 'metadata_load' });

    video.muted = true;
    video.playsInline = true;
    video.preload = 'auto';
    video.src = objectUrl;
    video.load();

    await new Promise<void>((resolve, reject) => {
      let settled = false;
      let metadataRecorded = false;
      const timer = window.setTimeout(() => {
        if (settled) return;
        settled = true;
        cleanup();
        reject(
          new VideoProcessingError({
            stage: metadataRecorded ? 'video_decode' : 'metadata_load',
            stopReason: 'decode_error',
            userMessage: metadataRecorded
              ? VIDEO_RUN_ERROR_MESSAGES.extractionFailed
              : VIDEO_RUN_ERROR_MESSAGES.unreadable,
            technicalReason: `Video load timeout after ${VIDEO_RUN_CONFIG.loadTimeoutMs}ms (readyState=${video.readyState}, width=${video.videoWidth}, height=${video.videoHeight})`,
          }),
        );
      }, VIDEO_RUN_CONFIG.loadTimeoutMs);

      const onAbort = () => {
        if (settled) return;
        settled = true;
        cleanup();
        reject(
          new DOMException(
            typeof signal?.reason === 'string' ? signal.reason : VIDEO_RUN_ERROR_MESSAGES.cancelled,
            'AbortError',
          ),
        );
      };

      const onMetadata = () => {
        if (settled || metadataRecorded) return;
        metadataRecorded = true;
        stageTimingsMs.metadata_load = Math.round(performance.now() - tMetaStart);
        onTelemetry?.({
          durationSec: Number.isFinite(video.duration) ? video.duration : undefined,
          videoWidth: video.videoWidth,
          videoHeight: video.videoHeight,
          videoReadyState: video.readyState,
          stageTimingsMs: { ...stageTimingsMs },
        });
        onProgress?.({ percent: 13, label: 'Декодируем видеопоток…', stage: 'video_decode' });
      };

      const onReady = () => {
        if (settled) return;
        if (!metadataRecorded && video.readyState >= 1) {
          onMetadata();
        }
        if (video.readyState >= 2 && video.videoWidth > 0 && video.videoHeight > 0) {
          settled = true;
          cleanup();
          resolve();
        }
      };

      const onError = () => {
        if (settled) return;
        settled = true;
        const errCode = video.error?.code ?? null;
        const errDesc = describeMediaError(video.error);
        onTelemetry?.({
          videoReadyState: video.readyState,
          videoErrorCode: errCode,
          videoErrorMessage: errDesc,
          stageTimingsMs: { ...stageTimingsMs },
        });
        cleanup();
        const isCodecUnsupported = errCode === 4;
        reject(
          new VideoProcessingError({
            stage: metadataRecorded ? 'video_decode' : 'metadata_load',
            stopReason: isCodecUnsupported ? 'unsupported_format' : 'decode_error',
            userMessage: isCodecUnsupported
              ? VIDEO_RUN_ERROR_MESSAGES.unsupportedFormat
              : VIDEO_RUN_ERROR_MESSAGES.fileCorrupted,
            technicalReason: `HTMLVideoElement error: ${errDesc} (readyState=${video.readyState})`,
          }),
        );
      };

      const cleanup = () => {
        window.clearTimeout(timer);
        video.removeEventListener('loadedmetadata', onMetadata);
        video.removeEventListener('loadeddata', onReady);
        video.removeEventListener('canplay', onReady);
        video.removeEventListener('error', onError);
        signal?.removeEventListener('abort', onAbort);
      };

      video.addEventListener('loadedmetadata', onMetadata);
      video.addEventListener('loadeddata', onReady);
      video.addEventListener('canplay', onReady);
      video.addEventListener('error', onError);
      signal?.addEventListener('abort', onAbort, { once: true });

      if (video.readyState >= 2 && video.videoWidth > 0) {
        onReady();
      }
    });

    throwIfAborted(signal);

    if (typeof stageTimingsMs.metadata_load !== 'number') {
      stageTimingsMs.metadata_load = Math.round(performance.now() - tMetaStart);
    }
    const tDecodeEnd = performance.now();
    stageTimingsMs.video_decode = Math.max(
      1,
      Math.round(tDecodeEnd - tMetaStart - (stageTimingsMs.metadata_load || 0)),
    );

    const durationSec = video.duration;
    const videoWidth = video.videoWidth;
    const videoHeight = video.videoHeight;

    onTelemetry?.({
      durationSec: Number.isFinite(durationSec) ? durationSec : undefined,
      videoWidth,
      videoHeight,
      videoReadyState: video.readyState,
      stageTimingsMs: { ...stageTimingsMs },
    });

    if (!Number.isFinite(durationSec) || durationSec <= 0 || videoWidth <= 0 || videoHeight <= 0) {
      throw new VideoProcessingError({
        stage: 'metadata_load',
        stopReason: 'decode_error',
        userMessage: VIDEO_RUN_ERROR_MESSAGES.fileCorrupted,
        technicalReason: `Invalid decoded metadata: duration=${durationSec}, size=${videoWidth}x${videoHeight}`,
      });
    }

    if (durationSec < VIDEO_RUN_CONFIG.minDurationSec) {
      throw new VideoProcessingError({
        stage: 'metadata_load',
        stopReason: 'too_short',
        userMessage: VIDEO_RUN_ERROR_MESSAGES.tooShort,
        technicalReason: `Video duration ${durationSec.toFixed(2)}s < minimum ${VIDEO_RUN_CONFIG.minDurationSec}s`,
      });
    }

    const tExtractStart = performance.now();
    const scale = Math.min(
      1,
      VIDEO_RUN_CONFIG.analysisMaxDim / Math.max(videoWidth, videoHeight),
    );
    const cw = Math.max(64, Math.round(videoWidth * scale));
    const ch = Math.max(64, Math.round(videoHeight * scale));
    canvas.width = cw;
    canvas.height = ch;

    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) {
      throw new VideoProcessingError({
        stage: 'frame_extraction',
        stopReason: 'insufficient_resources',
        userMessage: VIDEO_RUN_ERROR_MESSAGES.insufficientResources,
        technicalReason: 'canvas.getContext("2d") returned null',
      });
    }
    ctx.imageSmoothingEnabled = scale < 1;
    if (scale < 1) {
      ctx.imageSmoothingQuality = 'high';
    }

    const hasTrim =
      typeof trimStartSec === 'number' || typeof trimEndSec === 'number';
    if (hasTrim) {
      const reqStart = Math.max(0, trimStartSec ?? 0);
      const reqEnd = Math.min(durationSec, trimEndSec ?? durationSec);
      if (
        !Number.isFinite(reqStart) ||
        !Number.isFinite(reqEnd) ||
        reqEnd <= reqStart ||
        reqEnd - reqStart < VIDEO_RUN_CONFIG.minTrimDurationSec
      ) {
        throw new VideoProcessingError({
          stage: 'frame_extraction',
          stopReason: 'invalid_trim_range',
          userMessage: VIDEO_RUN_ERROR_MESSAGES.invalidTrimRange,
          technicalReason: `Invalid trim window [${reqStart.toFixed(2)}s, ${reqEnd.toFixed(2)}s] (min=${VIDEO_RUN_CONFIG.minTrimDurationSec}s, duration=${durationSec.toFixed(2)}s)`,
        });
      }
    }

    const timestamps = computeSampleTimestamps(durationSec, sampleCount, {
      trimStartSec,
      trimEndSec,
    });
    const effectiveTrimStart = timestamps[0] ?? 0;
    const effectiveTrimEnd = timestamps[timestamps.length - 1] ?? durationSec;
    const candidates: RgbaFrame[] = [];
    let nonEmptyFrameCount = 0;

    const waitForDecodedFrame = (targetSec: number): Promise<number> =>
      new Promise<number>((resolve, reject) => {
        let settled = false;
        const clampedTarget = Math.min(
          Math.max(0.02, targetSec),
          Math.max(0.05, durationSec - 0.04),
        );

        const timer = window.setTimeout(() => {
          if (settled) return;
          settled = true;
          cleanup();
          reject(
            new VideoProcessingError({
              stage: 'frame_extraction',
              stopReason: 'decode_error',
              userMessage: VIDEO_RUN_ERROR_MESSAGES.extractionFailed,
              technicalReason: `Seek timeout at ${clampedTarget.toFixed(2)}s (readyState=${video.readyState})`,
            }),
          );
        }, VIDEO_RUN_CONFIG.seekTimeoutMs);

        const onAbort = () => {
          if (settled) return;
          settled = true;
          cleanup();
          reject(
            new DOMException(
              typeof signal?.reason === 'string'
                ? signal.reason
                : VIDEO_RUN_ERROR_MESSAGES.cancelled,
              'AbortError',
            ),
          );
        };

        const confirmReadyAndResolve = () => {
          if (settled) return;
          const finish = () => {
            if (settled) return;
            if (video.readyState < 2 || video.videoWidth <= 0 || video.videoHeight <= 0) {
              settled = true;
              cleanup();
              reject(
                new VideoProcessingError({
                  stage: 'frame_extraction',
                  stopReason: 'decode_error',
                  userMessage: VIDEO_RUN_ERROR_MESSAGES.extractionFailed,
                  technicalReason: `Video frame not ready after seek (readyState=${video.readyState}, ${video.videoWidth}x${video.videoHeight})`,
                }),
              );
              return;
            }
            settled = true;
            cleanup();
            resolve(video.currentTime);
          };

          // Wait one animation frame after seeked so compositor flushes the decoded texture
          const raf = typeof requestAnimationFrame === 'function' ? requestAnimationFrame : (cb: () => void) => window.setTimeout(cb, 16);
          raf(() => finish());
        };

        const onSeeked = () => confirmReadyAndResolve();
        const onError = () => {
          if (settled) return;
          settled = true;
          const errCode = video.error?.code ?? null;
          const errDesc = describeMediaError(video.error);
          onTelemetry?.({ videoErrorCode: errCode, videoErrorMessage: errDesc });
          cleanup();
          reject(
            new VideoProcessingError({
              stage: 'frame_extraction',
              stopReason: 'decode_error',
              userMessage: VIDEO_RUN_ERROR_MESSAGES.extractionFailed,
              technicalReason: `Video decode error during seek: ${errDesc}`,
            }),
          );
        };

        const cleanup = () => {
          window.clearTimeout(timer);
          video.removeEventListener('seeked', onSeeked);
          video.removeEventListener('error', onError);
          signal?.removeEventListener('abort', onAbort);
        };

        video.addEventListener('seeked', onSeeked, { once: true });
        video.addEventListener('error', onError, { once: true });
        signal?.addEventListener('abort', onAbort, { once: true });

        if (Math.abs(video.currentTime - clampedTarget) < 0.015 && video.readyState >= 2) {
          confirmReadyAndResolve();
        } else {
          video.currentTime = clampedTarget;
        }
      });

    for (let i = 0; i < timestamps.length; i++) {
      throwIfAborted(signal);
      const t = timestamps[i];
      const actualTimeSec = await waitForDecodedFrame(t);
      throwIfAborted(signal);

      try {
        ctx.clearRect(0, 0, cw, ch);
        ctx.drawImage(video, 0, 0, cw, ch);
        const imgData = ctx.getImageData(0, 0, cw, ch);
        const copied = new Uint8ClampedArray(imgData.data);
        if (!isCanvasFrameNonEmpty(copied, cw, ch)) {
          throw new VideoProcessingError({
            stage: 'frame_extraction',
            stopReason: 'decode_error',
            userMessage: VIDEO_RUN_ERROR_MESSAGES.extractionFailed,
            technicalReason: `Canvas frame #${i + 1} at ${actualTimeSec.toFixed(2)}s returned empty pixels`,
          });
        }
        nonEmptyFrameCount++;
        candidates.push({
          width: cw,
          height: ch,
          rgba: copied,
          timeSec: Number.isFinite(actualTimeSec) ? actualTimeSec : t,
        });
      } catch (err) {
        if (err instanceof VideoProcessingError) throw err;
        if (isResourceExhaustionError(err)) {
          throw new VideoProcessingError({
            stage: 'frame_extraction',
            stopReason: 'insufficient_resources',
            userMessage: VIDEO_RUN_ERROR_MESSAGES.insufficientResources,
            technicalReason: `Memory error extracting frame #${i + 1}`,
            cause: err,
          });
        }
        throw new VideoProcessingError({
          stage: 'frame_extraction',
          stopReason: 'decode_error',
          userMessage: VIDEO_RUN_ERROR_MESSAGES.extractionFailed,
          technicalReason: err instanceof Error ? err.message : String(err),
          cause: err,
        });
      }

      const pct = 18 + Math.round(((i + 1) / timestamps.length) * 56);
      onProgress?.({
        percent: pct,
        label: `Извлекаем кадры движения (${i + 1} из ${timestamps.length})…`,
        stage: 'frame_extraction',
      });
      onTelemetry?.({
        extractedFrameCount: candidates.length,
        nonEmptyFrameCount,
        videoReadyState: video.readyState,
      });

      await yieldToUi();
    }

    stageTimingsMs.frame_extraction = Math.round(performance.now() - tExtractStart);
    onTelemetry?.({
      extractedFrameCount: candidates.length,
      nonEmptyFrameCount,
      stageTimingsMs: { ...stageTimingsMs },
    });

    const resEval = evaluateSourceVideoResolution(videoWidth, videoHeight);

    return {
      candidates,
      nonEmptyFrameCount,
      durationSec,
      videoWidth,
      videoHeight,
      videoReadyState: video.readyState,
      canPlayTypeResult: check.canPlayTypeResult || 'unknown',
      trimStartSec: effectiveTrimStart,
      trimEndSec: effectiveTrimEnd,
      ...(resEval.warning ? { lowResolutionWarning: resEval.warning } : {}),
      stageTimingsMs,
    };
  } finally {
    try {
      video.pause();
      video.removeAttribute('src');
      video.load();
    } catch {
      // Ignore cleanup errors
    }
    URL.revokeObjectURL(objectUrl);
    canvas.width = 0;
    canvas.height = 0;
  }
}

export interface VideoTimelineThumbnail {
  timeSec: number;
  dataUrl: string;
}

export interface VideoTimelineThumbnailsResult {
  durationSec: number;
  videoWidth: number;
  videoHeight: number;
  thumbnails: VideoTimelineThumbnail[];
}

/**
 * Extracts lightweight filmstrip thumbnails evenly spaced across `[0, durationSec]`
 * for the interactive visual video trimmer.
 */
export async function extractVideoTimelineThumbnails(
  file: Blob,
  thumbnailCount = 10,
  signal?: AbortSignal,
): Promise<VideoTimelineThumbnailsResult> {
  const objectUrl = URL.createObjectURL(file);
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.preload = 'auto';

  const canvas = document.createElement('canvas');
  try {
    await new Promise<void>((resolve, reject) => {
      let settled = false;
      const timer = window.setTimeout(() => {
        if (settled) return;
        settled = true;
        reject(new Error(VIDEO_RUN_ERROR_MESSAGES.extractionFailed));
      }, VIDEO_RUN_CONFIG.loadTimeoutMs);

      const cleanup = () => {
        window.clearTimeout(timer);
        video.removeEventListener('loadeddata', onReady);
        video.removeEventListener('error', onErr);
        signal?.removeEventListener('abort', onAbort);
      };
      const onReady = () => {
        if (settled) return;
        settled = true;
        cleanup();
        resolve();
      };
      const onErr = () => {
        if (settled) return;
        settled = true;
        cleanup();
        reject(new Error(VIDEO_RUN_ERROR_MESSAGES.extractionFailed));
      };
      const onAbort = () => {
        if (settled) return;
        settled = true;
        cleanup();
        reject(new DOMException(VIDEO_RUN_ERROR_MESSAGES.cancelled, 'AbortError'));
      };
      video.addEventListener('loadeddata', onReady);
      video.addEventListener('error', onErr);
      signal?.addEventListener('abort', onAbort, { once: true });
      video.src = objectUrl;
      video.load();
    });

    const durationSec = Number(video.duration) || 0;
    const vw = Math.max(1, video.videoWidth || 320);
    const vh = Math.max(1, video.videoHeight || 180);
    if (!Number.isFinite(durationSec) || durationSec <= 0) {
      return { durationSec: 0, videoWidth: vw, videoHeight: vh, thumbnails: [] };
    }

    const thumbH = 72;
    const thumbW = Math.max(48, Math.round((vw / vh) * thumbH));
    canvas.width = thumbW;
    canvas.height = thumbH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return { durationSec, videoWidth: vw, videoHeight: vh, thumbnails: [] };
    }

    const count = Math.max(4, Math.min(16, thumbnailCount));
    const thumbnails: VideoTimelineThumbnail[] = [];

    for (let i = 0; i < count; i++) {
      throwIfAborted(signal);
      const t = Math.min(
        Math.max(0.02, (durationSec * (i + 0.5)) / count),
        Math.max(0.03, durationSec - 0.03),
      );
      await new Promise<void>((resolve) => {
        let done = false;
        const finish = () => {
          if (done) return;
          done = true;
          window.clearTimeout(timer);
          video.removeEventListener('seeked', onSeek);
          resolve();
        };
        const timer = window.setTimeout(finish, 2500);
        const onSeek = () => {
          const raf =
            typeof requestAnimationFrame === 'function'
              ? requestAnimationFrame
              : (cb: () => void) => window.setTimeout(cb, 16);
          raf(finish);
        };
        if (Math.abs(video.currentTime - t) < 0.02 && video.readyState >= 2) {
          finish();
        } else {
          video.addEventListener('seeked', onSeek, { once: true });
          video.currentTime = t;
        }
      });

      ctx.clearRect(0, 0, thumbW, thumbH);
      ctx.drawImage(video, 0, 0, thumbW, thumbH);
      thumbnails.push({
        timeSec: Number(t.toFixed(2)),
        dataUrl: canvas.toDataURL('image/jpeg', 0.72),
      });
    }

    return {
      durationSec,
      videoWidth: vw,
      videoHeight: vh,
      thumbnails,
    };
  } finally {
    try {
      video.pause();
      video.removeAttribute('src');
      video.load();
    } catch {
      // Ignore cleanup errors
    }
    URL.revokeObjectURL(objectUrl);
    canvas.width = 0;
    canvas.height = 0;
  }
}
