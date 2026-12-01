import { useMemo, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent, KeyboardEvent as ReactKeyboardEvent } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  CheckCircle2,
  Move,
  RotateCcw,
} from 'lucide-react';
import {
  LOGICAL_STAGE_HEIGHT,
  LOGICAL_STAGE_WIDTH,
  SAFE_ZONE,
  clampNormalizedPos,
  computeStartScreenInteractiveBoxes,
  computeStartScreenZones,
} from '../../../engine/startScreenLayout';
import type { Project, StartScreenElementPos } from '../../../types/project';
import { soundFx } from '../../../utils/soundFx';
import { StartScreenStaticPreview } from '../../game-builder/StartScreenStaticPreview';

export type PlaceableElementId = 'title' | 'subtitle' | 'button';

interface StartScreenCanvasPlacerProps {
  project: Project;
  backgroundReady: boolean;
  heroReady: boolean;
  artworkReady: boolean;
  placementReviewed: boolean;
  onUpdatePosition: (element: PlaceableElementId, pos: StartScreenElementPos) => void;
  onResetPositions: () => void;
  onConfirmPlacement: () => void;
}

const ELEMENT_LABELS: Record<PlaceableElementId, string> = {
  title: 'Название игры',
  subtitle: 'Подзаголовок',
  button: 'Кнопка старта',
};

const SNAP_THRESHOLD_PX = 8;

export function StartScreenCanvasPlacer({
  project,
  backgroundReady,
  heroReady,
  artworkReady,
  placementReviewed,
  onUpdatePosition,
  onResetPositions,
  onConfirmPlacement,
}: StartScreenCanvasPlacerProps) {
  const sc = project.runnerGame.startScreen;
  const hasSubtitle = sc.subtitle.trim().length > 0;

  const [selected, setSelected] = useState<PlaceableElementId>('title');
  const [snapGuides, setSnapGuides] = useState<{
    x: number | null;
    y: number | null;
  }>({ x: null, y: null });

  const overlayRef = useRef<HTMLDivElement>(null);
  const dragStateRef = useRef<{
    element: PlaceableElementId;
    pointerId: number;
    startClientX: number;
    startClientY: number;
    startNormX: number;
    startNormY: number;
    boxW: number;
    boxH: number;
    scaleX: number;
    scaleY: number;
  } | null>(null);

  const zones = useMemo(() => computeStartScreenZones(sc), [sc]);
  const boxes = useMemo(() => computeStartScreenInteractiveBoxes(sc), [sc]);

  const activeSelection: PlaceableElementId =
    selected === 'subtitle' && !hasSubtitle ? 'title' : selected;

  const getCurrentNormPos = (el: PlaceableElementId): StartScreenElementPos => {
    if (el === 'title') {
      if (sc.titlePos) return sc.titlePos;
      const align = zones.titleAlign;
      const cx =
        align === 'left'
          ? zones.titleX + 120
          : align === 'right'
            ? zones.titleX - 120
            : zones.titleX;
      return {
        x: cx / LOGICAL_STAGE_WIDTH,
        y: (zones.titleY - zones.baseFontSize * 0.35) / LOGICAL_STAGE_HEIGHT,
      };
    }
    if (el === 'subtitle') {
      if (sc.subtitlePos) return sc.subtitlePos;
      const subSize = Math.max(12, Math.min(34, sc.subtitleFontSize ?? 18));
      const subBox = boxes.subtitleBox;
      return {
        x: (subBox?.centerX ?? zones.subtitleDefaultCenterX) / LOGICAL_STAGE_WIDTH,
        y: ((subBox ? subBox.y + subSize * 0.5 : zones.subtitleDefaultTopY) / LOGICAL_STAGE_HEIGHT),
      };
    }
    if (sc.buttonPos) return sc.buttonPos;
    return {
      x: zones.buttonCenterX / LOGICAL_STAGE_WIDTH,
      y: zones.buttonCenterY / LOGICAL_STAGE_HEIGHT,
    };
  };

  const applySnappingAndClamp = (
    el: PlaceableElementId,
    rawNorm: StartScreenElementPos,
    boxW: number,
    boxH: number,
    enableSnap: boolean,
  ): { pos: StartScreenElementPos; guideX: number | null; guideY: number | null } => {
    let px = rawNorm.x * LOGICAL_STAGE_WIDTH;
    let py = rawNorm.y * LOGICAL_STAGE_HEIGHT;
    let guideX: number | null = null;
    let guideY: number | null = null;

    if (enableSnap) {
      const stageCenterX = LOGICAL_STAGE_WIDTH / 2;
      const stageCenterY = LOGICAL_STAGE_HEIGHT / 2;
      const safeLeftCx = SAFE_ZONE.x + boxW / 2;
      const safeRightCx = SAFE_ZONE.x + SAFE_ZONE.width - boxW / 2;
      const safeTopCy = SAFE_ZONE.y + boxH / 2;
      const safeBottomCy = SAFE_ZONE.y + SAFE_ZONE.height - boxH / 2;

      const xCandidates = [
        { target: stageCenterX, guide: stageCenterX },
        { target: safeLeftCx, guide: SAFE_ZONE.x },
        { target: safeRightCx, guide: SAFE_ZONE.x + SAFE_ZONE.width },
      ];
      for (const c of xCandidates) {
        if (Math.abs(px - c.target) <= SNAP_THRESHOLD_PX) {
          px = c.target;
          guideX = c.guide;
          break;
        }
      }

      const yCandidates = [
        { target: stageCenterY, guide: stageCenterY },
        { target: safeTopCy, guide: SAFE_ZONE.y },
        { target: safeBottomCy, guide: SAFE_ZONE.y + SAFE_ZONE.height },
      ];
      for (const c of yCandidates) {
        if (Math.abs(py - c.target) <= SNAP_THRESHOLD_PX) {
          py = c.target;
          guideY = c.guide;
          break;
        }
      }
    }

    const clamped = clampNormalizedPos(
      {
        x: px / LOGICAL_STAGE_WIDTH,
        y: py / LOGICAL_STAGE_HEIGHT,
      },
      boxW,
      boxH,
    );
    return { pos: clamped, guideX, guideY };
  };

  const getBoxForElement = (el: PlaceableElementId) => {
    if (el === 'title') return boxes.titleBox;
    if (el === 'subtitle') return boxes.subtitleBox;
    return boxes.buttonBox;
  };

  const nudgeSelected = (dxPx: number, dyPx: number, targetEl = activeSelection) => {
    const box = getBoxForElement(targetEl);
    if (!box) return;
    const curr = getCurrentNormPos(targetEl);
    const next = clampNormalizedPos(
      {
        x: curr.x + dxPx / LOGICAL_STAGE_WIDTH,
        y: curr.y + dyPx / LOGICAL_STAGE_HEIGHT,
      },
      box.w,
      box.h,
    );
    onUpdatePosition(targetEl, next);
  };

  const handleBoxPointerDown = (
    el: PlaceableElementId,
    e: ReactPointerEvent<HTMLDivElement>,
  ) => {
    e.stopPropagation();
    const wasSelected = activeSelection === el;
    setSelected(el);

    // On touch devices, tap first selects the element so vertical page scroll is not hijacked;
    // once selected (or using mouse/pen), dragging moves immediately inside the canvas.
    if (e.pointerType === 'touch' && !wasSelected) {
      soundFx.playClick();
      return;
    }

    const box = getBoxForElement(el);
    const overlayEl = overlayRef.current;
    if (!box || !overlayEl) return;

    const rect = overlayEl.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const startNorm = getCurrentNormPos(el);
    dragStateRef.current = {
      element: el,
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startNormX: startNorm.x,
      startNormY: startNorm.y,
      boxW: box.w,
      boxH: box.h,
      scaleX: rect.width / LOGICAL_STAGE_WIDTH,
      scaleY: rect.height / LOGICAL_STAGE_HEIGHT,
    };

    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore if pointer capture is unavailable
    }
  };

  const handleBoxPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const st = dragStateRef.current;
    if (!st || st.pointerId !== e.pointerId) return;
    e.stopPropagation();

    const dxLogical = (e.clientX - st.startClientX) / Math.max(0.1, st.scaleX);
    const dyLogical = (e.clientY - st.startClientY) / Math.max(0.1, st.scaleY);

    const rawNorm: StartScreenElementPos = {
      x: st.startNormX + dxLogical / LOGICAL_STAGE_WIDTH,
      y: st.startNormY + dyLogical / LOGICAL_STAGE_HEIGHT,
    };
    const snapped = applySnappingAndClamp(st.element, rawNorm, st.boxW, st.boxH, true);
    setSnapGuides({ x: snapped.guideX, y: snapped.guideY });
    onUpdatePosition(st.element, snapped.pos);
  };

  const handleBoxPointerUpOrCancel = (e: ReactPointerEvent<HTMLDivElement>) => {
    const st = dragStateRef.current;
    if (!st || st.pointerId !== e.pointerId) return;
    dragStateRef.current = null;
    setSnapGuides({ x: null, y: null });
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore
    }
  };

  const handleBoxKeyDown = (
    el: PlaceableElementId,
    e: ReactKeyboardEvent<HTMLDivElement>,
  ) => {
    const step = e.shiftKey ? 12 : 4;
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      nudgeSelected(-step, 0, el);
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      nudgeSelected(step, 0, el);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      nudgeSelected(0, -step, el);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      nudgeSelected(0, step, el);
    }
  };

  const draggableItems: Array<{
    id: PlaceableElementId;
    box: { x: number; y: number; w: number; h: number };
    label: string;
  }> = [
    { id: 'title', box: boxes.titleBox, label: 'Название' },
    ...(hasSubtitle && boxes.subtitleBox
      ? [{ id: 'subtitle' as const, box: boxes.subtitleBox, label: 'Подзаголовок' }]
      : []),
    { id: 'button', box: boxes.buttonBox, label: 'Кнопка' },
  ];

  const activeBox = getBoxForElement(activeSelection);
  const activeNorm = getCurrentNormPos(activeSelection);

  const interactiveOverlay = (
    <div
      ref={overlayRef}
      className="absolute inset-0 z-30"
      style={{ touchAction: 'pan-y' }}
      data-testid="stage7-canvas-overlay"
    >
      {/* Dynamic center & safe-zone snap lines shown during drag */}
      {snapGuides.x !== null && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-0 bottom-0 border-l-2 border-dashed border-[#F3C54A]"
          style={{ left: `${snapGuides.x}px` }}
        />
      )}
      {snapGuides.y !== null && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute left-0 right-0 border-t-2 border-dashed border-[#F3C54A]"
          style={{ top: `${snapGuides.y}px` }}
        />
      )}

      {/* Explicit draggable element boxes ONLY (background is never draggable) */}
      {draggableItems.map((item) => {
        const isSel = activeSelection === item.id;
        return (
          <div
            key={item.id}
            role="button"
            tabIndex={0}
            aria-label={`Переместить элемент: ${item.label}`}
            data-placement-element={item.id}
            onPointerDown={(e) => handleBoxPointerDown(item.id, e)}
            onPointerMove={handleBoxPointerMove}
            onPointerUp={handleBoxPointerUpOrCancel}
            onPointerCancel={handleBoxPointerUpOrCancel}
            onKeyDown={(e) => handleBoxKeyDown(item.id, e)}
            onFocus={() => setSelected(item.id)}
            style={{
              position: 'absolute',
              left: `${item.box.x}px`,
              top: `${item.box.y}px`,
              width: `${item.box.w}px`,
              height: `${item.box.h}px`,
              touchAction: isSel ? 'none' : 'pan-y',
            }}
            className={`rounded-xl cursor-move transition-colors focus:outline-none ${
              isSel
                ? 'border-2 border-[#20B5A7] bg-[#20B5A7]/10 ring-2 ring-white/80'
                : 'border-2 border-dashed border-white/75 hover:border-[#F3C54A] bg-transparent'
            }`}
          >
            {/* Selection tag */}
            <div
              className={`pointer-events-none absolute -top-6 left-0 px-2 py-0.5 rounded-md text-[11px] font-extrabold whitespace-nowrap shadow-sm flex items-center gap-1 ${
                isSel ? 'bg-[#20B5A7] text-white' : 'bg-[#263D45]/85 text-white'
              }`}
            >
              <Move className="w-3 h-3" />
              <span>{item.label}</span>
            </div>

            {/* Corner handles when selected */}
            {isSel && (
              <>
                <span className="pointer-events-none absolute -top-1.5 -left-1.5 w-3 h-3 rounded-full bg-white border-2 border-[#20B5A7]" />
                <span className="pointer-events-none absolute -top-1.5 -right-1.5 w-3 h-3 rounded-full bg-white border-2 border-[#20B5A7]" />
                <span className="pointer-events-none absolute -bottom-1.5 -left-1.5 w-3 h-3 rounded-full bg-white border-2 border-[#20B5A7]" />
                <span className="pointer-events-none absolute -bottom-1.5 -right-1.5 w-3 h-3 rounded-full bg-white border-2 border-[#20B5A7]" />
              </>
            )}
          </div>
        );
      })}
    </div>
  );

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <div className="lg:col-span-8 p-3.5 rounded-2xl bg-white border border-[#DFE9E7] space-y-2.5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-extrabold text-[#263D45]">
              Холст заставки 16:9 — перетаскивай рамки элементов
            </span>
            <span className="text-[11px] text-[#667D82]">
              Пунктир — безопасная зона · Золотая линия — центр / край
            </span>
          </div>

          <StartScreenStaticPreview
            project={project}
            mode="full"
            allowPlaceholderZeroLeakage={false}
            backgroundReady={backgroundReady}
            heroReady={heroReady}
            artworkReady={artworkReady}
            showSafeZones={true}
            interactiveOverlay={interactiveOverlay}
          />

          <p className="text-[11px] text-[#667D82]">
            На компьютере перетаскивай мышью или двигай стрелками клавиатуры (Shift + стрелка — крупнее). На телефоне сначала тапни по элементу, чтобы выбрать его, затем перетаскивай или нажимай стрелки справа.
          </p>
        </div>

        {/* Controls Panel */}
        <div className="lg:col-span-4 space-y-3">
          <div className="p-4 rounded-2xl bg-white border border-[#DFE9E7] space-y-3">
            <div className="text-xs font-extrabold text-[#263D45]">
              1. Выбери элемент для перемещения:
            </div>
            <div className="flex flex-col gap-1.5">
              {(['title', 'subtitle', 'button'] as const).map((el) => {
                const disabled = el === 'subtitle' && !hasSubtitle;
                const active = activeSelection === el;
                const hasCustomPos =
                  el === 'title'
                    ? Boolean(sc.titlePos)
                    : el === 'subtitle'
                      ? Boolean(sc.subtitlePos)
                      : Boolean(sc.buttonPos);
                return (
                  <button
                    key={el}
                    type="button"
                    disabled={disabled}
                    onClick={() => {
                      soundFx.playClick();
                      setSelected(el);
                    }}
                    className={`min-h-[38px] px-3 py-1.5 rounded-xl border text-left text-xs font-bold flex items-center justify-between gap-2 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                      active
                        ? 'bg-[#EAF8F6] border-[#20B5A7] text-[#168E86] ring-1 ring-[#20B5A7]/40'
                        : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#263D45] hover:border-[#20B5A7]'
                    }`}
                  >
                    <span>{ELEMENT_LABELS[el]}</span>
                    <span className="text-[10px] font-semibold text-[#667D82]">
                      {disabled ? 'Пустой' : hasCustomPos ? 'Своя позиция' : 'По схеме'}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="pt-1 border-t border-[#EDF3F2] space-y-2">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-bold text-[#263D45]">Точный сдвиг:</span>
                <span className="text-[#667D82] tabular-nums">
                  X {Math.round(activeNorm.x * 100)}% · Y {Math.round(activeNorm.y * 100)}%
                </span>
              </div>

              <div className="grid grid-cols-3 gap-1.5 max-w-[168px] mx-auto">
                <div />
                <button
                  type="button"
                  aria-label="Сдвинуть вверх"
                  onClick={() => nudgeSelected(0, -10)}
                  className="min-h-[36px] rounded-lg border border-[#DFE9E7] bg-[#F8FBFA] hover:bg-[#EAF8F6] hover:border-[#20B5A7] flex items-center justify-center cursor-pointer"
                >
                  <ArrowUp className="w-4 h-4 text-[#263D45]" />
                </button>
                <div />
                <button
                  type="button"
                  aria-label="Сдвинуть влево"
                  onClick={() => nudgeSelected(-10, 0)}
                  className="min-h-[36px] rounded-lg border border-[#DFE9E7] bg-[#F8FBFA] hover:bg-[#EAF8F6] hover:border-[#20B5A7] flex items-center justify-center cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4 text-[#263D45]" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (!activeBox) return;
                    soundFx.playClick();
                    const centered = clampNormalizedPos(
                      { x: 0.5, y: activeNorm.y },
                      activeBox.w,
                      activeBox.h,
                    );
                    onUpdatePosition(activeSelection, centered);
                  }}
                  title="Выровнять по центру X"
                  className="min-h-[36px] rounded-lg border border-[#DFE9E7] bg-white hover:border-[#20B5A7] text-[10px] font-extrabold text-[#168E86] cursor-pointer"
                >
                  Центр
                </button>
                <button
                  type="button"
                  aria-label="Сдвинуть вправо"
                  onClick={() => nudgeSelected(10, 0)}
                  className="min-h-[36px] rounded-lg border border-[#DFE9E7] bg-[#F8FBFA] hover:bg-[#EAF8F6] hover:border-[#20B5A7] flex items-center justify-center cursor-pointer"
                >
                  <ArrowRight className="w-4 h-4 text-[#263D45]" />
                </button>
                <div />
                <button
                  type="button"
                  aria-label="Сдвинуть вниз"
                  onClick={() => nudgeSelected(0, 10)}
                  className="min-h-[36px] rounded-lg border border-[#DFE9E7] bg-[#F8FBFA] hover:bg-[#EAF8F6] hover:border-[#20B5A7] flex items-center justify-center cursor-pointer"
                >
                  <ArrowDown className="w-4 h-4 text-[#263D45]" />
                </button>
                <div />
              </div>
            </div>

            <div className="pt-2 border-t border-[#EDF3F2] flex flex-col gap-2">
              <button
                type="button"
                onClick={() => {
                  soundFx.playClick();
                  onResetPositions();
                }}
                className="min-h-[38px] px-3 py-1.5 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] hover:border-[#F28C69] text-xs font-bold text-[#263D45] inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Вернуть исходное расположение</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  soundFx.playSuccess();
                  onConfirmPlacement();
                }}
                className={`min-h-[42px] px-4 py-2 rounded-xl font-extrabold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer border ${
                  placementReviewed
                    ? 'bg-[#EAF8F6] border-[#20B5A7] text-[#168E86]'
                    : 'btn-game btn-game-primary'
                }`}
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>
                  {placementReviewed
                    ? 'Расположение подтверждено ✓'
                    : 'Подтвердить расположение'}
                </span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
