import type { ExtractionDensity } from '../types/project';

export const DEFAULT_EXTRACTION_DENSITY: ExtractionDensity = 'standard';

export const VIDEO_EXTRACTION_DENSITY_PRESETS: Record<
  ExtractionDensity,
  {
    id: ExtractionDensity;
    label: string;
    hint: string;
    runTargetCount: number;
    jumpTargetCount: number;
    sampleCount: number;
  }
> = {
  less: {
    id: 'less',
    label: 'Меньше кадров',
    hint: 'До 6 ключевых фаз',
    runTargetCount: 6,
    jumpTargetCount: 5,
    sampleCount: 14,
  },
  standard: {
    id: 'standard',
    label: 'Стандартно',
    hint: '8–10 фаз для плавного бега',
    runTargetCount: 9,
    jumpTargetCount: 6,
    sampleCount: 22,
  },
  more: {
    id: 'more',
    label: 'Больше кадров',
    hint: 'До 12 фаз движения',
    runTargetCount: 12,
    jumpTargetCount: 8,
    sampleCount: 28,
  },
};

export function getExtractionTargets(
  motion: 'run' | 'jump' | 'idle' | 'fall',
  density: ExtractionDensity = DEFAULT_EXTRACTION_DENSITY,
): { targetCount: number; sampleCount: number } {
  const preset = VIDEO_EXTRACTION_DENSITY_PRESETS[density] || VIDEO_EXTRACTION_DENSITY_PRESETS.standard;
  return {
    targetCount: motion === 'run' ? preset.runTargetCount : preset.jumpTargetCount,
    sampleCount: preset.sampleCount,
  };
}

export const VIDEO_RUN_CONFIG = {
  supportedMimeTypes: ['video/mp4', 'video/webm'] as const,
  supportedExtensions: ['.mp4', '.webm', '.mov', '.m4v', '.ogg'] as const,
  maxFileSizeMb: 60,
  maxFileSizeBytes: 60 * 1024 * 1024,
  minDurationSec: 0.8,
  minTrimDurationSec: 0.8,
  recommendedMinDurationSec: 3,
  recommendedMaxDurationSec: 5,
  maxDurationSec: 45,
  preferredSampleWindowSec: 5.5,
  edgeTrimRatio: 0.08,
  targetFrameCount: 6,
  sampleCandidateCount: 12,
  analysisMaxDim: 1536,
  normalizedMaxDim: 1024,
  minRecommendedWidth: 480,
  minRecommendedHeight: 360,
  paddingRatio: 0.07,
  defaultFps: 10,
  minFps: 6,
  maxFps: 15,
  defaultBgTolerance: 48,
  minBgTolerance: 18,
  maxBgTolerance: 92,
  minUniformityRatio: 0.62,
  minDistinctFrameDiff: 0.008,
  duplicateFrameThreshold: 0.006,
  minCharacterOpaqueRatio: 0.015,
  maxCharacterOpaqueRatio: 0.9,
  maxScaleDropRatio: 0.72,
  maxCenterDriftRatio: 0.42,
  maxVerticalDriftRatio: 0.24,
  seekTimeoutMs: 6000,
  loadTimeoutMs: 12000,
} as const;

export type VideoProcessingStage =
  | 'file_validation'
  | 'video_element_init'
  | 'metadata_load'
  | 'video_decode'
  | 'frame_extraction'
  | 'frame_selection'
  | 'bg_removal'
  | 'frame_alignment'
  | 'preview_build'
  | 'save_assets';

export const VIDEO_STAGE_LABELS: Record<VideoProcessingStage, string> = {
  file_validation: '1. Проверка файла',
  video_element_init: '2. Создание видеоплеера',
  metadata_load: '3. Чтение метаданных видео',
  video_decode: '4. Декодирование видео',
  frame_extraction: '5. Извлечение кадров',
  frame_selection: '6. Выбор ключевых фаз движения',
  bg_removal: '7. Удаление фона',
  frame_alignment: '8. Выравнивание кадров',
  preview_build: '9. Формирование предпросмотра',
  save_assets: '10. Сохранение анимации',
};

export type VideoStopReason =
  | 'completed'
  | 'user_cancelled'
  | 'unsupported_format'
  | 'file_unreadable'
  | 'decode_error'
  | 'too_short'
  | 'invalid_trim_range'
  | 'too_large'
  | 'insufficient_motion'
  | 'bg_removal_failed'
  | 'clipped_or_invisible'
  | 'alignment_failed'
  | 'insufficient_resources'
  | 'save_failed'
  | 'unexpected_error';

export interface VideoProcessingDiagnostic {
  runId: string;
  startedAt: string;
  finishedAt?: string;
  currentStage: VideoProcessingStage;
  stageDurationsMs: Partial<Record<VideoProcessingStage, number>>;
  totalDurationMs?: number;
  fileName: string;
  fileType: string;
  fileSizeBytes: number;
  canPlayTypeResult?: string;
  durationSec?: number;
  videoWidth?: number;
  videoHeight?: number;
  videoReadyState?: number;
  videoErrorCode?: number | null;
  videoErrorMessage?: string | null;
  extractedFrameCount: number;
  nonEmptyFrameCount: number;
  selectedFrameCount: number;
  distinctFrameCount: number;
  averageFrameDiff?: number;
  bgRemovalSummary?: {
    detectedBgHex: string;
    isBgUniform: boolean;
    hasHeroErosion: boolean;
    hasEdgeResidue: boolean;
    avgOpaqueRatio: number;
  };
  transparencyCheckSummary?: {
    totalChecked: number;
    passedCount: number;
    failedReasons: string[];
  };
  stopReason: VideoStopReason;
  userMessage?: string;
  technicalReason?: string;
  stackTrace?: string;
}

export class VideoProcessingError extends Error {
  stage: VideoProcessingStage;
  stopReason: VideoStopReason;
  userMessage: string;
  technicalReason: string;
  cause?: unknown;

  constructor(options: {
    stage: VideoProcessingStage;
    stopReason: VideoStopReason;
    userMessage: string;
    technicalReason?: string;
    cause?: unknown;
  }) {
    super(options.userMessage);
    this.name = 'VideoProcessingError';
    this.stage = options.stage;
    this.stopReason = options.stopReason;
    this.userMessage = options.userMessage;
    this.technicalReason = options.technicalReason || options.userMessage;
    this.cause = options.cause;
  }
}

export function isResourceExhaustionError(err: unknown): boolean {
  if (!err) return false;
  if (err instanceof RangeError) return true;
  if (err instanceof DOMException && err.name === 'QuotaExceededError') return true;
  const msg = err instanceof Error ? err.message.toLowerCase() : String(err).toLowerCase();
  return (
    msg.includes('out of memory') ||
    msg.includes('allocation failed') ||
    msg.includes('quotaexceeded') ||
    msg.includes('memory limit')
  );
}

export const VIDEO_RUN_ERROR_MESSAGES = {
  unreadable: 'Не удалось открыть видео. Попробуй загрузить MP4 или WebM',
  fileCorrupted: 'Не удалось прочитать видео — возможно, файл повреждён или не является видеозаписью',
  unsupportedFormat: 'Этот формат видео не поддерживается браузером. Сохрани ролик в MP4 (H.264) или WebM',
  extractionFailed: 'Не удалось извлечь кадры из видео. Попробуй пересохранить ролик в стандартном MP4 (H.264)',
  tooShort: 'Видео слишком короткое. Попробуй создать ролик длиной 3–5 секунд',
  invalidTrimRange:
    'Выбранный фрагмент слишком короткий (меньше 0,8 секунды) или пустой — расширь границы обрезки на шкале времени.',
  tooLarge: `Видео слишком тяжёлое (больше ${VIDEO_RUN_CONFIG.maxFileSizeMb} МБ). Попробуй загрузить короткий ролик на 3–5 секунд`,
  clipped: 'Персонаж обрезан или плохо виден. Нужен кадр, в котором герой виден целиком',
  nonUniformBg: 'Фон недостаточно однотонный — не удалось отделить героя. Попробуй видео с более ровным фоном',
  alignmentFailed: 'Не удалось выровнять изображения героя. Попробуй другое видео или поправь кадры вручную',
  insufficientResources: 'Не хватило ресурсов компьютера для обработки видео. Закрой лишние вкладки или выбери файл поменьше',
  notEnoughDistinctFrames:
    'Кадры слишком похожи друг на друга — в видео почти нет заметного движения бега. Попробуй другое видео или загрузи позы вручную.',
  cancelled: 'Обработка отменена пользователем.',
  saveFailed: 'Не удалось сохранить анимацию в проект. Проверь свободное место в браузере и попробуй снова',
} as const;

export const VIDEO_RUN_WARNING_MESSAGES = {
  tooSimilar: 'Кадры слишком похожи друг на друга',
  frameShrunk: 'В одном из кадров герой стал меньше',
  bgRemainingEdges: 'Фон остался виден по краям',
  heroDrifting: 'Герой немного смещается. Попробуем выровнять его',
  heroMatchesBg: 'Цвет героя очень похож на фон — попробуй поправить чувствительность или выбрать другой цвет фона',
  sideViewChanged: 'В одном из кадров ракурс героя отличается от бокового — замени или удали этот кадр',
  appearanceChanged: 'Внешность или цвета героя заметно меняются между кадрами — замени неудачный кадр',
  lowResolution: 'Низкое разрешение исходного видео — кадры извлечены без искусственного растягивания. Для максимальной чёткости лучше загрузить видео 720p или выше.',
} as const;
