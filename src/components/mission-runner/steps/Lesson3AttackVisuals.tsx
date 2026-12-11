import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Play,
  RefreshCw,
  Square,
  X,
} from 'lucide-react';
import type { LocomotionProfile, SpriteNormalizationMeta } from '../../../types/project';
import locomotionBipedUrl from '../../../assets/images/locomotion_biped_hero_1796992661348.jpg';
import locomotionQuadrupedUrl from '../../../assets/images/locomotion_quadruped_hero_1796992660893.jpg';
import locomotionFlyingUrl from '../../../assets/images/locomotion_flying_hero_1796992661903.jpg';
import locomotionCrawlingUrl from '../../../assets/images/locomotion_crawling_hero_1796992662445.jpg';
import locomotionHoveringUrl from '../../../assets/images/locomotion_hovering_hero_1796992662358.jpg';
import locomotionCustomUrl from '../../../assets/images/locomotion_custom_hero_1796992663309.jpg';
import {
  DEFAULT_VIRTUAL_SPRITE_SIZE,
  computeOpaqueBoundsFromRgba,
  computeVirtualSpriteDrawRect,
} from '../../../utils/characterSprites';
import { soundFx } from '../../../utils/soundFx';

const LOCOMOTION_IMAGE_MAP: Record<LocomotionProfile, { src: string; alt: string }> = {
  biped: {
    src: locomotionBipedUrl,
    alt: 'Пример героя на двух ногах',
  },
  quadruped: {
    src: locomotionQuadrupedUrl,
    alt: 'Пример героя на четырёх лапах',
  },
  flying: {
    src: locomotionFlyingUrl,
    alt: 'Пример летающего героя на крыльях',
  },
  crawling: {
    src: locomotionCrawlingUrl,
    alt: 'Пример ползающего героя',
  },
  serpentine: {
    src: locomotionCrawlingUrl,
    alt: 'Пример ползающего героя',
  },
  hovering: {
    src: locomotionHoveringUrl,
    alt: 'Пример парящего в воздухе героя',
  },
  custom: {
    src: locomotionCustomUrl,
    alt: 'Пример героя с особенным способом движения',
  },
};

export function LocomotionThumbnail({
  profile,
  active,
}: {
  profile: LocomotionProfile;
  active?: boolean;
}) {
  const [failed, setFailed] = useState(false);
  const spec = LOCOMOTION_IMAGE_MAP[profile] ?? LOCOMOTION_IMAGE_MAP.biped;

  useEffect(() => {
    setFailed(false);
  }, [profile]);

  return (
    <div
      className={`relative w-full aspect-[4/3] rounded-lg overflow-hidden bg-[#EEF5F4] ${
        active ? 'ring-1 ring-[#20B5A7]/40' : ''
      }`}
    >
      {!failed ? (
        <img
          src={spec.src}
          alt={spec.alt}
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="w-full h-full object-cover select-none"
        />
      ) : (
        <div className="w-full h-full flex items-center justify-center text-xs font-bold text-[#4C656C] px-2 text-center">
          {spec.alt}
        </div>
      )}
    </div>
  );
}

export interface IdleAttackCompareMetrics {
  ready: boolean;
  scaleRatio: number;
  scaleStatus: 'ok' | 'too-small' | 'too-large';
  scaleMessage: string;
  diffScore: number;
  differsFromIdle: boolean;
  diffMessage: string;
  attackHasAlpha: boolean;
  alphaMessage: string;
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Image load failed'));
    img.src = src;
  });
}

function extractNormalizedGrid(
  img: HTMLImageElement,
  size = 32,
): { grid: Float32Array; heightRatio: number; hasAlpha: boolean } {
  const c = document.createElement('canvas');
  const sw = Math.min(256, img.naturalWidth || 128);
  const sh = Math.min(256, img.naturalHeight || 128);
  c.width = sw;
  c.height = sh;
  const ctx = c.getContext('2d');
  if (!ctx) {
    return { grid: new Float32Array(size * size), heightRatio: 0.7, hasAlpha: true };
  }
  ctx.clearRect(0, 0, sw, sh);
  ctx.drawImage(img, 0, 0, sw, sh);
  const rgba = ctx.getImageData(0, 0, sw, sh).data;
  const bounds = computeOpaqueBoundsFromRgba(rgba, sw, sh, 30);

  let transparentPx = 0;
  for (let i = 3; i < rgba.length; i += 4) {
    if (rgba[i] < 245) transparentPx++;
  }
  const hasAlpha = transparentPx > (sw * sh) * 0.04;

  // Rasterize cropped opaque bounds into 32x32 for pose difference comparison
  const normCanvas = document.createElement('canvas');
  normCanvas.width = size;
  normCanvas.height = size;
  const nCtx = normCanvas.getContext('2d');
  const grid = new Float32Array(size * size);
  if (nCtx && bounds.w > 0 && bounds.h > 0) {
    const sx = (bounds.x / sw) * (img.naturalWidth || sw);
    const sy = (bounds.y / sh) * (img.naturalHeight || sh);
    const sW = (bounds.w / sw) * (img.naturalWidth || sw);
    const sH = (bounds.h / sh) * (img.naturalHeight || sh);
    nCtx.clearRect(0, 0, size, size);
    nCtx.drawImage(img, sx, sy, sW, sH, 0, 0, size, size);
    const nData = nCtx.getImageData(0, 0, size, size).data;
    for (let i = 0; i < size * size; i++) {
      const a = nData[i * 4 + 3] / 255;
      const luma = (nData[i * 4] * 0.3 + nData[i * 4 + 1] * 0.59 + nData[i * 4 + 2] * 0.11) / 255;
      grid[i] = a > 0.15 ? 0.3 + luma * 0.7 : 0;
    }
  }

  return {
    grid,
    heightRatio: bounds.h / Math.max(1, sh),
    hasAlpha,
  };
}

export async function compareIdleAndAttackImages(
  idleUrl: string,
  attackUrl: string,
  idleMeta?: SpriteNormalizationMeta,
  attackMeta?: SpriteNormalizationMeta,
): Promise<IdleAttackCompareMetrics> {
  const [idleImg, attackImg] = await Promise.all([
    loadImageElement(idleUrl),
    loadImageElement(attackUrl),
  ]);
  const idleStats = extractNormalizedGrid(idleImg);
  const attackStats = extractNormalizedGrid(attackImg);

  let diffSum = 0;
  for (let i = 0; i < idleStats.grid.length; i++) {
    diffSum += Math.abs(idleStats.grid[i] - attackStats.grid[i]);
  }
  const diffScore = Number((diffSum / idleStats.grid.length).toFixed(3));
  const differsFromIdle = diffScore >= 0.045;

  const idleScale = idleMeta?.scale ?? 1;
  const attackScale = attackMeta?.scale ?? 1;
  // Virtual box normalizes bbox height to ~100% * stateScale, so compare effective rendered height
  const rawHeightRatio =
    attackStats.heightRatio > 0 && idleStats.heightRatio > 0
      ? (attackStats.heightRatio / idleStats.heightRatio) * (attackScale / idleScale)
      : attackScale / idleScale;
  const scaleRatio = Number(rawHeightRatio.toFixed(2));

  let scaleStatus: IdleAttackCompareMetrics['scaleStatus'] = 'ok';
  let scaleMessage = 'Размер и рост позы атаки хорошо совпадают с обычным героем.';
  if (scaleRatio < 0.7) {
    scaleStatus = 'too-small';
    scaleMessage =
      'Силуэт в кадре атаки заметно мельче, чем у обычного героя — проверь отступы или подгони размер.';
  } else if (scaleRatio > 1.45) {
    scaleStatus = 'too-large';
    scaleMessage =
      'Персонаж в позе атаки кажется крупнее обычного — лучше немного уменьшить масштаб позы.';
  }

  return {
    ready: true,
    scaleRatio,
    scaleStatus,
    scaleMessage,
    diffScore,
    differsFromIdle,
    diffMessage: differsFromIdle
      ? 'Поза атаки заметно отличается от спокойной стойки.'
      : 'Картинка почти совпадает с обычной стойкой — в игре удар может быть слабо заметен.',
    attackHasAlpha: attackStats.hasAlpha,
    alphaMessage: attackStats.hasAlpha
      ? 'Фон прозрачный — герой аккуратно впишется в уровень.'
      : 'Остался непрозрачный фон — его лучше очистить перед сохранением.',
  };
}

/**
 * Samples representative opaque RGB colors from a hero Idle image URL so
 * analyzeVideoBgRecommendation accurately detects white/silver hair, fur, or armor.
 */
export async function sampleHeroColorsFromImageUrl(
  imageUrl: string,
): Promise<Array<[number, number, number]>> {
  if (!imageUrl) return [];
  try {
    const img = await loadImageElement(imageUrl);
    const c = document.createElement('canvas');
    c.width = 48;
    c.height = 48;
    const ctx = c.getContext('2d');
    if (!ctx) return [];
    ctx.drawImage(img, 0, 0, 48, 48);
    const data = ctx.getImageData(0, 0, 48, 48).data;
    const samples: Array<[number, number, number]> = [];
    for (let i = 0; i < data.length; i += 16) {
      if (data[i + 3] > 180) {
        samples.push([data[i], data[i + 1], data[i + 2]]);
      }
      if (samples.length >= 64) break;
    }
    return samples;
  } catch {
    return [];
  }
}

export function NormalizedPoseStageCanvas({
  imageUrl,
  animState,
  normMeta,
  virtualSize = DEFAULT_VIRTUAL_SPRITE_SIZE,
  width = 220,
  height = 180,
}: {
  imageUrl: string;
  animState: 'idle' | 'attack';
  normMeta?: SpriteNormalizationMeta;
  virtualSize?: number;
  width?: number;
  height?: number;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const drawEmpty = () => {
      ctx.clearRect(0, 0, width, height);
      const cell = 12;
      for (let y = 0; y < height; y += cell) {
        for (let x = 0; x < width; x += cell) {
          ctx.fillStyle = ((x / cell + y / cell) | 0) % 2 === 0 ? '#F6FAFA' : '#EBF3F1';
          ctx.fillRect(x, y, cell, cell);
        }
      }
      const boxSide = Math.min(height - 34, 134);
      const boxLeft = (width - boxSide) * 0.5;
      const groundY = height - 20;
      const boxTop = groundY - boxSide;
      ctx.save();
      ctx.strokeStyle = 'rgba(32, 181, 167, 0.4)';
      ctx.setLineDash([4, 4]);
      ctx.strokeRect(boxLeft, boxTop, boxSide, boxSide);
      ctx.restore();
      ctx.strokeStyle = '#20B5A7';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(14, groundY);
      ctx.lineTo(width - 14, groundY);
      ctx.stroke();
    };

    if (!imageUrl) {
      drawEmpty();
      return;
    }

    let cancelled = false;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (cancelled) return;
      drawEmpty();
      const boxSide = Math.min(height - 34, 134);
      const groundY = height - 20;
      const anchorX = width * 0.5;
      const rect = computeVirtualSpriteDrawRect({
        srcW: img.naturalWidth,
        srcH: img.naturalHeight,
        bounds: normMeta
          ? {
              x: normMeta.bounds.minX,
              y: normMeta.bounds.minY,
              w: normMeta.bounds.width,
              h: normMeta.bounds.height,
              anchorXRatio: normMeta.bounds.anchorXRatio,
            }
          : undefined,
        maxW: boxSide * 0.9,
        targetH: boxSide,
        anchorX,
        groundY,
        animState,
        virtualSize,
        offsetX: normMeta?.offsetX ?? 0,
        offsetY: normMeta?.offsetY ?? 0,
        stateScale: normMeta?.scale ?? 1,
      });
      ctx.imageSmoothingEnabled = img.naturalWidth > 96 || img.naturalHeight > 96;
      ctx.drawImage(img, rect.x, rect.y, rect.w, rect.h);
    };
    img.onerror = drawEmpty;
    img.src = imageUrl;

    return () => {
      cancelled = true;
    };
  }, [imageUrl, animState, normMeta, virtualSize, width, height]);

  return (
    <canvas
      ref={canvasRef}
      width={width}
      height={height}
      className="w-full max-w-[220px] h-auto rounded-xl border border-[#DFE9E7] mx-auto block"
    />
  );
}

export function AttackSideBySideModal({
  isOpen,
  idleUrl,
  attackUrl,
  idleMeta,
  attackMeta,
  virtualSize = DEFAULT_VIRTUAL_SPRITE_SIZE,
  metrics,
  isPendingCandidate,
  onClose,
  onConfirmUsePose,
  onChooseAnother,
}: {
  isOpen: boolean;
  idleUrl: string;
  attackUrl: string;
  idleMeta?: SpriteNormalizationMeta;
  attackMeta?: SpriteNormalizationMeta;
  virtualSize?: number;
  metrics: IdleAttackCompareMetrics | null;
  isPendingCandidate: boolean;
  onClose: () => void;
  onConfirmUsePose?: () => void;
  onChooseAnother: () => void;
}) {
  const [animLoop, setAnimLoop] = useState(false);
  const [showAttackFrame, setShowAttackFrame] = useState(true);

  useEffect(() => {
    if (!isOpen || !animLoop) return;
    const timer = window.setInterval(() => {
      setShowAttackFrame((v) => !v);
    }, 520);
    return () => window.clearInterval(timer);
  }, [isOpen, animLoop]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-[#13262C]/65 backdrop-blur-[2px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Сравнение обычной позы и позы атаки"
      data-testid="attack-side-by-side-modal"
    >
      <div className="w-full max-w-3xl rounded-3xl bg-white border border-[#DFE9E7] shadow-2xl overflow-hidden max-h-[92vh] flex flex-col">
        <div className="px-5 py-4 bg-[#F4F8F7] border-b border-[#DFE9E7] flex items-center justify-between gap-3">
          <div>
            <h3 className="font-display font-extrabold text-base sm:text-lg text-[#263D45]">
              Сравниваем позы рядом на одной линии земли
            </h3>
            <p className="text-xs text-[#667D82]">
              Проверь, что это один и тот же герой, рост совпадает, а движение атаки читается с первого взгляда.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Закрыть сравнение"
            className="p-2 rounded-xl hover:bg-black/5 text-[#667D82] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-stretch">
            <div className="rounded-2xl border border-[#DFE9E7] bg-[#F8FBFA] p-3 text-center space-y-2">
              <div className="text-xs font-extrabold text-[#4C656C]">
                Обычная поза (Idle)
              </div>
              <NormalizedPoseStageCanvas
                imageUrl={idleUrl}
                animState="idle"
                normMeta={idleMeta}
                virtualSize={virtualSize}
                width={200}
                height={176}
              />
            </div>

            <div className="rounded-2xl border border-[#20B5A7]/50 bg-[#F4FBF9] p-3 text-center space-y-2">
              <div className="text-xs font-extrabold text-[#168E86]">
                Поза атаки (Attack)
              </div>
              <NormalizedPoseStageCanvas
                imageUrl={attackUrl}
                animState="attack"
                normMeta={attackMeta}
                virtualSize={virtualSize}
                width={200}
                height={176}
              />
            </div>

            <div className="rounded-2xl border border-[#9679DD]/45 bg-[#F8F5FD] p-3 text-center space-y-2 flex flex-col justify-between">
              <div className="text-xs font-extrabold text-[#6E52B8]">
                Переключение в движении
              </div>
              <NormalizedPoseStageCanvas
                imageUrl={showAttackFrame ? attackUrl : idleUrl}
                animState={showAttackFrame ? 'attack' : 'idle'}
                normMeta={showAttackFrame ? attackMeta : idleMeta}
                virtualSize={virtualSize}
                width={200}
                height={150}
              />
              <button
                type="button"
                onClick={() => {
                  soundFx.playClick();
                  setAnimLoop((v) => !v);
                }}
                className="min-h-[34px] px-3 py-1 rounded-xl bg-white border border-[#9679DD]/40 text-xs font-bold text-[#6E52B8] inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                {animLoop ? <Square className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                <span>{animLoop ? 'Остановить' : 'Показать удар'}</span>
              </button>
            </div>
          </div>

          {metrics && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
              <div
                className={`p-3 rounded-2xl border flex items-start gap-2 ${
                  metrics.scaleStatus === 'ok'
                    ? 'bg-[#EAF8F6] border-[#20B5A7]/40 text-[#116E67]'
                    : 'bg-[#FFF8E6] border-[#F3C54A] text-[#6E5109]'
                }`}
              >
                {metrics.scaleStatus === 'ok' ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                ) : (
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-[#D98B14]" />
                )}
                <span>{metrics.scaleMessage}</span>
              </div>

              <div
                className={`p-3 rounded-2xl border flex items-start gap-2 ${
                  metrics.differsFromIdle
                    ? 'bg-[#EAF8F6] border-[#20B5A7]/40 text-[#116E67]'
                    : 'bg-[#FFF8E6] border-[#F3C54A] text-[#6E5109]'
                }`}
              >
                {metrics.differsFromIdle ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                ) : (
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-[#D98B14]" />
                )}
                <span>{metrics.diffMessage}</span>
              </div>

              <div
                className={`p-3 rounded-2xl border flex items-start gap-2 ${
                  metrics.attackHasAlpha
                    ? 'bg-[#EAF8F6] border-[#20B5A7]/40 text-[#116E67]'
                    : 'bg-[#FFF8E6] border-[#F3C54A] text-[#6E5109]'
                }`}
              >
                {metrics.attackHasAlpha ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                ) : (
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-[#D98B14]" />
                )}
                <span>{metrics.alphaMessage}</span>
              </div>
            </div>
          )}
        </div>

        <div className="px-5 py-3.5 bg-[#F8FBFA] border-t border-[#DFE9E7] flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => {
              onClose();
              onChooseAnother();
            }}
            className="min-h-[42px] px-4 py-2 rounded-xl border border-[#DFE9E7] bg-white hover:border-[#20B5A7] text-xs font-bold text-[#263D45] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Загрузить другой вариант</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[42px] px-4 py-2 rounded-xl border border-[#DFE9E7] bg-white text-xs font-bold text-[#667D82] cursor-pointer"
            >
              Закрыть
            </button>
            {isPendingCandidate && onConfirmUsePose && (
              <button
                type="button"
                onClick={() => {
                  onConfirmUsePose();
                  onClose();
                }}
                className="min-h-[42px] px-5 py-2 rounded-xl bg-[#20B5A7] hover:bg-[#168E86] text-white text-xs font-extrabold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Check className="w-4 h-4" />
                <span>Использовать эту позу</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
