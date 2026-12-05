import { useEffect, useRef, useState, type RefObject } from 'react';
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Pause,
  Play,
  RotateCcw,
  Scissors,
  Sparkles,
} from 'lucide-react';
import { soundFx } from '../../../utils/soundFx';
import type { ExtractionDensity } from '../../../types/project';
import { extractVideoTimelineThumbnails, type VideoTimelineThumbnail } from '../../../utils/videoFrameExtractor';
import {
  DEFAULT_EXTRACTION_DENSITY,
  VIDEO_EXTRACTION_DENSITY_PRESETS,
  VIDEO_RUN_CONFIG,
} from '../../../utils/videoRunConfig';
import { applyQuickTrim, clampTrimWindow } from '../../../utils/videoTrimSession';

function formatSec(sec: number): string {
  return `${Math.max(0, sec).toFixed(2).replace('.', ',')} с`;
}

export interface VisualVideoTrimmerProps {
  sourceVideoFile: File | null;
  sourceVideoUrl: string;
  videoDurationSec: number;
  trimStartSec: number;
  trimEndSec: number;
  extractionDensity: ExtractionDensity;
  hasExistingFrames: boolean;
  isExtracting: boolean;
  progressPercent: number;
  progressLabel: string;
  playerVideoRef: RefObject<HTMLVideoElement | null>;
  motionLabel: string;
  onVideoLoadedMetadata: (durationSec: number) => void;
  onTrimChange: (startSec: number, endSec: number) => void;
  onDensityChange: (density: ExtractionDensity) => void;
  onConfirmExtract: () => void;
  onCancelExtract: () => void;
}

export function VisualVideoTrimmer({
  sourceVideoFile,
  sourceVideoUrl,
  videoDurationSec,
  trimStartSec,
  trimEndSec,
  extractionDensity = DEFAULT_EXTRACTION_DENSITY,
  hasExistingFrames,
  isExtracting,
  progressPercent,
  progressLabel,
  playerVideoRef,
  motionLabel,
  onVideoLoadedMetadata,
  onTrimChange,
  onDensityChange,
  onConfirmExtract,
  onCancelExtract,
}: VisualVideoTrimmerProps) {
  const trackRef = useRef<HTMLDivElement>(null);
  const [draggingHandle, setDraggingHandle] = useState<'start' | 'end' | null>(null);
  const [isPlayingFragment, setIsPlayingFragment] = useState(false);
  const [currentPlaySec, setCurrentPlaySec] = useState<number>(trimStartSec);
  const [thumbnails, setThumbnails] = useState<VideoTimelineThumbnail[]>([]);
  const [loadingThumbs, setLoadingThumbs] = useState(false);
  const [confirmReextractOpen, setConfirmReextractOpen] = useState(false);

  const trimEval = clampTrimWindow(
    videoDurationSec,
    trimStartSec,
    trimEndSec,
    VIDEO_RUN_CONFIG.minTrimDurationSec,
  );

  // Extract visual filmstrip thumbnails across the whole uploaded video
  useEffect(() => {
    if (!sourceVideoFile) {
      setThumbnails([]);
      return;
    }
    const ctrl = new AbortController();
    setLoadingThumbs(true);
    extractVideoTimelineThumbnails(sourceVideoFile, 10, ctrl.signal)
      .then((res) => {
        if (ctrl.signal.aborted) return;
        setThumbnails(res.thumbnails);
        if (res.durationSec > 0 && videoDurationSec <= 0) {
          onVideoLoadedMetadata(res.durationSec);
        }
      })
      .catch(() => {
        if (!ctrl.signal.aborted) setThumbnails([]);
      })
      .finally(() => {
        if (!ctrl.signal.aborted) setLoadingThumbs(false);
      });

    return () => {
      ctrl.abort('unmount');
    };
    // Intentionally re-run only when sourceVideoFile changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sourceVideoFile]);

  // Keep player strictly clamped within [trimStartSec, trimEndSec] while previewing fragment
  useEffect(() => {
    const v = playerVideoRef.current;
    if (!v) return;
    const handleTimeUpdate = () => {
      setCurrentPlaySec(v.currentTime || 0);
      if (isPlayingFragment && trimEval.endSec > 0 && v.currentTime >= trimEval.endSec) {
        v.pause();
        v.currentTime = trimEval.startSec;
        setIsPlayingFragment(false);
      }
    };
    v.addEventListener('timeupdate', handleTimeUpdate);
    return () => v.removeEventListener('timeupdate', handleTimeUpdate);
  }, [playerVideoRef, isPlayingFragment, trimEval.startSec, trimEval.endSec]);

  const seekVideoToPreview = (targetSec: number) => {
    const v = playerVideoRef.current;
    if (!v || videoDurationSec <= 0) return;
    const safeSec = Math.max(0, Math.min(videoDurationSec - 0.02, targetSec));
    try {
      v.pause();
      setIsPlayingFragment(false);
      v.currentTime = safeSec;
      setCurrentPlaySec(safeSec);
    } catch {
      // Ignore seek before metadata
    }
  };

  // Dragging handles along the filmstrip timeline
  useEffect(() => {
    if (!draggingHandle) return;
    const minGap = 0.2;
    const updateFromClientX = (clientX: number) => {
      const track = trackRef.current;
      if (!track || videoDurationSec <= 0) return;
      const rect = track.getBoundingClientRect();
      const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
      const sec = Number((ratio * videoDurationSec).toFixed(2));
      if (draggingHandle === 'start') {
        const nextStart = Math.min(sec, Math.max(0, trimEndSec - minGap));
        onTrimChange(nextStart, trimEndSec);
        seekVideoToPreview(nextStart);
      } else {
        const nextEnd = Math.max(sec, Math.min(videoDurationSec, trimStartSec + minGap));
        onTrimChange(trimStartSec, nextEnd);
        seekVideoToPreview(nextEnd);
      }
    };

    const onPointerMove = (e: PointerEvent) => updateFromClientX(e.clientX);
    const onPointerUp = () => setDraggingHandle(null);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draggingHandle, videoDurationSec, trimStartSec, trimEndSec]);

  const dur = videoDurationSec;
  const startPct = dur > 0 ? Math.max(0, Math.min(100, (trimEval.startSec / dur) * 100)) : 0;
  const endPct = dur > 0 ? Math.max(startPct, Math.min(100, (trimEval.endSec / dur) * 100)) : 100;
  const playheadPct =
    dur > 0 ? Math.max(0, Math.min(100, (currentPlaySec / dur) * 100)) : startPct;

  const stepBoundary = (side: 'start' | 'end', deltaSec: number) => {
    if (dur <= 0) return;
    soundFx.playClick();
    const minGap = 0.2;
    if (side === 'start') {
      const next = Number(
        Math.max(0, Math.min(trimEval.endSec - minGap, trimEval.startSec + deltaSec)).toFixed(2),
      );
      onTrimChange(next, trimEval.endSec);
      seekVideoToPreview(next);
    } else {
      const next = Number(
        Math.min(dur, Math.max(trimEval.startSec + minGap, trimEval.endSec + deltaSec)).toFixed(2),
      );
      onTrimChange(trimEval.startSec, next);
      seekVideoToPreview(next);
    }
  };

  const handleTogglePlayFragment = () => {
    const v = playerVideoRef.current;
    if (!v || !trimEval.isValid) return;
    soundFx.playClick();
    if (isPlayingFragment) {
      v.pause();
      setIsPlayingFragment(false);
      return;
    }
    v.currentTime = trimEval.startSec;
    setIsPlayingFragment(true);
    void v.play().catch(() => {
      setIsPlayingFragment(false);
    });
  };

  return (
    <div className="rounded-3xl border-2 border-[#20B5A7]/40 bg-white p-4 sm:p-5 space-y-5">
      {/* Шаг 1. Выбери нужный фрагмент */}
      <div className="rounded-2xl border border-[#DFE9E7] bg-[#F8FBFA] p-4 space-y-4">
        <div className="space-y-1">
          <div className="text-sm font-extrabold text-[#263D45] inline-flex items-center gap-1.5">
            <Scissors className="w-4 h-4 text-[#20B5A7]" />
            <span>Шаг 1. Выбери нужный фрагмент для «{motionLabel}»</span>
          </div>
          <p className="text-xs text-[#667D82]">
            Подвинь ручки на ленте ниже, чтобы осталось только само движение без пауз и логотипов.
          </p>
        </div>

        {/* Visual Filmstrip Timeline Track with Dimmed Cut-Off Ends + Draggable Handles */}
        {dur > 0 && (
          <div className="space-y-3">
            <div className="flex items-center justify-between text-[11px] font-bold text-[#667D82]">
              <span>Лента кадров всего видео (потяни левую и правую ручки):</span>
              {loadingThumbs && <span>Готовим миниатюры…</span>}
            </div>

            <div
              ref={trackRef}
              className="relative h-16 rounded-2xl bg-[#19282D] border border-[#DFE9E7] select-none touch-none overflow-hidden"
            >
              {/* Filmstrip Thumbnails */}
              <div className="absolute inset-0 flex">
                {thumbnails.length > 0 ? (
                  thumbnails.map((thumb, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() => seekVideoToPreview(thumb.timeSec)}
                      title={`${formatSec(thumb.timeSec)}`}
                      className="flex-1 h-full overflow-hidden border-r border-white/10 last:border-r-0 cursor-pointer"
                    >
                      <img
                        src={thumb.dataUrl}
                        alt={`Кадр ${i + 1}`}
                        className="w-full h-full object-cover pointer-events-none"
                      />
                    </button>
                  ))
                ) : (
                  <div className="w-full h-full bg-gradient-to-r from-[#23373E] via-[#2C444D] to-[#23373E]" />
                )}
              </div>

              {/* Dimmed Left Cut-Off Zone */}
              {startPct > 0 && (
                <div
                  aria-hidden="true"
                  className="absolute top-0 bottom-0 left-0 bg-[#0D161A]/75 pointer-events-none"
                  style={{ width: `${startPct}%` }}
                />
              )}

              {/* Dimmed Right Cut-Off Zone */}
              {endPct < 100 && (
                <div
                  aria-hidden="true"
                  className="absolute top-0 bottom-0 right-0 bg-[#0D161A]/75 pointer-events-none"
                  style={{ width: `${Math.max(0, 100 - endPct)}%` }}
                />
              )}

              {/* Highlighted Kept Selection Window */}
              <div
                className="absolute top-0 bottom-0 border-y-[3px] border-[#20B5A7] bg-[#20B5A7]/10 pointer-events-none"
                style={{
                  left: `${startPct}%`,
                  width: `${Math.max(2, endPct - startPct)}%`,
                }}
              />

              {/* Live Playhead Indicator */}
              <div
                aria-hidden="true"
                className="absolute top-0 bottom-0 w-0.5 bg-[#F3C54A] pointer-events-none"
                style={{ left: `${playheadPct}%` }}
              />

              {/* Start Handle */}
              <button
                type="button"
                aria-label="Начало фрагмента"
                onPointerDown={(e) => {
                  e.preventDefault();
                  setDraggingHandle('start');
                }}
                className="absolute top-0 bottom-0 -ml-2.5 w-5 rounded-lg bg-[#20B5A7] hover:bg-[#168E86] text-white flex items-center justify-center shadow-md cursor-ew-resize z-10"
                style={{ left: `${startPct}%` }}
              >
                <span className="w-0.5 h-6 bg-white rounded-full" />
              </button>

              {/* End Handle */}
              <button
                type="button"
                aria-label="Конец фрагмента"
                onPointerDown={(e) => {
                  e.preventDefault();
                  setDraggingHandle('end');
                }}
                className="absolute top-0 bottom-0 -ml-2.5 w-5 rounded-lg bg-[#9679DD] hover:bg-[#7D60C5] text-white flex items-center justify-center shadow-md cursor-ew-resize z-10"
                style={{ left: `${endPct}%` }}
              >
                <span className="w-0.5 h-6 bg-white rounded-full" />
              </button>
            </div>

            {/* Numeric Summary */}
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-xl border border-[#DFE9E7] bg-white p-2">
                <div className="text-[10px] font-bold text-[#667D82] uppercase">Начало</div>
                <div className="text-sm font-extrabold text-[#168E86] tabular-nums">
                  {formatSec(trimEval.startSec)}
                </div>
              </div>
              <div className="rounded-xl border border-[#DFE9E7] bg-white p-2">
                <div className="text-[10px] font-bold text-[#667D82] uppercase">Конец</div>
                <div className="text-sm font-extrabold text-[#6E52B8] tabular-nums">
                  {formatSec(trimEval.endSec)}
                </div>
              </div>
              <div
                className={`rounded-xl border p-2 ${
                  trimEval.isValid
                    ? 'border-[#20B5A7]/40 bg-[#EAF8F6]'
                    : 'border-[#E05232]/50 bg-[#FFF4F1]'
                }`}
              >
                <div className="text-[10px] font-bold text-[#667D82] uppercase">Длительность</div>
                <div
                  className={`text-sm font-extrabold tabular-nums ${
                    trimEval.isValid ? 'text-[#263D45]' : 'text-[#B54325]'
                  }`}
                >
                  {formatSec(trimEval.selectedDurationSec)}
                </div>
              </div>
            </div>

            {/* Accessible Range Sliders synced to live seek */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[11px] font-bold text-[#4C656C] tabular-nums">
              <label className="space-y-1">
                <span>Начало: {formatSec(trimEval.startSec)}</span>
                <input
                  type="range"
                  min={0}
                  max={Math.max(0.2, Number((dur - 0.2).toFixed(2)))}
                  step={0.05}
                  value={trimEval.startSec}
                  onChange={(e) => {
                    const nextStart = Math.min(Number(e.target.value), Math.max(0, trimEndSec - 0.2));
                    onTrimChange(nextStart, trimEndSec);
                    seekVideoToPreview(nextStart);
                  }}
                  className="w-full accent-[#20B5A7]"
                />
              </label>
              <label className="space-y-1">
                <span>Конец: {formatSec(trimEval.endSec)}</span>
                <input
                  type="range"
                  min={0.2}
                  max={Number(dur.toFixed(2))}
                  step={0.05}
                  value={trimEval.endSec}
                  onChange={(e) => {
                    const nextEnd = Math.max(Number(e.target.value), trimStartSec + 0.2);
                    onTrimChange(trimStartSec, nextEnd);
                    seekVideoToPreview(nextEnd);
                  }}
                  className="w-full accent-[#9679DD]"
                />
              </label>
            </div>

            {/* Fine boundary frame-stepping */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div className="rounded-xl border border-[#DFE9E7] bg-white p-2.5 flex items-center justify-between gap-2">
                <span className="text-[11px] font-extrabold text-[#168E86]">Точный сдвиг начала</span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    aria-label="Сдвинуть начало назад на кадр"
                    onClick={() => stepBoundary('start', -0.05)}
                    className="w-7 h-7 rounded-lg bg-[#F8FBFA] border border-[#DFE9E7] hover:border-[#20B5A7] flex items-center justify-center cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    aria-label="Сдвинуть начало вперёд на кадр"
                    onClick={() => stepBoundary('start', 0.05)}
                    className="w-7 h-7 rounded-lg bg-[#F8FBFA] border border-[#DFE9E7] hover:border-[#20B5A7] flex items-center justify-center cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="rounded-xl border border-[#DFE9E7] bg-white p-2.5 flex items-center justify-between gap-2">
                <span className="text-[11px] font-extrabold text-[#6E52B8]">Точный сдвиг конца</span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    aria-label="Сдвинуть конец назад на кадр"
                    onClick={() => stepBoundary('end', -0.05)}
                    className="w-7 h-7 rounded-lg bg-[#F8FBFA] border border-[#DFE9E7] hover:border-[#9679DD] flex items-center justify-center cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    aria-label="Сдвинуть конец вперёд на кадр"
                    onClick={() => stepBoundary('end', 0.05)}
                    className="w-7 h-7 rounded-lg bg-[#F8FBFA] border border-[#DFE9E7] hover:border-[#9679DD] flex items-center justify-center cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>

            {/* Secondary Quick Trim Helpers */}
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'cut_end_0_3', label: 'Убрать концовку с логотипом (-0,3 сек)' },
                  { id: 'cut_end_0_5', label: 'Убрать последние 0,5 секунды' },
                  { id: 'cut_end_1', label: 'Убрать последнюю 1 секунду' },
                  { id: 'cut_start_0_5', label: 'Убрать первые 0,5 сек' },
                ] as const
              ).map((btn) => (
                <button
                  key={btn.id}
                  type="button"
                  onClick={() => {
                    soundFx.playClick();
                    const next = applyQuickTrim(dur, trimStartSec, trimEndSec, btn.id);
                    onTrimChange(next.startSec, next.endSec);
                  }}
                  className={`min-h-[32px] px-2.5 py-1 rounded-lg border text-[11px] font-bold cursor-pointer whitespace-nowrap shrink-0 ${
                    btn.id === 'cut_end_0_3'
                      ? 'border-[#9679DD]/50 bg-[#F8F5FD] hover:border-[#9679DD] text-[#43346D]'
                      : 'border-[#DFE9E7] bg-white hover:border-[#20B5A7] text-[#263D45]'
                  }`}
                >
                  {btn.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {!trimEval.isValid && dur > 0 && (
          <div className="rounded-xl bg-[#FFF4F1] border border-[#E05232]/50 p-2.5 text-xs font-bold text-[#7E2D18] flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-[#E05232] shrink-0" />
            <span>{trimEval.errorMessage}</span>
          </div>
        )}
      </div>

      {/* Шаг 2. Посмотри результат */}
      <div className="rounded-2xl border border-[#20B5A7]/30 bg-[#F9FDFC] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-sm font-extrabold text-[#168E86]">
            Шаг 2. Посмотри результат (выбранный фрагмент)
          </div>
          {dur > 0 && (
            <div className="flex flex-wrap items-center gap-3 text-[11px] font-bold text-[#4C656C] tabular-nums">
              <span>Текущая позиция: {formatSec(currentPlaySec)}</span>
              <span>Всего в видео: {formatSec(dur)}</span>
            </div>
          )}
        </div>

        <video
          ref={playerVideoRef}
          src={sourceVideoUrl}
          controls
          muted
          playsInline
          onLoadedMetadata={(e) => {
            const vd = e.currentTarget.duration;
            if (Number.isFinite(vd) && vd > 0) {
              onVideoLoadedMetadata(vd);
            }
          }}
          onPause={() => setIsPlayingFragment(false)}
          className="w-full max-h-72 rounded-2xl bg-[#101C20] object-contain border border-[#DFE9E7]"
        />

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={!trimEval.isValid || isExtracting}
            onClick={handleTogglePlayFragment}
            className="min-h-[42px] px-4 py-2 rounded-xl bg-white border border-[#20B5A7] hover:bg-[#EAF8F6] disabled:opacity-45 text-xs font-extrabold text-[#168E86] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
          >
            {isPlayingFragment ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
            <span>
              {isPlayingFragment ? 'Остановить фрагмент' : 'Воспроизвести выбранный фрагмент'}
            </span>
          </button>

          {dur > 0 && (
            <button
              type="button"
              disabled={isExtracting}
              onClick={() => {
                soundFx.playClick();
                const reset = applyQuickTrim(dur, trimStartSec, trimEndSec, 'reset');
                onTrimChange(reset.startSec, reset.endSec);
                seekVideoToPreview(reset.startSec);
              }}
              className="min-h-[42px] px-3.5 py-2 rounded-xl bg-white border border-[#DFE9E7] hover:border-[#20B5A7] text-xs font-bold text-[#4C656C] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Сбросить обрезку</span>
            </button>
          )}
        </div>
      </div>

      {/* Шаг 3. Извлеки кадры */}
      {isExtracting ? (
        <div className="space-y-2 pt-2 border-t border-[#EDF3F2]">
          <div className="flex items-center justify-between text-xs font-extrabold text-[#168E86]">
            <span className="inline-flex items-center gap-1.5">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>{progressLabel || 'Извлекаем кадры…'}</span>
            </span>
            <span className="tabular-nums">{progressPercent}%</span>
          </div>
          <div className="h-3 rounded-full bg-[#DFE9E7] overflow-hidden">
            <div
              className="h-full bg-[#20B5A7] transition-all duration-200"
              style={{ width: `${Math.max(4, progressPercent)}%` }}
            />
          </div>
          <button
            type="button"
            onClick={onCancelExtract}
            className="min-h-[36px] px-3 py-1 rounded-lg border border-[#E05232]/50 text-xs font-bold text-[#B54325] cursor-pointer"
          >
            Отменить
          </button>
        </div>
      ) : (
        <div className="rounded-2xl bg-[#F8F5FD] border border-[#9679DD]/35 p-4 space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-0.5">
              <div className="text-sm font-extrabold text-[#43346D]">
                Шаг 3. Извлеки кадры
              </div>
              <span className="text-xs text-[#4C656C]">
                Кадры извлекутся только из выбранного участка [{formatSec(trimEval.startSec)} — {formatSec(trimEval.endSec)}].
              </span>
            </div>

            <button
              type="button"
              disabled={!sourceVideoFile || (dur > 0 && !trimEval.isValid)}
              onClick={() => {
                soundFx.playClick();
                if (hasExistingFrames) {
                  setConfirmReextractOpen(true);
                } else {
                  onConfirmExtract();
                }
              }}
              className="min-h-[46px] px-6 py-2.5 rounded-xl bg-[#9679DD] hover:bg-[#7D60C5] disabled:opacity-45 text-white text-sm font-extrabold inline-flex items-center gap-2 cursor-pointer shadow-sm whitespace-nowrap shrink-0"
            >
              <Sparkles className="w-4 h-4" />
              <span>
                {hasExistingFrames
                  ? 'Переизвлечь кадры'
                  : 'Извлечь кадры из выбранного фрагмента'}
              </span>
            </button>
          </div>

          {/* Плотность нарезки (Меньше кадров / Стандартно / Больше кадров) */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#9679DD]/20">
            <span className="text-xs font-extrabold text-[#43346D]">
              Количество кадров при нарезке:
            </span>
            <div className="inline-flex flex-wrap gap-1.5" role="radiogroup" aria-label="Плотность извлечения кадров">
              {(['less', 'standard', 'more'] as const).map((presetKey) => {
                const preset = VIDEO_EXTRACTION_DENSITY_PRESETS[presetKey];
                const active = extractionDensity === presetKey;
                return (
                  <button
                    key={presetKey}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => {
                      soundFx.playClick();
                      onDensityChange(presetKey);
                    }}
                    className={`min-h-[34px] px-3 py-1 rounded-xl border text-xs font-bold cursor-pointer transition-colors ${
                      active
                        ? 'bg-[#6E52B8] border-[#6E52B8] text-white shadow-xs'
                        : 'bg-white border-[#D6CCE9] text-[#43346D] hover:border-[#9679DD]'
                    }`}
                  >
                    <span>{preset.label}</span>
                    <span className={`ml-1.5 text-[10px] font-semibold ${active ? 'text-white/85' : 'text-[#667D82]'}`}>
                      ({preset.hint})
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {confirmReextractOpen && hasExistingFrames && (
            <div className="p-3.5 rounded-xl bg-[#FFF9E8] border border-[#F3C54A] space-y-2.5">
              <div className="flex items-start gap-2 text-xs text-[#6E5109]">
                <AlertTriangle className="w-4 h-4 text-[#D99B16] shrink-0 mt-0.5" />
                <span>
                  Прежний набор кадров будет заменён новым с плотностью «
                  {VIDEO_EXTRACTION_DENSITY_PRESETS[extractionDensity].label}». Загружать видео повторно не нужно. Продолжить?
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    soundFx.playClick();
                    setConfirmReextractOpen(false);
                    onConfirmExtract();
                  }}
                  className="min-h-[36px] px-4 py-1.5 rounded-xl bg-[#6E52B8] hover:bg-[#5D42A3] text-white text-xs font-extrabold cursor-pointer"
                >
                  Переизвлечь и заменить
                </button>
                <button
                  type="button"
                  onClick={() => {
                    soundFx.playClick();
                    setConfirmReextractOpen(false);
                  }}
                  className="min-h-[36px] px-3.5 py-1.5 rounded-xl bg-white border border-[#DFE9E7] text-xs font-bold text-[#4C656C] cursor-pointer"
                >
                  Отмена
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
