import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Eraser,
  Move,
  RotateCcw,
  ShieldCheck,
  X,
} from 'lucide-react';
import type { CharacterPoseSlotKey, SpriteNormalizationMeta } from '../../types/project';
import {
  DEFAULT_VIRTUAL_SPRITE_SIZE,
  SPRITE_SETTINGS_LIMITS,
  computeVirtualSpriteDrawRect,
  measureHtmlImageOpaqueBounds,
  poseSlotToStateKey,
  type SpriteUploadAnalysisResult,
} from '../../utils/characterSprites';
import { soundFx } from '../../utils/soundFx';

interface SpriteNormalizationPreviewModalProps {
  isOpen: boolean;
  file: File | null;
  targetSlot: CharacterPoseSlotKey;
  slotLabel: string;
  analysis: SpriteUploadAnalysisResult | null;
  idleReferenceUrl?: string;
  idleNormMeta?: SpriteNormalizationMeta;
  virtualSize?: number;
  onCancel: () => void;
  onOpenBgRemover?: () => void;
  onConfirm: (adjustedMeta: SpriteNormalizationMeta) => void | Promise<void>;
}

export function SpriteNormalizationPreviewModal({
  isOpen,
  file,
  targetSlot,
  slotLabel,
  analysis,
  idleReferenceUrl,
  idleNormMeta,
  virtualSize = DEFAULT_VIRTUAL_SPRITE_SIZE,
  onCancel,
  onOpenBgRemover,
  onConfirm,
}: SpriteNormalizationPreviewModalProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [offsetX, setOffsetX] = useState(0);
  const [offsetY, setOffsetY] = useState(0);
  const [stateScale, setStateScale] = useState(1);
  const [showIdleGhost, setShowIdleGhost] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setOffsetX(analysis?.normalizationMeta?.offsetX ?? 0);
    setOffsetY(analysis?.normalizationMeta?.offsetY ?? 0);
    setStateScale(analysis?.normalizationMeta?.scale ?? 1);
    setSubmitting(false);
  }, [isOpen, file, analysis]);

  useEffect(() => {
    if (!isOpen || !analysis?.previewDataUrl || !canvasRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let cancelled = false;
    const spriteImg = new Image();
    const idleImg = idleReferenceUrl && targetSlot !== 'idle' ? new Image() : null;

    const drawStage = () => {
      if (cancelled) return;
      const cw = canvas.width;
      const ch = canvas.height;
      ctx.clearRect(0, 0, cw, ch);

      // Subtle checkerboard background
      const cell = 14;
      for (let y = 0; y < ch; y += cell) {
        for (let x = 0; x < cw; x += cell) {
          ctx.fillStyle = ((x / cell + y / cell) | 0) % 2 === 0 ? '#F4F8F7' : '#E7F0EE';
          ctx.fillRect(x, y, cell, cell);
        }
      }

      const boxSide = 168;
      const boxLeft = (cw - boxSide) * 0.5;
      const groundY = ch - 26;
      const boxTop = groundY - boxSide;
      const anchorX = cw * 0.5;

      // Virtual box outline
      ctx.save();
      ctx.strokeStyle = 'rgba(32, 181, 167, 0.55)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([5, 4]);
      ctx.strokeRect(boxLeft, boxTop, boxSide, boxSide);
      ctx.restore();

      // Optional Idle ghost silhouette for visual proportion check (exact parity with Idle card)
      if (showIdleGhost && idleImg && idleImg.complete && idleImg.naturalWidth > 0) {
        const idleBounds = idleNormMeta
          ? {
              x: idleNormMeta.bounds.minX,
              y: idleNormMeta.bounds.minY,
              w: idleNormMeta.bounds.width,
              h: idleNormMeta.bounds.height,
              anchorXRatio: idleNormMeta.bounds.anchorXRatio,
            }
          : measureHtmlImageOpaqueBounds(idleImg);
        const ghostRect = computeVirtualSpriteDrawRect({
          srcW: idleImg.naturalWidth,
          srcH: idleImg.naturalHeight,
          bounds: idleBounds,
          maxW: boxSide * 0.85,
          targetH: boxSide,
          anchorX,
          groundY,
          animState: 'idle',
          virtualSize,
          offsetX: idleNormMeta?.offsetX ?? 0,
          offsetY: idleNormMeta?.offsetY ?? 0,
          stateScale: idleNormMeta?.scale ?? 1,
        });
        ctx.save();
        ctx.globalAlpha = 0.28;
        ctx.imageSmoothingEnabled = idleImg.naturalWidth > 96 || idleImg.naturalHeight > 96;
        if (ctx.imageSmoothingEnabled) ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(idleImg, ghostRect.x, ghostRect.y, ghostRect.w, ghostRect.h);
        ctx.restore();
      }

      // Ground line
      ctx.strokeStyle = '#20B5A7';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(16, groundY);
      ctx.lineTo(cw - 16, groundY);
      ctx.stroke();

      // Uploaded sprite normalized into virtual box
      if (spriteImg.complete && spriteImg.naturalWidth > 0 && analysis.normalizationMeta) {
        const b = analysis.normalizationMeta.bounds;
        const rect = computeVirtualSpriteDrawRect({
          srcW: spriteImg.naturalWidth,
          srcH: spriteImg.naturalHeight,
          bounds: {
            x: b.minX,
            y: b.minY,
            w: b.width,
            h: b.height,
            anchorXRatio: b.anchorXRatio,
          },
          maxW: boxSide * 0.85,
          targetH: boxSide,
          anchorX,
          groundY,
          animState: poseSlotToStateKey(targetSlot),
          virtualSize,
          offsetX,
          offsetY,
          stateScale,
        });
        ctx.imageSmoothingEnabled = spriteImg.naturalWidth > 96 || spriteImg.naturalHeight > 96;
        if (ctx.imageSmoothingEnabled) ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(spriteImg, rect.x, rect.y, rect.w, rect.h);
      }

      // Bottom-center ground anchor marker
      ctx.fillStyle = '#0F766E';
      ctx.beginPath();
      ctx.moveTo(anchorX, groundY - 5);
      ctx.lineTo(anchorX + 5, groundY);
      ctx.lineTo(anchorX, groundY + 5);
      ctx.lineTo(anchorX - 5, groundY);
      ctx.closePath();
      ctx.fill();
    };

    spriteImg.onload = drawStage;
    spriteImg.src = analysis.previewDataUrl;
    if (idleImg && idleReferenceUrl) {
      idleImg.onload = drawStage;
      idleImg.src = idleReferenceUrl;
    }

    return () => {
      cancelled = true;
    };
  }, [
    isOpen,
    analysis,
    idleReferenceUrl,
    idleNormMeta,
    targetSlot,
    virtualSize,
    offsetX,
    offsetY,
    stateScale,
    showIdleGhost,
  ]);

  if (!isOpen || !file || !analysis) return null;

  const meta = analysis.normalizationMeta;
  const handleConfirmClick = async () => {
    if (!meta || submitting) return;
    setSubmitting(true);
    try {
      await onConfirm({
        ...meta,
        offsetX,
        offsetY,
        scale: stateScale,
        updatedAt: new Date().toISOString(),
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#13262C]/60 backdrop-blur-[2px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`Предпросмотр нормализации спрайта ${slotLabel}`}
      data-testid="sprite-normalization-preview-modal"
    >
      <div className="w-full max-w-2xl rounded-3xl bg-white border border-[#DFE9E7] shadow-2xl overflow-hidden max-h-[92vh] flex flex-col">
        <div className="px-5 py-4 bg-[#F4F8F7] border-b border-[#DFE9E7] flex items-center justify-between gap-3">
          <div>
            <h3 className="font-display font-extrabold text-sm sm:text-base text-[#263D45]">
              Предпросмотр спрайта: {slotLabel}
            </h3>
            <p className="text-xs text-[#667D82]">
              Проверь положение героя в единой рамке {virtualSize}×{virtualSize} и опору на землю перед сохранением.
            </p>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Закрыть предпросмотр"
            className="p-2 rounded-xl hover:bg-black/5 text-[#667D82] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
          {/* Left: Virtual Container Preview Canvas */}
          <div className="md:col-span-6 space-y-2.5">
            <div className="rounded-2xl border border-[#DFE9E7] bg-[#F8FBFA] p-3 flex flex-col items-center">
              <canvas
                ref={canvasRef}
                width={256}
                height={228}
                className="w-full max-w-[256px] rounded-xl border border-[#DFE9E7]"
              />
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2 w-full text-[11px] text-[#4C656C]">
                <span>Ромб снизу — точка опоры ног</span>
                {idleReferenceUrl && targetSlot !== 'idle' && (
                  <label className="inline-flex items-center gap-1.5 font-bold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={showIdleGhost}
                      onChange={(e) => setShowIdleGhost(e.target.checked)}
                      className="accent-[#20B5A7]"
                    />
                    <span>Сравнить с Idle</span>
                  </label>
                )}
              </div>
            </div>
          </div>

          {/* Right: Validation info + Non-destructive alignment controls */}
          <div className="md:col-span-6 space-y-3 text-xs">
            <div className="p-3 rounded-2xl bg-[#EAF8F6] border border-[#20B5A7]/35 space-y-1">
              <div className="font-extrabold text-[#168E86] flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4" />
                <span>Файл проверен ({analysis.naturalWidth}×{analysis.naturalHeight} px)</span>
              </div>
              <p className="text-[11px] text-[#264D53] leading-relaxed">
                Исходное изображение сохраняется без обрезки и сжатия. Пропорции тела сохраняются автоматически.
              </p>
              {meta && (
                <div className="text-[11px] text-[#4C656C] tabular-nums">
                  Силуэт: {meta.bounds.width}×{meta.bounds.height} px · Виртуальный контейнер: {virtualSize}×{virtualSize}
                </div>
              )}
            </div>

            {analysis.technicalCheck.scaleWarning && (
              <div className="p-2.5 rounded-xl bg-[#FFF8E6] border border-[#F3C54A] text-[11px] text-[#6E5109] flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 text-[#D98B14] mt-0.5" />
                <span>{analysis.technicalCheck.scaleWarning}</span>
              </div>
            )}

            {analysis.needsBgRemoval && onOpenBgRemover && (
              <div className="p-2.5 rounded-xl bg-[#F8F5FD] border border-[#9679DD]/40 space-y-2">
                <div className="text-[11px] font-bold text-[#5B40A6]">
                  У файла непрозрачный фон — его можно очистить прямо сейчас.
                </div>
                <button
                  type="button"
                  onClick={onOpenBgRemover}
                  className="px-3 py-1.5 rounded-lg bg-[#9679DD] text-white font-bold text-[11px] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Eraser className="w-3.5 h-3.5" />
                  <span>Убрать белый фон</span>
                </button>
              </div>
            )}

            <div className="p-3 rounded-2xl bg-[#F8FBFA] border border-[#DFE9E7] space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="font-extrabold text-[#263D45] inline-flex items-center gap-1.5">
                  <Move className="w-3.5 h-3.5 text-[#20B5A7]" />
                  <span>Подгонка положения (необязательно)</span>
                </span>
                <button
                  type="button"
                  onClick={() => {
                    soundFx.playClick();
                    setOffsetX(0);
                    setOffsetY(0);
                    setStateScale(1);
                  }}
                  className="text-[11px] font-bold text-[#168E86] hover:underline inline-flex items-center gap-1 cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Сбросить</span>
                </button>
              </div>

              <label className="block space-y-1">
                <div className="flex justify-between text-[11px] font-bold text-[#263D45] tabular-nums">
                  <span>Смещение по горизонтали (X)</span>
                  <span className="text-[#168E86]">{offsetX > 0 ? `+${offsetX}` : offsetX} px</span>
                </div>
                <input
                  type="range"
                  min={SPRITE_SETTINGS_LIMITS.minOffset}
                  max={SPRITE_SETTINGS_LIMITS.maxOffset}
                  step={1}
                  value={offsetX}
                  onChange={(e) => setOffsetX(Number(e.target.value))}
                  className="w-full accent-[#20B5A7]"
                />
              </label>

              <label className="block space-y-1">
                <div className="flex justify-between text-[11px] font-bold text-[#263D45] tabular-nums">
                  <span>Смещение по вертикали (Y)</span>
                  <span className="text-[#168E86]">{offsetY > 0 ? `+${offsetY}` : offsetY} px</span>
                </div>
                <input
                  type="range"
                  min={SPRITE_SETTINGS_LIMITS.minOffset}
                  max={SPRITE_SETTINGS_LIMITS.maxOffset}
                  step={1}
                  value={offsetY}
                  onChange={(e) => setOffsetY(Number(e.target.value))}
                  className="w-full accent-[#20B5A7]"
                />
              </label>

              <label className="block space-y-1">
                <div className="flex justify-between text-[11px] font-bold text-[#263D45] tabular-nums">
                  <span>Точный размер этой позы</span>
                  <span className="text-[#6E52B8]">{Math.round(stateScale * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={SPRITE_SETTINGS_LIMITS.minStateScale}
                  max={SPRITE_SETTINGS_LIMITS.maxStateScale}
                  step={0.05}
                  value={stateScale}
                  onChange={(e) => setStateScale(Number(e.target.value))}
                  className="w-full accent-[#9679DD]"
                />
              </label>
            </div>
          </div>
        </div>

        <div className="px-5 py-3.5 bg-[#F8FBFA] border-t border-[#DFE9E7] flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] text-[#667D82]">
            При отмене прежний спрайт героя останется без изменений.
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onCancel}
              className="min-h-[40px] px-4 py-2 rounded-xl border border-[#DFE9E7] bg-white hover:bg-[#F4F8F7] text-xs font-bold text-[#263D45] cursor-pointer"
            >
              Отмена
            </button>
            <button
              type="button"
              onClick={handleConfirmClick}
              disabled={!analysis.passed || submitting}
              data-testid="confirm-sprite-normalization"
              className="min-h-[40px] px-4 py-2 rounded-xl bg-[#20B5A7] hover:bg-[#168E86] disabled:opacity-50 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Check className="w-4 h-4" />
              <span>Сохранить в игру</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
