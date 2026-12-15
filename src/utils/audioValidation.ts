export interface AudioValidationResult {
  valid: boolean;
  error?: string;
  fileName: string;
  mimeType: string;
  formatLabel: 'MP3' | 'WAV' | 'OGG' | 'M4A' | 'AUDIO';
  sizeBytes: number;
  durationSec: number;
  loopSmooth: boolean;
  loopWarning?: string;
}

export const MAX_AUDIO_FILE_BYTES = 20 * 1024 * 1024; // 20 MB

export function isSupportedMusicOrSfxFile(file: Pick<File, 'name' | 'type'>): {
  supported: boolean;
  formatLabel: 'MP3' | 'WAV' | 'OGG' | 'M4A' | 'AUDIO';
} {
  const name = (file.name || '').toLowerCase();
  const mime = (file.type || '').toLowerCase();
  if (name.endsWith('.mp3') || mime === 'audio/mpeg' || mime === 'audio/mp3') {
    return { supported: true, formatLabel: 'MP3' };
  }
  if (
    name.endsWith('.wav') ||
    mime === 'audio/wav' ||
    mime === 'audio/x-wav' ||
    mime === 'audio/wave'
  ) {
    return { supported: true, formatLabel: 'WAV' };
  }
  if (
    name.endsWith('.ogg') ||
    name.endsWith('.oga') ||
    mime === 'audio/ogg' ||
    mime === 'application/ogg'
  ) {
    return { supported: true, formatLabel: 'OGG' };
  }
  if (
    name.endsWith('.m4a') ||
    mime === 'audio/mp4' ||
    mime === 'audio/x-m4a' ||
    mime === 'audio/m4a' ||
    mime === 'audio/aac'
  ) {
    return { supported: true, formatLabel: 'M4A' };
  }
  return { supported: false, formatLabel: 'AUDIO' };
}

export function formatAudioDuration(sec?: number): string {
  if (typeof sec !== 'number' || !Number.isFinite(sec) || sec <= 0) {
    return '—';
  }
  if (sec < 10) {
    return `${sec.toFixed(1)} сек`;
  }
  const total = Math.round(sec);
  const mins = Math.floor(total / 60);
  const rem = total % 60;
  return `${mins}:${String(rem).padStart(2, '0')}`;
}

export function formatAudioSize(bytes?: number): string {
  if (typeof bytes !== 'number' || !Number.isFinite(bytes) || bytes <= 0) {
    return '—';
  }
  if (bytes < 1024) return `${bytes} Б`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${Math.round(kb)} КБ`;
  return `${(kb / 1024).toFixed(1)} МБ`;
}

export function analyzeAudioLoopSmoothness(buffer: AudioBuffer): {
  loopSmooth: boolean;
  loopWarning?: string;
} {
  try {
    const channel = buffer.getChannelData(0);
    const len = channel.length;
    const sr = buffer.sampleRate || 44100;
    const windowFrames = Math.min(Math.floor(len / 4), Math.floor(sr * 0.08));
    if (windowFrames < 64) {
      return { loopSmooth: true };
    }
    let startSum = 0;
    let endSum = 0;
    for (let i = 0; i < windowFrames; i++) {
      const s = channel[i] || 0;
      const e = channel[len - 1 - i] || 0;
      startSum += s * s;
      endSum += e * e;
    }
    const startRms = Math.sqrt(startSum / windowFrames);
    const endRms = Math.sqrt(endSum / windowFrames);
    const diff = Math.abs(startRms - endRms);
    if (diff > 0.18 || (startRms < 0.004 && endRms > 0.08) || (endRms < 0.004 && startRms > 0.08)) {
      return {
        loopSmooth: false,
        loopWarning:
          'В конце трека заметна разница громкости или тишина — при повторе может быть слышен стык. Проверь повтор ниже или выключи Loop.',
      };
    }
    return { loopSmooth: true };
  } catch {
    return { loopSmooth: true };
  }
}

export async function validateUploadedAudioFile(file: File): Promise<AudioValidationResult> {
  const { supported, formatLabel } = isSupportedMusicOrSfxFile(file);
  if (!supported) {
    return {
      valid: false,
      error: 'Поддерживаются только аудиофайлы формата MP3, WAV, OGG или M4A (не загружай плагины .fmx).',
      fileName: file.name,
      mimeType: file.type || '',
      formatLabel,
      sizeBytes: file.size,
      durationSec: 0,
      loopSmooth: true,
    };
  }

  if (file.size <= 0) {
    return {
      valid: false,
      error: 'Файл пустой — в нём нет аудиоданных.',
      fileName: file.name,
      mimeType: file.type || '',
      formatLabel,
      sizeBytes: file.size,
      durationSec: 0,
      loopSmooth: true,
    };
  }

  if (file.size > MAX_AUDIO_FILE_BYTES) {
    return {
      valid: false,
      error: `Файл слишком большой (${formatAudioSize(file.size)}). Максимальный размер — 20 МБ.`,
      fileName: file.name,
      mimeType: file.type || '',
      formatLabel,
      sizeBytes: file.size,
      durationSec: 0,
      loopSmooth: true,
    };
  }

  // Decode audio bytes with WebAudio when running in browser
  if (typeof window !== 'undefined') {
    const AudioCtxCtor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (AudioCtxCtor) {
      let ctx: AudioContext | null = null;
      try {
        const arrayBuffer = await file.arrayBuffer();
        ctx = new AudioCtxCtor();
        const decoded = await ctx.decodeAudioData(arrayBuffer.slice(0));
        const fallbackMime =
          formatLabel === 'WAV'
            ? 'audio/wav'
            : formatLabel === 'OGG'
              ? 'audio/ogg'
              : formatLabel === 'M4A'
                ? 'audio/mp4'
                : 'audio/mpeg';
        if (!decoded || decoded.length === 0 || decoded.duration <= 0.03) {
          return {
            valid: false,
            error: 'В файле не обнаружена корректная звуковая дорожка.',
            fileName: file.name,
            mimeType: file.type || fallbackMime,
            formatLabel,
            sizeBytes: file.size,
            durationSec: 0,
            loopSmooth: true,
          };
        }
        const loopCheck = analyzeAudioLoopSmoothness(decoded);
        return {
          valid: true,
          fileName: file.name,
          mimeType: file.type || fallbackMime,
          formatLabel,
          sizeBytes: file.size,
          durationSec: Number(decoded.duration.toFixed(2)),
          loopSmooth: loopCheck.loopSmooth,
          loopWarning: loopCheck.loopWarning,
        };
      } catch {
        return {
          valid: false,
          error: 'Не удалось расшифровать аудиофайл. Проверь, что это настоящий MP3, WAV, OGG или M4A.',
          fileName: file.name,
          mimeType: file.type || '',
          formatLabel,
          sizeBytes: file.size,
          durationSec: 0,
          loopSmooth: true,
        };
      } finally {
        if (ctx && typeof ctx.close === 'function') {
          void ctx.close().catch(() => {});
        }
      }
    }
  }

  const fallbackMime =
    formatLabel === 'WAV'
      ? 'audio/wav'
      : formatLabel === 'OGG'
        ? 'audio/ogg'
        : formatLabel === 'M4A'
          ? 'audio/mp4'
          : 'audio/mpeg';

  return {
    valid: true,
    fileName: file.name,
    mimeType: file.type || fallbackMime,
    formatLabel,
    sizeBytes: file.size,
    durationSec: 1,
    loopSmooth: true,
  };
}
