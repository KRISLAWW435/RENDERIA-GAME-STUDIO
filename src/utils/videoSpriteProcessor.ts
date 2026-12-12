import {
  VIDEO_RUN_CONFIG,
  VIDEO_RUN_ERROR_MESSAGES,
  VIDEO_RUN_WARNING_MESSAGES,
} from './videoRunConfig';

export interface RgbaFrame {
  width: number;
  height: number;
  rgba: Uint8ClampedArray;
  timeSec?: number;
}

export interface BorderBgDetectionResult {
  dominantRgb: [number, number, number];
  dominantHex: string;
  uniformRatio: number;
  colorSpread: number;
  isUniform: boolean;
}

export interface ChromaRemovalOptions {
  targetRgb?: [number, number, number];
  tolerance?: number;
  edgeFeather?: boolean;
  despill?: boolean;
}

export type FrameProcessingStatus = 'processed' | 'needs_review' | 'manual';

export interface HeroBgContrastAnalysis {
  dominantBgRgb: [number, number, number];
  dominantBgHex: string;
  dominantHeroColors: Array<[number, number, number]>;
  lightHeroColorRisk: boolean;
  lowContrastBoundaryRatio: number;
  edgePreservationCount: number;
  confidence: 'high' | 'review';
  reviewReasons: string[];
}

export interface SilhouetteSegmentationResult {
  mask: Uint8Array;
  despillRgba: Uint8ClampedArray;
  removal: ChromaRemovalResult;
  bgDetection: BorderBgDetectionResult;
  contrastAnalysis: HeroBgContrastAnalysis;
}

export interface PrecomputedFrameMaskInput {
  mask?: Uint8Array;
  manualTouched?: Uint8Array;
  skipBgRemoval?: boolean;
  hasManualEdits?: boolean;
  status?: FrameProcessingStatus;
  reviewReasons?: string[];
}

export interface ChromaRemovalResult {
  targetRgb: [number, number, number];
  targetHex: string;
  removedPixels: number;
  remainingOpaquePixels: number;
  totalPixels: number;
  opaqueRatio: number;
  borderRemainingBgRatio: number;
  possibleHeroErosion: boolean;
  isEmpty: boolean;
  contrastAnalysis?: HeroBgContrastAnalysis;
}

export interface FrameOpaqueBounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  width: number;
  height: number;
  centerX: number;
  bottomY: number;
  nonEmptyPixels: number;
  edgeOpaqueRatio: number;
  isClipped: boolean;
  isEmpty: boolean;
}

export interface FrameQualityInfo {
  index: number;
  timeSec: number;
  bounds: FrameOpaqueBounds;
  bgRemoval: ChromaRemovalResult;
  bgDetection: BorderBgDetectionResult;
  contrastAnalysis?: HeroBgContrastAnalysis;
  status: FrameProcessingStatus;
  reviewReasons: string[];
  scaleRatioVsMedian: number;
  centerOffsetRatio: number;
  warnings: string[];
}

export interface NormalizedRunFrame {
  index: number;
  timeSec: number;
  width: number;
  height: number;
  rgba: Uint8ClampedArray;
  autoMask?: Uint8Array;
  sourceBounds: FrameOpaqueBounds;
  normalizedBounds: FrameOpaqueBounds;
  quality: FrameQualityInfo;
}

export type FootBaselineStatus =
  | 'Ноги стоят на земле'
  | 'Герой немного выше линии'
  | 'Герой опускается ниже линии'
  | 'Не удалось точно определить положение ног';

export interface FootBaselineAnalysis {
  status: FootBaselineStatus;
  groundY: number;
  frameFootYs: Array<number | null>;
  frameFootOffsetsPx: Array<number | null>;
  medianDeltaPx: number;
  maxJumpPx: number;
  recommendedDyCorrections: number[];
}

export interface NormalizeFramesResult {
  frames: NormalizedRunFrame[];
  detectedBgRgb: [number, number, number];
  detectedBgHex: string;
  isBgUniform: boolean;
  hasClippingIssue: boolean;
  hasScaleJump: boolean;
  hasPositionDrift: boolean;
  hasEdgeResidue: boolean;
  hasHeroErosion: boolean;
  hasWhiteBgProblem?: boolean;
  hasOrientationDrift?: boolean;
  hasAppearanceShift?: boolean;
  hasReviewFrames?: boolean;
  footBaseline?: FootBaselineAnalysis;
  groundY?: number;
  blockingError: string | null;
  warnings: string[];
}

export function rgbToHex(rgb: [number, number, number]): string {
  const toHex = (v: number) =>
    Math.max(0, Math.min(255, Math.round(v)))
      .toString(16)
      .padStart(2, '0');
  return `#${toHex(rgb[0])}${toHex(rgb[1])}${toHex(rgb[2])}`.toUpperCase();
}

export function hexToRgb(hex: string): [number, number, number] | null {
  const clean = (hex || '').trim().replace(/^#/, '');
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return null;
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

function getSaturation(r: number, g: number, b: number): number {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  if (max === 0) return 0;
  return (max - min) / max;
}

/**
 * Computes perceptual color distance between a pixel and target background color.
 * For saturated chroma backgrounds (green/blue/pink), uses normalized chroma similarity
 * so gentle lighting gradients/MP4 compression shadows on the screen are still matched,
 * while differently hued hero details stay distinct.
 */
export function colorSimilarityDistance(
  r: number,
  g: number,
  b: number,
  targetRgb: [number, number, number],
): number {
  const [tr, tg, tb] = targetRgb;
  const dr = r - tr;
  const dg = g - tg;
  const db = b - tb;
  const rgbDist = Math.sqrt(0.299 * dr * dr + 0.587 * dg * dg + 0.114 * db * db);

  const targetSat = getSaturation(tr, tg, tb);
  if (targetSat < 0.18) {
    // Neutral / white / gray background: include chroma deviation penalty
    const pxChroma = Math.max(r, g, b) - Math.min(r, g, b);
    const targetChroma = Math.max(tr, tg, tb) - Math.min(tr, tg, tb);
    return rgbDist + Math.abs(pxChroma - targetChroma) * 0.45;
  }

  // Saturated background: compare hue/chroma proportions + moderated brightness difference
  const tSum = Math.max(1, tr + tg + tb);
  const pSum = Math.max(1, r + g + b);
  const cDist =
    Math.sqrt(
      (r / pSum - tr / tSum) ** 2 +
        (g / pSum - tg / tSum) ** 2 +
        (b / pSum - tb / tSum) ** 2,
    ) * 260;

  const pxSat = getSaturation(r, g, b);
  const satDiff = Math.abs(pxSat - targetSat) * 90;

  // Blend chroma distance with bounded RGB luminance difference so shadows match
  // without leaking into very dark outlines (near-black) or pure white highlights
  return cDist * 0.68 + rgbDist * 0.36 + satDiff * 0.25;
}

/**
 * Inspects outer border pixels of a frame to infer the solid background color
 * and verify whether the background is sufficiently uniform.
 */
export function detectBorderBackgroundColor(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
): BorderBgDetectionResult {
  if (width <= 0 || height <= 0 || rgba.length < width * height * 4) {
    return {
      dominantRgb: [255, 255, 255],
      dominantHex: '#FFFFFF',
      uniformRatio: 0,
      colorSpread: 255,
      isUniform: false,
    };
  }

  const borderDepth = Math.max(2, Math.min(6, Math.round(Math.min(width, height) * 0.02)));
  const samples: Array<[number, number, number]> = [];
  const stepX = Math.max(1, Math.floor(width / 96));
  const stepY = Math.max(1, Math.floor(height / 96));

  const pushSample = (x: number, y: number) => {
    const o = (y * width + x) * 4;
    if (rgba[o + 3] < 40) return;
    samples.push([rgba[o], rgba[o + 1], rgba[o + 2]]);
  };

  for (let y = 0; y < borderDepth; y++) {
    for (let x = 0; x < width; x += stepX) {
      pushSample(x, y);
      pushSample(x, height - 1 - y);
    }
  }
  for (let x = 0; x < borderDepth; x++) {
    for (let y = borderDepth; y < height - borderDepth; y += stepY) {
      pushSample(x, y);
      pushSample(width - 1 - x, y);
    }
  }

  if (samples.length === 0) {
    return {
      dominantRgb: [255, 255, 255],
      dominantHex: '#FFFFFF',
      uniformRatio: 1,
      colorSpread: 0,
      isUniform: true,
    };
  }

  // Quantize to 16-unit buckets to find dominant background cluster robustly
  const buckets = new Map<
    string,
    { count: number; sumR: number; sumG: number; sumB: number }
  >();
  for (const [r, g, b] of samples) {
    const key = `${r >> 4}:${g >> 4}:${b >> 4}`;
    const entry = buckets.get(key);
    if (entry) {
      entry.count += 1;
      entry.sumR += r;
      entry.sumG += g;
      entry.sumB += b;
    } else {
      buckets.set(key, { count: 1, sumR: r, sumG: g, sumB: b });
    }
  }

  let bestBucket = { count: 0, sumR: 0, sumG: 0, sumB: 0 };
  for (const b of buckets.values()) {
    if (b.count > bestBucket.count) bestBucket = b;
  }

  const dominantRgb: [number, number, number] = [
    Math.round(bestBucket.sumR / Math.max(1, bestBucket.count)),
    Math.round(bestBucket.sumG / Math.max(1, bestBucket.count)),
    Math.round(bestBucket.sumB / Math.max(1, bestBucket.count)),
  ];

  // Refine centroid using samples within distance <= 52 of initial cluster center
  let rSum = 0;
  let gSum = 0;
  let bSum = 0;
  let closeCount = 0;
  let distTotal = 0;

  for (const [r, g, b] of samples) {
    const d = colorSimilarityDistance(r, g, b, dominantRgb);
    distTotal += d;
    if (d <= 52) {
      rSum += r;
      gSum += g;
      bSum += b;
      closeCount += 1;
    }
  }

  const refinedRgb: [number, number, number] =
    closeCount > 0
      ? [
          Math.round(rSum / closeCount),
          Math.round(gSum / closeCount),
          Math.round(bSum / closeCount),
        ]
      : dominantRgb;

  const uniformRatio = closeCount / samples.length;
  const colorSpread = distTotal / samples.length;
  const isUniform =
    uniformRatio >= VIDEO_RUN_CONFIG.minUniformityRatio && colorSpread <= 58;

  return {
    dominantRgb: refinedRgb,
    dominantHex: rgbToHex(refinedRgb),
    uniformRatio,
    colorSpread,
    isUniform,
  };
}

/**
 * Computes per-pixel RGB + luminance Sobel gradient magnitude so silhouette boundaries,
 * fine hair strands, and light clothing edges act as structural barriers against flood-fill bleed.
 */
export function computeEdgeMagnitudeMap(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
): Float32Array {
  const totalPixels = width * height;
  const edges = new Float32Array(totalPixels);
  if (width < 3 || height < 3 || rgba.length < totalPixels * 4) return edges;

  const luma = new Float32Array(totalPixels);
  for (let i = 0; i < totalPixels; i++) {
    const o = i * 4;
    luma[i] = 0.299 * rgba[o] + 0.587 * rgba[o + 1] + 0.114 * rgba[o + 2];
  }

  for (let y = 1; y < height - 1; y++) {
    const row = y * width;
    for (let x = 1; x < width - 1; x++) {
      const idx = row + x;
      const gxL =
        -luma[idx - width - 1] +
        luma[idx - width + 1] -
        2 * luma[idx - 1] +
        2 * luma[idx + 1] -
        luma[idx + width - 1] +
        luma[idx + width + 1];
      const gyL =
        -luma[idx - width - 1] -
        2 * luma[idx - width] -
        luma[idx - width + 1] +
        luma[idx + width - 1] +
        2 * luma[idx + width] +
        luma[idx + width + 1];
      const lumaGrad = Math.sqrt(gxL * gxL + gyL * gyL) * 0.25;

      // Also track max adjacent color channel difference to catch iso-luminance color edges (e.g. light blue vs light gray)
      const o = idx * 4;
      const oL = (idx - 1) * 4;
      const oR = (idx + 1) * 4;
      const oU = (idx - width) * 4;
      const oD = (idx + width) * 4;
      const chJump = Math.max(
        Math.abs(rgba[o] - rgba[oL]) + Math.abs(rgba[o + 1] - rgba[oL + 1]) + Math.abs(rgba[o + 2] - rgba[oL + 2]),
        Math.abs(rgba[o] - rgba[oR]) + Math.abs(rgba[o + 1] - rgba[oR + 1]) + Math.abs(rgba[o + 2] - rgba[oR + 2]),
        Math.abs(rgba[o] - rgba[oU]) + Math.abs(rgba[o + 1] - rgba[oU + 1]) + Math.abs(rgba[o + 2] - rgba[oU + 2]),
        Math.abs(rgba[o] - rgba[oD]) + Math.abs(rgba[o + 1] - rgba[oD + 1]) + Math.abs(rgba[o + 2] - rgba[oD + 2]),
      );

      edges[idx] = Math.max(lumaGrad, chJump * 0.55);
    }
  }

  return edges;
}

/**
 * Samples interior pixels distinctly different from the border background color
 * (plus central hero body region) to determine dominant character palette colors.
 */
export function extractForegroundPalette(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  bgRgb?: [number, number, number],
  maxColors = 5,
): Array<[number, number, number]> {
  if (width <= 0 || height <= 0 || rgba.length < width * height * 4) return [];
  let resolvedBgRgb: [number, number, number] | null = bgRgb ?? null;
  if (!resolvedBgRgb) {
    let borderSamples = 0;
    let transparentBorder = 0;
    const bxStep = Math.max(1, Math.floor(width / 32));
    const byStep = Math.max(1, Math.floor(height / 32));
    for (let x = 0; x < width; x += bxStep) {
      borderSamples += 2;
      if (rgba[x * 4 + 3] < 40) transparentBorder++;
      if (rgba[((height - 1) * width + x) * 4 + 3] < 40) transparentBorder++;
    }
    for (let y = 0; y < height; y += byStep) {
      borderSamples += 2;
      if (rgba[y * width * 4 + 3] < 40) transparentBorder++;
      if (rgba[(y * width + width - 1) * 4 + 3] < 40) transparentBorder++;
    }
    // If image already has a transparent background, do not filter opaque pixels against fake white
    if (borderSamples === 0 || transparentBorder / borderSamples < 0.5) {
      resolvedBgRgb = detectBorderBackgroundColor(rgba, width, height).dominantRgb;
    }
  }

  const buckets = new Map<string, { count: number; rSum: number; gSum: number; bSum: number }>();
  const stepX = Math.max(1, Math.floor(width / 48));
  const stepY = Math.max(1, Math.floor(height / 48));

  for (let y = Math.floor(height * 0.08); y < Math.ceil(height * 0.94); y += stepY) {
    for (let x = Math.floor(width * 0.14); x < Math.ceil(width * 0.86); x += stepX) {
      const o = (y * width + x) * 4;
      if (rgba[o + 3] < 80) continue;
      const r = rgba[o];
      const g = rgba[o + 1];
      const b = rgba[o + 2];
      if (resolvedBgRgb && colorSimilarityDistance(r, g, b, resolvedBgRgb) < 22) continue;
      const key = `${r >> 5}:${g >> 5}:${b >> 5}`;
      const cur = buckets.get(key);
      if (cur) {
        cur.count++;
        cur.rSum += r;
        cur.gSum += g;
        cur.bSum += b;
      } else {
        buckets.set(key, { count: 1, rSum: r, gSum: g, bSum: b });
      }
    }
  }

  return Array.from(buckets.values())
    .sort((a, b) => b.count - a.count)
    .slice(0, maxColors)
    .map((b) => [
      Math.round(b.rSum / b.count),
      Math.round(b.gSum / b.count),
      Math.round(b.bSum / b.count),
    ]);
}

function isLightNeutralColor(r: number, g: number, b: number): boolean {
  const minC = Math.min(r, g, b);
  const maxC = Math.max(r, g, b);
  return minC >= 182 && maxC - minC <= 42;
}

function suppressBgColorSpill(
  outRgba: Uint8ClampedArray,
  pixelOffset: number,
  targetRgb: [number, number, number],
  dominantChannel: number,
  dist: number,
  softLimit: number,
) {
  if (dominantChannel === -1 || dist >= softLimit * 1.25) return;
  const r = outRgba[pixelOffset];
  const g = outRgba[pixelOffset + 1];
  const b = outRgba[pixelOffset + 2];
  if (dominantChannel === 1) {
    const limit = Math.round(Math.max(r, b) * 0.72 + Math.min(r, b) * 0.28 + 10);
    if (g > limit) outRgba[pixelOffset + 1] = limit;
  } else if (dominantChannel === 2) {
    const limit = Math.round(Math.max(r, g) * 0.72 + Math.min(r, g) * 0.28 + 10);
    if (b > limit) outRgba[pixelOffset + 2] = limit;
  } else if (dominantChannel === 0) {
    const limit = Math.round(Math.max(g, b) * 0.72 + Math.min(g, b) * 0.28 + 10);
    if (r > limit) outRgba[pixelOffset] = limit;
  }
  void targetRgb;
}

/**
 * Silhouette- and edge-aware background segmentation:
 * 1. Detects border background color and uniformity.
 * 2. Computes Sobel gradient + color-jump barriers so white/silver hair, light clothes,
 *    and fine strands stay protected even against light backgrounds.
 * 3. Runs border-seeded edge-gated flood-fill + conservative uncertainty preservation,
 *    never erasing enclosed interior details (eyes, highlights, light sleeves).
 * 4. Produces an independent alpha mask Uint8Array + despilled RGBA + HeroBgContrastAnalysis.
 */
export function segmentCharacterSilhouetteMask(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  options: ChromaRemovalOptions = {},
): SilhouetteSegmentationResult {
  const totalPixels = width * height;
  if (width <= 0 || height <= 0 || rgba.length < totalPixels * 4) {
    const fallbackRgb: [number, number, number] = options.targetRgb || [255, 255, 255];
    const emptyAnalysis: HeroBgContrastAnalysis = {
      dominantBgRgb: fallbackRgb,
      dominantBgHex: rgbToHex(fallbackRgb),
      dominantHeroColors: [],
      lightHeroColorRisk: false,
      lowContrastBoundaryRatio: 0,
      edgePreservationCount: 0,
      confidence: 'review',
      reviewReasons: ['Кадр пустой или слишком маленький'],
    };
    return {
      mask: new Uint8Array(0),
      despillRgba: new Uint8ClampedArray(0),
      bgDetection: {
        dominantRgb: fallbackRgb,
        dominantHex: rgbToHex(fallbackRgb),
        uniformRatio: 0,
        colorSpread: 255,
        isUniform: false,
      },
      contrastAnalysis: emptyAnalysis,
      removal: {
        targetRgb: fallbackRgb,
        targetHex: rgbToHex(fallbackRgb),
        removedPixels: 0,
        remainingOpaquePixels: 0,
        totalPixels: 0,
        opaqueRatio: 0,
        borderRemainingBgRatio: 0,
        possibleHeroErosion: false,
        isEmpty: true,
        contrastAnalysis: emptyAnalysis,
      },
    };
  }

  const bgDetection = detectBorderBackgroundColor(rgba, width, height);
  const targetRgb = options.targetRgb || bgDetection.dominantRgb;
  const baseTol = Math.max(
    VIDEO_RUN_CONFIG.minBgTolerance,
    Math.min(VIDEO_RUN_CONFIG.maxBgTolerance, options.tolerance ?? VIDEO_RUN_CONFIG.defaultBgTolerance),
  );
  const feather = options.edgeFeather !== false;
  const despill = options.despill !== false;

  const edges = computeEdgeMagnitudeMap(rgba, width, height);
  const bgIsLightNeutral = isLightNeutralColor(targetRgb[0], targetRgb[1], targetRgb[2]);

  // Estimate foreground colors before masking so low-contrast white/silver hair gets gentler tolerance
  const heroPalette = extractForegroundPalette(rgba, width, height, targetRgb, 5);
  let hasLightInteriorNearBg = false;
  let hasSoftBorderContrast = false;
  for (let y = Math.floor(height * 0.08); y < Math.ceil(height * 0.88); y += 2) {
    for (let x = Math.floor(width * 0.16); x < Math.ceil(width * 0.84); x += 2) {
      const idx = y * width + x;
      const o = idx * 4;
      if (rgba[o + 3] < 40) continue;
      const r = rgba[o];
      const g = rgba[o + 1];
      const b = rgba[o + 2];
      const d = colorSimilarityDistance(r, g, b, targetRgb);
      if (bgIsLightNeutral && isLightNeutralColor(r, g, b) && d >= 4 && d <= 48) {
        hasLightInteriorNearBg = true;
      }
      if (edges[idx] >= 24 && d <= baseTol * 0.98) {
        hasSoftBorderContrast = true;
      }
    }
  }

  const lightHeroColorRisk =
    bgIsLightNeutral &&
    (hasLightInteriorNearBg ||
      hasSoftBorderContrast ||
      heroPalette.some(([r, g, b]) => isLightNeutralColor(r, g, b)));

  // Protect light hair/clothes against light backgrounds by tightening tolerance before flood-fill,
  // adapting to border colorSpread on uniform digital/studio backdrops when tolerance isn't manually forced.
  const adaptiveLightCap =
    options.tolerance === undefined && bgDetection.isUniform
      ? Math.max(5.5, Math.min(30, bgDetection.colorSpread * 4.2 + 5.5))
      : Math.max(VIDEO_RUN_CONFIG.minBgTolerance, Math.min(baseTol, 30));
  const effectiveTol = lightHeroColorRisk ? Math.min(baseTol, adaptiveLightCap) : baseTol;

  const mask = new Uint8Array(totalPixels);
  for (let i = 0; i < totalPixels; i++) {
    mask[i] = rgba[i * 4 + 3];
  }
  const despillRgba = new Uint8ClampedArray(rgba);

  const visited = new Uint8Array(totalPixels);
  const queue = new Int32Array(totalPixels);
  let head = 0;
  let tail = 0;
  let edgePreservationCount = 0;

  // Higher gradient barrier stops flood-fill from punching into white/silver hair strands or light sleeves
  const edgeBarrierThreshold = lightHeroColorRisk ? 18 : 30;

  const canFloodEnter = (idx: number, fromIdx: number | null): boolean => {
    const o = idx * 4;
    const a = rgba[o + 3];
    if (a <= 14) return true;

    const r = rgba[o];
    const g = rgba[o + 1];
    const b = rgba[o + 2];
    const dist = colorSimilarityDistance(r, g, b, targetRgb);
    if (dist > effectiveTol) return false;

    const edgeStrength = edges[idx];
    const minEdgeDist = lightHeroColorRisk ? 4 : effectiveTol * 0.32;
    if (edgeStrength >= edgeBarrierThreshold && dist > minEdgeDist) {
      edgePreservationCount++;
      return false;
    }

    if (fromIdx !== null) {
      const fO = fromIdx * 4;
      const stepDelta =
        Math.abs(r - rgba[fO]) + Math.abs(g - rgba[fO + 1]) + Math.abs(b - rgba[fO + 2]);
      // Sudden local step inside light/pastel tones signals hair-to-bg or clothing-to-bg edge
      if (lightHeroColorRisk && stepDelta >= 28 && dist >= 10) {
        edgePreservationCount++;
        return false;
      }
    }

    return true;
  };

  const enqueue = (x: number, y: number, fromIdx: number | null) => {
    if (x < 0 || y < 0 || x >= width || y >= height) return;
    const idx = y * width + x;
    if (visited[idx]) return;
    if (!canFloodEnter(idx, fromIdx)) return;
    visited[idx] = 1;
    queue[tail++] = idx;
  };

  for (let x = 0; x < width; x++) {
    enqueue(x, 0, null);
    enqueue(x, height - 1, null);
  }
  for (let y = 1; y < height - 1; y++) {
    enqueue(0, y, null);
    enqueue(width - 1, y, null);
  }

  let removedPixels = 0;
  while (head < tail) {
    const idx = queue[head++];
    if (mask[idx] > 0) {
      mask[idx] = 0;
      removedPixels++;
    }
    const x = idx % width;
    const y = (idx - x) / width;
    enqueue(x - 1, y, idx);
    enqueue(x + 1, y, idx);
    enqueue(x, y - 1, idx);
    enqueue(x, y + 1, idx);
  }

  // Smooth 1px boundary ring, preserve soft hair edges, and suppress color spill
  const [tr, tg, tb] = targetRgb;
  const targetSat = getSaturation(tr, tg, tb);
  const maxTargetChannel = Math.max(tr, tg, tb);
  const dominantChannel =
    targetSat >= 0.22
      ? tr === maxTargetChannel
        ? 0
        : tg === maxTargetChannel
          ? 1
          : 2
      : -1;

  let boundaryCount = 0;
  let lowContrastBoundaryCount = 0;
  const softLimit = effectiveTol * 1.48;

  if (feather || despill) {
    for (let y = 1; y < height - 1; y++) {
      for (let x = 1; x < width - 1; x++) {
        const idx = y * width + x;
        if (visited[idx]) continue;
        const a = mask[idx];
        if (a <= 20) continue;

        const hasClearedNeighbor =
          visited[idx - 1] ||
          visited[idx + 1] ||
          visited[idx - width] ||
          visited[idx + width];
        if (!hasClearedNeighbor) continue;

        boundaryCount++;
        const o = idx * 4;
        const r = rgba[o];
        const g = rgba[o + 1];
        const b = rgba[o + 2];
        const dist = colorSimilarityDistance(r, g, b, targetRgb);
        if (dist < 44) {
          lowContrastBoundaryCount++;
        }

        // Keep crisp/high-edge pixels opaque (e.g. white hair tips on light bg); softly feather ambiguous fringes
        if (feather && dist < softLimit && edges[idx] < edgeBarrierThreshold * 1.35) {
          const factor = Math.max(
            0.28,
            Math.min(1, (dist - effectiveTol * 0.65) / Math.max(1, softLimit - effectiveTol * 0.65)),
          );
          mask[idx] = Math.round(a * factor * 0.9);
        }

        if (despill) {
          suppressBgColorSpill(despillRgba, o, targetRgb, dominantChannel, dist, softLimit);
        }
      }
    }
  }

  for (let i = 0; i < totalPixels; i++) {
    despillRgba[i * 4 + 3] = mask[i];
  }

  let remainingOpaquePixels = 0;
  for (let i = 0; i < totalPixels; i++) {
    if (mask[i] > 24) remainingOpaquePixels++;
  }

  let borderOpaque = 0;
  let borderTotal = 0;
  for (let x = 0; x < width; x++) {
    borderTotal += 2;
    if (mask[x] > 24) borderOpaque++;
    if (mask[(height - 1) * width + x] > 24) borderOpaque++;
  }
  for (let y = 1; y < height - 1; y++) {
    borderTotal += 2;
    if (mask[y * width] > 24) borderOpaque++;
    if (mask[y * width + width - 1] > 24) borderOpaque++;
  }

  const opaqueRatio = remainingOpaquePixels / totalPixels;
  const borderRemainingBgRatio = borderTotal > 0 ? borderOpaque / borderTotal : 0;
  const isEmpty = opaqueRatio < VIDEO_RUN_CONFIG.minCharacterOpaqueRatio;
  const possibleHeroErosion =
    isEmpty || opaqueRatio > VIDEO_RUN_CONFIG.maxCharacterOpaqueRatio;
  const lowContrastBoundaryRatio =
    boundaryCount > 0 ? lowContrastBoundaryCount / boundaryCount : 0;

  const reviewReasons: string[] = [];
  if (!bgDetection.isUniform) {
    reviewReasons.push('Фон по краям неоднородный — возможны следы фона');
  }
  if (lightHeroColorRisk && lowContrastBoundaryRatio > 0.14) {
    reviewReasons.push('Светлые детали героя близки к цвету фона — проверь края');
  } else if (lowContrastBoundaryRatio > 0.28) {
    reviewReasons.push('Край персонажа близок по оттенку к фону');
  }
  if (borderRemainingBgRatio > 0.16 && opaqueRatio < 0.72) {
    reviewReasons.push('По краям кадра остался фрагмент фона');
  }
  if (possibleHeroErosion) {
    reviewReasons.push('Часть персонажа могла слиться с фоном');
  }

  const confidence: 'high' | 'review' = reviewReasons.length > 0 ? 'review' : 'high';
  const contrastAnalysis: HeroBgContrastAnalysis = {
    dominantBgRgb: targetRgb,
    dominantBgHex: rgbToHex(targetRgb),
    dominantHeroColors: heroPalette,
    lightHeroColorRisk,
    lowContrastBoundaryRatio: Number(lowContrastBoundaryRatio.toFixed(3)),
    edgePreservationCount,
    confidence,
    reviewReasons,
  };

  return {
    mask,
    despillRgba,
    bgDetection,
    contrastAnalysis,
    removal: {
      targetRgb,
      targetHex: rgbToHex(targetRgb),
      removedPixels,
      remainingOpaquePixels,
      totalPixels,
      opaqueRatio,
      borderRemainingBgRatio,
      possibleHeroErosion,
      isEmpty,
      contrastAnalysis,
    },
  };
}

/**
 * Border-seeded silhouette-aware background remover with edge barriers, soft edge feathering
 * and color-spill suppression (despill). Operates strictly from outer borders through
 * connected background regions so enclosed hero eyes, hair strands, clothing, and highlights stay safe.
 */
export function removeSolidBackgroundFloodFill(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  options: ChromaRemovalOptions = {},
): ChromaRemovalResult {
  const seg = segmentCharacterSilhouetteMask(rgba, width, height, options);
  if (seg.despillRgba.length === rgba.length) {
    rgba.set(seg.despillRgba);
  }
  return seg.removal;
}

export function measureOpaqueBounds(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
): FrameOpaqueBounds {
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;
  let nonEmptyPixels = 0;
  let edgeOpaque = 0;
  let edgeTotal = 0;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const alpha = rgba[(y * width + x) * 4 + 3];
      if (alpha > 24) {
        nonEmptyPixels++;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
      if (x === 0 || x === width - 1 || y === 0 || y === height - 1) {
        edgeTotal++;
        if (alpha > 160) edgeOpaque++;
      }
    }
  }

  if (maxX < minX || maxY < minY || nonEmptyPixels < 12) {
    return {
      minX: 0,
      minY: 0,
      maxX: 0,
      maxY: 0,
      width: 0,
      height: 0,
      centerX: width / 2,
      bottomY: height - 1,
      nonEmptyPixels,
      edgeOpaqueRatio: edgeTotal > 0 ? edgeOpaque / edgeTotal : 0,
      isClipped: false,
      isEmpty: true,
    };
  }

  const bw = maxX - minX + 1;
  const bh = maxY - minY + 1;
  const edgeOpaqueRatio = edgeTotal > 0 ? edgeOpaque / edgeTotal : 0;

  // Detect if head/feet/limbs are significantly cut off at frame borders
  let topTouchCount = 0;
  let bottomTouchCount = 0;
  let leftTouchCount = 0;
  let rightTouchCount = 0;
  for (let x = 0; x < width; x++) {
    if (rgba[x * 4 + 3] > 160) topTouchCount++;
    if (rgba[((height - 1) * width + x) * 4 + 3] > 160) bottomTouchCount++;
  }
  for (let y = 0; y < height; y++) {
    if (rgba[y * width * 4 + 3] > 160) leftTouchCount++;
    if (rgba[(y * width + width - 1) * 4 + 3] > 160) rightTouchCount++;
  }

  const clippedTopOrBottom =
    topTouchCount >= Math.max(8, bw * 0.14) ||
    bottomTouchCount >= Math.max(8, bw * 0.14);
  const clippedSides =
    leftTouchCount >= Math.max(8, bh * 0.14) ||
    rightTouchCount >= Math.max(8, bh * 0.14);

  return {
    minX,
    minY,
    maxX,
    maxY,
    width: bw,
    height: bh,
    centerX: minX + bw / 2,
    bottomY: maxY + 1,
    nonEmptyPixels,
    edgeOpaqueRatio,
    isClipped: clippedTopOrBottom || clippedSides || edgeOpaqueRatio > 0.18,
    isEmpty: false,
  };
}

function resampleSubregionPremultiplied(
  srcRgba: Uint8ClampedArray,
  srcW: number,
  srcH: number,
  bounds: FrameOpaqueBounds,
  dstRgba: Uint8ClampedArray,
  dstW: number,
  dstH: number,
  dstX: number,
  dstY: number,
  targetDrawW: number,
  targetDrawH: number,
) {
  if (bounds.isEmpty || targetDrawW <= 0 || targetDrawH <= 0) return;

  const startX = Math.max(0, Math.floor(dstX));
  const endX = Math.min(dstW - 1, Math.ceil(dstX + targetDrawW) - 1);
  const startY = Math.max(0, Math.floor(dstY));
  const endY = Math.min(dstH - 1, Math.ceil(dstY + targetDrawH) - 1);

  if (
    Math.abs(targetDrawW - bounds.width) < 0.01 &&
    Math.abs(targetDrawH - bounds.height) < 0.01
  ) {
    const intDstX = Math.round(dstX);
    const intDstY = Math.round(dstY);
    for (let sy = 0; sy < bounds.height; sy++) {
      const py = intDstY + sy;
      const srcY = bounds.minY + sy;
      if (py < 0 || py >= dstH || srcY < 0 || srcY >= srcH) continue;
      for (let sx = 0; sx < bounds.width; sx++) {
        const px = intDstX + sx;
        const srcX = bounds.minX + sx;
        if (px < 0 || px >= dstW || srcX < 0 || srcX >= srcW) continue;
        const si = (srcY * srcW + srcX) * 4;
        if (srcRgba[si + 3] <= 1) continue;
        const di = (py * dstW + px) * 4;
        dstRgba[di] = srcRgba[si];
        dstRgba[di + 1] = srcRgba[si + 1];
        dstRgba[di + 2] = srcRgba[si + 2];
        dstRgba[di + 3] = srcRgba[si + 3];
      }
    }
    return;
  }

  for (let py = startY; py <= endY; py++) {
    const v = ((py + 0.5 - dstY) / targetDrawH) * bounds.height + bounds.minY - 0.5;
    const y0 = Math.max(0, Math.min(srcH - 1, Math.floor(v)));
    const y1 = Math.max(0, Math.min(srcH - 1, y0 + 1));
    const fy = Math.max(0, Math.min(1, v - y0));

    for (let px = startX; px <= endX; px++) {
      const u = ((px + 0.5 - dstX) / targetDrawW) * bounds.width + bounds.minX - 0.5;
      const x0 = Math.max(0, Math.min(srcW - 1, Math.floor(u)));
      const x1 = Math.max(0, Math.min(srcW - 1, x0 + 1));
      const fx = Math.max(0, Math.min(1, u - x0));

      const i00 = (y0 * srcW + x0) * 4;
      const i10 = (y0 * srcW + x1) * 4;
      const i01 = (y1 * srcW + x0) * 4;
      const i11 = (y1 * srcW + x1) * 4;

      const w00 = (1 - fx) * (1 - fy);
      const w10 = fx * (1 - fy);
      const w01 = (1 - fx) * fy;
      const w11 = fx * fy;

      const a00 = srcRgba[i00 + 3] / 255;
      const a10 = srcRgba[i10 + 3] / 255;
      const a01 = srcRgba[i01 + 3] / 255;
      const a11 = srcRgba[i11 + 3] / 255;

      const outA = a00 * w00 + a10 * w10 + a01 * w01 + a11 * w11;
      if (outA <= 0.004) continue;

      const pmR =
        srcRgba[i00] * a00 * w00 +
        srcRgba[i10] * a10 * w10 +
        srcRgba[i01] * a01 * w01 +
        srcRgba[i11] * a11 * w11;
      const pmG =
        srcRgba[i00 + 1] * a00 * w00 +
        srcRgba[i10 + 1] * a10 * w10 +
        srcRgba[i01 + 1] * a01 * w01 +
        srcRgba[i11 + 1] * a11 * w11;
      const pmB =
        srcRgba[i00 + 2] * a00 * w00 +
        srcRgba[i10 + 2] * a10 * w10 +
        srcRgba[i01 + 2] * a01 * w01 +
        srcRgba[i11 + 2] * a11 * w11;

      const di = (py * dstW + px) * 4;
      dstRgba[di] = Math.min(255, Math.round(pmR / outA));
      dstRgba[di + 1] = Math.min(255, Math.round(pmG / outA));
      dstRgba[di + 2] = Math.min(255, Math.round(pmB / outA));
      dstRgba[di + 3] = Math.min(255, Math.round(outA * 255));
    }
  }
}

export interface AnalyzeAndNormalizeOptions {
  targetRgb?: [number, number, number];
  tolerance?: number;
  manualOffsets?: Array<{ dx: number; dy: number }>;
  precomputedMasks?: PrecomputedFrameMaskInput[];
  normalizedMaxDim?: number;
  paddingRatio?: number;
  motionType?: 'idle' | 'run' | 'jump' | 'fall';
}

/**
 * Detects the lowest opaque foot/support row of a character frame while ignoring isolated
 * 1px edge dust specks.
 */
export function detectFrameFootY(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
): number | null {
  if (width <= 0 || height <= 0 || rgba.length < width * height * 4) return null;
  let totalOpaque = 0;
  let bottomMostValidY: number | null = null;
  for (let y = height - 1; y >= 0; y--) {
    let rowOpaque = 0;
    const rowBase = y * width * 4;
    for (let x = 0; x < width; x++) {
      if (rgba[rowBase + x * 4 + 3] > 96) {
        rowOpaque++;
      }
    }
    totalOpaque += rowOpaque;
    if (bottomMostValidY === null && rowOpaque >= 2) {
      bottomMostValidY = y + 1;
    }
  }
  if (totalOpaque < 18 || bottomMostValidY === null) return null;
  return bottomMostValidY;
}

/**
 * Evaluates where character feet sit relative to the shared ground line across frames
 * and calculates per-frame vertical alignment offsets without forcing Jump/Fall to the floor.
 */
export function analyzeFootBaseline(
  frames: Array<{ rgba: Uint8ClampedArray; width: number; height: number }>,
  motionType: 'idle' | 'run' | 'jump' | 'fall' = 'run',
  explicitGroundY?: number,
): FootBaselineAnalysis {
  const refH = frames[0]?.height ?? 140;
  const fallbackGround =
    typeof explicitGroundY === 'number'
      ? explicitGroundY
      : Math.max(40, refH - Math.max(8, Math.round(refH * VIDEO_RUN_CONFIG.paddingRatio)));

  const frameFootYs = frames.map((f) => detectFrameFootY(f.rgba, f.width, f.height));
  const validEntries = frameFootYs
    .map((fy, idx) => (fy !== null ? { idx, fy } : null))
    .filter((v): v is { idx: number; fy: number } => Boolean(v));

  if (frames.length === 0 || validEntries.length < Math.ceil(frames.length * 0.5)) {
    return {
      status: 'Не удалось точно определить положение ног',
      groundY: fallbackGround,
      frameFootYs,
      frameFootOffsetsPx: frameFootYs.map(() => null),
      medianDeltaPx: 0,
      maxJumpPx: 0,
      recommendedDyCorrections: frames.map(() => 0),
    };
  }

  const deltas = validEntries.map((v) => fallbackGround - v.fy);
  const sortedDeltas = [...deltas].sort((a, b) => a - b);
  const medianDeltaPx = sortedDeltas[Math.floor(sortedDeltas.length / 2)];
  const minFootY = Math.min(...validEntries.map((v) => v.fy));
  const maxFootY = Math.max(...validEntries.map((v) => v.fy));
  const maxJumpPx = Math.round(maxFootY - minFootY);

  const maxBelowGroundPx = Math.max(0, ...deltas.map((d) => (d < 0 ? -d : 0)));
  // Support feet are the lowest half of frames (so run flight phase doesn't trigger false alarm)
  const supportSlice = sortedDeltas.slice(0, Math.max(1, Math.ceil(sortedDeltas.length * 0.6)));
  const supportMedianDeltaPx = supportSlice[Math.floor(supportSlice.length / 2)];

  let status: FootBaselineStatus = 'Ноги стоят на земле';
  if (maxBelowGroundPx > 4 || medianDeltaPx < -4) {
    status = 'Герой опускается ниже линии';
  } else if (motionType === 'run') {
    if (supportMedianDeltaPx > 6 || medianDeltaPx > 14) {
      status = 'Герой немного выше линии';
    } else {
      status = 'Ноги стоят на земле';
    }
  } else if (motionType === 'idle') {
    if (medianDeltaPx > 5 || supportMedianDeltaPx > 5) {
      status = 'Герой немного выше линии';
    } else {
      status = 'Ноги стоят на земле';
    }
  } else {
    // Jump / Fall naturally spend frames in the air above groundY
    if (medianDeltaPx > 6) {
      status = 'Герой немного выше линии';
    } else {
      status = 'Ноги стоят на земле';
    }
  }

  const lowestPointOffset = Math.min(...deltas);
  const recommendedDyCorrections = frameFootYs.map((fy) => {
    if (fy === null) return 0;
    if (motionType === 'idle' || motionType === 'run') {
      return Math.round(fallbackGround - fy);
    }
    // For Jump & Fall: never crush airborne frames to ground; only lift if dipping below groundY
    return lowestPointOffset < 0 ? Math.round(-lowestPointOffset) : 0;
  });

  return {
    status,
    groundY: fallbackGround,
    frameFootYs,
    frameFootOffsetsPx: frameFootYs.map((fy) => (fy !== null ? Math.round(fallbackGround - fy) : null)),
    medianDeltaPx: Math.round(medianDeltaPx),
    maxJumpPx,
    recommendedDyCorrections,
  };
}

/**
 * Compares two motion frame sets at equalized dimensions to verify Jump differs from Run
 * and Fall differs from Jump.
 */
export function computeMotionPairDifference(
  framesA: Array<{ rgba: Uint8ClampedArray; width: number; height: number }>,
  framesB: Array<{ rgba: Uint8ClampedArray; width: number; height: number }>,
): { avgDiff: number; isDistinct: boolean } {
  if (framesA.length === 0 || framesB.length === 0) {
    return { avgDiff: 0, isDistinct: false };
  }
  const gw = 48;
  const gh = 48;
  const toSignature = (f: { rgba: Uint8ClampedArray; width: number; height: number }) => {
    const out = new Float32Array(gw * gh);
    for (let y = 0; y < gh; y++) {
      const sy = Math.min(f.height - 1, Math.floor((y / gh) * f.height));
      for (let x = 0; x < gw; x++) {
        const sx = Math.min(f.width - 1, Math.floor((x / gw) * f.width));
        out[y * gw + x] = f.rgba[(sy * f.width + sx) * 4 + 3] > 60 ? 1 : 0;
      }
    }
    return out;
  };
  const sigA = framesA.map(toSignature);
  const sigB = framesB.map(toSignature);
  let totalMinDiff = 0;
  for (const b of sigB) {
    let bestMatchDiff = Infinity;
    for (const a of sigA) {
      let diff = 0;
      for (let i = 0; i < gw * gh; i++) {
        if (a[i] !== b[i]) diff++;
      }
      const norm = diff / (gw * gh);
      if (norm < bestMatchDiff) bestMatchDiff = norm;
    }
    totalMinDiff += bestMatchDiff;
  }
  const avgDiff = totalMinDiff / sigB.length;
  return {
    avgDiff: Number(avgDiff.toFixed(4)),
    isDistinct: avgDiff >= 0.025,
  };
}

/**
 * Full pixel pipeline on selected candidate frames:
 * 1. Auto-detects solid background color & uniformity
 * 2. Performs border-seeded connected flood-fill background removal + edge smoothing/despill
 * 3. Measures tight opaque character bounding boxes and verifies clipping, scale, and drift
 * 4. Normalizes all frames onto identical canvas dimensions with unified scale and motion-aware alignment
 */
export function analyzeAndNormalizeFrames(
  rawFrames: RgbaFrame[],
  options: AnalyzeAndNormalizeOptions = {},
): NormalizeFramesResult {
  const motionType = options.motionType ?? 'run';
  if (rawFrames.length === 0) {
    return {
      frames: [],
      detectedBgRgb: [255, 255, 255],
      detectedBgHex: '#FFFFFF',
      isBgUniform: false,
      hasClippingIssue: false,
      hasScaleJump: false,
      hasPositionDrift: false,
      hasEdgeResidue: false,
      hasHeroErosion: false,
      hasWhiteBgProblem: false,
      blockingError: VIDEO_RUN_ERROR_MESSAGES.unreadable,
      warnings: [],
    };
  }

  const bgDetections = rawFrames.map((f) =>
    detectBorderBackgroundColor(f.rgba, f.width, f.height),
  );
  const uniformCount = bgDetections.filter((d) => d.isUniform).length;
  const isBgUniform = uniformCount >= Math.ceil(rawFrames.length * 0.5);

  const primaryBgRgb = options.targetRgb || bgDetections[0].dominantRgb;
  const primaryBgHex = rgbToHex(primaryBgRgb);

  const workingFrames = rawFrames.map((f, index) => {
    const precomputed = options.precomputedMasks?.[index];
    const totalPixels = f.width * f.height;
    const copy = new Uint8ClampedArray(f.rgba);
    const frameTargetRgb = options.targetRgb || bgDetections[index].dominantRgb;

    let removal: ChromaRemovalResult;
    let autoMask: Uint8Array | undefined;
    let contrastAnalysis: HeroBgContrastAnalysis | undefined;

    if (precomputed?.mask && precomputed.mask.length === totalPixels) {
      // Non-destructive composition from untouched originalFrame RGB + active transparency mask
      for (let i = 0; i < totalPixels; i++) {
        copy[i * 4 + 3] = precomputed.mask[i];
      }
      autoMask = precomputed.mask;
      let removedPixels = 0;
      let remainingOpaquePixels = 0;
      for (let i = 0; i < totalPixels; i++) {
        if (copy[i * 4 + 3] > 24) remainingOpaquePixels++;
        else removedPixels++;
      }
      let borderOpaque = 0;
      let borderTotal = 0;
      for (let x = 0; x < f.width; x++) {
        borderTotal += 2;
        if (copy[x * 4 + 3] > 24) borderOpaque++;
        if (copy[((f.height - 1) * f.width + x) * 4 + 3] > 24) borderOpaque++;
      }
      for (let y = 1; y < f.height - 1; y++) {
        borderTotal += 2;
        if (copy[y * f.width * 4 + 3] > 24) borderOpaque++;
        if (copy[(y * f.width + f.width - 1) * 4 + 3] > 24) borderOpaque++;
      }
      const opaqueRatio = totalPixels > 0 ? remainingOpaquePixels / totalPixels : 0;
      const borderRemainingBgRatio = borderTotal > 0 ? borderOpaque / borderTotal : 0;
      const isEmpty = opaqueRatio < VIDEO_RUN_CONFIG.minCharacterOpaqueRatio;
      const possibleHeroErosion =
        !precomputed.hasManualEdits &&
        (isEmpty || opaqueRatio > VIDEO_RUN_CONFIG.maxCharacterOpaqueRatio);
      removal = {
        targetRgb: frameTargetRgb,
        targetHex: rgbToHex(frameTargetRgb),
        removedPixels,
        remainingOpaquePixels,
        totalPixels,
        opaqueRatio,
        borderRemainingBgRatio,
        possibleHeroErosion,
        isEmpty,
      };
    } else if (precomputed?.skipBgRemoval) {
      let remainingOpaquePixels = 0;
      for (let i = 0; i < totalPixels; i++) {
        if (copy[i * 4 + 3] > 24) remainingOpaquePixels++;
      }
      const opaqueRatio = totalPixels > 0 ? remainingOpaquePixels / totalPixels : 0;
      removal = {
        targetRgb: frameTargetRgb,
        targetHex: rgbToHex(frameTargetRgb),
        removedPixels: totalPixels - remainingOpaquePixels,
        remainingOpaquePixels,
        totalPixels,
        opaqueRatio,
        borderRemainingBgRatio: 0,
        possibleHeroErosion: opaqueRatio < VIDEO_RUN_CONFIG.minCharacterOpaqueRatio,
        isEmpty: opaqueRatio < VIDEO_RUN_CONFIG.minCharacterOpaqueRatio,
      };
    } else {
      const seg = segmentCharacterSilhouetteMask(f.rgba, f.width, f.height, {
        targetRgb: frameTargetRgb,
        tolerance: options.tolerance ?? VIDEO_RUN_CONFIG.defaultBgTolerance,
        edgeFeather: true,
        despill: true,
      });
      copy.set(seg.despillRgba);
      autoMask = seg.mask;
      removal = seg.removal;
      contrastAnalysis = seg.contrastAnalysis;
    }

    const bounds = measureOpaqueBounds(copy, f.width, f.height);
    return {
      index,
      timeSec: f.timeSec ?? index * 0.5,
      width: f.width,
      height: f.height,
      rgba: copy,
      autoMask,
      precomputed,
      contrastAnalysis,
      removal,
      bgDetection: bgDetections[index],
      bounds,
      aspectRatio: !bounds.isEmpty && bounds.height > 0 ? bounds.width / bounds.height : 1,
      fgMeanRgb: (() => {
        if (bounds.isEmpty) return null;
        let rS = 0;
        let gS = 0;
        let bS = 0;
        let cnt = 0;
        const step = Math.max(1, Math.floor((f.width * f.height) / 1600));
        for (let p = 0; p < f.width * f.height; p += step) {
          const o = p * 4;
          if (copy[o + 3] >= 180) {
            rS += copy[o];
            gS += copy[o + 1];
            bS += copy[o + 2];
            cnt++;
          }
        }
        return cnt > 0
          ? ([Math.round(rS / cnt), Math.round(gS / cnt), Math.round(bS / cnt)] as [number, number, number])
          : null;
      })(),
    };
  });

  const nonEmptyHeights = workingFrames
    .filter((f) => !f.bounds.isEmpty)
    .map((f) => f.bounds.height)
    .sort((a, b) => a - b);
  const nonEmptyWidths = workingFrames
    .filter((f) => !f.bounds.isEmpty)
    .map((f) => f.bounds.width)
    .sort((a, b) => a - b);

  const medianHeight =
    nonEmptyHeights.length > 0
      ? nonEmptyHeights[Math.floor(nonEmptyHeights.length / 2)]
      : 100;
  const medianWidth =
    nonEmptyWidths.length > 0
      ? nonEmptyWidths[Math.floor(nonEmptyWidths.length / 2)]
      : 100;

  const centerXs = workingFrames
    .filter((f) => !f.bounds.isEmpty)
    .map((f) => f.bounds.centerX);
  const bottomYs = workingFrames
    .filter((f) => !f.bounds.isEmpty)
    .map((f) => f.bounds.bottomY);

  const centerSpread =
    centerXs.length > 1 ? Math.max(...centerXs) - Math.min(...centerXs) : 0;
  const bottomSpread =
    bottomYs.length > 1 ? Math.max(...bottomYs) - Math.min(...bottomYs) : 0;

  const hasPositionDrift =
    centerSpread > Math.max(24, medianWidth * VIDEO_RUN_CONFIG.maxCenterDriftRatio) ||
    (motionType !== 'jump' &&
      motionType !== 'fall' &&
      bottomSpread > Math.max(24, medianHeight * VIDEO_RUN_CONFIG.maxVerticalDriftRatio));

  const clippedCount = workingFrames.filter((f) => f.bounds.isClipped).length;
  const hasClippingIssue = clippedCount >= Math.max(2, Math.ceil(rawFrames.length * 0.4));

  const minHeightRatio =
    nonEmptyHeights.length > 0 && medianHeight > 0
      ? Math.min(...nonEmptyHeights) / medianHeight
      : 1;
  const hasScaleJump =
    nonEmptyHeights.length > 1 &&
    minHeightRatio < VIDEO_RUN_CONFIG.maxScaleDropRatio;

  const hasEdgeResidue = workingFrames.some(
    (f) => f.removal.borderRemainingBgRatio > 0.16 && !f.bounds.isClipped,
  );
  const erodedCount = workingFrames.filter((f) => f.removal.possibleHeroErosion).length;
  const hasHeroErosion = erodedCount >= Math.ceil(rawFrames.length * 0.5);
  const hasWhiteBgProblem = Boolean(!isBgUniform || hasEdgeResidue || hasHeroErosion);

  const nonEmptyAspects = workingFrames
    .filter((f) => !f.bounds.isEmpty)
    .map((f) => f.aspectRatio)
    .sort((a, b) => a - b);
  const medianAspect =
    nonEmptyAspects.length > 0
      ? nonEmptyAspects[Math.floor(nonEmptyAspects.length / 2)]
      : 0.6;
  const hasOrientationDrift =
    nonEmptyAspects.length > 1 &&
    nonEmptyAspects.some(
      (ar) => ar > medianAspect * 1.55 || ar < medianAspect * 0.58,
    );

  const fgColors = workingFrames
    .map((f) => f.fgMeanRgb)
    .filter((c): c is [number, number, number] => Boolean(c));
  const medianFgRgb: [number, number, number] | null =
    fgColors.length > 1
      ? [
          [...fgColors].map((c) => c[0]).sort((a, b) => a - b)[Math.floor(fgColors.length / 2)],
          [...fgColors].map((c) => c[1]).sort((a, b) => a - b)[Math.floor(fgColors.length / 2)],
          [...fgColors].map((c) => c[2]).sort((a, b) => a - b)[Math.floor(fgColors.length / 2)],
        ]
      : null;
  const hasAppearanceShift =
    medianFgRgb !== null &&
    fgColors.some((c) => {
      const dr = c[0] - medianFgRgb[0];
      const dg = c[1] - medianFgRgb[1];
      const db = c[2] - medianFgRgb[2];
      return Math.sqrt(0.299 * dr * dr + 0.587 * dg * dg + 0.114 * db * db) > 48;
    });

  const warnings: string[] = [];
  if (!isBgUniform) {
    warnings.push(VIDEO_RUN_ERROR_MESSAGES.nonUniformBg);
  }
  if (hasClippingIssue) {
    warnings.push(VIDEO_RUN_ERROR_MESSAGES.clipped);
  }
  if (hasScaleJump) {
    warnings.push(VIDEO_RUN_WARNING_MESSAGES.frameShrunk);
  }
  if (hasPositionDrift) {
    warnings.push(VIDEO_RUN_WARNING_MESSAGES.heroDrifting);
  }
  if (hasEdgeResidue) {
    warnings.push(VIDEO_RUN_WARNING_MESSAGES.bgRemainingEdges);
  }
  if (hasHeroErosion) {
    warnings.push(VIDEO_RUN_WARNING_MESSAGES.heroMatchesBg);
  }
  if (hasOrientationDrift) {
    warnings.push(VIDEO_RUN_WARNING_MESSAGES.sideViewChanged);
  }
  if (hasAppearanceShift) {
    warnings.push(VIDEO_RUN_WARNING_MESSAGES.appearanceChanged);
  }

  // Compute unified canvas size and uniform scale across all frames
  const maxContentW = Math.max(
    48,
    ...workingFrames.map((f) => (f.bounds.isEmpty ? 0 : f.bounds.width)),
  );
  const maxContentH = Math.max(
    48,
    ...workingFrames.map((f) => (f.bounds.isEmpty ? 0 : f.bounds.height)),
  );
  const targetMaxDim = options.normalizedMaxDim ?? VIDEO_RUN_CONFIG.normalizedMaxDim;
  const padRatio = options.paddingRatio ?? VIDEO_RUN_CONFIG.paddingRatio;
  const scale = Math.min(1, (targetMaxDim * (1 - padRatio * 2)) / Math.max(maxContentW, maxContentH));

  const isAirborneMotion = motionType === 'jump' || motionType === 'fall';
  const nonEmptySrcBottoms = workingFrames
    .filter((f) => !f.bounds.isEmpty)
    .map((f) => f.bounds.bottomY);
  const srcGroundY =
    nonEmptySrcBottoms.length > 0 ? Math.max(...nonEmptySrcBottoms) : rawFrames[0].height;
  const maxSourceLiftPx = isAirborneMotion
    ? Math.min(
        Math.round(targetMaxDim * 0.28),
        Math.max(0, ...nonEmptySrcBottoms.map((by) => Math.round((srcGroundY - by) * scale))),
      )
    : motionType === 'run'
      ? Math.min(
          10,
          Math.max(0, ...nonEmptySrcBottoms.map((by) => Math.round((srcGroundY - by) * scale))),
        )
      : 0;

  const scaledMaxW = Math.ceil(maxContentW * scale);
  const scaledMaxH = Math.ceil(maxContentH * scale) + maxSourceLiftPx;
  const effectiveOutSpan = Math.max(scaledMaxW, scaledMaxH) / Math.max(0.2, 1 - padRatio * 2);
  const padPx = Math.max(24, Math.round(Math.min(targetMaxDim, effectiveOutSpan) * padRatio));
  const outW = Math.max(140, scaledMaxW + padPx * 2 + (scaledMaxW % 2));
  const outH = Math.max(140, scaledMaxH + padPx * 2 + (scaledMaxH % 2));
  const groundY = outH - padPx;
  const medianCenterX =
    centerXs.length > 0 ? centerXs.reduce((a, b) => a + b, 0) / centerXs.length : rawFrames[0].width / 2;

  const normalizedFrames: NormalizedRunFrame[] = workingFrames.map((wf, idx) => {
    const outRgba = new Uint8ClampedArray(outW * outH * 4);
    const offset = options.manualOffsets?.[idx] || { dx: 0, dy: 0 };

    if (!wf.bounds.isEmpty) {
      // Uniform scale across all frames + motion-aware ground/airborne placement
      const drawW = Math.max(1, wf.bounds.width * scale);
      const drawH = Math.max(1, wf.bounds.height * scale);
      const rawLift = Math.max(0, (srcGroundY - wf.bounds.bottomY) * scale);
      const liftPx = isAirborneMotion
        ? Math.min(maxSourceLiftPx, rawLift)
        : motionType === 'run'
          ? Math.min(10, rawLift * 0.45)
          : 0;
      const isUnitScale = Math.abs(scale - 1) < 1e-4;
      const rawDstX = outW / 2 - drawW / 2 + offset.dx;
      const rawDstY = groundY - drawH - liftPx + offset.dy;
      const dstX = isUnitScale ? Math.round(rawDstX) : rawDstX;
      const dstY = isUnitScale ? Math.round(rawDstY) : rawDstY;

      resampleSubregionPremultiplied(
        wf.rgba,
        wf.width,
        wf.height,
        wf.bounds,
        outRgba,
        outW,
        outH,
        dstX,
        dstY,
        drawW,
        drawH,
      );
    }

    const normBounds = measureOpaqueBounds(outRgba, outW, outH);
    const scaleRatio = medianHeight > 0 && !wf.bounds.isEmpty ? wf.bounds.height / medianHeight : 1;
    const centerOffsetRatio =
      medianWidth > 0 && !wf.bounds.isEmpty
        ? Math.abs(wf.bounds.centerX - medianCenterX) / medianWidth
        : 0;

    const frameWarnings: string[] = [];
    if (wf.bounds.isClipped) frameWarnings.push('Персонаж касается края кадра');
    if (scaleRatio < VIDEO_RUN_CONFIG.maxScaleDropRatio) frameWarnings.push('Герой меньше обычного');
    if (wf.removal.possibleHeroErosion) frameWarnings.push('Фон и герой почти одного цвета');
    if (
      !wf.bounds.isEmpty &&
      nonEmptyAspects.length > 1 &&
      (wf.aspectRatio > medianAspect * 1.55 || wf.aspectRatio < medianAspect * 0.58)
    ) {
      frameWarnings.push('Ракурс отличается от бокового');
    }
    if (wf.fgMeanRgb && medianFgRgb) {
      const dr = wf.fgMeanRgb[0] - medianFgRgb[0];
      const dg = wf.fgMeanRgb[1] - medianFgRgb[1];
      const db = wf.fgMeanRgb[2] - medianFgRgb[2];
      if (Math.sqrt(0.299 * dr * dr + 0.587 * dg * dg + 0.114 * db * db) > 48) {
        frameWarnings.push('Внешность или цвета отличаются от других кадров');
      }
    }

    const reviewReasons = Array.from(
      new Set([
        ...(wf.precomputed?.reviewReasons || []),
        ...(wf.contrastAnalysis?.reviewReasons || []),
        ...frameWarnings,
      ]),
    );
    const status: FrameProcessingStatus = wf.precomputed?.hasManualEdits
      ? 'manual'
      : wf.precomputed?.status === 'manual'
        ? 'manual'
        : wf.contrastAnalysis?.confidence === 'review' || reviewReasons.length > 0
          ? 'needs_review'
          : 'processed';

    return {
      index: idx,
      timeSec: wf.timeSec,
      width: outW,
      height: outH,
      rgba: outRgba,
      autoMask: wf.autoMask,
      sourceBounds: wf.bounds,
      normalizedBounds: normBounds,
      quality: {
        index: idx,
        timeSec: wf.timeSec,
        bounds: wf.bounds,
        bgRemoval: wf.removal,
        bgDetection: wf.bgDetection,
        contrastAnalysis: wf.contrastAnalysis,
        status,
        reviewReasons,
        scaleRatioVsMedian: Number(scaleRatio.toFixed(2)),
        centerOffsetRatio: Number(centerOffsetRatio.toFixed(2)),
        warnings: frameWarnings,
      },
    };
  });

  const allEmpty = normalizedFrames.every((f) => f.normalizedBounds.isEmpty);
  let blockingError: string | null = null;
  if (allEmpty) {
    blockingError = !isBgUniform
      ? VIDEO_RUN_ERROR_MESSAGES.nonUniformBg
      : VIDEO_RUN_WARNING_MESSAGES.heroMatchesBg;
  }

  const footBaseline = analyzeFootBaseline(normalizedFrames, motionType, groundY);
  const hasReviewFrames = normalizedFrames.some((f) => f.quality.status === 'needs_review');

  return {
    frames: normalizedFrames,
    detectedBgRgb: primaryBgRgb,
    detectedBgHex: primaryBgHex,
    isBgUniform,
    hasClippingIssue,
    hasScaleJump,
    hasPositionDrift,
    hasEdgeResidue,
    hasHeroErosion,
    hasWhiteBgProblem,
    hasOrientationDrift,
    hasAppearanceShift,
    hasReviewFrames,
    footBaseline,
    groundY,
    blockingError,
    warnings,
  };
}

/**
 * Converts a normalized RGBA frame buffer to an in-memory PNG File
 * and releases temporary Canvas memory immediately.
 */
export async function rgbaFrameToPngFile(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  fileName: string,
): Promise<{ file: File; dataUrl: string }> {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error(VIDEO_RUN_ERROR_MESSAGES.insufficientResources);
  }
  try {
    const imgData = new ImageData(new Uint8ClampedArray(rgba), width, height);
    ctx.putImageData(imgData, 0, 0);
    const dataUrl = canvas.toDataURL('image/png');
    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error(VIDEO_RUN_ERROR_MESSAGES.alignmentFailed))),
        'image/png',
      );
    });
    const file = new File([blob], fileName, { type: 'image/png' });
    return { file, dataUrl };
  } finally {
    canvas.width = 0;
    canvas.height = 0;
  }
}

/**
 * Loads a replacement PNG/image File into an RgbaFrame so individual frame replacement
 * matches the workshop pipeline and preserves transparency.
 */
export async function imageFileToRgbaFrame(
  file: File,
  maxDim: number = Math.max(1536, VIDEO_RUN_CONFIG.normalizedMaxDim),
): Promise<RgbaFrame> {
  const srcUrl = URL.createObjectURL(file);
  const canvas = document.createElement('canvas');
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Не удалось открыть выбранное изображение.'));
      el.src = srcUrl;
    });
    const natW = Math.max(1, img.naturalWidth);
    const natH = Math.max(1, img.naturalHeight);
    const scale = Math.min(1, maxDim / Math.max(natW, natH));
    const w = Math.max(1, Math.round(natW * scale));
    const h = Math.max(1, Math.round(natH * scale));
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Не удалось прочитать пиксели изображения.');
    }
    ctx.imageSmoothingEnabled = scale < 1;
    if (scale < 1) {
      ctx.imageSmoothingQuality = 'high';
    }
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);
    const imgData = ctx.getImageData(0, 0, w, h);
    return {
      width: w,
      height: h,
      rgba: new Uint8ClampedArray(imgData.data),
    };
  } finally {
    URL.revokeObjectURL(srcUrl);
    canvas.width = 0;
    canvas.height = 0;
  }
}
