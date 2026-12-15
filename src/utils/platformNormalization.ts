import type { PlatformSizeId } from '../types/project';
import { getPlatformSizeSpec } from './lesson3Prompts';

export interface PlatformVirtualDimensions {
  sizeId: PlatformSizeId;
  width: number;
  height: number;
  targetAspect: number;
  minAspect: number;
  maxAspect: number;
}

export function getPlatformVirtualDimensions(sizeId: PlatformSizeId): PlatformVirtualDimensions {
  const spec = getPlatformSizeSpec(sizeId);
  if (spec.id === '1x1') {
    return {
      sizeId: '1x1',
      width: spec.virtualWidthPx,
      height: spec.virtualHeightPx,
      targetAspect: 1,
      minAspect: 0.68,
      maxAspect: 1.45,
    };
  }
  if (spec.id === '3x1') {
    return {
      sizeId: '3x1',
      width: spec.virtualWidthPx,
      height: spec.virtualHeightPx,
      targetAspect: 3,
      minAspect: 2.1,
      maxAspect: 4.9,
    };
  }
  return {
    sizeId: '2x1',
    width: spec.virtualWidthPx,
    height: spec.virtualHeightPx,
    targetAspect: 2,
    minAspect: 1.35,
    maxAspect: 2.95,
  };
}

export interface TrimmedRgbaBounds {
  x: number;
  y: number;
  width: number;
  height: number;
  isEmpty: boolean;
  emptyMarginRatio: number;
}

/**
 * Finds the tight opaque bounding box around the platform pixels so empty
 * transparent padding does not shrink or distort the platform inside a grid cell.
 */
export function trimTransparentBordersFromRgba(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  alphaThreshold = 24,
  safetyPadPx = 1,
): TrimmedRgbaBounds {
  const safeW = Math.max(1, Math.floor(width));
  const safeH = Math.max(1, Math.floor(height));
  let minX = safeW;
  let minY = safeH;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < safeH; y++) {
    for (let x = 0; x < safeW; x++) {
      const a = rgba[(y * safeW + x) * 4 + 3];
      if (a >= alphaThreshold) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX < minX || maxY < minY) {
    return {
      x: 0,
      y: 0,
      width: safeW,
      height: safeH,
      isEmpty: true,
      emptyMarginRatio: 0,
    };
  }

  const pad = Math.max(0, Math.floor(safetyPadPx));
  const cx0 = Math.max(0, minX - pad);
  const cy0 = Math.max(0, minY - pad);
  const cx1 = Math.min(safeW - 1, maxX + pad);
  const cy1 = Math.min(safeH - 1, maxY + pad);
  const cropW = Math.max(1, cx1 - cx0 + 1);
  const cropH = Math.max(1, cy1 - cy0 + 1);
  const totalArea = Math.max(1, safeW * safeH);
  const cropArea = cropW * cropH;
  const emptyMarginRatio = Number(Math.max(0, 1 - cropArea / totalArea).toFixed(3));

  return {
    x: cx0,
    y: cy0,
    width: cropW,
    height: cropH,
    isEmpty: false,
    emptyMarginRatio,
  };
}

export interface ProportionalFitRect {
  drawW: number;
  drawH: number;
  offsetX: number;
  offsetY: number;
  scale: number;
}

/**
 * Fits a platform proportionally inside target grid/virtual dimensions without
 * stretching or squashing, horizontally centered and top-aligned so the hero's
 * walkable surface stays on the top collision edge.
 */
export function computeProportionalPlatformFit(
  srcW: number,
  srcH: number,
  boxW: number,
  boxH: number,
): ProportionalFitRect {
  const sw = Math.max(1, srcW);
  const sh = Math.max(1, srcH);
  const bw = Math.max(1, boxW);
  const bh = Math.max(1, boxH);
  const scale = Math.min(bw / sw, bh / sh);
  const drawW = sw * scale;
  const drawH = sh * scale;
  const offsetX = (bw - drawW) / 2;
  const offsetY = 0;
  return { drawW, drawH, offsetX, offsetY, scale };
}

export interface PlatformAspectEvaluation {
  mismatch: boolean;
  trimmedRatio: number;
  originalRatio: number;
  warning?: string;
}

/**
 * Checks whether the uploaded platform aspect ratio matches the child's chosen
 * grid size (without ever altering the chosen platformSize automatically).
 */
export function evaluatePlatformAspectMismatch(params: {
  trimmedWidth: number;
  trimmedHeight: number;
  originalWidth?: number;
  originalHeight?: number;
  expectedSize: PlatformSizeId;
}): PlatformAspectEvaluation {
  const tw = Math.max(1, params.trimmedWidth);
  const th = Math.max(1, params.trimmedHeight);
  const ow = Math.max(1, params.originalWidth || tw);
  const oh = Math.max(1, params.originalHeight || th);
  const trimmedRatio = Number((tw / th).toFixed(2));
  const originalRatio = Number((ow / oh).toFixed(2));
  const dims = getPlatformVirtualDimensions(params.expectedSize);

  if (params.expectedSize === '1x1') {
    if (trimmedRatio > dims.maxAspect) {
      return {
        mismatch: true,
        trimmedRatio,
        originalRatio,
        warning: `Выбран размер 1×1 («1:1 · Профиль»), а объект получился вытянутым (${trimmedRatio}:1). Проверь реальное превью на сетке — при необходимости переключи размер на 2×1 или 3×1 либо перегенерируй квадратный блок.`,
      };
    }
    if (trimmedRatio < dims.minAspect) {
      return {
        mismatch: true,
        trimmedRatio,
        originalRatio,
        warning: `Выбран размер 1×1 («1:1 · Профиль»), а объект получился узким и высоким (${trimmedRatio}:1). Проверь превью на сетке, чтобы блок удобно смотрелся в клетке.`,
      };
    }
    return { mismatch: false, trimmedRatio, originalRatio };
  }

  if (params.expectedSize === '2x1') {
    if (trimmedRatio < dims.minAspect) {
      return {
        mismatch: true,
        trimmedRatio,
        originalRatio,
        warning: `Выбран размер 2×1 («16:9 · Широкий экран»), а объект после обрезки полей почти квадратный (${trimmedRatio}:1). Проверь превью на сетке — для широкой платформы лучше выбрать в Google Flow формат 16:9 «Широкий экран».`,
      };
    }
    if (trimmedRatio > dims.maxAspect) {
      return {
        mismatch: true,
        trimmedRatio,
        originalRatio,
        warning: `Выбран размер 2×1, а объект получился очень длинным (${trimmedRatio}:1). Проверь превью на сетке — возможно, лучше выбрать размер 3×1.`,
      };
    }
    return { mismatch: false, trimmedRatio, originalRatio };
  }

  // 3x1
  if (trimmedRatio < dims.minAspect) {
    return {
      mismatch: true,
      trimmedRatio,
      originalRatio,
      warning: `Выбран размер 3×1 («4:1 · Панорама»), а объект получился недостаточно длинным (${trimmedRatio}:1). Проверь превью на сетке — для длинной платформы лучше выбрать формат 4:1 «Панорама».`,
    };
  }
  if (trimmedRatio > dims.maxAspect) {
    return {
      mismatch: true,
      trimmedRatio,
      originalRatio,
      warning: `Картинка получилась слишком тонкой (${trimmedRatio}:1). Проверь превью на сетке, удобно ли герою бегать по этой платформе.`,
    };
  }
  return { mismatch: false, trimmedRatio, originalRatio };
}

export interface NormalizedPlatformFileResult {
  file: File;
  originalWidth: number;
  originalHeight: number;
  trimmedWidth: number;
  trimmedHeight: number;
  normalizedWidth: number;
  normalizedHeight: number;
  trimmedMarginPercent: number;
  hasAlpha: boolean;
  aspectEvaluation: PlatformAspectEvaluation;
}

/**
 * Browser-side pipeline: trims excess transparent borders and proportionally
 * normalizes the platform sprite to fit the chosen platform size's virtual box
 * without stretching or shrinking unevenly.
 */
export async function normalizePlatformImageFile(
  file: File,
  expectedSize: PlatformSizeId,
): Promise<NormalizedPlatformFileResult> {
  const srcUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Не удалось загрузить изображение платформы'));
      el.src = srcUrl;
    });

    const origW = Math.max(1, img.naturalWidth);
    const origH = Math.max(1, img.naturalHeight);
    const maxWorkDim = 2048;
    const workScale = Math.min(1, maxWorkDim / Math.max(origW, origH));
    const workW = Math.max(1, Math.round(origW * workScale));
    const workH = Math.max(1, Math.round(origH * workScale));

    const srcCanvas = document.createElement('canvas');
    srcCanvas.width = workW;
    srcCanvas.height = workH;
    const srcCtx = srcCanvas.getContext('2d');
    if (!srcCtx) {
      throw new Error('Не удалось подготовить холст для обработки платформы');
    }
    srcCtx.imageSmoothingEnabled = workScale < 1;
    if (workScale < 1) {
      srcCtx.imageSmoothingQuality = 'high';
    }
    srcCtx.clearRect(0, 0, workW, workH);
    srcCtx.drawImage(img, 0, 0, workW, workH);

    const rgba = srcCtx.getImageData(0, 0, workW, workH).data;
    const trimmed = trimTransparentBordersFromRgba(rgba, workW, workH, 24, 1);

    let transparentCount = 0;
    const totalPx = workW * workH;
    for (let i = 3; i < rgba.length; i += 4) {
      if (rgba[i] < 200) transparentCount++;
    }
    const hasAlpha = totalPx > 0 && transparentCount / totalPx >= 0.03;

    const virtualDims = getPlatformVirtualDimensions(expectedSize);
    const fit = computeProportionalPlatformFit(
      trimmed.width,
      trimmed.height,
      virtualDims.width,
      virtualDims.height,
    );

    const outW = Math.max(1, Math.round(fit.drawW));
    const outH = Math.max(1, Math.round(fit.drawH));

    const outCanvas = document.createElement('canvas');
    outCanvas.width = outW;
    outCanvas.height = outH;
    const outCtx = outCanvas.getContext('2d');
    if (!outCtx) {
      throw new Error('Не удалось создать итоговый PNG платформы');
    }
    outCtx.imageSmoothingEnabled = true;
    outCtx.imageSmoothingQuality = 'high';
    outCtx.clearRect(0, 0, outW, outH);
    outCtx.drawImage(
      srcCanvas,
      trimmed.x,
      trimmed.y,
      trimmed.width,
      trimmed.height,
      0,
      0,
      outW,
      outH,
    );

    const blob = await new Promise<Blob>((resolve, reject) => {
      outCanvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error('Не удалось сохранить нормализованный PNG'))),
        'image/png',
      );
    });

    const baseName = file.name.replace(/\.[^.]+$/, '');
    const outFile = new File([blob], `${baseName}_norm.png`, { type: 'image/png' });
    const aspectEvaluation = evaluatePlatformAspectMismatch({
      trimmedWidth: Math.round(trimmed.width / workScale),
      trimmedHeight: Math.round(trimmed.height / workScale),
      originalWidth: origW,
      originalHeight: origH,
      expectedSize,
    });

    return {
      file: outFile,
      originalWidth: origW,
      originalHeight: origH,
      trimmedWidth: Math.round(trimmed.width / workScale),
      trimmedHeight: Math.round(trimmed.height / workScale),
      normalizedWidth: outW,
      normalizedHeight: outH,
      trimmedMarginPercent: Math.round(trimmed.emptyMarginRatio * 100),
      hasAlpha,
      aspectEvaluation,
    };
  } finally {
    URL.revokeObjectURL(srcUrl);
  }
}

export interface ObjectGenerationFormatSpec {
  ratio: string;
  formatName: string;
  hint: string;
  explanation: string;
  fillRule: string;
}

export type GeneratableObjectKind =
  | 'platform'
  | 'collectible'
  | 'decor'
  | 'hazard'
  | 'enemy'
  | 'hero'
  | 'attack'
  | 'panorama';

export function getGenerationFormatSpecForKind(
  kind: GeneratableObjectKind,
  platformSize: PlatformSizeId = '2x1',
  panoramaPreset: '21:9' | '4:1' | '8:1' = '4:1',
): ObjectGenerationFormatSpec {
  if (kind === 'platform') {
    const spec = getPlatformSizeSpec(platformSize);
    return {
      ratio: spec.generationFormatRatio,
      formatName: spec.generationFormatName,
      hint: spec.generationFormatHint,
      explanation: spec.generationFormatExplanation,
      fillRule: spec.promptFormatRequirement,
    };
  }
  if (kind === 'panorama') {
    const labelMap: Record<'21:9' | '4:1' | '8:1', { name: string; desc: string }> = {
      '21:9': {
        name: 'Кинопанорама',
        desc: 'Подходит для компактного и среднего уровня с плавным обзором.',
      },
      '4:1': {
        name: 'Панорама',
        desc: 'Оптимальный широкий формат для длинной прокрутки фона без повторов.',
      },
      '8:1': {
        name: 'Сверхширокая панорама',
        desc: 'Для длинного путешествия через несколько сменяющихся пейзажей.',
      },
    };
    const info = labelMap[panoramaPreset];
    return {
      ratio: panoramaPreset,
      formatName: info.name,
      hint: `Формат для генерации: ${panoramaPreset} · ${info.name}`,
      explanation: info.desc,
      fillRule: 'единый непрерывный горизонтальный пейзаж без склеек и рамок',
    };
  }
  if (kind === 'decor') {
    return {
      ratio: '1:1',
      formatName: 'Профиль',
      hint: 'Формат для генерации: 1:1 · Профиль',
      explanation:
        'Для декора лучше всего подходит квадратный формат 1:1 — предмет не обрежется и не станет слишком мелким.',
      fillRule:
        'один крупный объект по центру (75–85% высоты кадра), с аккуратным отступом от краёв и ровной нижней линией основания',
    };
  }
  if (kind === 'hero' || kind === 'attack') {
    return {
      ratio: '1:1',
      formatName: 'Профиль',
      hint: 'Формат для генерации: 1:1 · Профиль',
      explanation:
        'Выбери квадратный формат 1:1 — герой, хвост, крылья и оружие целиком поместятся в кадр без обрезки.',
      fillRule:
        'герой целиком (от макушки/ушей до подошв ног, включая хвост и оружие), с отступом ~10% от краёв',
    };
  }
  return {
    ratio: '1:1',
    formatName: 'Профиль',
    hint: 'Формат для генерации: 1:1 · Профиль',
    explanation:
      'Выбери квадратный формат 1:1 — значки, бонусы, преграды и враги в нём получаются крупными и чёткими.',
    fillRule:
      'один выразительный объект по центру (занимает 75–85% кадра) без лишних пустых полей и мелкого мусора вокруг',
  };
}

export interface NormalizedObjectSpriteResult {
  file: File;
  originalWidth: number;
  originalHeight: number;
  trimmedWidth: number;
  trimmedHeight: number;
  normalizedWidth: number;
  normalizedHeight: number;
  trimmedMarginPercent: number;
  hasAlpha: boolean;
}

/**
 * Normalizes collectibles, decor, hazards, and enemies proportionally by trimming
 * excess empty transparent padding while leaving a 2px safety edge so wings, tails,
 * glows, and outlines are never clipped.
 */
export async function normalizeObjectSpriteFile(
  file: File,
  maxOutputDim = 512,
): Promise<NormalizedObjectSpriteResult> {
  const srcUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Не удалось загрузить изображение объекта'));
      el.src = srcUrl;
    });

    const origW = Math.max(1, img.naturalWidth);
    const origH = Math.max(1, img.naturalHeight);
    const workScale = Math.min(1, 1536 / Math.max(origW, origH));
    const workW = Math.max(1, Math.round(origW * workScale));
    const workH = Math.max(1, Math.round(origH * workScale));

    const srcCanvas = document.createElement('canvas');
    srcCanvas.width = workW;
    srcCanvas.height = workH;
    const srcCtx = srcCanvas.getContext('2d');
    if (!srcCtx) {
      throw new Error('Не удалось подготовить холст для обработки объекта');
    }
    srcCtx.imageSmoothingEnabled = workScale < 1;
    if (workScale < 1) srcCtx.imageSmoothingQuality = 'high';
    srcCtx.clearRect(0, 0, workW, workH);
    srcCtx.drawImage(img, 0, 0, workW, workH);

    const rgba = srcCtx.getImageData(0, 0, workW, workH).data;
    const trimmed = trimTransparentBordersFromRgba(rgba, workW, workH, 20, 2);

    let transparentCount = 0;
    const totalPx = workW * workH;
    for (let i = 3; i < rgba.length; i += 4) {
      if (rgba[i] < 200) transparentCount++;
    }
    const hasAlpha = totalPx > 0 && transparentCount / totalPx >= 0.03;

    // Only crop if there is alpha transparency; never crop opaque RGB screenshots blindly
    const srcX = hasAlpha ? trimmed.x : 0;
    const srcY = hasAlpha ? trimmed.y : 0;
    const srcW = hasAlpha ? trimmed.width : workW;
    const srcH = hasAlpha ? trimmed.height : workH;

    const targetScale = Math.min(1, maxOutputDim / Math.max(srcW, srcH));
    const outW = Math.max(1, Math.round(srcW * targetScale));
    const outH = Math.max(1, Math.round(srcH * targetScale));

    const outCanvas = document.createElement('canvas');
    outCanvas.width = outW;
    outCanvas.height = outH;
    const outCtx = outCanvas.getContext('2d');
    if (!outCtx) {
      throw new Error('Не удалось создать итоговый PNG объекта');
    }
    outCtx.imageSmoothingEnabled = true;
    outCtx.imageSmoothingQuality = 'high';
    outCtx.clearRect(0, 0, outW, outH);
    outCtx.drawImage(srcCanvas, srcX, srcY, srcW, srcH, 0, 0, outW, outH);

    const blob = await new Promise<Blob>((resolve, reject) => {
      outCanvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error('Не удалось сохранить подготовленный PNG'))),
        'image/png',
      );
    });

    const baseName = file.name.replace(/\.[^.]+$/, '');
    const outFile = new File([blob], `${baseName}_prep.png`, { type: 'image/png' });
    return {
      file: outFile,
      originalWidth: origW,
      originalHeight: origH,
      trimmedWidth: Math.round(srcW / workScale),
      trimmedHeight: Math.round(srcH / workScale),
      normalizedWidth: outW,
      normalizedHeight: outH,
      trimmedMarginPercent: hasAlpha ? Math.round(trimmed.emptyMarginRatio * 100) : 0,
      hasAlpha,
    };
  } finally {
    URL.revokeObjectURL(srcUrl);
  }
}

/**
 * Exact content bounds mapper matching runtime and editor coordinate space without
 * ceil-padding hover gaps below the lowest sole/base row.
 */
export function mapSampledBoundsToNaturalRect(params: {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  sampleWidth: number;
  sampleHeight: number;
  naturalWidth: number;
  naturalHeight: number;
}): { x: number; y: number; w: number; h: number } {
  const natW = Math.max(1, params.naturalWidth);
  const natH = Math.max(1, params.naturalHeight);
  const sw = Math.max(1, params.sampleWidth);
  const sh = Math.max(1, params.sampleHeight);
  if (params.maxX < params.minX || params.maxY < params.minY) {
    return { x: 0, y: 0, w: natW, h: natH };
  }
  const scaleX = natW / sw;
  const scaleY = natH / sh;
  const x0 = Math.max(0, Math.round(params.minX * scaleX));
  const y0 = Math.max(0, Math.round(params.minY * scaleY));
  const x1 = Math.min(natW, Math.round((params.maxX + 1) * scaleX));
  const y1 = Math.min(natH, Math.round((params.maxY + 1) * scaleY));
  return {
    x: x0,
    y: y0,
    w: Math.max(1, x1 - x0),
    h: Math.max(1, y1 - y0),
  };
}

export function resolveLevelBackgroundContrastVeil(
  contrast?: 'natural' | 'softer' | 'lighter',
): { alpha: number; color: string; label: string } {
  if (contrast === 'softer') {
    return { alpha: 0.24, color: 'rgba(244, 248, 247, 0.24)', label: 'Мягче' };
  }
  if (contrast === 'lighter') {
    return { alpha: 0.42, color: 'rgba(255, 255, 255, 0.42)', label: 'Светлее' };
  }
  return { alpha: 0, color: 'rgba(255, 255, 255, 0)', label: 'Естественный' };
}

export function inferDefaultDecorPlacement(
  refOrTitle?: string,
): import('../types/project').DecorPlacementMode {
  const text = (refOrTitle || '').toLowerCase();
  if (
    /decor-crystals|decor-glow|decor-lantern|кристалл|crystal|glow|sparkle|effect|эффект|свеч|огон|фонар|облак|звезд|маги|aurora|particle|парящ|floating|бабоч|птиц|комета|шар/i.test(
      text,
    )
  ) {
    return 'floating';
  }
  if (/фон|background|задн|дальн|горизонт/i.test(text)) {
    return 'background';
  }
  if (/платформ|мостик|полк|карниз/i.test(text)) {
    return 'platform';
  }
  return 'ground';
}

export const DECOR_TRANSFORM_LIMITS = {
  minScale: 0.4,
  maxScale: 6.0,
  minOffset: -160,
  maxOffset: 160,
  minSurfaceOffset: -64,
  maxSurfaceOffset: 64,
} as const;

export const OBJECT_TRANSFORM_LIMITS = {
  minScale: 0.5,
  maxScale: 1.8,
  minOffset: -40,
  maxOffset: 40,
  minSurfaceOffset: -28,
  maxSurfaceOffset: 28,
} as const;

/**
 * Computes a natural initial visualScale for decor sprites so wide horizontal (16:9)
 * ruins/hedges and tall vertical (3:4) trees/columns look proportional beside the hero
 * instead of collapsing inside a 1x1 cell box, while preserving 1.0 for compact 1:1 decor.
 */
export function computeSmartDefaultDecorScale(
  natW: number,
  natH: number,
  formatId?: 'square' | 'vertical' | 'horizontal',
): number {
  const safeW = Math.max(1, natW || 1);
  const safeH = Math.max(1, natH || 1);
  const aspect = safeW / safeH;

  if (aspect >= 1.45 || (formatId === 'horizontal' && aspect >= 1.25)) {
    const raw = 1.72 * Math.min(2.6, Math.max(1.5, aspect));
    const rounded = Math.round(raw * 20) / 20;
    return Number(Math.max(2.6, Math.min(4.5, rounded)).toFixed(2));
  }

  if (aspect <= 0.82 || (formatId === 'vertical' && aspect <= 0.92)) {
    return 2.4;
  }

  return 1;
}

/**
 * Returns the exact width & height in grid cells that a decor sprite occupies
 * in both the Transform Editor, Tilemap Editor, and Live Game Engine.
 */
export function computeDecorRenderedCellSpan(
  natW: number,
  natH: number,
  visualScale = 1,
): { widthCells: number; heightCells: number } {
  const safeW = Math.max(1, natW || 1);
  const safeH = Math.max(1, natH || 1);
  const vScale = Math.max(
    DECOR_TRANSFORM_LIMITS.minScale,
    Math.min(DECOR_TRANSFORM_LIMITS.maxScale, Number(visualScale) || 1),
  );
  const baseScale = Math.min(1 / safeW, 1 / safeH);
  return {
    widthCells: Number((safeW * baseScale * vScale).toFixed(2)),
    heightCells: Number((safeH * baseScale * vScale).toFixed(2)),
  };
}
