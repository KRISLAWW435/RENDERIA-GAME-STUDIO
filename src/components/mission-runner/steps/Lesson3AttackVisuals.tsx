import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Move,
  Play,
  RefreshCw,
  Square,
  X,
} from 'lucide-react';
import type {
  LocomotionProfile,
  MeleeVisualEffectType,
  SpriteNormalizationMeta,
} from '../../../types/project';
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
  measureHtmlImageOpaqueBounds,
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

function isExternalCrossOriginUrl(src: string): boolean {
  if (!src || src.startsWith('data:') || src.startsWith('blob:') || src.startsWith('/')) {
    return false;
  }
  if (typeof window === 'undefined' || !window.location) {
    return false;
  }
  try {
    const parsed = new URL(src, window.location.href);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return false;
    }
    return parsed.origin !== window.location.origin;
  } catch {
    return false;
  }
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    if (isExternalCrossOriginUrl(src)) {
      img.crossOrigin = 'anonymous';
    }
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
  const bounds = computeOpaqueBoundsFromRgba(rgba, sw, sh, 24);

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
  width = 300,
  height = 240,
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
      const boxSide = Math.min(height - 52, 176);
      const boxLeft = (width - boxSide) * 0.5;
      const groundY = height - 22;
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
    if (isExternalCrossOriginUrl(imageUrl)) {
      img.crossOrigin = 'anonymous';
    }
    img.onload = () => {
      if (cancelled) return;
      drawEmpty();
      const boxSide = Math.min(height - 52, 176);
      const groundY = height - 22;
      const anchorX = width * 0.5;
      const resolvedBounds = normMeta
        ? {
            x: normMeta.bounds.minX,
            y: normMeta.bounds.minY,
            w: normMeta.bounds.width,
            h: normMeta.bounds.height,
            anchorXRatio: normMeta.bounds.anchorXRatio,
          }
        : measureHtmlImageOpaqueBounds(img);
      const rect = computeVirtualSpriteDrawRect({
        srcW: img.naturalWidth,
        srcH: img.naturalHeight,
        bounds: resolvedBounds,
        maxW: boxSide * 0.85,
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
      if (ctx.imageSmoothingEnabled) ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, rect.x, rect.y, rect.w, rect.h);

      // Bottom-center ground anchor marker (matches normalization modal)
      ctx.fillStyle = '#0F766E';
      ctx.beginPath();
      ctx.moveTo(anchorX, groundY - 5);
      ctx.lineTo(anchorX + 5, groundY);
      ctx.lineTo(anchorX, groundY + 5);
      ctx.lineTo(anchorX - 5, groundY);
      ctx.closePath();
      ctx.fill();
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
      className="w-full max-w-[300px] h-auto rounded-xl border border-[#DFE9E7] mx-auto block"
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
  onEditPoseAndSize,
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
  onEditPoseAndSize?: () => void;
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
          <div className="flex flex-wrap items-center gap-2">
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
            {onEditPoseAndSize && (
              <button
                type="button"
                data-testid="side-by-side-edit-pose-btn"
                onClick={() => {
                  soundFx.playClick();
                  onEditPoseAndSize();
                }}
                className="min-h-[42px] px-4 py-2 rounded-xl border border-[#20B5A7]/50 bg-[#EAF8F6] hover:bg-[#D7F3EE] text-xs font-bold text-[#116E67] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Move className="w-3.5 h-3.5" />
                <span>Настроить позу и размер</span>
              </button>
            )}
          </div>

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

export function MeleeEffectPreviewCanvas({
  heroImageUrl,
  effectType,
  effectColor,
  playNonce,
}: {
  heroImageUrl?: string;
  effectType: MeleeVisualEffectType;
  effectColor: string;
  playNonce: number;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const heroImgRef = useRef<HTMLImageElement | null>(null);
  const lastPulseRef = useRef<number>(0);

  useEffect(() => {
    if (!heroImageUrl) {
      heroImgRef.current = null;
      return;
    }
    let cancelled = false;
    const img = new Image();
    if (isExternalCrossOriginUrl(heroImageUrl)) {
      img.crossOrigin = 'anonymous';
    }
    img.onload = () => {
      if (!cancelled) heroImgRef.current = img;
    };
    img.onerror = () => {
      if (!cancelled) heroImgRef.current = null;
    };
    img.src = heroImageUrl;
    return () => {
      cancelled = true;
    };
  }, [heroImageUrl]);

  useEffect(() => {
    lastPulseRef.current = performance.now();
  }, [playNonce, effectType, effectColor]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    const W = canvas.width;
    const H = canvas.height;
    const col = effectColor || '#FACC15';

    interface SparkParticle {
      x: number;
      y: number;
      vx: number;
      vy: number;
      life: number;
      maxLife: number;
      color: string;
      r: number;
    }

    let sparks: SparkParticle[] = [];
    let lastBurstCycle = -1;
    let lastTime = performance.now();

    const spawnBurst = () => {
      sparks = [];
      if (effectType === 'none') return;
      const originX = 104;
      const originY = 66;
      const count =
        effectType === 'sparks'
          ? 15
          : effectType === 'starburst'
            ? 11
            : effectType === 'shockwave'
              ? 9
              : effectType === 'slashes'
                ? 8
                : 6;
      for (let i = 0; i < count; i++) {
        const frac = i / Math.max(1, count);
        const ang =
          effectType === 'sparks'
            ? (frac - 0.5) * 1.5 + (i % 2 === 0 ? 0.1 : -0.1)
            : Math.PI * 2 * frac;
        const spd = 85 + ((i * 37) % 95);
        const life = effectType === 'sparks' ? 0.45 : 0.36;
        sparks.push({
          x: originX + (i % 3) * 3,
          y: originY + ((i % 5) - 2) * 4,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - (effectType === 'sparks' ? 18 : 0),
          life,
          maxLife: life,
          color: i % 3 === 0 ? '#FFFFFF' : col,
          r: i % 3 === 0 ? 2.6 : 2.0,
        });
      }
    };

    spawnBurst();

    const drawFrame = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      const elapsed = Math.max(0, (now - lastPulseRef.current) / 1000);
      const cycleDuration = 1.15;
      const cycleIndex = Math.floor(elapsed / cycleDuration);
      const cycleTime = elapsed % cycleDuration;
      if (cycleIndex !== lastBurstCycle) {
        lastBurstCycle = cycleIndex;
        spawnBurst();
      }

      // Update particles
      for (let i = sparks.length - 1; i >= 0; i--) {
        const p = sparks[i];
        p.vy += (effectType === 'sparks' ? 210 : 75) * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.life -= dt;
        if (p.life <= 0) sparks.splice(i, 1);
      }

      ctx.clearRect(0, 0, W, H);
      ctx.fillStyle = '#1B2436';
      ctx.fillRect(0, 0, W, H);

      // Ground line
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(12, H - 18);
      ctx.lineTo(W - 12, H - 18);
      ctx.stroke();

      // Strike progress (active during first 0.32s of cycle)
      const activeDur = 0.32;
      const inStrike = cycleTime <= activeDur;
      const prog = inStrike ? Math.min(1, cycleTime / activeDur) : 1;
      const lungeX = inStrike ? Math.sin(prog * Math.PI) * 8 : 0;

      // Hero sprite or clean silhouette
      const hImg = heroImgRef.current;
      if (hImg && hImg.complete && hImg.naturalWidth > 0) {
        const maxW = 62;
        const maxH = 74;
        const scale = Math.min(maxW / hImg.naturalWidth, maxH / hImg.naturalHeight);
        const dw = hImg.naturalWidth * scale;
        const dh = hImg.naturalHeight * scale;
        ctx.drawImage(hImg, 24 + lungeX, H - 18 - dh, dw, dh);
      } else {
        ctx.fillStyle = '#20B5A7';
        ctx.beginPath();
        ctx.roundRect(38 + lungeX, H - 72, 34, 54, 10);
        ctx.fill();
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(62 + lungeX, H - 56, 4, 0, Math.PI * 2);
        ctx.fill();
      }

      // Draw strike effect
      if (inStrike && effectType !== 'none') {
        const sCx = 122;
        const sCy = 66;
        const sW = 58;
        const sH = 60;
        ctx.save();
        ctx.globalAlpha = Math.max(0.15, 1 - prog * 0.72);
        ctx.shadowColor = col;
        ctx.shadowBlur = 12;

        if (effectType === 'sparks') {
          const originX = 104;
          ctx.fillStyle = col;
          ctx.beginPath();
          ctx.arc(originX, sCy, Math.max(4, 12 * (1 - prog * 0.65)), 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#FFFFFF';
          ctx.beginPath();
          ctx.arc(originX, sCy, Math.max(2, 6 * (1 - prog * 0.7)), 0, Math.PI * 2);
          ctx.fill();
          const angles = [-0.75, -0.45, -0.18, 0.05, 0.3, 0.56, 0.82];
          angles.forEach((ang, idx) => {
            const innerR = 5 + prog * 14;
            const outerR = innerR + (14 + (idx % 3) * 7) * (1 - prog * 0.35);
            ctx.strokeStyle = idx % 2 === 0 ? col : '#FFFFFF';
            ctx.lineWidth = idx % 2 === 0 ? 2.8 : 1.8;
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.moveTo(originX + Math.cos(ang) * innerR, sCy + Math.sin(ang) * innerR);
            ctx.lineTo(originX + Math.cos(ang) * outerR, sCy + Math.sin(ang) * outerR);
            ctx.stroke();
          });
        } else if (effectType === 'slashes') {
          const off = prog * 5;
          const x1 = sCx - sW * 0.38 + off;
          const x2 = sCx + sW * 0.38 + off;
          const y1 = sCy - sH * 0.36;
          const y2 = sCy + sH * 0.36;
          ctx.lineCap = 'round';
          ctx.strokeStyle = col;
          ctx.lineWidth = Math.max(2, 6 * (1 - prog * 0.45));
          ctx.beginPath();
          ctx.moveTo(x1, y1);
          ctx.lineTo(x2, y2);
          ctx.moveTo(x1 + 5, y2 - 4);
          ctx.lineTo(x2 - 4, y1 + 4);
          ctx.stroke();
          ctx.strokeStyle = '#FFFFFF';
          ctx.lineWidth = Math.max(1.2, 2.5 * (1 - prog * 0.5));
          ctx.beginPath();
          ctx.moveTo(x1, y1);
          ctx.lineTo(x2, y2);
          ctx.moveTo(x1 + 5, y2 - 4);
          ctx.lineTo(x2 - 4, y1 + 4);
          ctx.stroke();
        } else if (effectType === 'shockwave') {
          const r = 14 + prog * 28;
          ctx.strokeStyle = col;
          ctx.lineWidth = Math.max(2, 5.5 * (1 - prog * 0.55));
          ctx.beginPath();
          ctx.ellipse(sCx + prog * 6, sCy, r * 0.78, r, 0, 0, Math.PI * 2);
          ctx.stroke();
          ctx.strokeStyle = '#FFFFFF';
          ctx.lineWidth = Math.max(1, 2.2 * (1 - prog * 0.6));
          ctx.beginPath();
          ctx.ellipse(sCx + prog * 6, sCy, r * 0.56, r * 0.72, 0, -1.1, 1.1);
          ctx.stroke();
        } else if (effectType === 'starburst') {
          const pts = 8;
          const outer = 22 + prog * 14;
          const inner = outer * 0.42;
          const rot = prog * 0.45;
          ctx.fillStyle = col;
          ctx.beginPath();
          for (let st = 0; st < pts * 2; st++) {
            const rad = st % 2 === 0 ? outer : inner;
            const a = rot + (st * Math.PI) / pts;
            const px = sCx + Math.cos(a) * rad;
            const py = sCy + Math.sin(a) * rad;
            if (st === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = '#FFFFFF';
          ctx.beginPath();
          for (let st = 0; st < pts * 2; st++) {
            const rad = (st % 2 === 0 ? outer : inner) * 0.52;
            const a = rot + (st * Math.PI) / pts;
            const px = sCx + Math.cos(a) * rad;
            const py = sCy + Math.sin(a) * rad;
            if (st === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.closePath();
          ctx.fill();
        } else {
          // Crescent arc
          ctx.strokeStyle = col;
          ctx.lineWidth = Math.max(3.5, 9 * (1 - prog * 0.4));
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.ellipse(sCx - 8, sCy, 26, 26, 0, -1.15, 1.15);
          ctx.stroke();
          ctx.strokeStyle = '#FFFFFF';
          ctx.lineWidth = Math.max(1.4, 3.5 * (1 - prog * 0.5));
          ctx.beginPath();
          ctx.ellipse(sCx - 6, sCy, 22, 22, 0, -1.0, 1.0);
          ctx.stroke();
        }
        ctx.restore();
      }

      // Draw flying sparks
      for (const p of sparks) {
        ctx.save();
        ctx.globalAlpha = Math.max(0, Math.min(1, p.life / p.maxLife));
        const mag = Math.max(1, Math.hypot(p.vx, p.vy));
        const len = Math.min(14, Math.max(5, mag * 0.06));
        const dx = p.vx / mag;
        const dy = p.vy / mag;
        ctx.shadowColor = p.color;
        ctx.shadowBlur = 7;
        ctx.strokeStyle = p.color;
        ctx.lineWidth = p.r;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(p.x - dx * len, p.y - dy * len);
        ctx.lineTo(p.x, p.y);
        ctx.stroke();
        ctx.restore();
      }

      rafId = window.requestAnimationFrame(drawFrame);
    };

    rafId = window.requestAnimationFrame(drawFrame);
    return () => window.cancelAnimationFrame(rafId);
  }, [effectType, effectColor]);

  return (
    <canvas
      ref={canvasRef}
      width={200}
      height={120}
      className="w-full max-w-[300px] h-auto rounded-xl border border-white/10 mx-auto block"
    />
  );
}
