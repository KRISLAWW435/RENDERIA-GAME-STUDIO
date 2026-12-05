import type { FrameProcessingStatus, RgbaFrame } from './videoSpriteProcessor';

export type MaskBrushMode = 'restore' | 'erase';

export interface FrameMaskEditState {
  width: number;
  height: number;
  originalRgba: Uint8ClampedArray;
  autoMask: Uint8Array;
  effectiveMask: Uint8Array;
  manualTouched: Uint8Array;
  hasManualEdits: boolean;
  status: FrameProcessingStatus;
  reviewReasons: string[];
}

export interface MaskSnapshot {
  effectiveMask: Uint8Array;
  manualTouched: Uint8Array;
  hasManualEdits: boolean;
  status: FrameProcessingStatus;
}

export interface DirtyRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface BrushStrokeOptions {
  mode: MaskBrushMode;
  cx: number;
  cy: number;
  radius: number;
  hardness?: number;
}

export function createFrameMaskEditState(
  originalFrame: RgbaFrame,
  autoMask?: Uint8Array,
  existingEffectiveMask?: Uint8Array,
  existingManualTouched?: Uint8Array,
  options?: {
    hasManualEdits?: boolean;
    status?: FrameProcessingStatus;
    reviewReasons?: string[];
  },
): FrameMaskEditState {
  const totalPixels = originalFrame.width * originalFrame.height;
  const resolvedAuto =
    autoMask && autoMask.length === totalPixels
      ? new Uint8Array(autoMask)
      : (() => {
          const out = new Uint8Array(totalPixels);
          for (let i = 0; i < totalPixels; i++) {
            out[i] = originalFrame.rgba[i * 4 + 3];
          }
          return out;
        })();

  const resolvedEffective =
    existingEffectiveMask && existingEffectiveMask.length === totalPixels
      ? new Uint8Array(existingEffectiveMask)
      : new Uint8Array(resolvedAuto);

  const resolvedTouched =
    existingManualTouched && existingManualTouched.length === totalPixels
      ? new Uint8Array(existingManualTouched)
      : new Uint8Array(totalPixels);

  let hasManual = Boolean(options?.hasManualEdits);
  if (!hasManual) {
    for (let i = 0; i < totalPixels; i++) {
      if (resolvedTouched[i] !== 0) {
        hasManual = true;
        break;
      }
    }
  }

  const status: FrameProcessingStatus = hasManual
    ? 'manual'
    : options?.status || (options?.reviewReasons?.length ? 'needs_review' : 'processed');

  return {
    width: originalFrame.width,
    height: originalFrame.height,
    originalRgba: new Uint8ClampedArray(originalFrame.rgba),
    autoMask: resolvedAuto,
    effectiveMask: resolvedEffective,
    manualTouched: resolvedTouched,
    hasManualEdits: hasManual,
    status,
    reviewReasons: options?.reviewReasons ? [...options.reviewReasons] : [],
  };
}

export function cloneMaskSnapshot(state: FrameMaskEditState): MaskSnapshot {
  return {
    effectiveMask: new Uint8Array(state.effectiveMask),
    manualTouched: new Uint8Array(state.manualTouched),
    hasManualEdits: state.hasManualEdits,
    status: state.status,
  };
}

export function restoreMaskSnapshot(
  state: FrameMaskEditState,
  snapshot: MaskSnapshot,
): FrameMaskEditState {
  return {
    ...state,
    effectiveMask: new Uint8Array(snapshot.effectiveMask),
    manualTouched: new Uint8Array(snapshot.manualTouched),
    hasManualEdits: snapshot.hasManualEdits,
    status: snapshot.status,
  };
}

export function resetMaskToAuto(state: FrameMaskEditState): FrameMaskEditState {
  return {
    ...state,
    effectiveMask: new Uint8Array(state.autoMask),
    manualTouched: new Uint8Array(state.width * state.height),
    hasManualEdits: false,
    status: state.reviewReasons.length > 0 ? 'needs_review' : 'processed',
  };
}

/**
 * Applies a circular brush stroke strictly inside the brush bounding rectangle.
 * - 'restore': restores pixel opacity from untouched originalRgba (or 255 if original is opaque RGB)
 *   and marks manualTouched = 1 so composeFrameFromOriginalAndMask recovers true original RGB+alpha.
 * - 'erase': clears effectiveMask toward 0 and marks manualTouched = 2.
 */
export function applyBrushStrokeOnMask(
  state: FrameMaskEditState,
  opts: BrushStrokeOptions,
): { dirtyRect: DirtyRect; changedPixels: number } {
  const { width, height, originalRgba, effectiveMask, manualTouched } = state;
  const r = Math.max(1, opts.radius);
  const hardness = Math.max(0.35, Math.min(1, opts.hardness ?? 0.78));
  const minX = Math.max(0, Math.floor(opts.cx - r - 1));
  const maxX = Math.min(width - 1, Math.ceil(opts.cx + r + 1));
  const minY = Math.max(0, Math.floor(opts.cy - r - 1));
  const maxY = Math.min(height - 1, Math.ceil(opts.cy + r + 1));

  if (maxX < minX || maxY < minY) {
    return { dirtyRect: { x: 0, y: 0, w: 0, h: 0 }, changedPixels: 0 };
  }

  let changedPixels = 0;
  const rSq = r * r;
  const innerR = r * hardness;

  for (let y = minY; y <= maxY; y++) {
    const dy = y - opts.cy;
    for (let x = minX; x <= maxX; x++) {
      const dx = x - opts.cx;
      const distSq = dx * dx + dy * dy;
      if (distSq > rSq) continue;

      const dist = Math.sqrt(distSq);
      const strength =
        dist <= innerR ? 1 : Math.max(0, Math.min(1, 1 - (dist - innerR) / Math.max(0.5, r - innerR)));
      if (strength <= 0.02) continue;

      const idx = y * width + x;
      const prevA = effectiveMask[idx];

      if (opts.mode === 'restore') {
        const origA = originalRgba[idx * 4 + 3];
        const targetA = origA > 12 ? origA : 255;
        const nextA =
          strength >= 0.92
            ? targetA
            : Math.min(targetA, Math.max(prevA, Math.round(prevA + (targetA - prevA) * strength)));
        if (nextA !== prevA || manualTouched[idx] !== 1) {
          effectiveMask[idx] = nextA;
          manualTouched[idx] = 1;
          changedPixels++;
        }
      } else {
        const nextA =
          strength >= 0.92
            ? 0
            : Math.max(0, Math.min(prevA, Math.round(prevA * (1 - strength))));
        if (nextA !== prevA || manualTouched[idx] !== 2) {
          effectiveMask[idx] = nextA;
          manualTouched[idx] = 2;
          changedPixels++;
        }
      }
    }
  }

  if (changedPixels > 0) {
    state.hasManualEdits = true;
    state.status = 'manual';
  }

  return {
    dirtyRect: {
      x: minX,
      y: minY,
      w: maxX - minX + 1,
      h: maxY - minY + 1,
    },
    changedPixels,
  };
}

/**
 * Interpolates circular brush stamps along a drag segment so rapid mouse/touch strokes
 * never leave gaps, returning the merged dirty rectangle for fast canvas updates.
 */
export function applyBrushLineSegmentOnMask(
  state: FrameMaskEditState,
  fromX: number,
  fromY: number,
  toX: number,
  toY: number,
  opts: Omit<BrushStrokeOptions, 'cx' | 'cy'>,
): { dirtyRect: DirtyRect; changedPixels: number } {
  const dx = toX - fromX;
  const dy = toY - fromY;
  const dist = Math.hypot(dx, dy);
  const step = Math.max(1, opts.radius * 0.28);
  const steps = Math.max(1, Math.ceil(dist / step));

  let minX = state.width;
  let minY = state.height;
  let maxX = -1;
  let maxY = -1;
  let totalChanged = 0;

  for (let i = 0; i <= steps; i++) {
    const t = steps === 0 ? 0 : i / steps;
    const res = applyBrushStrokeOnMask(state, {
      ...opts,
      cx: fromX + dx * t,
      cy: fromY + dy * t,
    });
    totalChanged += res.changedPixels;
    if (res.dirtyRect.w > 0 && res.dirtyRect.h > 0) {
      minX = Math.min(minX, res.dirtyRect.x);
      minY = Math.min(minY, res.dirtyRect.y);
      maxX = Math.max(maxX, res.dirtyRect.x + res.dirtyRect.w - 1);
      maxY = Math.max(maxY, res.dirtyRect.y + res.dirtyRect.h - 1);
    }
  }

  return {
    dirtyRect:
      maxX >= minX && maxY >= minY
        ? { x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1 }
        : { x: 0, y: 0, w: 0, h: 0 },
    changedPixels: totalChanged,
  };
}

/**
 * Composes final RGBA pixels strictly from untouched originalRgba + effectiveMask.
 * Restored hero pixels always receive originalRgb intact; auto pixels may optionally use despilled RGB.
 */
export function composeFrameFromOriginalAndMask(
  originalRgba: Uint8ClampedArray,
  effectiveMask: Uint8Array,
  manualTouched?: Uint8Array,
  autoDespillRgba?: Uint8ClampedArray,
): Uint8ClampedArray {
  const totalPixels = effectiveMask.length;
  const out = new Uint8ClampedArray(totalPixels * 4);
  const hasDespill = autoDespillRgba && autoDespillRgba.length === out.length;

  for (let i = 0; i < totalPixels; i++) {
    const o = i * 4;
    const isRestored = manualTouched ? manualTouched[i] === 1 : false;
    const rgbSource = !isRestored && hasDespill ? autoDespillRgba! : originalRgba;
    out[o] = rgbSource[o];
    out[o + 1] = rgbSource[o + 1];
    out[o + 2] = rgbSource[o + 2];
    out[o + 3] = effectiveMask[i];
  }

  return out;
}

/**
 * Encodes a single-channel Uint8Array mask into an RGBA frame for lossless PNG storage in IndexedDB/ZIP.
 */
export function encodeSingleChannelMaskToRgba(
  mask: Uint8Array,
  width: number,
  height: number,
): Uint8ClampedArray {
  const totalPixels = width * height;
  const rgba = new Uint8ClampedArray(totalPixels * 4);
  for (let i = 0; i < totalPixels; i++) {
    const v = mask[i] ?? 0;
    const o = i * 4;
    rgba[o] = v;
    rgba[o + 1] = v;
    rgba[o + 2] = v;
    rgba[o + 3] = 255;
  }
  return rgba;
}

/**
 * Decodes a lossless grayscale RGBA PNG back into a single-channel Uint8Array mask.
 */
export function decodeSingleChannelMaskFromRgba(
  rgba: Uint8ClampedArray,
  expectedLength: number,
): Uint8Array | null {
  if (rgba.length < expectedLength * 4) return null;
  const out = new Uint8Array(expectedLength);
  for (let i = 0; i < expectedLength; i++) {
    out[i] = rgba[i * 4];
  }
  return out;
}

interface SilhouetteMetrics {
  cx: number;
  cy: number;
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  width: number;
  height: number;
  count: number;
}

function measureMaskSilhouetteMetrics(
  mask: Uint8Array,
  width: number,
  height: number,
): SilhouetteMetrics {
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;
  let sumX = 0;
  let sumY = 0;
  let count = 0;

  for (let y = 0; y < height; y++) {
    const row = y * width;
    for (let x = 0; x < width; x++) {
      if (mask[row + x] > 40) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
        sumX += x;
        sumY += y;
        count++;
      }
    }
  }

  if (count === 0) {
    return {
      cx: width / 2,
      cy: height / 2,
      minX: 0,
      minY: 0,
      maxX: 0,
      maxY: 0,
      width: 0,
      height: 0,
      count: 0,
    };
  }

  return {
    cx: sumX / count,
    cy: sumY / count,
    minX,
    minY,
    maxX,
    maxY,
    width: Math.max(1, maxX - minX + 1),
    height: Math.max(1, maxY - minY + 1),
    count,
  };
}

function rgbDist(
  r1: number,
  g1: number,
  b1: number,
  r2: number,
  g2: number,
  b2: number,
): number {
  const dr = r1 - r2;
  const dg = g1 - g2;
  const db = b1 - b2;
  return Math.sqrt(0.299 * dr * dr + 0.587 * dg * dg + 0.114 * db * db);
}

export interface FramePropagationReport {
  frameIndex: number;
  applied: boolean;
  changedPixels: number;
  dx: number;
  dy: number;
  matchRatio: number;
  reason: string;
}

export interface PropagateTargetInput {
  frameIndex: number;
  state: FrameMaskEditState;
}

export interface PropagateUpdatedTarget {
  frameIndex: number;
  state: FrameMaskEditState;
}

export interface PropagateMasksResult {
  updatedCount: number;
  updatedTargets: PropagateUpdatedTarget[];
  reports: FramePropagationReport[];
  previousSnapshots: Map<number, MaskSnapshot>;
}

/**
 * Motion-aware propagation of manual brush edits across neighboring/other frames:
 * 1. Measures character silhouette centroid & scale on source and target frames.
 * 2. Finds optimal local displacement around centroid delta using original RGB patch similarity
 *    so bobbing heads, swaying hair, and shifting limbs track accurately across frames.
 * 3. Transfers 'restore' only onto pixels matching restored character colors and 'erase' only
 *    onto pixels matching erased background colors; skips frames without confident correspondence.
 * 4. Never overwrites existing manual edits on target frames and captures snapshots for batch Undo.
 */
export function propagateManualEditsToFrames(
  sourceState: FrameMaskEditState,
  targets: PropagateTargetInput[],
): PropagateMasksResult {
  const previousSnapshots = new Map<number, MaskSnapshot>();
  const reports: FramePropagationReport[] = [];
  const updatedTargets: PropagateUpdatedTarget[] = [];

  interface EditedSample {
    x: number;
    y: number;
    mode: 1 | 2;
    targetAlpha: number;
    r: number;
    g: number;
    b: number;
  }

  const editedPixels: EditedSample[] = [];
  for (let y = 0; y < sourceState.height; y++) {
    const row = y * sourceState.width;
    for (let x = 0; x < sourceState.width; x++) {
      const idx = row + x;
      const touch = sourceState.manualTouched[idx];
      if (touch === 1 || touch === 2) {
        const o = idx * 4;
        editedPixels.push({
          x,
          y,
          mode: touch,
          targetAlpha: sourceState.effectiveMask[idx],
          r: sourceState.originalRgba[o],
          g: sourceState.originalRgba[o + 1],
          b: sourceState.originalRgba[o + 2],
        });
      }
    }
  }

  if (editedPixels.length === 0) {
    return {
      updatedCount: 0,
      updatedTargets: [],
      reports: targets.map((t) => ({
        frameIndex: t.frameIndex,
        applied: false,
        changedPixels: 0,
        dx: 0,
        dy: 0,
        matchRatio: 0,
        reason: 'На исходном кадре нет ручных правок',
      })),
      previousSnapshots,
    };
  }

  const srcMetrics = measureMaskSilhouetteMetrics(
    sourceState.effectiveMask,
    sourceState.width,
    sourceState.height,
  );
  if (srcMetrics.count < 16) {
    return {
      updatedCount: 0,
      updatedTargets: [],
      reports: targets.map((t) => ({
        frameIndex: t.frameIndex,
        applied: false,
        changedPixels: 0,
        dx: 0,
        dy: 0,
        matchRatio: 0,
        reason: 'Недостаточно видимого силуэта на исходном кадре',
      })),
      previousSnapshots,
    };
  }

  // Downsampled subset for fast coarse+fine local alignment search
  const probeStep = Math.max(1, Math.floor(editedPixels.length / 120));
  const probes: EditedSample[] = [];
  for (let i = 0; i < editedPixels.length; i += probeStep) {
    probes.push(editedPixels[i]);
  }

  let updatedCount = 0;

  for (const { frameIndex, state: target } of targets) {
    if (target.width !== sourceState.width || target.height !== sourceState.height) {
      reports.push({
        frameIndex,
        applied: false,
        changedPixels: 0,
        dx: 0,
        dy: 0,
        matchRatio: 0,
        reason: 'Размер кадра отличается',
      });
      continue;
    }

    const dstMetrics = measureMaskSilhouetteMetrics(
      target.effectiveMask,
      target.width,
      target.height,
    );
    if (dstMetrics.count < 16) {
      reports.push({
        frameIndex,
        applied: false,
        changedPixels: 0,
        dx: 0,
        dy: 0,
        matchRatio: 0,
        reason: 'Кадр пустой — пропуск',
      });
      continue;
    }

    const scaleX = dstMetrics.width / Math.max(1, srcMetrics.width);
    const scaleY = dstMetrics.height / Math.max(1, srcMetrics.height);
    // Reject dramatically incompatible poses/crops
    if (scaleX < 0.6 || scaleX > 1.65 || scaleY < 0.6 || scaleY > 1.65) {
      reports.push({
        frameIndex,
        applied: false,
        changedPixels: 0,
        dx: 0,
        dy: 0,
        matchRatio: 0,
        reason: 'Масштаб или поза сильно отличаются — оставлен без изменений',
      });
      continue;
    }

    const coarseDx = Math.round(dstMetrics.cx - srcMetrics.cx);
    const coarseDy = Math.round(dstMetrics.cy - srcMetrics.cy);

    // Search a +-7px local offset window around the centroid shift to align hair/body color patches precisely
    let bestDx = coarseDx;
    let bestDy = coarseDy;
    let bestScore = -1;

    for (let ody = -7; ody <= 7; ody += 1) {
      for (let odx = -7; odx <= 7; odx += 1) {
        const tryDx = coarseDx + odx;
        const tryDy = coarseDy + ody;
        let matches = 0;
        let distPenalty = 0;

        for (const p of probes) {
          const tx = Math.round(p.x + tryDx);
          const ty = Math.round(p.y + tryDy);
          if (tx < 0 || tx >= target.width || ty < 0 || ty >= target.height) continue;
          const to = (ty * target.width + tx) * 4;
          const d = rgbDist(
            p.r,
            p.g,
            p.b,
            target.originalRgba[to],
            target.originalRgba[to + 1],
            target.originalRgba[to + 2],
          );
          const tol = p.mode === 1 ? 48 : 44;
          if (d <= tol) {
            matches++;
            distPenalty += d;
          }
        }

        const score = matches * 100 - distPenalty * 0.25 - (Math.abs(odx) + Math.abs(ody)) * 0.4;
        if (matches > 0 && score > bestScore) {
          bestScore = score;
          bestDx = tryDx;
          bestDy = tryDy;
        }
      }
    }

    // Verify match confidence at best (bestDx, bestDy)
    let matchedProbes = 0;
    for (const p of probes) {
      const tx = Math.round(p.x + bestDx);
      const ty = Math.round(p.y + bestDy);
      if (tx < 0 || tx >= target.width || ty < 0 || ty >= target.height) continue;
      const to = (ty * target.width + tx) * 4;
      const d = rgbDist(
        p.r,
        p.g,
        p.b,
        target.originalRgba[to],
        target.originalRgba[to + 1],
        target.originalRgba[to + 2],
      );
      if (d <= (p.mode === 1 ? 50 : 44)) matchedProbes++;
    }

    const matchRatio = matchedProbes / probes.length;
    if (matchRatio < 0.28) {
      reports.push({
        frameIndex,
        applied: false,
        changedPixels: 0,
        dx: bestDx,
        dy: bestDy,
        matchRatio: Number(matchRatio.toFixed(2)),
        reason: 'Область отличается по цветам — оставлен без изменений',
      });
      continue;
    }

    // Save snapshot for batch Undo before mutating target
    previousSnapshots.set(frameIndex, cloneMaskSnapshot(target));

    let changedPixels = 0;
    for (const p of editedPixels) {
      const tx = p.x + bestDx;
      const ty = p.y + bestDy;
      if (tx < 0 || tx >= target.width || ty < 0 || ty >= target.height) continue;
      const tIdx = ty * target.width + tx;
      // Preserve any existing explicit manual edits on the target frame
      if (target.manualTouched[tIdx] !== 0) continue;

      const to = tIdx * 4;
      const d = rgbDist(
        p.r,
        p.g,
        p.b,
        target.originalRgba[to],
        target.originalRgba[to + 1],
        target.originalRgba[to + 2],
      );

      if (p.mode === 1) {
        if (d <= 52) {
          const origA = target.originalRgba[to + 3];
          const desiredA = Math.min(origA > 12 ? origA : 255, p.targetAlpha > 12 ? p.targetAlpha : 255);
          if (desiredA > target.effectiveMask[tIdx]) {
            target.effectiveMask[tIdx] = desiredA;
            target.manualTouched[tIdx] = 1;
            changedPixels++;
          }
        }
      } else {
        if (d <= 44 && target.effectiveMask[tIdx] > p.targetAlpha) {
          target.effectiveMask[tIdx] = p.targetAlpha;
          target.manualTouched[tIdx] = 2;
          changedPixels++;
        }
      }
    }

    if (changedPixels > 0) {
      target.hasManualEdits = true;
      target.status = 'manual';
      updatedCount++;
      updatedTargets.push({ frameIndex, state: target });
      reports.push({
        frameIndex,
        applied: true,
        changedPixels,
        dx: bestDx,
        dy: bestDy,
        matchRatio: Number(matchRatio.toFixed(2)),
        reason: 'Правка аккуратно перенесена со сдвигом по движению',
      });
    } else {
      previousSnapshots.delete(frameIndex);
      reports.push({
        frameIndex,
        applied: false,
        changedPixels: 0,
        dx: bestDx,
        dy: bestDy,
        matchRatio: Number(matchRatio.toFixed(2)),
        reason: 'Совпадающих пикселей для изменения не найдено',
      });
    }
  }

  return {
    updatedCount,
    updatedTargets,
    reports,
    previousSnapshots,
  };
}
