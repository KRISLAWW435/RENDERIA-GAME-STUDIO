import { VIDEO_RUN_CONFIG } from './videoRunConfig';
import type { RgbaFrame } from './videoSpriteProcessor';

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
}

export interface FrameDeletionHistoryItem {
  slotIndex: number;
  previousFrame: RgbaFrame;
  previousSourceTimeSec?: number;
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
