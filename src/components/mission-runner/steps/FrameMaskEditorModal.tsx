import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent, type WheelEvent } from 'react';
import {
  Brush,
  Check,
  Eraser,
  Eye,
  Hand,
  Redo2,
  RotateCcw,
  Sparkles,
  Undo2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  applyBrushLineSegmentOnMask,
  cloneMaskSnapshot,
  composeFrameFromOriginalAndMask,
  createFrameMaskEditState,
  resetMaskToAuto,
  restoreMaskSnapshot,
  type DirtyRect,
  type FrameMaskEditState,
  type MaskBrushMode,
  type MaskSnapshot,
} from '../../../utils/frameMaskEditor';
import { soundFx } from '../../../utils/soundFx';
import type { FrameProcessingStatus, RgbaFrame } from '../../../utils/videoSpriteProcessor';

export interface FrameMaskSavePayload {
  effectiveMask: Uint8Array;
  manualTouched: Uint8Array;
  hasManualEdits: boolean;
  status: FrameProcessingStatus;
  propagateToSimilar: boolean;
}

interface FrameMaskEditorModalProps {
  open: boolean;
  title: string;
  originalFrame: RgbaFrame;
  autoMask: Uint8Array;
  initialEffectiveMask?: Uint8Array;
  initialManualTouched?: Uint8Array;
  initialHasManualEdits?: boolean;
  reviewReasons?: string[];
  canPropagate?: boolean;
  initialBgMode?: 'checker' | 'light' | 'dark';
  showGroundLineDefault?: boolean;
  onClose: () => void;
  onSave: (payload: FrameMaskSavePayload) => void | Promise<void>;
}

const ZOOM_STEPS = [1, 1.5, 2, 3, 4];

export function FrameMaskEditorModal({
  open,
  title,
  originalFrame,
  autoMask,
  initialEffectiveMask,
  initialManualTouched,
  initialHasManualEdits,
  reviewReasons = [],
  canPropagate = false,
  initialBgMode = 'checker',
  showGroundLineDefault = false,
  onClose,
  onSave,
}: FrameMaskEditorModalProps) {
  const [tool, setTool] = useState<MaskBrushMode | 'pan'>('restore');
  const [brushRadius, setBrushRadius] = useState<number>(10);
  const [zoom, setZoom] = useState<number>(1.5);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [bgMode, setBgMode] = useState<'checker' | 'light' | 'dark'>(initialBgMode);
  const [showOriginal, setShowOriginal] = useState(false);
  const [peekOriginal, setPeekOriginal] = useState(false);
  const [showGroundGuide, setShowGroundGuide] = useState(showGroundLineDefault);
  const [spacePressed, setSpacePressed] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  // Mutable working buffers stored in refs for 60fps painting without React re-renders
  const editStateRef = useRef<FrameMaskEditState | null>(null);
  const undoHistoryRef = useRef<MaskSnapshot[]>([]);
  const redoHistoryRef = useRef<MaskSnapshot[]>([]);
  const preStrokeSnapshotRef = useRef<MaskSnapshot | null>(null);
  const isDrawingRef = useRef(false);
  const isPanningRef = useRef(false);
  const lastImgPtRef = useRef<{ x: number; y: number } | null>(null);
  const lastPanClientRef = useRef<{ x: number; y: number } | null>(null);

  const [historyMeta, setHistoryMeta] = useState({
    undoCount: 0,
    redoCount: 0,
    hasManualEdits: Boolean(initialHasManualEdits),
    status: (initialHasManualEdits
      ? 'manual'
      : reviewReasons.length > 0
        ? 'needs_review'
        : 'processed') as FrameProcessingStatus,
  });

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const viewportRef = useRef<HTMLDivElement>(null);
  const [cursorHover, setCursorHover] = useState<{
    clientX: number;
    clientY: number;
    canvasDisplayScale: number;
  } | null>(null);

  const syncHistoryMeta = useCallback(() => {
    const st = editStateRef.current;
    if (!st) return;
    setHistoryMeta({
      undoCount: undoHistoryRef.current.length,
      redoCount: redoHistoryRef.current.length,
      hasManualEdits: st.hasManualEdits,
      status: st.status,
    });
  }, []);

  const renderFullCanvas = useCallback(
    (forceOriginal = false) => {
      const canvas = canvasRef.current;
      const st = editStateRef.current;
      if (!canvas || !st) return;
      if (canvas.width !== st.width || canvas.height !== st.height) {
        canvas.width = st.width;
        canvas.height = st.height;
      }
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const buffer = forceOriginal
        ? new Uint8ClampedArray(st.originalRgba)
        : composeFrameFromOriginalAndMask(st.originalRgba, st.effectiveMask, st.manualTouched);

      // Fill transparent pixels with 0 alpha (already set), putImageData directly
      const imgData = new ImageData(new Uint8ClampedArray(buffer), st.width, st.height);
      ctx.putImageData(imgData, 0, 0);
    },
    [],
  );

  const renderDirtyRect = useCallback((rect: DirtyRect) => {
    const canvas = canvasRef.current;
    const st = editStateRef.current;
    if (!canvas || !st || rect.w <= 0 || rect.h <= 0) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const patch = new Uint8ClampedArray(rect.w * rect.h * 4);
    for (let py = 0; py < rect.h; py++) {
      const sy = rect.y + py;
      for (let px = 0; px < rect.w; px++) {
        const sx = rect.x + px;
        const srcIdx = sy * st.width + sx;
        const so = srcIdx * 4;
        const po = (py * rect.w + px) * 4;
        patch[po] = st.originalRgba[so];
        patch[po + 1] = st.originalRgba[so + 1];
        patch[po + 2] = st.originalRgba[so + 2];
        patch[po + 3] = st.effectiveMask[srcIdx];
      }
    }
    const imgData = new ImageData(patch, rect.w, rect.h);
    ctx.putImageData(imgData, rect.x, rect.y);
  }, []);

  const initializedForFrameRef = useRef<RgbaFrame | null>(null);

  // Initialize state only when modal opens or switches to a different originalFrame
  useEffect(() => {
    if (!open) {
      initializedForFrameRef.current = null;
      return;
    }
    if (initializedForFrameRef.current === originalFrame) {
      return;
    }
    initializedForFrameRef.current = originalFrame;

    const st = createFrameMaskEditState(
      originalFrame,
      autoMask,
      initialEffectiveMask,
      initialManualTouched,
      {
        hasManualEdits: initialHasManualEdits,
        reviewReasons,
      },
    );
    editStateRef.current = st;
    undoHistoryRef.current = [];
    redoHistoryRef.current = [];
    preStrokeSnapshotRef.current = null;
    setShowOriginal(false);
    setPeekOriginal(false);
    setZoom(1.5);
    setPan({ x: 0, y: 0 });
    setBgMode(initialBgMode);
    syncHistoryMeta();
    // Defer initial paint one tick so canvas ref is mounted
    requestAnimationFrame(() => renderFullCanvas(false));
  }, [
    autoMask,
    initialBgMode,
    initialEffectiveMask,
    initialHasManualEdits,
    initialManualTouched,
    open,
    originalFrame,
    renderFullCanvas,
    reviewReasons,
    syncHistoryMeta,
  ]);

  const showingOriginalNow = showOriginal || peekOriginal;

  useEffect(() => {
    if (!open) return;
    renderFullCanvas(showingOriginalNow);
  }, [open, showingOriginalNow, renderFullCanvas]);

  const handleUndo = useCallback(() => {
    const st = editStateRef.current;
    if (!st || undoHistoryRef.current.length === 0) return;
    soundFx.playClick();
    redoHistoryRef.current.push(cloneMaskSnapshot(st));
    const prev = undoHistoryRef.current.pop()!;
    editStateRef.current = restoreMaskSnapshot(st, prev);
    syncHistoryMeta();
    if (!showingOriginalNow) renderFullCanvas(false);
  }, [renderFullCanvas, showingOriginalNow, syncHistoryMeta]);

  const handleRedo = useCallback(() => {
    const st = editStateRef.current;
    if (!st || redoHistoryRef.current.length === 0) return;
    soundFx.playClick();
    undoHistoryRef.current.push(cloneMaskSnapshot(st));
    const next = redoHistoryRef.current.pop()!;
    editStateRef.current = restoreMaskSnapshot(st, next);
    syncHistoryMeta();
    if (!showingOriginalNow) renderFullCanvas(false);
  }, [renderFullCanvas, showingOriginalNow, syncHistoryMeta]);

  const handleResetToAuto = useCallback(() => {
    const st = editStateRef.current;
    if (!st) return;
    soundFx.playClick();
    undoHistoryRef.current.push(cloneMaskSnapshot(st));
    redoHistoryRef.current = [];
    editStateRef.current = resetMaskToAuto(st);
    syncHistoryMeta();
    setShowOriginal(false);
    renderFullCanvas(false);
  }, [renderFullCanvas, syncHistoryMeta]);

  // Keyboard shortcuts: Ctrl+Z / Ctrl+Y / Space for temporary pan
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        setSpacePressed(true);
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
      } else if (e.key === 'Escape') {
        onClose();
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        setSpacePressed(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [handleRedo, handleUndo, onClose, open]);

  const clientToImageCoords = useCallback((clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      x: (clientX - rect.left) * scaleX,
      y: (clientY - rect.top) * scaleY,
      displayScale: rect.width / canvas.width,
    };
  }, []);

  const isPanActive = tool === 'pan' || spacePressed;

  const handlePointerDown = (e: PointerEvent<HTMLCanvasElement>) => {
    if (showingOriginalNow) return;
    const st = editStateRef.current;
    if (!st) return;

    e.currentTarget.setPointerCapture(e.pointerId);

    if (isPanActive || e.button === 1) {
      isPanningRef.current = true;
      lastPanClientRef.current = { x: e.clientX, y: e.clientY };
      return;
    }

    const pt = clientToImageCoords(e.clientX, e.clientY);
    if (!pt) return;

    preStrokeSnapshotRef.current = cloneMaskSnapshot(st);
    isDrawingRef.current = true;
    lastImgPtRef.current = { x: pt.x, y: pt.y };

    const res = applyBrushLineSegmentOnMask(st, pt.x, pt.y, pt.x, pt.y, {
      mode: tool,
      radius: brushRadius,
    });
    if (res.dirtyRect.w > 0) {
      renderDirtyRect(res.dirtyRect);
    }
  };

  const handlePointerMove = (e: PointerEvent<HTMLCanvasElement>) => {
    const pt = clientToImageCoords(e.clientX, e.clientY);
    if (pt) {
      setCursorHover({
        clientX: e.clientX,
        clientY: e.clientY,
        canvasDisplayScale: pt.displayScale,
      });
    }

    if (isPanningRef.current && lastPanClientRef.current) {
      const dx = e.clientX - lastPanClientRef.current.x;
      const dy = e.clientY - lastPanClientRef.current.y;
      lastPanClientRef.current = { x: e.clientX, y: e.clientY };
      setPan((prev) => ({
        x: Math.max(-320, Math.min(320, prev.x + dx)),
        y: Math.max(-320, Math.min(320, prev.y + dy)),
      }));
      return;
    }

    if (!isDrawingRef.current || showingOriginalNow) return;
    const st = editStateRef.current;
    const last = lastImgPtRef.current;
    if (!st || !pt || !last) return;

    const res = applyBrushLineSegmentOnMask(st, last.x, last.y, pt.x, pt.y, {
      mode: tool === 'erase' ? 'erase' : 'restore',
      radius: brushRadius,
    });
    lastImgPtRef.current = { x: pt.x, y: pt.y };
    if (res.dirtyRect.w > 0) {
      renderDirtyRect(res.dirtyRect);
    }
  };

  const finishStrokeOrPan = () => {
    if (isPanningRef.current) {
      isPanningRef.current = false;
      lastPanClientRef.current = null;
      return;
    }
    if (!isDrawingRef.current) return;
    isDrawingRef.current = false;
    lastImgPtRef.current = null;

    const st = editStateRef.current;
    const pre = preStrokeSnapshotRef.current;
    preStrokeSnapshotRef.current = null;
    if (st && pre) {
      // Only push onto undo history if stroke actually modified pixels
      let modified = false;
      for (let i = 0; i < st.effectiveMask.length; i++) {
        if (st.effectiveMask[i] !== pre.effectiveMask[i]) {
          modified = true;
          break;
        }
      }
      if (modified) {
        undoHistoryRef.current.push(pre);
        redoHistoryRef.current = [];
        syncHistoryMeta();
      }
    }
  };

  const handleWheelZoom = (e: WheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.25 : -0.25;
    setZoom((z) => Math.max(1, Math.min(4, Number((z + delta).toFixed(2)))));
  };

  const handleCommitSave = async (propagateToSimilar: boolean) => {
    const st = editStateRef.current;
    if (!st) return;
    setIsSaving(true);
    try {
      await onSave({
        effectiveMask: new Uint8Array(st.effectiveMask),
        manualTouched: new Uint8Array(st.manualTouched),
        hasManualEdits: st.hasManualEdits,
        status: st.status,
        propagateToSimilar,
      });
      soundFx.playSuccess();
    } finally {
      setIsSaving(false);
    }
  };

  const bgClass = useMemo(() => {
    if (bgMode === 'light') return 'bg-white';
    if (bgMode === 'dark') return 'bg-[#17242A]';
    return 'bg-[linear-gradient(45deg,#E6EEEC_25%,transparent_25%),linear-gradient(-45deg,#E6EEEC_25%,transparent_25%),linear-gradient(45deg,transparent_75%,#E6EEEC_75%),linear-gradient(-45deg,transparent_75%,#E6EEEC_75%)] bg-[length:16px_16px] bg-[position:0_0,0_8px,8px_-8px,-8px_0px] bg-white';
  }, [bgMode]);

  if (!open) return null;

  const brushScreenDiameter = cursorHover
    ? Math.max(6, brushRadius * 2 * cursorHover.canvasDisplayScale)
    : 20;

  return (
    <div
      data-testid="frame-mask-editor-modal"
      className="fixed inset-0 z-50 bg-[#142228]/75 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-3xl border border-[#DFE9E7] max-w-4xl w-full max-h-[94vh] flex flex-col overflow-hidden shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 sm:px-5 py-3.5 border-b border-[#EDF3F2] flex flex-wrap items-center justify-between gap-2 bg-[#F8FBFA]">
          <div className="min-w-0">
            <h3 className="font-display font-extrabold text-base sm:text-lg text-[#263D45] truncate">
              {title}
            </h3>
            <p className="text-xs text-[#667D82]">
              Подправь края кистью: верни белые волосы и детали героя или убери лишний фон. Оригинал всегда сохраняется!
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span
              className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold ${
                historyMeta.status === 'manual'
                  ? 'bg-[#EAF8F6] text-[#146B65]'
                  : historyMeta.status === 'needs_review'
                    ? 'bg-[#FFF9E8] text-[#8F6500]'
                    : 'bg-[#EEF6F5] text-[#263D45]'
              }`}
            >
              {historyMeta.status === 'manual'
                ? 'Исправлен вручную'
                : historyMeta.status === 'needs_review'
                  ? 'Проверить'
                  : 'Обработан'}
            </span>
            <button
              type="button"
              aria-label="Закрыть редактор"
              onClick={onClose}
              className="p-1.5 rounded-xl hover:bg-[#EAF1F0] text-[#4C656C] cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Review guidance if uncertain regions detected */}
        {reviewReasons.length > 0 && !historyMeta.hasManualEdits && (
          <div className="px-4 sm:px-5 py-2 bg-[#FFF9E8] border-b border-[#F3C54A]/60 text-xs text-[#6E5109] flex flex-wrap items-center gap-2">
            <Sparkles className="w-4 h-4 text-[#D99B16] shrink-0" />
            <span>{reviewReasons[0]} — выбери «Вернуть героя» и проведи по нужным местам.</span>
          </div>
        )}

        {/* Toolbar */}
        <div className="px-4 sm:px-5 py-2.5 border-b border-[#EDF3F2] bg-white flex flex-wrap items-center justify-between gap-2.5">
          {/* Primary Brushes */}
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              data-testid="mask-tool-restore"
              onClick={() => {
                soundFx.playClick();
                setShowOriginal(false);
                setTool('restore');
              }}
              className={`min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer border transition-colors ${
                tool === 'restore'
                  ? 'bg-[#20B5A7] border-[#20B5A7] text-white shadow-xs'
                  : 'bg-[#F4F8F7] border-[#DFE9E7] text-[#263D45] hover:border-[#20B5A7]'
              }`}
            >
              <Brush className="w-3.5 h-3.5" />
              <span>Вернуть героя</span>
            </button>

            <button
              type="button"
              data-testid="mask-tool-erase"
              onClick={() => {
                soundFx.playClick();
                setShowOriginal(false);
                setTool('erase');
              }}
              className={`min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer border transition-colors ${
                tool === 'erase'
                  ? 'bg-[#E06B47] border-[#E06B47] text-white shadow-xs'
                  : 'bg-[#F4F8F7] border-[#DFE9E7] text-[#263D45] hover:border-[#E06B47]'
              }`}
            >
              <Eraser className="w-3.5 h-3.5" />
              <span>Убрать фон</span>
            </button>

            <button
              type="button"
              data-testid="mask-tool-pan"
              onClick={() => {
                soundFx.playClick();
                setTool('pan');
              }}
              className={`min-h-[36px] px-2.5 py-1.5 rounded-xl text-xs font-bold inline-flex items-center gap-1 cursor-pointer border ${
                tool === 'pan'
                  ? 'bg-[#263D45] border-[#263D45] text-white'
                  : 'bg-white border-[#DFE9E7] text-[#4C656C] hover:border-[#20B5A7]'
              }`}
              title="Подвинуть картинку (или удерживай Пробел)"
            >
              <Hand className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Двигать</span>
            </button>
          </div>

          {/* Brush Size */}
          <div className="flex items-center gap-2 bg-[#F8FBFA] px-2.5 py-1 rounded-xl border border-[#DFE9E7]">
            <span className="text-[11px] font-bold text-[#4C656C]">Кисть:</span>
            {[
              { label: 'S', val: 4 },
              { label: 'M', val: 10 },
              { label: 'L', val: 20 },
            ].map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => setBrushRadius(p.val)}
                className={`w-6 h-6 rounded-md text-[11px] font-extrabold cursor-pointer ${
                  Math.abs(brushRadius - p.val) <= 1
                    ? 'bg-[#20B5A7] text-white'
                    : 'bg-white text-[#4C656C] border border-[#DFE9E7]'
                }`}
              >
                {p.label}
              </button>
            ))}
            <input
              type="range"
              aria-label="Размер кисти"
              min={2}
              max={36}
              step={1}
              value={brushRadius}
              onChange={(e) => setBrushRadius(Number(e.target.value))}
              className="w-20 accent-[#20B5A7]"
            />
            <span className="text-[11px] font-bold text-[#168E86] tabular-nums w-8">
              {brushRadius}px
            </span>
          </div>

          {/* History + Reset */}
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              data-testid="mask-undo-btn"
              disabled={historyMeta.undoCount === 0}
              onClick={handleUndo}
              title="Отменить (Ctrl+Z)"
              className="min-h-[34px] px-2.5 py-1 rounded-xl bg-white border border-[#DFE9E7] disabled:opacity-40 text-xs font-bold text-[#263D45] inline-flex items-center gap-1 cursor-pointer"
            >
              <Undo2 className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Отменить</span>
            </button>
            <button
              type="button"
              data-testid="mask-redo-btn"
              disabled={historyMeta.redoCount === 0}
              onClick={handleRedo}
              title="Повторить (Ctrl+Y)"
              className="min-h-[34px] px-2.5 py-1 rounded-xl bg-white border border-[#DFE9E7] disabled:opacity-40 text-xs font-bold text-[#263D45] inline-flex items-center gap-1 cursor-pointer"
            >
              <Redo2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              data-testid="mask-reset-btn"
              disabled={!historyMeta.hasManualEdits}
              onClick={handleResetToAuto}
              title="Вернуть результат автоматической очистки"
              className="min-h-[34px] px-2.5 py-1 rounded-xl bg-white border border-[#DFE9E7] disabled:opacity-40 text-xs font-bold text-[#6E5109] inline-flex items-center gap-1 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Сбросить правки</span>
            </button>
          </div>
        </div>

        {/* Main Viewport */}
        <div
          ref={viewportRef}
          onWheel={handleWheelZoom}
          className={`relative flex-1 min-h-[290px] sm:min-h-[360px] flex items-center justify-center overflow-hidden select-none touch-none ${bgClass}`}
        >
          <div
            className="relative flex items-center justify-center"
            style={{
              transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
              transformOrigin: 'center center',
            }}
          >
            <canvas
              ref={canvasRef}
              data-testid="frame-mask-canvas"
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={finishStrokeOrPan}
              onPointerCancel={finishStrokeOrPan}
              onPointerLeave={() => {
                setCursorHover(null);
                finishStrokeOrPan();
              }}
              className={`max-w-[300px] max-h-[260px] sm:max-w-[360px] sm:max-h-[300px] object-contain shadow-xs ${
                showingOriginalNow
                  ? 'cursor-not-allowed'
                  : isPanActive
                    ? 'cursor-grab active:cursor-grabbing'
                    : 'cursor-none'
              }`}
              style={{ imageRendering: zoom >= 2.5 ? 'pixelated' : 'auto' }}
            />

            {showGroundGuide && (
              <div className="absolute inset-x-0 bottom-[7%] border-t-2 border-dashed border-[#20B5A7] pointer-events-none" />
            )}
          </div>

          {/* Scaled Brush Ring Cursor */}
          {cursorHover && !isPanActive && !showingOriginalNow && (
            <div
              className="fixed pointer-events-none z-50 rounded-full border-2 shadow-xs"
              style={{
                left: cursorHover.clientX - brushScreenDiameter / 2,
                top: cursorHover.clientY - brushScreenDiameter / 2,
                width: brushScreenDiameter,
                height: brushScreenDiameter,
                borderColor: tool === 'restore' ? '#20B5A7' : '#E06B47',
                backgroundColor:
                  tool === 'restore' ? 'rgba(32, 181, 167, 0.14)' : 'rgba(224, 107, 71, 0.14)',
              }}
            />
          )}

          {/* Mode Badge Overlay */}
          <div className="absolute top-3 left-3 px-2.5 py-1 rounded-lg bg-white/90 border border-[#DFE9E7] text-[11px] font-extrabold text-[#263D45] pointer-events-none shadow-xs">
            {showingOriginalNow
              ? 'Оригинальный кадр (до очистки)'
              : tool === 'restore'
                ? 'Кисть: Вернуть героя'
                : tool === 'erase'
                  ? 'Кисть: Убрать фон'
                  : 'Режим перемещения'}
          </div>

          {/* Zoom Pill Overlay */}
          <div className="absolute bottom-3 right-3 flex items-center gap-1 px-2 py-1 rounded-xl bg-white/95 border border-[#DFE9E7] shadow-xs">
            <button
              type="button"
              aria-label="Уменьшить масштаб"
              onClick={() => setZoom((z) => Math.max(1, Number((z - 0.5).toFixed(2))))}
              className="p-1 rounded-lg hover:bg-[#EAF8F6] text-[#263D45] cursor-pointer"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <div className="flex items-center gap-0.5">
              {ZOOM_STEPS.map((z) => (
                <button
                  key={z}
                  type="button"
                  onClick={() => setZoom(z)}
                  className={`px-1.5 py-0.5 rounded-md text-[10px] font-extrabold cursor-pointer tabular-nums ${
                    Math.abs(zoom - z) < 0.25
                      ? 'bg-[#20B5A7] text-white'
                      : 'text-[#4C656C] hover:bg-[#F4F8F7]'
                  }`}
                >
                  {Math.round(z * 100)}%
                </button>
              ))}
            </div>
            <button
              type="button"
              aria-label="Увеличить масштаб"
              onClick={() => setZoom((z) => Math.min(4, Number((z + 0.5).toFixed(2))))}
              className="p-1 rounded-lg hover:bg-[#EAF8F6] text-[#263D45] cursor-pointer"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
            {(pan.x !== 0 || pan.y !== 0) && (
              <button
                type="button"
                onClick={() => setPan({ x: 0, y: 0 })}
                className="ml-1 px-1.5 py-0.5 rounded-md bg-[#F4F8F7] text-[10px] font-bold text-[#168E86] cursor-pointer"
              >
                Центр
              </button>
            )}
          </div>
        </div>

        {/* Contrast Background + Original Toggle + Save Footer */}
        <div className="px-4 sm:px-5 py-3 border-t border-[#EDF3F2] bg-[#F8FBFA] flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {/* Contrast Background Switcher */}
            <div className="inline-flex rounded-xl bg-white border border-[#DFE9E7] p-0.5 text-xs font-bold">
              {(['checker', 'light', 'dark'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  data-testid={`mask-bg-${m}`}
                  onClick={() => setBgMode(m)}
                  className={`px-2.5 py-1 rounded-lg cursor-pointer ${
                    bgMode === m ? 'bg-[#EAF8F6] text-[#168E86]' : 'text-[#667D82]'
                  }`}
                >
                  {m === 'checker' ? 'Сетка' : m === 'light' ? 'Светлый' : 'Тёмный'}
                </button>
              ))}
            </div>

            {/* Original vs Processed Comparison Toggle */}
            <button
              type="button"
              data-testid="mask-toggle-original"
              onClick={() => setShowOriginal((v) => !v)}
              onMouseDown={() => setPeekOriginal(true)}
              onMouseUp={() => setPeekOriginal(false)}
              onMouseLeave={() => setPeekOriginal(false)}
              className={`min-h-[34px] px-3 py-1 rounded-xl border text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer ${
                showingOriginalNow
                  ? 'bg-[#FFF9E8] border-[#F3C54A] text-[#6E5109]'
                  : 'bg-white border-[#DFE9E7] text-[#263D45] hover:border-[#20B5A7]'
              }`}
            >
              <Eye className="w-3.5 h-3.5" />
              <span>{showingOriginalNow ? 'Показать результат' : 'Оригинал / Результат'}</span>
            </button>

            <label className="text-xs font-semibold text-[#4C656C] inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={showGroundGuide}
                onChange={(e) => setShowGroundGuide(e.target.checked)}
                className="accent-[#20B5A7]"
              />
              <span>Линия земли</span>
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[38px] px-4 py-1.5 rounded-xl bg-white border border-[#DFE9E7] text-xs font-bold text-[#4C656C] cursor-pointer"
            >
              Отмена
            </button>

            {canPropagate && historyMeta.hasManualEdits && (
              <button
                type="button"
                data-testid="mask-save-propagate-btn"
                disabled={isSaving}
                onClick={() => void handleCommitSave(true)}
                className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-[#EAF8F6] hover:bg-[#D5F0EC] border border-[#20B5A7]/50 text-xs font-extrabold text-[#146B65] cursor-pointer"
              >
                Сохранить и применить к похожим кадрам
              </button>
            )}

            <button
              type="button"
              data-testid="mask-save-btn"
              disabled={isSaving}
              onClick={() => void handleCommitSave(false)}
              className="min-h-[38px] px-4 py-1.5 rounded-xl bg-[#20B5A7] hover:bg-[#199D91] text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer shadow-xs"
            >
              <Check className="w-4 h-4" />
              <span>{isSaving ? 'Сохраняем…' : 'Сохранить кадр'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
