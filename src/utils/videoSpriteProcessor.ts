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
 * Border-seeded BFS flood-fill solid background remover with soft edge feathering
 * and color-spill suppression (despill). Operates strictly from outer borders through
 * connected background regions so enclosed hero eyes, clothing, and highlights stay safe.
 */
export function removeSolidBackgroundFloodFill(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  options: ChromaRemovalOptions = {},
): ChromaRemovalResult {
  const totalPixels = width * height;
  if (width <= 0 || height <= 0 || rgba.length < totalPixels * 4) {
    const fallbackRgb: [number, number, number] = options.targetRgb || [255, 255, 255];
    return {
      targetRgb: fallbackRgb,
      targetHex: rgbToHex(fallbackRgb),
      removedPixels: 0,
      remainingOpaquePixels: 0,
      totalPixels: 0,
      opaqueRatio: 0,
      borderRemainingBgRatio: 0,
      possibleHeroErosion: false,
      isEmpty: true,
    };
  }

  const detected = options.targetRgb
    ? null
    : detectBorderBackgroundColor(rgba, width, height);
  const targetRgb = options.targetRgb || detected!.dominantRgb;
  const tol = Math.max(
    VIDEO_RUN_CONFIG.minBgTolerance,
    Math.min(VIDEO_RUN_CONFIG.maxBgTolerance, options.tolerance ?? VIDEO_RUN_CONFIG.defaultBgTolerance),
  );
  const feather = options.edgeFeather !== false;
  const despill = options.despill !== false;

  const visited = new Uint8Array(totalPixels);
  const queue = new Int32Array(totalPixels);
  let head = 0;
  let tail = 0;

  const isBgCandidate = (idx: number): boolean => {
    const o = idx * 4;
    const a = rgba[o + 3];
    if (a <= 14) return true;
    const dist = colorSimilarityDistance(rgba[o], rgba[o + 1], rgba[o + 2], targetRgb);
    return dist <= tol;
  };

  const enqueue = (x: number, y: number) => {
    if (x < 0 || y < 0 || x >= width || y >= height) return;
    const idx = y * width + x;
    if (visited[idx]) return;
    if (!isBgCandidate(idx)) return;
    visited[idx] = 1;
    queue[tail++] = idx;
  };

  for (let x = 0; x < width; x++) {
    enqueue(x, 0);
    enqueue(x, height - 1);
  }
  for (let y = 1; y < height - 1; y++) {
    enqueue(0, y);
    enqueue(width - 1, y);
  }

  let removedPixels = 0;
  while (head < tail) {
    const idx = queue[head++];
    const o = idx * 4;
    if (rgba[o + 3] > 0) {
      rgba[o + 3] = 0;
      removedPixels++;
    }
    const x = idx % width;
    const y = (idx - x) / width;
    enqueue(x - 1, y);
    enqueue(x + 1, y);
    enqueue(x, y - 1);
    enqueue(x, y + 1);
  }

  // Smooth 1px boundary ring & suppress background color fringe (despill)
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

  if (feather || despill) {
    const softLimit = tol * 1.48;
    for (let y = 1; y < height - 1; y++) {
      for (let x = 1; x < width - 1; x++) {
        const idx = y * width + x;
        if (visited[idx]) continue;
        const o = idx * 4;
        const a = rgba[o + 3];
        if (a <= 20) continue;

        const hasClearedNeighbor =
          visited[idx - 1] ||
          visited[idx + 1] ||
          visited[idx - width] ||
          visited[idx + width];
        if (!hasClearedNeighbor) continue;

        const r = rgba[o];
        const g = rgba[o + 1];
        const b = rgba[o + 2];
        const dist = colorSimilarityDistance(r, g, b, targetRgb);

        if (feather && dist < softLimit) {
          const factor = Math.max(0.18, Math.min(1, (dist - tol * 0.7) / Math.max(1, softLimit - tol * 0.7)));
          rgba[o + 3] = Math.round(a * factor * 0.85);
        }

        if (despill && dominantChannel !== -1 && dist < softLimit * 1.25) {
          if (dominantChannel === 1) {
            const limit = Math.round(Math.max(r, b) * 0.72 + Math.min(r, b) * 0.28 + 10);
            if (g > limit) rgba[o + 1] = limit;
          } else if (dominantChannel === 2) {
            const limit = Math.round(Math.max(r, g) * 0.72 + Math.min(r, g) * 0.28 + 10);
            if (b > limit) rgba[o + 2] = limit;
          } else if (dominantChannel === 0) {
            const limit = Math.round(Math.max(g, b) * 0.72 + Math.min(g, b) * 0.28 + 10);
            if (r > limit) rgba[o] = limit;
          }
        }
      }
    }
  }

  let remainingOpaquePixels = 0;
  for (let i = 0; i < totalPixels; i++) {
    if (rgba[i * 4 + 3] > 24) remainingOpaquePixels++;
  }

  let borderOpaque = 0;
  let borderTotal = 0;
  for (let x = 0; x < width; x++) {
    borderTotal += 2;
    if (rgba[x * 4 + 3] > 24) borderOpaque++;
    if (rgba[((height - 1) * width + x) * 4 + 3] > 24) borderOpaque++;
  }
  for (let y = 1; y < height - 1; y++) {
    borderTotal += 2;
    if (rgba[y * width * 4 + 3] > 24) borderOpaque++;
    if (rgba[(y * width + width - 1) * 4 + 3] > 24) borderOpaque++;
  }

  const opaqueRatio = remainingOpaquePixels / totalPixels;
  const borderRemainingBgRatio = borderTotal > 0 ? borderOpaque / borderTotal : 0;
  const isEmpty = opaqueRatio < VIDEO_RUN_CONFIG.minCharacterOpaqueRatio;
  const possibleHeroErosion =
    isEmpty || opaqueRatio > VIDEO_RUN_CONFIG.maxCharacterOpaqueRatio;

  return {
    targetRgb,
    targetHex: rgbToHex(targetRgb),
    removedPixels,
    remainingOpaquePixels,
    totalPixels,
    opaqueRatio,
    borderRemainingBgRatio,
    possibleHeroErosion,
    isEmpty,
  };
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
    const copy = new Uint8ClampedArray(f.rgba);
    const frameTargetRgb = options.targetRgb || bgDetections[index].dominantRgb;
    const removal = removeSolidBackgroundFloodFill(copy, f.width, f.height, {
      targetRgb: frameTargetRgb,
      tolerance: options.tolerance ?? VIDEO_RUN_CONFIG.defaultBgTolerance,
      edgeFeather: true,
      despill: true,
    });
    const bounds = measureOpaqueBounds(copy, f.width, f.height);
    return {
      index,
      timeSec: f.timeSec ?? index * 0.5,
      width: f.width,
      height: f.height,
      rgba: copy,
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

  const padPx = Math.max(8, Math.round(targetMaxDim * padRatio));
  const scaledMaxW = Math.ceil(maxContentW * scale);
  const scaledMaxH = Math.ceil(maxContentH * scale) + maxSourceLiftPx;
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
      const dstX = outW / 2 - drawW / 2 + offset.dx;
      const dstY = groundY - drawH - liftPx + offset.dy;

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

    return {
      index: idx,
      timeSec: wf.timeSec,
      width: outW,
      height: outH,
      rgba: outRgba,
      sourceBounds: wf.bounds,
      normalizedBounds: normBounds,
      quality: {
        index: idx,
        timeSec: wf.timeSec,
        bounds: wf.bounds,
        bgRemoval: wf.removal,
        bgDetection: wf.bgDetection,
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
  maxDim = VIDEO_RUN_CONFIG.normalizedMaxDim,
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
