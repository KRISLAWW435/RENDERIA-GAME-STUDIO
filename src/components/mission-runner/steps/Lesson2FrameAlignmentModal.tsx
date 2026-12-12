import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Layers,
  Minus,
  Move,
  Plus,
  RotateCcw,
  X,
} from 'lucide-react';
import type { SpriteNormalizationMeta } from '../../../types/project';
import {
  DEFAULT_VIRTUAL_SPRITE_SIZE,
  SPRITE_SETTINGS_LIMITS,
  buildSpriteNormalizationMetaFromOpaqueBounds,
  clampSpriteNormalizationMeta,
  computeVirtualSpriteDrawRect,
  measureHtmlImageOpaqueBounds,
  poseSlotToStateKey,
  resolveOnionSkinCandidates,
} from '../../../utils/characterSprites';
import { clampNumber } from '../../../utils/heroConfig';
import { soundFx } from '../../../utils/soundFx';
import {
  getSequenceAlignedBounds,
  loadImageFromSrc,
  paintStageBackdrop,
  resolveSpriteRefToSrc,
} from './NormalizedSpritePreview';

export interface AlignableFrameItem {
  frameIndex: number;
  label: string;
  spriteRef: string;
  initialMeta?: SpriteNormalizationMeta;
}

interface Lesson2FrameAlignmentModalProps {
  isOpen: boolean;
  projectId: string;
  motion: 'idle' | 'run' | 'jump' | 'fall';
  motionLabel: string;
  frames: AlignableFrameItem[];
  initialFrameIndex?: number;
  idleRef?: string;
  idleMeta?: SpriteNormalizationMeta;
  jumpRefs?: string[];
  jumpMetas?: Array<SpriteNormalizationMeta | undefined>;
  lesson1HeroRef?: string;
  virtualSize?: number;
  initialBgMode?: 'checker' | 'light' | 'dark';
  onCancel: () => void;
  onSaveAll: (updatedByFrameIndex: Record<number, SpriteNormalizationMeta>) => void | Promise<void>;
}

const CANVAS_W = 300;
const CANVAS_H = 252;
const BOX_SIDE = 168;
const GROUND_Y = CANVAS_H - 28;
const ANCHOR_X = CANVAS_W * 0.5;

export function Lesson2FrameAlignmentModal({
  isOpen,
  projectId,
  motion,
  motionLabel,
  frames,
  initialFrameIndex = 0,
  idleRef,
  idleMeta,
  jumpRefs,
  jumpMetas,
  lesson1HeroRef,
  virtualSize = DEFAULT_VIRTUAL_SPRITE_SIZE,
  initialBgMode = 'checker',
  onCancel,
  onSaveAll,
}: Lesson2FrameAlignmentModalProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [activePos, setActivePos] = useState(0);
  const [bgMode, setBgMode] = useState<'checker' | 'light' | 'dark'>(initialBgMode);
  const [showOnionSkin, setShowOnionSkin] = useState(true);
  const [onionOpacity, setOnionOpacity] = useState(0.36);
  const [selectedRefId, setSelectedRefId] = useState<'prev-frame' | 'idle' | 'jump' | 'lesson1'>(
    'prev-frame',
  );
  const [showGridBox, setShowGridBox] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const [draftMetas, setDraftMetas] = useState<Record<number, SpriteNormalizationMeta>>({});
  const [frameImages, setFrameImages] = useState<Array<HTMLImageElement | null>>([]);
  const [extraRefImages, setExtraRefImages] = useState<Record<string, HTMLImageElement | null>>({});

  const dragStateRef = useRef<{
    pointerId: number;
    startClientX: number;
    startClientY: number;
    startOffsetX: number;
    startOffsetY: number;
  } | null>(null);

  const framesSignature = frames.map((f) => `${f.frameIndex}:${f.spriteRef}`).join('|');
  const jumpSignature = (jumpRefs || []).join('|');

  useEffect(() => {
    if (!isOpen) return;
    const foundPos = frames.findIndex((f) => f.frameIndex === initialFrameIndex);
    setActivePos(foundPos >= 0 ? foundPos : 0);
    setBgMode(initialBgMode);
    setSubmitting(false);

    const initialDraft: Record<number, SpriteNormalizationMeta> = {};
    for (const f of frames) {
      if (f.initialMeta) {
        const clamped = clampSpriteNormalizationMeta(f.initialMeta, virtualSize);
        if (clamped) initialDraft[f.frameIndex] = clamped;
      }
    }
    setDraftMetas(initialDraft);
  }, [isOpen, initialFrameIndex, initialBgMode, framesSignature, virtualSize]);

  // Load main frame images
  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    const urlsToRevoke: string[] = [];

    const loadFrames = async () => {
      const imgs = await Promise.all(
        frames.map(async (f) => {
          try {
            const resolved = await resolveSpriteRefToSrc(projectId, f.spriteRef);
            if (!resolved) return null;
            if (resolved.objectUrlToRevoke) urlsToRevoke.push(resolved.objectUrlToRevoke);
            return await loadImageFromSrc(resolved.src);
          } catch {
            return null;
          }
        }),
      );
      if (!active) {
        for (const u of urlsToRevoke) URL.revokeObjectURL(u);
        return;
      }
      setFrameImages(imgs);

      setDraftMetas((prev) => {
        let changed = false;
        const next = { ...prev };
        frames.forEach((f, idx) => {
          const img = imgs[idx];
          if (!img || !img.naturalWidth || !img.naturalHeight) return;
          if (!next[f.frameIndex]) {
            const bounds = measureHtmlImageOpaqueBounds(img);
            if (bounds) {
              next[f.frameIndex] = buildSpriteNormalizationMetaFromOpaqueBounds(
                img.naturalWidth,
                img.naturalHeight,
                bounds,
                virtualSize,
                {
                  offsetX: f.initialMeta?.offsetX ?? 0,
                  offsetY: f.initialMeta?.offsetY ?? 0,
                  scale: f.initialMeta?.scale ?? 1,
                },
              );
              changed = true;
            }
          }
        });
        return changed ? next : prev;
      });
    };

    void loadFrames();
    return () => {
      active = false;
      for (const u of urlsToRevoke) URL.revokeObjectURL(u);
    };
  }, [isOpen, projectId, framesSignature, virtualSize]);

  // Load external onion-skin reference images (idle, jump, lesson1)
  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    const urlsToRevoke: string[] = [];
    const uniqueRefs = Array.from(
      new Set(
        [idleRef, ...(jumpRefs || []), lesson1HeroRef].filter(
          (r): r is string => typeof r === 'string' && r.length > 0,
        ),
      ),
    );

    const loadExtras = async () => {
      const entries = await Promise.all(
        uniqueRefs.map(async (ref) => {
          try {
            const resolved = await resolveSpriteRefToSrc(projectId, ref);
            if (!resolved) return [ref, null] as const;
            if (resolved.objectUrlToRevoke) urlsToRevoke.push(resolved.objectUrlToRevoke);
            const img = await loadImageFromSrc(resolved.src);
            return [ref, img] as const;
          } catch {
            return [ref, null] as const;
          }
        }),
      );
      if (!active) {
        for (const u of urlsToRevoke) URL.revokeObjectURL(u);
        return;
      }
      setExtraRefImages(Object.fromEntries(entries));
    };

    void loadExtras();
    return () => {
      active = false;
      for (const u of urlsToRevoke) URL.revokeObjectURL(u);
    };
  }, [isOpen, projectId, idleRef, jumpSignature, lesson1HeroRef]);

  const safeActivePos =
    frames.length > 0 ? Math.max(0, Math.min(frames.length - 1, activePos)) : 0;
  const activeFrame = frames[safeActivePos];
  const activeImg = frameImages[safeActivePos] || null;

  const activeMeta: SpriteNormalizationMeta | undefined = useMemo(() => {
    if (!activeFrame) return undefined;
    if (draftMetas[activeFrame.frameIndex]) return draftMetas[activeFrame.frameIndex];
    if (activeFrame.initialMeta) return activeFrame.initialMeta;
    if (activeImg && activeImg.complete && activeImg.naturalWidth > 0) {
      const bounds = measureHtmlImageOpaqueBounds(activeImg);
      if (bounds) {
        return buildSpriteNormalizationMetaFromOpaqueBounds(
          activeImg.naturalWidth,
          activeImg.naturalHeight,
          bounds,
          virtualSize,
        );
      }
    }
    return undefined;
  }, [activeFrame, draftMetas, activeImg, virtualSize]);

  const offsetX = activeMeta?.offsetX ?? 0;
  const offsetY = activeMeta?.offsetY ?? 0;
  const stateScale = activeMeta?.scale ?? 1;

  const onionCandidates = useMemo(() => {
    if (!activeFrame) return [];
    return resolveOnionSkinCandidates({
      motion,
      frameIndex: safeActivePos,
      frameRefs: frames.map((f) => f.spriteRef),
      frameMetas: frames.map((f) => draftMetas[f.frameIndex] || f.initialMeta),
      idleRef,
      idleMeta,
      jumpRefs,
      jumpMetas,
      lesson1HeroRef,
    });
  }, [activeFrame, motion, safeActivePos, frames, draftMetas, idleRef, idleMeta, jumpRefs, jumpMetas, lesson1HeroRef]);

  // Keep selected reference valid when stepping between frames
  useEffect(() => {
    if (onionCandidates.length === 0) return;
    if (!onionCandidates.some((c) => c.id === selectedRefId)) {
      setSelectedRefId(onionCandidates[0].id);
    }
  }, [onionCandidates, selectedRefId]);

  const activeOnionCandidate =
    onionCandidates.find((c) => c.id === selectedRefId) || onionCandidates[0] || null;

  const updateActiveTransform = (
    patch: Partial<{ offsetX: number; offsetY: number; scale: number }>,
  ) => {
    if (!activeFrame) return;
    setDraftMetas((prev) => {
      const current = prev[activeFrame.frameIndex] || activeMeta;
      const fallbackBounds =
        current?.bounds ||
        (activeImg && activeImg.complete && activeImg.naturalWidth > 0
          ? buildSpriteNormalizationMetaFromOpaqueBounds(
              activeImg.naturalWidth,
              activeImg.naturalHeight,
              measureHtmlImageOpaqueBounds(activeImg) || {
                x: 0,
                y: 0,
                w: activeImg.naturalWidth,
                h: activeImg.naturalHeight,
                footW: activeImg.naturalWidth,
                anchorX: activeImg.naturalWidth * 0.5,
                anchorXRatio: 0.5,
                isEmpty: false,
              },
              virtualSize,
            ).bounds
          : {
              minX: 0,
              minY: 0,
              maxX: 99,
              maxY: 99,
              width: 100,
              height: 100,
              widthRatio: 1,
              heightRatio: 1,
              anchorXRatio: 0.5,
            });
      const nw = current?.naturalWidth || activeImg?.naturalWidth || 100;
      const nh = current?.naturalHeight || activeImg?.naturalHeight || 100;
      const clamped = clampSpriteNormalizationMeta(
        {
          naturalWidth: nw,
          naturalHeight: nh,
          virtualSize,
          bounds: fallbackBounds,
          offsetX: patch.offsetX !== undefined ? patch.offsetX : current?.offsetX ?? 0,
          offsetY: patch.offsetY !== undefined ? patch.offsetY : current?.offsetY ?? 0,
          scale: patch.scale !== undefined ? patch.scale : current?.scale ?? 1,
          updatedAt: new Date().toISOString(),
        },
        virtualSize,
      );
      if (!clamped) return prev;
      return {
        ...prev,
        [activeFrame.frameIndex]: clamped,
      };
    });
  };

  const canvasDpr =
    typeof window !== 'undefined' ? Math.min(2, Math.max(1, window.devicePixelRatio || 1)) : 1;

  // Render canvas stage
  useEffect(() => {
    if (!isOpen || !canvasRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const targetW = Math.round(CANVAS_W * canvasDpr);
    const targetH = Math.round(CANVAS_H * canvasDpr);
    if (canvas.width !== targetW) canvas.width = targetW;
    if (canvas.height !== targetH) canvas.height = targetH;
    if (typeof ctx.setTransform === 'function') {
      ctx.setTransform(canvasDpr, 0, 0, canvasDpr, 0, 0);
    }

    ctx.clearRect(0, 0, CANVAS_W, CANVAS_H);
    paintStageBackdrop(ctx, CANVAS_W, CANVAS_H, bgMode);

    if (showGridBox) {
      ctx.save();
      ctx.strokeStyle =
        bgMode === 'dark' ? 'rgba(92, 225, 212, 0.5)' : 'rgba(32, 181, 167, 0.55)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([5, 4]);
      ctx.strokeRect(ANCHOR_X - BOX_SIDE * 0.5, GROUND_Y - BOX_SIDE, BOX_SIDE, BOX_SIDE);
      ctx.restore();
    }

    // Translucent Onion-Skin Reference Layer
    if (showOnionSkin && activeOnionCandidate) {
      let refImg: HTMLImageElement | null = null;
      let refBounds = null as ReturnType<typeof getSequenceAlignedBounds>;

      if (activeOnionCandidate.id === 'prev-frame' && safeActivePos > 0) {
        refImg = frameImages[safeActivePos - 1] || null;
        refBounds = getSequenceAlignedBounds(
          frameImages,
          safeActivePos - 1,
          activeOnionCandidate.normMeta,
        );
      } else {
        refImg = extraRefImages[activeOnionCandidate.imageRef] || null;
        if (refImg && refImg.complete && refImg.naturalWidth > 0) {
          if (activeOnionCandidate.id === 'jump' && jumpRefs && jumpRefs.length >= 2) {
            const jImgs = jumpRefs.map((r) => extraRefImages[r] || null);
            refBounds = getSequenceAlignedBounds(
              jImgs,
              jumpRefs.length - 1,
              activeOnionCandidate.normMeta,
            );
          } else if (activeOnionCandidate.normMeta) {
            const b = activeOnionCandidate.normMeta.bounds;
            refBounds =
              activeOnionCandidate.normMeta.naturalWidth === refImg.naturalWidth &&
              activeOnionCandidate.normMeta.naturalHeight === refImg.naturalHeight
                ? {
                    x: b.minX,
                    y: b.minY,
                    w: b.width,
                    h: b.height,
                    footW: b.width,
                    anchorX: b.minX + b.width * b.anchorXRatio,
                    anchorXRatio: b.anchorXRatio,
                    isEmpty: false,
                  }
                : measureHtmlImageOpaqueBounds(refImg);
          } else {
            refBounds = measureHtmlImageOpaqueBounds(refImg);
          }
        }
      }

      if (refImg && refImg.complete && refImg.naturalWidth > 0) {
        const refStateKey =
          activeOnionCandidate.id === 'idle'
            ? 'idle'
            : activeOnionCandidate.id === 'jump'
              ? 'jump'
              : activeOnionCandidate.id === 'lesson1'
                ? 'idle'
                : motion;

        const ghostRect = computeVirtualSpriteDrawRect({
          srcW: refImg.naturalWidth,
          srcH: refImg.naturalHeight,
          bounds: refBounds
            ? {
                x: refBounds.x,
                y: refBounds.y,
                w: refBounds.w,
                h: refBounds.h,
                anchorXRatio: refBounds.anchorXRatio,
              }
            : undefined,
          maxW: BOX_SIDE * 0.85,
          targetH: BOX_SIDE,
          anchorX: ANCHOR_X,
          groundY: GROUND_Y,
          animState: refStateKey,
          virtualSize,
          offsetX: activeOnionCandidate.normMeta?.offsetX ?? 0,
          offsetY: activeOnionCandidate.normMeta?.offsetY ?? 0,
          stateScale: activeOnionCandidate.normMeta?.scale ?? 1,
        });

        const isRefPixelArt = refImg.naturalWidth <= 96 && refImg.naturalHeight <= 96;
        ctx.save();
        ctx.globalAlpha = clampNumber(onionOpacity, 0.12, 0.75);
        ctx.imageSmoothingEnabled = !isRefPixelArt;
        if (!isRefPixelArt && 'imageSmoothingQuality' in ctx) {
          ctx.imageSmoothingQuality = 'high';
        }
        ctx.drawImage(refImg, ghostRect.x, ghostRect.y, ghostRect.w, ghostRect.h);
        ctx.restore();
      }
    }

    // Ground line
    ctx.save();
    ctx.strokeStyle = '#20B5A7';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(16, GROUND_Y);
    ctx.lineTo(CANVAS_W - 16, GROUND_Y);
    ctx.stroke();
    ctx.restore();

    // Active frame on top
    if (activeImg && activeImg.complete && activeImg.naturalWidth > 0) {
      const bounds = getSequenceAlignedBounds(frameImages, safeActivePos, activeMeta);
      const rect = computeVirtualSpriteDrawRect({
        srcW: activeImg.naturalWidth,
        srcH: activeImg.naturalHeight,
        bounds: bounds
          ? {
              x: bounds.x,
              y: bounds.y,
              w: bounds.w,
              h: bounds.h,
              anchorXRatio: bounds.anchorXRatio,
            }
          : undefined,
        maxW: BOX_SIDE * 0.85,
        targetH: BOX_SIDE,
        anchorX: ANCHOR_X,
        groundY: GROUND_Y,
        animState: poseSlotToStateKey(motion === 'run' ? 'runA' : motion),
        virtualSize,
        offsetX,
        offsetY,
        stateScale,
      });

      const isPixelArt = activeImg.naturalWidth <= 96 && activeImg.naturalHeight <= 96;
      ctx.save();
      ctx.imageSmoothingEnabled = !isPixelArt;
      if (!isPixelArt && 'imageSmoothingQuality' in ctx) {
        ctx.imageSmoothingQuality = 'high';
      }
      ctx.drawImage(activeImg, rect.x, rect.y, rect.w, rect.h);
      ctx.restore();
    }

    // Foot anchor diamond
    ctx.fillStyle = '#0F766E';
    ctx.beginPath();
    ctx.moveTo(ANCHOR_X, GROUND_Y - 5);
    ctx.lineTo(ANCHOR_X + 5, GROUND_Y);
    ctx.lineTo(ANCHOR_X, GROUND_Y + 5);
    ctx.lineTo(ANCHOR_X - 5, GROUND_Y);
    ctx.closePath();
    ctx.fill();
  }, [
    isOpen,
    bgMode,
    showGridBox,
    showOnionSkin,
    onionOpacity,
    activeOnionCandidate,
    safeActivePos,
    frameImages,
    extraRefImages,
    jumpRefs,
    motion,
    virtualSize,
    activeImg,
    activeMeta,
    offsetX,
    offsetY,
    stateScale,
    canvasDpr,
  ]);

  if (!isOpen || frames.length === 0 || !activeFrame) return null;

  const pxPerVirtualUnit = BOX_SIDE / Math.max(32, virtualSize);

  const handleCanvasPointerDown = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.setPointerCapture(e.pointerId);
    dragStateRef.current = {
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startOffsetX: offsetX,
      startOffsetY: offsetY,
    };
  };

  const handleCanvasPointerMove = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const drag = dragStateRef.current;
    const canvas = canvasRef.current;
    if (!drag || drag.pointerId !== e.pointerId || !canvas) return;
    const rect = canvas.getBoundingClientRect();
    const scaleRatio = rect.width > 0 ? CANVAS_W / rect.width : 1;
    const dxUnits = ((e.clientX - drag.startClientX) * scaleRatio) / pxPerVirtualUnit;
    const dyUnits = ((e.clientY - drag.startClientY) * scaleRatio) / pxPerVirtualUnit;
    const nextX = Math.round(
      clampNumber(
        drag.startOffsetX + dxUnits,
        SPRITE_SETTINGS_LIMITS.minOffset,
        SPRITE_SETTINGS_LIMITS.maxOffset,
      ),
    );
    const nextY = Math.round(
      clampNumber(
        drag.startOffsetY + dyUnits,
        SPRITE_SETTINGS_LIMITS.minOffset,
        SPRITE_SETTINGS_LIMITS.maxOffset,
      ),
    );
    if (nextX !== offsetX || nextY !== offsetY) {
      updateActiveTransform({ offsetX: nextX, offsetY: nextY });
    }
  };

  const handleCanvasPointerUp = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (dragStateRef.current?.pointerId === e.pointerId) {
      dragStateRef.current = null;
      try {
        canvasRef.current?.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore if not captured
      }
    }
  };

  const prevFrameMeta =
    safeActivePos > 0
      ? draftMetas[frames[safeActivePos - 1].frameIndex] || frames[safeActivePos - 1].initialMeta
      : undefined;

  const handleConfirm = async () => {
    if (submitting) return;
    setSubmitting(true);
    try {
      const payload: Record<number, SpriteNormalizationMeta> = {};
      for (let i = 0; i < frames.length; i++) {
        const f = frames[i];
        const m = draftMetas[f.frameIndex] || f.initialMeta;
        if (m) {
          payload[f.frameIndex] = m;
        }
      }
      await onSaveAll(payload);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#13262C]/65 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`Подгонка положения и размера: ${motionLabel}`}
      data-testid="lesson2-frame-alignment-modal"
    >
      <div className="w-full max-w-3xl rounded-3xl bg-white border border-[#DFE9E7] shadow-2xl overflow-hidden max-h-[94vh] flex flex-col">
        {/* Header */}
        <div className="px-5 py-3.5 bg-[#F4F8F7] border-b border-[#DFE9E7] flex items-center justify-between gap-3">
          <div>
            <h3 className="font-display font-extrabold text-sm sm:text-base text-[#263D45]">
              Подгонка положения и размера: {motionLabel}
            </h3>
            <p className="text-xs text-[#667D82]">
              Подвинь и подгони размер кадра, ориентируясь на полупрозрачный предыдущий кадр.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              soundFx.playClick();
              onCancel();
            }}
            aria-label="Закрыть подгонку кадра"
            className="p-2 rounded-xl hover:bg-black/5 text-[#667D82] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Multi-frame stepper bar */}
        {frames.length > 1 && (
          <div className="px-5 py-2.5 bg-white border-b border-[#EDF3F2] flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              disabled={safeActivePos <= 0}
              onClick={() => {
                soundFx.playClick();
                setActivePos((p) => Math.max(0, p - 1));
              }}
              className="min-h-[34px] px-3 py-1 rounded-xl bg-[#F4F8F7] hover:bg-[#EAF8F6] border border-[#DFE9E7] text-xs font-bold text-[#263D45] inline-flex items-center gap-1 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <ChevronLeft className="w-4 h-4" />
              <span>Предыдущий</span>
            </button>

            <div className="flex flex-wrap items-center justify-center gap-1.5">
              {frames.map((f, idx) => {
                const fm = draftMetas[f.frameIndex] || f.initialMeta;
                const isEdited = Boolean(
                  fm &&
                    ((fm.offsetX ?? 0) !== 0 ||
                      (fm.offsetY ?? 0) !== 0 ||
                      Math.abs((fm.scale ?? 1) - 1) > 0.001),
                );
                const isCurrent = idx === safeActivePos;
                return (
                  <button
                    key={f.frameIndex}
                    type="button"
                    data-testid={`align-frame-tab-${f.frameIndex}`}
                    onClick={() => {
                      soundFx.playClick();
                      setActivePos(idx);
                    }}
                    className={`min-w-[34px] h-[30px] px-2 rounded-lg text-xs font-extrabold border inline-flex items-center justify-center gap-1 cursor-pointer transition-colors ${
                      isCurrent
                        ? 'bg-[#20B5A7] border-[#20B5A7] text-white'
                        : isEdited
                          ? 'bg-[#EAF8F6] border-[#20B5A7]/50 text-[#168E86]'
                          : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#4C656C] hover:border-[#20B5A7]'
                    }`}
                  >
                    <span>#{idx + 1}</span>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              disabled={safeActivePos >= frames.length - 1}
              onClick={() => {
                soundFx.playClick();
                setActivePos((p) => Math.min(frames.length - 1, p + 1));
              }}
              className="min-h-[34px] px-3 py-1 rounded-xl bg-[#F4F8F7] hover:bg-[#EAF8F6] border border-[#DFE9E7] text-xs font-bold text-[#263D45] inline-flex items-center gap-1 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <span>Следующий</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Main Workspace */}
        <div className="p-4 sm:p-5 overflow-y-auto grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
          {/* Left: Interactive Canvas with Onion-Skin */}
          <div className="md:col-span-6 space-y-2.5">
            <div className="rounded-2xl border border-[#DFE9E7] bg-[#F8FBFA] p-3 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-extrabold text-[#263D45]">{activeFrame.label}</span>
                <div className="inline-flex rounded-lg bg-white border border-[#DFE9E7] p-0.5 text-[10px] font-bold">
                  {(['checker', 'light', 'dark'] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => {
                        soundFx.playClick();
                        setBgMode(m);
                      }}
                      className={`px-2 py-0.5 rounded cursor-pointer ${
                        bgMode === m ? 'bg-[#EAF8F6] text-[#168E86]' : 'text-[#667D82]'
                      }`}
                    >
                      {m === 'checker' ? 'Сетка' : m === 'light' ? 'Светлый' : 'Тёмный'}
                    </button>
                  ))}
                </div>
              </div>

              <div className="relative flex justify-center">
                <canvas
                  ref={canvasRef}
                  width={Math.round(CANVAS_W * canvasDpr)}
                  height={Math.round(CANVAS_H * canvasDpr)}
                  data-testid="lesson2-alignment-canvas"
                  onPointerDown={handleCanvasPointerDown}
                  onPointerMove={handleCanvasPointerMove}
                  onPointerUp={handleCanvasPointerUp}
                  onPointerCancel={handleCanvasPointerUp}
                  className="w-full max-w-[300px] aspect-[300/252] rounded-xl border border-[#DFE9E7] cursor-grab active:cursor-grabbing touch-none select-none"
                />
                {showOnionSkin && activeOnionCandidate && (
                  <div className="pointer-events-none absolute top-2 left-3 px-2 py-0.5 rounded-md bg-white/90 border border-[#DFE9E7] text-[10px] font-bold text-[#168E86] shadow-2xs">
                    Тень: {activeOnionCandidate.label}
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#4C656C]">
                <span>Перетащи героя на холсте или настрой ползунки</span>
                <label className="inline-flex items-center gap-1 font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showGridBox}
                    onChange={(e) => setShowGridBox(e.target.checked)}
                    className="accent-[#20B5A7]"
                  />
                  <span>Рамка</span>
                </label>
              </div>
            </div>
          </div>

          {/* Right: Onion-Skin Options + Transform Sliders */}
          <div className="md:col-span-6 space-y-3 text-xs">
            {/* Onion-Skin Reference Panel */}
            <div className="p-3.5 rounded-2xl bg-[#EAF8F6] border border-[#20B5A7]/35 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-extrabold text-[#168E86] inline-flex items-center gap-1.5">
                  <Layers className="w-4 h-4" />
                  <span>Полупрозрачный предыдущий кадр</span>
                </span>
                {onionCandidates.length > 0 && (
                  <label className="inline-flex items-center gap-1.5 font-bold text-[#263D45] cursor-pointer">
                    <input
                      type="checkbox"
                      data-testid="onion-skin-toggle"
                      checked={showOnionSkin}
                      onChange={(e) => setShowOnionSkin(e.target.checked)}
                      className="accent-[#20B5A7]"
                    />
                    <span>Показать</span>
                  </label>
                )}
              </div>

              {onionCandidates.length === 0 ? (
                <p className="text-[11px] text-[#38535B] leading-snug">
                  Для этого первого кадра ещё нет предыдущего ориентира. Выровняй героя по линии земли и ромбу снизу.
                </p>
              ) : (
                <>
                  {onionCandidates.length > 1 && (
                    <div className="flex flex-wrap gap-1.5">
                      {onionCandidates.map((cand) => (
                        <button
                          key={cand.id}
                          type="button"
                          onClick={() => {
                            soundFx.playClick();
                            setSelectedRefId(cand.id);
                          }}
                          className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold cursor-pointer transition-colors ${
                            activeOnionCandidate?.id === cand.id
                              ? 'bg-[#20B5A7] border-[#20B5A7] text-white'
                              : 'bg-white border-[#CBE0DC] text-[#263D45] hover:border-[#20B5A7]'
                          }`}
                        >
                          {cand.label}
                        </button>
                      ))}
                    </div>
                  )}

                  {showOnionSkin && (
                    <label className="block space-y-1">
                      <div className="flex justify-between text-[11px] font-bold text-[#264D53] tabular-nums">
                        <span>Прозрачность ориентира</span>
                        <span>{Math.round(onionOpacity * 100)}%</span>
                      </div>
                      <input
                        type="range"
                        min={0.15}
                        max={0.65}
                        step={0.05}
                        value={onionOpacity}
                        onChange={(e) => setOnionOpacity(Number(e.target.value))}
                        className="w-full accent-[#20B5A7]"
                      />
                    </label>
                  )}
                </>
              )}
            </div>

            {/* Position & Size Controls */}
            <div className="p-3.5 rounded-2xl bg-[#F8FBFA] border border-[#DFE9E7] space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-extrabold text-[#263D45] inline-flex items-center gap-1.5">
                  <Move className="w-3.5 h-3.5 text-[#20B5A7]" />
                  <span>Положение и размер кадра</span>
                </span>
                <button
                  type="button"
                  onClick={() => {
                    soundFx.playClick();
                    updateActiveTransform({ offsetX: 0, offsetY: 0, scale: 1 });
                  }}
                  className="text-[11px] font-bold text-[#168E86] hover:underline inline-flex items-center gap-1 cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Сбросить</span>
                </button>
              </div>

              {/* X Offset */}
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[11px] font-bold text-[#263D45] tabular-nums">
                  <span>Смещение влево / вправо (X)</span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      aria-label="Сдвинуть влево на 1 px"
                      onClick={() =>
                        updateActiveTransform({
                          offsetX: Math.max(SPRITE_SETTINGS_LIMITS.minOffset, offsetX - 1),
                        })
                      }
                      className="w-6 h-6 rounded-md bg-white border border-[#DFE9E7] flex items-center justify-center cursor-pointer"
                    >
                      <Minus className="w-3 h-3" />
                    </button>
                    <span className="min-w-[44px] text-center text-[#168E86]">
                      {offsetX > 0 ? `+${offsetX}` : offsetX} px
                    </span>
                    <button
                      type="button"
                      aria-label="Сдвинуть вправо на 1 px"
                      onClick={() =>
                        updateActiveTransform({
                          offsetX: Math.min(SPRITE_SETTINGS_LIMITS.maxOffset, offsetX + 1),
                        })
                      }
                      className="w-6 h-6 rounded-md bg-white border border-[#DFE9E7] flex items-center justify-center cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                    </button>
                  </div>
                </div>
                <input
                  type="range"
                  data-testid="align-offset-x-slider"
                  min={SPRITE_SETTINGS_LIMITS.minOffset}
                  max={SPRITE_SETTINGS_LIMITS.maxOffset}
                  step={1}
                  value={offsetX}
                  onChange={(e) => updateActiveTransform({ offsetX: Number(e.target.value) })}
                  className="w-full accent-[#20B5A7]"
                />
              </div>

              {/* Y Offset */}
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[11px] font-bold text-[#263D45] tabular-nums">
                  <span>Смещение вверх / вниз (Y)</span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      aria-label="Поднять на 1 px"
                      onClick={() =>
                        updateActiveTransform({
                          offsetY: Math.max(SPRITE_SETTINGS_LIMITS.minOffset, offsetY - 1),
                        })
                      }
                      className="w-6 h-6 rounded-md bg-white border border-[#DFE9E7] flex items-center justify-center cursor-pointer"
                    >
                      <Minus className="w-3 h-3" />
                    </button>
                    <span className="min-w-[44px] text-center text-[#168E86]">
                      {offsetY > 0 ? `+${offsetY}` : offsetY} px
                    </span>
                    <button
                      type="button"
                      aria-label="Опустить на 1 px"
                      onClick={() =>
                        updateActiveTransform({
                          offsetY: Math.min(SPRITE_SETTINGS_LIMITS.maxOffset, offsetY + 1),
                        })
                      }
                      className="w-6 h-6 rounded-md bg-white border border-[#DFE9E7] flex items-center justify-center cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                    </button>
                  </div>
                </div>
                <input
                  type="range"
                  data-testid="align-offset-y-slider"
                  min={SPRITE_SETTINGS_LIMITS.minOffset}
                  max={SPRITE_SETTINGS_LIMITS.maxOffset}
                  step={1}
                  value={offsetY}
                  onChange={(e) => updateActiveTransform({ offsetY: Number(e.target.value) })}
                  className="w-full accent-[#20B5A7]"
                />
              </div>

              {/* Scale */}
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[11px] font-bold text-[#263D45] tabular-nums">
                  <span>Размер кадра</span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      aria-label="Уменьшить на 2%"
                      onClick={() =>
                        updateActiveTransform({
                          scale: Number(
                            clampNumber(
                              stateScale - 0.02,
                              SPRITE_SETTINGS_LIMITS.minStateScale,
                              SPRITE_SETTINGS_LIMITS.maxStateScale,
                            ).toFixed(2),
                          ),
                        })
                      }
                      className="w-6 h-6 rounded-md bg-white border border-[#DFE9E7] flex items-center justify-center cursor-pointer"
                    >
                      <Minus className="w-3 h-3" />
                    </button>
                    <span className="min-w-[44px] text-center text-[#6E52B8]">
                      {Math.round(stateScale * 100)}%
                    </span>
                    <button
                      type="button"
                      aria-label="Увеличить на 2%"
                      onClick={() =>
                        updateActiveTransform({
                          scale: Number(
                            clampNumber(
                              stateScale + 0.02,
                              SPRITE_SETTINGS_LIMITS.minStateScale,
                              SPRITE_SETTINGS_LIMITS.maxStateScale,
                            ).toFixed(2),
                          ),
                        })
                      }
                      className="w-6 h-6 rounded-md bg-white border border-[#DFE9E7] flex items-center justify-center cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                    </button>
                  </div>
                </div>
                <input
                  type="range"
                  data-testid="align-scale-slider"
                  min={SPRITE_SETTINGS_LIMITS.minStateScale}
                  max={SPRITE_SETTINGS_LIMITS.maxStateScale}
                  step={0.01}
                  value={stateScale}
                  onChange={(e) => updateActiveTransform({ scale: Number(e.target.value) })}
                  className="w-full accent-[#9679DD]"
                />
              </div>

              {safeActivePos > 0 && prevFrameMeta && (
                <button
                  type="button"
                  onClick={() => {
                    soundFx.playClick();
                    updateActiveTransform({
                      offsetX: prevFrameMeta.offsetX ?? 0,
                      offsetY: prevFrameMeta.offsetY ?? 0,
                      scale: prevFrameMeta.scale ?? 1,
                    });
                  }}
                  className="w-full min-h-[34px] px-3 py-1.5 rounded-xl bg-white hover:bg-[#EAF8F6] border border-[#DFE9E7] text-[11px] font-bold text-[#168E86] inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>Взять положение и размер как у предыдущего кадра</span>
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 bg-[#F8FBFA] border-t border-[#DFE9E7] flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] text-[#667D82]">
            Исходные PNG-кадры сохраняются без обрезки — настройки легко менять в любой момент.
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                soundFx.playClick();
                onCancel();
              }}
              className="min-h-[40px] px-4 py-2 rounded-xl border border-[#DFE9E7] bg-white hover:bg-[#F4F8F7] text-xs font-bold text-[#263D45] cursor-pointer"
            >
              Отмена
            </button>
            <button
              type="button"
              disabled={submitting}
              data-testid="confirm-lesson2-frame-alignment"
              onClick={() => void handleConfirm()}
              className="min-h-[40px] px-5 py-2 rounded-xl bg-[#20B5A7] hover:bg-[#168E86] disabled:opacity-50 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Check className="w-4 h-4" />
              <span>Сохранить положение и размер</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
