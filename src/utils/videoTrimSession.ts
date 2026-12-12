import { VIDEO_RUN_CONFIG } from './videoRunConfig';
import type { SpriteNormalizationMeta } from '../types/project';
import type { FrameProcessingStatus, RgbaFrame } from './videoSpriteProcessor';

export interface TrimWindowEvaluation {
  startSec: number;
  endSec: number;
  selectedDurationSec: number;
  isValid: boolean;
  errorMessage?: string;
}

export type QuickTrimAction =
  | 'cut_end_0_3'
  | 'cut_end_0_5'
  | 'cut_end_1'
  | 'cut_end_2'
  | 'cut_start_0_5'
  | 'reset';

export function clampTrimWindow(
  durationSec: number,
  rawStartSec: number,
  rawEndSec: number,
  minDurationSec: number = VIDEO_RUN_CONFIG.minTrimDurationSec,
): TrimWindowEvaluation {
  const safeDuration = Math.max(0, Number.isFinite(durationSec) ? durationSec : 0);
  if (safeDuration <= 0) {
    return {
      startSec: 0,
      endSec: 0,
      selectedDurationSec: 0,
      isValid: false,
      errorMessage: 'Сначала загрузи видео, чтобы выбрать границы обрезки.',
    };
  }

  const startSec = Number(
    Math.max(0, Math.min(safeDuration, Number.isFinite(rawStartSec) ? rawStartSec : 0)).toFixed(2),
  );
  const endSec = Number(
    Math.max(0, Math.min(safeDuration, Number.isFinite(rawEndSec) ? rawEndSec : safeDuration)).toFixed(2),
  );
  const selectedDurationSec = Number(Math.max(0, endSec - startSec).toFixed(2));
  const minAllowed = Math.min(minDurationSec, Math.max(0.2, safeDuration));

  if (endSec <= startSec) {
    return {
      startSec,
      endSec,
      selectedDurationSec: 0,
      isValid: false,
      errorMessage: 'Конец фрагмента должен быть позже начала — раздвинь бегунки на шкале.',
    };
  }

  if (selectedDurationSec < minAllowed) {
    return {
      startSec,
      endSec,
      selectedDurationSec,
      isValid: false,
      errorMessage: `Выбранный фрагмент слишком короткий (${selectedDurationSec.toFixed(1)} сек). Нужно минимум ${minAllowed.toFixed(1)} сек.`,
    };
  }

  return {
    startSec,
    endSec,
    selectedDurationSec,
    isValid: true,
  };
}

export function applyQuickTrim(
  durationSec: number,
  currentStartSec: number,
  currentEndSec: number,
  action: QuickTrimAction,
): { startSec: number; endSec: number } {
  const safeDuration = Math.max(0, Number.isFinite(durationSec) ? durationSec : 0);
  if (action === 'reset') {
    return {
      startSec: 0,
      endSec: Number(safeDuration.toFixed(2)),
    };
  }

  let nextStart = Math.max(0, Math.min(safeDuration, currentStartSec));
  let nextEnd = Math.max(0, Math.min(safeDuration, currentEndSec));
  const minGap = Math.min(0.2, safeDuration);

  if (action === 'cut_end_0_3') {
    nextEnd = Math.max(Math.min(safeDuration, nextStart + minGap), nextEnd - 0.3);
  } else if (action === 'cut_end_0_5') {
    nextEnd = Math.max(Math.min(safeDuration, nextStart + minGap), nextEnd - 0.5);
  } else if (action === 'cut_end_1') {
    nextEnd = Math.max(Math.min(safeDuration, nextStart + minGap), nextEnd - 1.0);
  } else if (action === 'cut_end_2') {
    nextEnd = Math.max(Math.min(safeDuration, nextStart + minGap), nextEnd - 2.0);
  } else if (action === 'cut_start_0_5') {
    nextStart = Math.min(Math.max(0, nextEnd - minGap), nextStart + 0.5);
  }

  return {
    startSec: Number(nextStart.toFixed(2)),
    endSec: Number(nextEnd.toFixed(2)),
  };
}

export interface EditableFrameSlot {
  slotIndex: number;
  frame: RgbaFrame | null;
  deleted: boolean;
  sourceTimeSec?: number;
  autoMask?: Uint8Array;
  effectiveMask?: Uint8Array;
  manualTouched?: Uint8Array;
  hasManualEdits?: boolean;
  frameStatus?: FrameProcessingStatus;
  reviewReasons?: string[];
  originalAssetId?: string;
  processedFrame?: RgbaFrame;
  processedFileName?: string;
  processedAssetId?: string;
  bgRemovalSource?: 'photoroom' | 'auto' | 'manual';
  transparentCheckPassed?: boolean;
  transparentCheckWarning?: string;
}

export interface FrameDeletionHistoryItem {
  slotIndex: number;
  previousFrame: RgbaFrame;
  previousSourceTimeSec?: number;
  previousSlot?: EditableFrameSlot;
}

export function createEditableFrameSlots(selectedFrames: RgbaFrame[]): EditableFrameSlot[] {
  return selectedFrames.map((frame, slotIndex) => ({
    slotIndex,
    frame,
    deleted: false,
    sourceTimeSec: frame.timeSec,
  }));
}

export function deleteFrameSlot(
  slots: EditableFrameSlot[],
  undoStack: FrameDeletionHistoryItem[],
  slotIndex: number,
): { slots: EditableFrameSlot[]; undoStack: FrameDeletionHistoryItem[] } {
  const target = slots[slotIndex];
  if (!target || target.deleted || !target.frame) {
    return { slots, undoStack };
  }

  const nextSlots = slots.map((s, idx) =>
    idx === slotIndex
      ? {
          ...s,
          frame: null,
          deleted: true,
        }
      : s,
  );
  const nextUndo: FrameDeletionHistoryItem[] = [
    ...undoStack,
    {
      slotIndex,
      previousFrame: target.frame,
      previousSourceTimeSec: target.sourceTimeSec,
      previousSlot: { ...target },
    },
  ];
  return { slots: nextSlots, undoStack: nextUndo };
}

export function undoLastFrameDeletion(
  slots: EditableFrameSlot[],
  undoStack: FrameDeletionHistoryItem[],
): { slots: EditableFrameSlot[]; undoStack: FrameDeletionHistoryItem[] } {
  if (undoStack.length === 0) {
    return { slots, undoStack };
  }
  const last = undoStack[undoStack.length - 1];
  const nextUndo = undoStack.slice(0, -1);
  const nextSlots = slots.map((s, idx) =>
    idx === last.slotIndex
      ? {
          ...(last.previousSlot || {}),
          slotIndex: idx,
          frame: last.previousFrame,
          deleted: false,
          sourceTimeSec: last.previousSourceTimeSec,
        }
      : s,
  );
  return { slots: nextSlots, undoStack: nextUndo };
}

export function replaceFrameSlot(
  slots: EditableFrameSlot[],
  slotIndex: number,
  replacementFrame: RgbaFrame,
): EditableFrameSlot[] {
  return slots.map((s, idx) =>
    idx === slotIndex
      ? {
          slotIndex: idx,
          frame: replacementFrame,
          deleted: false,
          sourceTimeSec: replacementFrame.timeSec,
        }
      : s,
  );
}

export function evaluateEditableSlotsReadiness(slots: EditableFrameSlot[]): {
  ready: boolean;
  activeFrames: RgbaFrame[];
  deletedCount: number;
} {
  const deletedCount = slots.filter((s) => s.deleted || !s.frame).length;
  const activeFrames = slots
    .filter((s): s is EditableFrameSlot & { frame: RgbaFrame } => !s.deleted && Boolean(s.frame))
    .map((s) => s.frame);

  return {
    ready: slots.length >= VIDEO_RUN_CONFIG.targetFrameCount && deletedCount === 0,
    activeFrames,
    deletedCount,
  };
}

export function getCandidatePoolAlternatives(
  candidates: RgbaFrame[],
  slots: EditableFrameSlot[],
): Array<{ candidateIndex: number; frame: RgbaFrame; timeSec: number; isCurrentlyUsed: boolean }> {
  const activeTimes = new Set(
    slots
      .filter((s) => !s.deleted && s.frame)
      .map((s) => Number((s.frame?.timeSec ?? -1).toFixed(3))),
  );
  return candidates.map((frame, candidateIndex) => {
    const t = Number((frame.timeSec ?? candidateIndex).toFixed(3));
    return {
      candidateIndex,
      frame,
      timeSec: frame.timeSec ?? candidateIndex,
      isCurrentlyUsed: activeTimes.has(t),
    };
  });
}

export interface FrameOffset {
  dx: number;
  dy: number;
}

export interface CompactedFrameUndoItem {
  removedAtIdx: number;
  slot: EditableFrameSlot;
  previousOffset: FrameOffset;
  previousFrameMeta?: SpriteNormalizationMeta;
}

/**
 * Deletes an unwanted frame and immediately compacts & renumbers the remaining frames
 * while preserving each surviving frame's individual manual offset and optional alignment meta.
 */
export function removeFrameAndCompact(
  slots: EditableFrameSlot[],
  manualOffsets: FrameOffset[],
  undoStack: CompactedFrameUndoItem[],
  slotIndex: number,
  frameMetas?: Array<SpriteNormalizationMeta | undefined>,
): {
  slots: EditableFrameSlot[];
  manualOffsets: FrameOffset[];
  undoStack: CompactedFrameUndoItem[];
  frameMetas: Array<SpriteNormalizationMeta | undefined>;
} {
  const target = slots[slotIndex];
  const baseMetas = Array.isArray(frameMetas) ? [...frameMetas] : [];
  if (!target) {
    return { slots, manualOffsets, undoStack, frameMetas: baseMetas };
  }
  const previousOffset = manualOffsets[slotIndex]
    ? { dx: manualOffsets[slotIndex].dx || 0, dy: manualOffsets[slotIndex].dy || 0 }
    : { dx: 0, dy: 0 };
  const previousFrameMeta = baseMetas[slotIndex];

  const nextSlots = slots
    .filter((_, idx) => idx !== slotIndex)
    .map((s, newIdx) => ({ ...s, slotIndex: newIdx }));
  const nextOffsets = manualOffsets
    .filter((_, idx) => idx !== slotIndex)
    .map((o) => ({ dx: o.dx || 0, dy: o.dy || 0 }));
  const nextMetas = baseMetas.filter((_, idx) => idx !== slotIndex);
  while (nextMetas.length > 0 && nextMetas[nextMetas.length - 1] === undefined) {
    nextMetas.pop();
  }

  return {
    slots: nextSlots,
    manualOffsets: nextOffsets,
    frameMetas: nextMetas,
    undoStack: [
      ...undoStack,
      {
        removedAtIdx: slotIndex,
        slot: target,
        previousOffset,
        ...(previousFrameMeta ? { previousFrameMeta } : {}),
      },
    ],
  };
}

/**
 * Undoes the most recent compacted frame deletion, restoring the frame and its individual offset
 * and alignment meta at its original ordinal position.
 */
export function undoCompactFrameRemoval(
  slots: EditableFrameSlot[],
  manualOffsets: FrameOffset[],
  undoStack: CompactedFrameUndoItem[],
  frameMetas?: Array<SpriteNormalizationMeta | undefined>,
): {
  slots: EditableFrameSlot[];
  manualOffsets: FrameOffset[];
  undoStack: CompactedFrameUndoItem[];
  frameMetas: Array<SpriteNormalizationMeta | undefined>;
} {
  const baseMetas = Array.isArray(frameMetas) ? [...frameMetas] : [];
  if (undoStack.length === 0) {
    return { slots, manualOffsets, undoStack, frameMetas: baseMetas };
  }
  const last = undoStack[undoStack.length - 1];
  const insertAt = Math.max(0, Math.min(slots.length, last.removedAtIdx));
  const nextSlots = [
    ...slots.slice(0, insertAt),
    last.slot,
    ...slots.slice(insertAt),
  ].map((s, idx) => ({ ...s, slotIndex: idx }));

  const paddedOffsets = slots.map((_, idx) =>
    manualOffsets[idx] ? { ...manualOffsets[idx] } : { dx: 0, dy: 0 },
  );
  const nextOffsets = [
    ...paddedOffsets.slice(0, insertAt),
    { ...last.previousOffset },
    ...paddedOffsets.slice(insertAt),
  ];

  const nextMetas = [...baseMetas];
  if (last.previousFrameMeta !== undefined || insertAt < nextMetas.length) {
    while (nextMetas.length < insertAt) {
      nextMetas.push(undefined);
    }
    nextMetas.splice(insertAt, 0, last.previousFrameMeta);
    while (nextMetas.length > 0 && nextMetas[nextMetas.length - 1] === undefined) {
      nextMetas.pop();
    }
  }

  return {
    slots: nextSlots,
    manualOffsets: nextOffsets,
    frameMetas: nextMetas,
    undoStack: undoStack.slice(0, -1),
  };
}

/**
 * Checks whether at least 1 active frame remains (blocks saving completely empty animation).
 */
export function evaluateAnimationFramesReadiness(slots: EditableFrameSlot[]): {
  ready: boolean;
  isEmpty: boolean;
  activeFrames: RgbaFrame[];
  activeCount: number;
} {
  const activeFrames = slots
    .filter((s): s is EditableFrameSlot & { frame: RgbaFrame } => !s.deleted && Boolean(s.frame))
    .map((s) => s.frame);
  return {
    ready: activeFrames.length >= 1,
    isEmpty: activeFrames.length === 0,
    activeFrames,
    activeCount: activeFrames.length,
  };
}

/**
 * Combines per-frame manual offsets with global vertical offset non-destructively.
 */
export function computeEffectiveFrameOffsets(
  manualOffsets: FrameOffset[],
  globalVerticalOffset: number,
): FrameOffset[] {
  const gDy = Number(globalVerticalOffset) || 0;
  return manualOffsets.map((o) => ({
    dx: Number(o?.dx) || 0,
    dy: (Number(o?.dy) || 0) + gDy,
  }));
}

/**
 * Bakes global vertical offset into each frame's individual offset without losing existing tweaks.
 */
export function bakeGlobalVerticalOffset(
  manualOffsets: FrameOffset[],
  globalVerticalOffset: number,
): FrameOffset[] {
  const gDy = Number(globalVerticalOffset) || 0;
  return manualOffsets.map((o) => ({
    dx: Number(o?.dx) || 0,
    dy: Math.max(-72, Math.min(72, (Number(o?.dy) || 0) + gDy)),
  }));
}

