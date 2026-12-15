import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Eye,
  Grid3x3,
  Layers,
  Maximize2,
  Minimize2,
  Move,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Undo2,
  Upload,
} from 'lucide-react';
import type {
  DecorPlacementMode,
  EnemyMovementType,
  PlatformSizeId,
  SpriteNormalizationMeta,
} from '../../types/project';
import {
  DEFAULT_VIRTUAL_SPRITE_SIZE,
  SPRITE_SETTINGS_LIMITS,
  computeVirtualSpriteDrawRect,
  measureHtmlImageOpaqueBounds,
} from '../../utils/characterSprites';
import {
  DECOR_TRANSFORM_LIMITS,
  OBJECT_TRANSFORM_LIMITS,
  computeDecorRenderedCellSpan,
  computeProportionalPlatformFit,
  computeSmartDefaultDecorScale,
  mapSampledBoundsToNaturalRect,
} from '../../utils/platformNormalization';

export type UnifiedTransformMode =
  | 'platform'
  | 'hero'
  | 'decor'
  | 'collectible'
  | 'hazard'
  | 'enemy';

export interface UnifiedAssetTransformValue {
  visualScale: number;
  visualOffsetX: number;
  visualOffsetY: number;
  surfaceOffsetPx?: number;
  decorPlacement?: DecorPlacementMode;
  /** Used in hero mode: RunnerCharacterConfig.baselineOffset */
  baselineOffset?: number;
}

export type HeroEditorPoseId = 'idle' | 'run' | 'jump' | 'fall' | 'attack';

export interface HeroPreviewPoseOption {
  id: HeroEditorPoseId;
  label: string;
  src?: string;
}

export interface HeroPoseAlignmentConfig {
  activePoseId: HeroEditorPoseId;
  virtualSize?: number;
  activeNormMeta?: SpriteNormalizationMeta;
  ghostPose?: {
    id: HeroEditorPoseId;
    label: string;
    src: string;
    normMeta?: SpriteNormalizationMeta;
  };
  onChangePoseMeta: (next: { offsetX: number; offsetY: number; scale: number }) => void;
  onReplaceActivePose?: () => void;
  replaceActivePoseLabel?: string;
  onOpenModalForActivePose?: () => void;
}

export interface UnifiedAssetTransformEditorProps {
  mode: UnifiedTransformMode;
  imageSrc?: string;
  imageAlt?: string;
  value: UnifiedAssetTransformValue;
  onChange: (next: UnifiedAssetTransformValue) => void;
  /** Optional hero reference image to compare scale & feet placement on platforms/decor/objects */
  heroReferenceSrc?: string;
  /** Optional hero metrics matching runtime getHeroGameplay() + character.scale for 1:1 scale parity */
  heroReferenceMetrics?: {
    scale?: number;
    widthCells?: number;
    heightCells?: number;
    baselineOffset?: number;
    stateScale?: number;
  };
  /** Optional hero pose list for Hero mode (Idle / Run / Jump / Fall / Attack) */
  heroPoseOptions?: HeroPreviewPoseOption[];
  /** Controlled active hero pose id */
  activeHeroPoseId?: HeroEditorPoseId;
  /** Callback when switching hero pose inside hero mode */
  onSelectHeroPose?: (poseId: HeroEditorPoseId) => void;
  /** Optional per-pose animation alignment mode (matches SpriteNormalizationPreviewModal + onion-skin ghost) */
  heroPoseAlign?: HeroPoseAlignmentConfig;
  /** Optional active platform image for Hero / Decor mode */
  platformSurfaceSrc?: string;
  /** Optional platform size when mode === 'platform' */
  platformSize?: PlatformSizeId;
  /** Optional enemy movement type when mode === 'enemy' */
  enemyMovementType?: EnemyMovementType;
  /** Whether original unedited PNG backup exists */
  canRevertOriginal?: boolean;
  onRevertOriginal?: () => void;
  revertingOriginal?: boolean;
  compact?: boolean;
  title?: string;
}

const DECOR_PLACEMENT_OPTIONS: Array<{
  id: DecorPlacementMode;
  label: string;
  hint: string;
}> = [
  { id: 'ground', label: 'На земле', hint: 'Прижат к низу клетки ровно по земле' },
  {
    id: 'platform',
    label: 'На поверхности платформы',
    hint: 'Стоит точно на верхнем краю опоры',
  },
  {
    id: 'background',
    label: 'На заднем плане',
    hint: 'Позади блоков, не мешает движению',
  },
  {
    id: 'floating',
    label: 'Парящий объект',
    hint: 'Свободно в воздухе без привязки к земле',
  },
];

function computeImageOpaqueRect(img: HTMLImageElement): {
  x: number;
  y: number;
  w: number;
  h: number;
} {
  const natW = Math.max(1, img.naturalWidth || 1);
  const natH = Math.max(1, img.naturalHeight || 1);
  const fallback = { x: 0, y: 0, w: natW, h: natH };
  try {
    const scale = Math.min(1, 200 / Math.max(natW, natH));
    const sw = Math.max(1, Math.round(natW * scale));
    const sh = Math.max(1, Math.round(natH * scale));
    const c = document.createElement('canvas');
    c.width = sw;
    c.height = sh;
    const g = c.getContext('2d');
    if (!g) return fallback;
    g.clearRect(0, 0, sw, sh);
    g.drawImage(img, 0, 0, sw, sh);
    const data = g.getImageData(0, 0, sw, sh).data;
    let minX = sw;
    let minY = sh;
    let maxX = -1;
    let maxY = -1;
    for (let y = 0; y < sh; y++) {
      for (let x = 0; x < sw; x++) {
        if (data[(y * sw + x) * 4 + 3] > 36) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
    return mapSampledBoundsToNaturalRect({
      minX,
      minY,
      maxX,
      maxY,
      sampleWidth: sw,
      sampleHeight: sh,
      naturalWidth: natW,
      naturalHeight: natH,
    });
  } catch {
    return fallback;
  }
}

export function UnifiedAssetTransformEditor({
  mode,
  imageSrc,
  imageAlt = 'Объект',
  value,
  onChange,
  heroReferenceSrc,
  heroReferenceMetrics,
  heroPoseOptions,
  activeHeroPoseId,
  onSelectHeroPose,
  heroPoseAlign,
  platformSurfaceSrc,
  platformSize = '2x1',
  enemyMovementType,
  canRevertOriginal = false,
  onRevertOriginal,
  revertingOriginal = false,
  compact = false,
  title,
}: UnifiedAssetTransformEditorProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const dragRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    initOffsetX: number;
    initOffsetY: number;
    initBaseline: number;
    initSurfaceOffset: number;
  } | null>(null);

  const [selectedPoseId, setSelectedPoseId] = useState<HeroEditorPoseId>('idle');
  const [showGrid, setShowGrid] = useState(true);
  const [showSupportLine, setShowSupportLine] = useState(true);
  const [showBounds, setShowBounds] = useState(true);
  const [showContainerFrame, setShowContainerFrame] = useState(true);
  const [showOnionGhost, setShowOnionGhost] = useState(true);
  const [showHeroRef, setShowHeroRef] = useState(
    mode !== 'hero' && (mode === 'platform' || mode === 'decor' || Boolean(heroReferenceSrc)),
  );
  const [backdropTone, setBackdropTone] = useState<'checker' | 'game'>('game');
  const [loadedImgs, setLoadedImgs] = useState<{
    main?: HTMLImageElement;
    hero?: HTMLImageElement;
    platform?: HTMLImageElement;
    ghost?: HTMLImageElement;
  }>({});

  const effectivePoseId = activeHeroPoseId ?? selectedPoseId;
  const activeHeroPose = useMemo(() => {
    if (mode !== 'hero' || !heroPoseOptions?.length) return undefined;
    return heroPoseOptions.find((p) => p.id === effectivePoseId) || heroPoseOptions[0];
  }, [mode, heroPoseOptions, effectivePoseId]);

  const effectiveMainSrc =
    mode === 'hero' && activeHeroPose?.src ? activeHeroPose.src : imageSrc;
  const isPoseAlignMode = mode === 'hero' && Boolean(heroPoseAlign);
  const ghostPoseSrc = isPoseAlignMode ? heroPoseAlign?.ghostPose?.src : undefined;

  useEffect(() => {
    let alive = true;
    const loadOne = (src?: string): Promise<HTMLImageElement | undefined> =>
      new Promise((resolve) => {
        if (!src) {
          resolve(undefined);
          return;
        }
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = () => resolve(undefined);
        img.src = src;
      });

    void Promise.all([
      loadOne(effectiveMainSrc),
      loadOne(heroReferenceSrc),
      loadOne(platformSurfaceSrc),
      loadOne(ghostPoseSrc),
    ]).then(([main, hero, platform, ghost]) => {
      if (!alive) return;
      setLoadedImgs({ main, hero, platform, ghost });
    });

    return () => {
      alive = false;
    };
  }, [effectiveMainSrc, heroReferenceSrc, platformSurfaceSrc, ghostPoseSrc]);

  const isDecorMode = mode === 'decor';
  const limits = isDecorMode ? DECOR_TRANSFORM_LIMITS : OBJECT_TRANSFORM_LIMITS;
  const visualScale = Math.max(limits.minScale, Math.min(limits.maxScale, value.visualScale ?? 1));
  const visualOffsetX = Math.max(limits.minOffset, Math.min(limits.maxOffset, value.visualOffsetX ?? 0));
  const visualOffsetY = Math.max(limits.minOffset, Math.min(limits.maxOffset, value.visualOffsetY ?? 0));
  const surfaceOffsetPx = Math.max(
    limits.minSurfaceOffset,
    Math.min(limits.maxSurfaceOffset, value.surfaceOffsetPx ?? 0),
  );
  const baselineOffset = Math.max(-24, Math.min(24, value.baselineOffset ?? 0));
  const decorPlacement: DecorPlacementMode = value.decorPlacement ?? 'ground';

  const alignVirtualSize = heroPoseAlign?.virtualSize || DEFAULT_VIRTUAL_SPRITE_SIZE;
  const poseOffsetX = Math.round(
    Math.max(
      SPRITE_SETTINGS_LIMITS.minOffset,
      Math.min(SPRITE_SETTINGS_LIMITS.maxOffset, heroPoseAlign?.activeNormMeta?.offsetX ?? 0),
    ),
  );
  const poseOffsetY = Math.round(
    Math.max(
      SPRITE_SETTINGS_LIMITS.minOffset,
      Math.min(SPRITE_SETTINGS_LIMITS.maxOffset, heroPoseAlign?.activeNormMeta?.offsetY ?? 0),
    ),
  );
  const poseScale = Number(
    Math.max(
      SPRITE_SETTINGS_LIMITS.minStateScale,
      Math.min(SPRITE_SETTINGS_LIMITS.maxStateScale, heroPoseAlign?.activeNormMeta?.scale ?? 1),
    ).toFixed(2),
  );

  const spanCols =
    mode === 'platform'
      ? platformSize === '3x1'
        ? 3
        : platformSize === '1x1'
          ? 1
          : 2
      : 1;

  // Render interactive preview canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const W =
      mode === 'hero' || mode === 'platform' || isDecorMode
        ? compact
          ? 480
          : 560
        : compact
          ? 420
          : 480;
    const H =
      mode === 'hero'
        ? compact
          ? 284
          : 344
        : mode === 'platform'
          ? compact
            ? 268
            : 316
          : isDecorMode
            ? compact
              ? 290
              : 340
            : compact
              ? 220
              : 256;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);

    // 0. Backdrop
    if (backdropTone === 'game') {
      const grad = ctx.createLinearGradient(0, 0, 0, H);
      grad.addColorStop(0, '#DCEFEA');
      grad.addColorStop(0.68, '#EEF7F5');
      grad.addColorStop(1, '#D1E7E2');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, W, H);
    } else {
      const sq = 16;
      for (let y = 0; y < H; y += sq) {
        for (let x = 0; x < W; x += sq) {
          ctx.fillStyle = ((x / sq + y / sq) % 2 === 0) ? '#F8FBFA' : '#E9F0EE';
          ctx.fillRect(x, y, sq, sq);
        }
      }
    }

    const mainOpaqueBounds =
      isDecorMode && loadedImgs.main && loadedImgs.main.complete && loadedImgs.main.naturalWidth > 0
        ? computeImageOpaqueRect(loadedImgs.main)
        : null;
    const decorSpan = mainOpaqueBounds
      ? computeDecorRenderedCellSpan(mainOpaqueBounds.w, mainOpaqueBounds.h, visualScale)
      : null;

    let cellPx =
      mode === 'platform'
        ? spanCols === 3
          ? compact
            ? 72
            : 82
          : compact
            ? 78
            : 88
        : mode === 'hero'
          ? compact
            ? 72
            : 84
          : isDecorMode
            ? compact
              ? 48
              : 56
            : 96;
    if (isDecorMode && decorSpan) {
      const fitCellW = (W * (showHeroRef ? 0.66 : 0.84)) / Math.max(1, decorSpan.widthCells);
      const fitCellH = (H * 0.72) / Math.max(1, decorSpan.heightCells);
      cellPx = Math.max(26, Math.min(cellPx, Math.floor(Math.min(fitCellW, fitCellH))));
    }
    const unitScale = cellPx / 96;
    const totalBoxW = spanCols * cellPx;
    const boxX = isDecorMode && showHeroRef
      ? Math.round(W * 0.58 - totalBoxW / 2)
      : Math.round((W - totalBoxW) / 2);
    const groundTopY =
      mode === 'platform'
        ? Math.round(H * 0.56)
        : mode === 'hero'
          ? Math.round(H * 0.8)
          : isDecorMode
            ? Math.round(H * 0.82)
            : Math.round(H * 0.72);
    const isFloatingDecor = isDecorMode && decorPlacement === 'floating';
    const isAirEnemy = mode === 'enemy' && enemyMovementType === 'air';
    const boxY =
      mode === 'platform'
        ? groundTopY
        : isFloatingDecor || isAirEnemy
          ? Math.max(14, groundTopY - Math.round(cellPx * 1.46))
          : groundTopY - cellPx;

    // 1. Optional Grid
    if (showGrid) {
      ctx.save();
      ctx.strokeStyle = 'rgba(38, 61, 69, 0.1)';
      ctx.lineWidth = 1;
      for (let gx = boxX % cellPx; gx < W; gx += cellPx / 2) {
        ctx.beginPath();
        ctx.moveTo(gx + 0.5, 0);
        ctx.lineTo(gx + 0.5, H);
        ctx.stroke();
      }
      for (let gy = groundTopY % cellPx; gy < H; gy += cellPx / 2) {
        ctx.beginPath();
        ctx.moveTo(0, gy + 0.5);
        ctx.lineTo(W, gy + 0.5);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 2. Reference Platform Surface (Hero, Decor, Collectible, Hazard, Enemy modes)
    if (mode !== 'platform') {
      const platTopY = groundTopY;
      const platH = Math.max(36, H - platTopY - 8);
      if (loadedImgs.platform) {
        const pb = computeImageOpaqueRect(loadedImgs.platform);
        const tileW = cellPx;
        for (let px = 0; px < W; px += tileW) {
          const fit = computeProportionalPlatformFit(pb.w, pb.h, tileW, cellPx);
          ctx.drawImage(
            loadedImgs.platform,
            pb.x,
            pb.y,
            pb.w,
            pb.h,
            px + fit.offsetX,
            platTopY,
            fit.drawW + 0.5,
            fit.drawH,
          );
        }
      } else {
        ctx.fillStyle = '#4B7B58';
        ctx.fillRect(0, platTopY, W, platH + 12);
        ctx.fillStyle = '#6CC265';
        ctx.fillRect(0, platTopY, W, 8);
      }
    } else if (platformSize === '1x1') {
      // Draw subtle modular neighbor blocks on left/right so child sees 1x1 seam
      ctx.save();
      ctx.globalAlpha = 0.45;
      if (loadedImgs.main) {
        const mb = computeImageOpaqueRect(loadedImgs.main);
        const fitNb = computeProportionalPlatformFit(mb.w, mb.h, cellPx, cellPx);
        ctx.drawImage(
          loadedImgs.main,
          mb.x,
          mb.y,
          mb.w,
          mb.h,
          boxX - cellPx + fitNb.offsetX,
          boxY + surfaceOffsetPx * unitScale,
          fitNb.drawW,
          fitNb.drawH,
        );
        ctx.drawImage(
          loadedImgs.main,
          mb.x,
          mb.y,
          mb.w,
          mb.h,
          boxX + cellPx + fitNb.offsetX,
          boxY + surfaceOffsetPx * unitScale,
          fitNb.drawW,
          fitNb.drawH,
        );
      } else {
        ctx.fillStyle = '#8FB7AD';
        ctx.fillRect(boxX - cellPx, boxY, cellPx - 2, cellPx);
        ctx.fillRect(boxX + cellPx + 2, boxY, cellPx - 2, cellPx);
      }
      ctx.restore();
    }

    // 3. Container Frame (cell box or virtual pose frame)
    const poseBoxSide = compact ? 156 : 188;
    const poseAnchorX = Math.round(W / 2);
    if (showContainerFrame) {
      ctx.save();
      ctx.strokeStyle = 'rgba(32, 181, 167, 0.55)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([5, 4]);
      if (isPoseAlignMode) {
        ctx.strokeRect(
          poseAnchorX - poseBoxSide / 2 + 0.5,
          groundTopY - poseBoxSide + 0.5,
          poseBoxSide - 1,
          poseBoxSide - 1,
        );
      } else {
        ctx.strokeRect(boxX + 0.5, boxY + 0.5, totalBoxW - 1, cellPx - 1);
      }
      ctx.restore();
    }

    // 3b. Semi-transparent Onion-Skin Ghost Pose (when in animation alignment mode)
    if (isPoseAlignMode && showOnionGhost && heroPoseAlign?.ghostPose && loadedImgs.ghost) {
      const gImg = loadedImgs.ghost;
      if (gImg.complete && gImg.naturalWidth > 0) {
        const gMeta = heroPoseAlign.ghostPose.normMeta;
        const gBounds = gMeta
          ? {
              x: gMeta.bounds.minX,
              y: gMeta.bounds.minY,
              w: gMeta.bounds.width,
              h: gMeta.bounds.height,
              anchorXRatio: gMeta.bounds.anchorXRatio,
            }
          : measureHtmlImageOpaqueBounds(gImg);
        const gRect = computeVirtualSpriteDrawRect({
          srcW: gImg.naturalWidth,
          srcH: gImg.naturalHeight,
          bounds: gBounds,
          maxW: poseBoxSide * 0.85,
          targetH: poseBoxSide,
          anchorX: poseAnchorX,
          groundY: groundTopY,
          animState: heroPoseAlign.ghostPose.id,
          virtualSize: alignVirtualSize,
          offsetX: gMeta?.offsetX ?? 0,
          offsetY: gMeta?.offsetY ?? 0,
          stateScale: gMeta?.scale ?? 1,
        });
        ctx.save();
        ctx.globalAlpha = 0.28;
        ctx.imageSmoothingEnabled = gImg.naturalWidth > 96 || gImg.naturalHeight > 96;
        if (ctx.imageSmoothingEnabled) ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(gImg, gRect.x, gRect.y, gRect.w, gRect.h);
        // Subtle head-height reference line from ghost top so kids can compare heights
        const ghostTopY = gBounds
          ? gRect.y + gBounds.y * gRect.scale
          : gRect.y;
        ctx.globalAlpha = 0.65;
        ctx.strokeStyle = '#6E52B8';
        ctx.lineWidth = 1;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(poseAnchorX - poseBoxSide * 0.55, ghostTopY);
        ctx.lineTo(poseAnchorX + poseBoxSide * 0.55, ghostTopY);
        ctx.stroke();
        ctx.restore();
      }
    }

    // 4. Target Sprite Rendering (matching runtime & normalization modal formulas!)
    const mainImg = loadedImgs.main;
    let drawnRect: { x: number; y: number; w: number; h: number } | null = null;
    let heroFootLineY: number | null = null;
    if (mainImg && mainImg.complete && mainImg.naturalWidth > 0) {
      ctx.save();
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';

      if (mode === 'hero' && isPoseAlignMode && heroPoseAlign) {
        const activeMeta = heroPoseAlign.activeNormMeta;
        const pBounds = activeMeta
          ? {
              x: activeMeta.bounds.minX,
              y: activeMeta.bounds.minY,
              w: activeMeta.bounds.width,
              h: activeMeta.bounds.height,
              anchorXRatio: activeMeta.bounds.anchorXRatio,
            }
          : measureHtmlImageOpaqueBounds(mainImg);
        const pRect = computeVirtualSpriteDrawRect({
          srcW: mainImg.naturalWidth,
          srcH: mainImg.naturalHeight,
          bounds: pBounds,
          maxW: poseBoxSide * 0.85,
          targetH: poseBoxSide,
          anchorX: poseAnchorX,
          groundY: groundTopY,
          animState: heroPoseAlign.activePoseId,
          virtualSize: alignVirtualSize,
          offsetX: poseOffsetX,
          offsetY: poseOffsetY,
          stateScale: poseScale,
        });
        ctx.imageSmoothingEnabled = mainImg.naturalWidth > 96 || mainImg.naturalHeight > 96;
        if (ctx.imageSmoothingEnabled) ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(mainImg, pRect.x, pRect.y, pRect.w, pRect.h);
        if (pBounds) {
          drawnRect = {
            x: pRect.x + pBounds.x * pRect.scale,
            y: pRect.y + pBounds.y * pRect.scale,
            w: pBounds.w * pRect.scale,
            h: pBounds.h * pRect.scale,
          };
        } else {
          drawnRect = { x: pRect.x, y: pRect.y, w: pRect.w, h: pRect.h };
        }
        heroFootLineY = pRect.anchorY;
      } else {
        const mb = computeImageOpaqueRect(mainImg);
        if (mode === 'platform') {
          const baseFit = computeProportionalPlatformFit(mb.w, mb.h, totalBoxW, cellPx);
          const drawW = baseFit.drawW * visualScale;
          const drawH = baseFit.drawH * visualScale;
          const drawX = boxX + (totalBoxW - drawW) / 2 + visualOffsetX * unitScale;
          const drawY = boxY + (surfaceOffsetPx + visualOffsetY) * unitScale;
          ctx.drawImage(mainImg, mb.x, mb.y, mb.w, mb.h, drawX, drawY, drawW, drawH);
          drawnRect = { x: drawX, y: drawY, w: drawW, h: drawH };
        } else if (mode === 'hero') {
          const heroTargetH = Math.round(cellPx * 1.58);
          const heroMaxW = Math.round(cellPx * 1.38);
          const baseScale = Math.min(heroMaxW / Math.max(1, mb.w), heroTargetH / Math.max(1, mb.h));
          const finalScale = baseScale * visualScale;
          const drawW = mb.w * finalScale;
          const drawH = mb.h * finalScale;
          const footY = groundTopY + (baselineOffset + visualOffsetY) * unitScale;
          const drawX = Math.round(W / 2) - drawW / 2 + visualOffsetX * unitScale;
          const drawY = footY - drawH;
          ctx.drawImage(mainImg, mb.x, mb.y, mb.w, mb.h, drawX, drawY, drawW, drawH);
          drawnRect = { x: drawX, y: drawY, w: drawW, h: drawH };
          heroFootLineY = footY;
        } else {
          const anchorBottom =
            isDecorMode
              ? !isFloatingDecor
              : mode === 'enemy'
                ? !isAirEnemy
                : mode !== 'collectible';
          const availW = mode === 'collectible' ? cellPx * 0.72 : isDecorMode ? cellPx : cellPx * 0.96;
          const availH = mode === 'collectible' ? cellPx * 0.72 : isDecorMode ? cellPx : cellPx * 0.96;
          const baseScale = Math.min(availW / Math.max(1, mb.w), availH / Math.max(1, mb.h));
          const finalScale = baseScale * visualScale;
          const drawW = mb.w * finalScale;
          const drawH = mb.h * finalScale;
          const baseCenterX = boxX + totalBoxW / 2 + visualOffsetX * unitScale;
          const drawX = baseCenterX - drawW / 2;
          const decorYShift = isDecorMode ? surfaceOffsetPx + visualOffsetY : visualOffsetY;
          const drawY = anchorBottom
            ? groundTopY - drawH + decorYShift * unitScale
            : boxY + (cellPx - drawH) / 2 + decorYShift * unitScale;
          if (isDecorMode && decorPlacement === 'background') {
            ctx.globalAlpha = 0.88;
          }
          ctx.drawImage(mainImg, mb.x, mb.y, mb.w, mb.h, drawX, drawY, drawW, drawH);
          drawnRect = { x: drawX, y: drawY, w: drawW, h: drawH };
        }
      }
      ctx.restore();
    }

    // 5. Optional Hero Reference on Platform / Decor / Object (exact 1:1 runtime proportions)
    if (showHeroRef && mode !== 'hero') {
      const refHeroImg = loadedImgs.hero;
      const refScale = Math.max(0.6, Math.min(1.8, heroReferenceMetrics?.scale ?? 1));
      const refWCells = heroReferenceMetrics?.widthCells ?? 0.76;
      const refHCells = heroReferenceMetrics?.heightCells ?? 1.56;
      const refStateScale = heroReferenceMetrics?.stateScale ?? 1;
      const heroTargetH = Math.round(cellPx * refHCells * 1.06 * refScale);
      const heroMaxW = Math.max(
        Math.round(cellPx * refWCells * 1.48 * refScale),
        Math.round(heroTargetH * 1.02),
      );
      const heroBaseAnchorLeft = drawnRect ? Math.min(boxX, drawnRect.x) : boxX;
      const heroCenterX =
        mode === 'platform'
          ? boxX + totalBoxW * (spanCols === 1 ? 0.52 : 0.36)
          : isDecorMode
            ? Math.max(
                cellPx * 0.78,
                Math.min(boxX - cellPx * 0.75, heroBaseAnchorLeft - cellPx * 0.68),
              )
            : boxX - 42;
      if (refHeroImg && refHeroImg.complete && refHeroImg.naturalWidth > 0) {
        const hb = computeImageOpaqueRect(refHeroImg);
        const hs =
          Math.min(heroMaxW / Math.max(1, hb.w), heroTargetH / Math.max(1, hb.h)) * refStateScale;
        const hw = hb.w * hs;
        const hh = hb.h * hs;
        const refFootOffset = (heroReferenceMetrics?.baselineOffset ?? 0) * unitScale;
        ctx.save();
        ctx.globalAlpha = isDecorMode && decorPlacement !== 'background' ? 0.88 : 0.96;
        ctx.drawImage(
          refHeroImg,
          hb.x,
          hb.y,
          hb.w,
          hb.h,
          heroCenterX - hw / 2,
          groundTopY - hh + refFootOffset,
          hw,
          hh,
        );
        ctx.restore();
      } else {
        // Clean silhouette comparison block if no hero image loaded
        ctx.save();
        ctx.fillStyle = 'rgba(32, 181, 167, 0.25)';
        ctx.strokeStyle = '#116E67';
        ctx.lineWidth = 1.5;
        const silW = Math.round(cellPx * 0.82);
        const silH = heroTargetH;
        ctx.fillRect(heroCenterX - silW / 2, groundTopY - silH, silW, silH);
        ctx.strokeRect(heroCenterX - silW / 2, groundTopY - silH, silW, silH);
        ctx.restore();
      }
    }

    // 6. Content Bounds Box (actual visible sprite perimeter)
    if (showBounds && drawnRect) {
      ctx.save();
      ctx.strokeStyle = '#F59E0B';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(drawnRect.x, drawnRect.y, drawnRect.w, drawnRect.h);
      ctx.restore();
    }

    // 7. Support / Collision Surface Line & Hero Foot Line
    if (showSupportLine) {
      ctx.save();
      ctx.strokeStyle = '#10B981';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, groundTopY + 0.5);
      ctx.lineTo(W, groundTopY + 0.5);
      ctx.stroke();

      ctx.fillStyle = '#065F46';
      ctx.fillRect(8, groundTopY - 19, 148, 16);
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '700 10px Onest, sans-serif';
      ctx.fillText(
        mode === 'platform' || mode === 'hero' ? 'Верх платформы' : 'Поверхность земли',
        14,
        groundTopY - 7,
      );

      if (mode === 'hero' && heroFootLineY !== null) {
        if (isPoseAlignMode) {
          ctx.fillStyle = '#0F766E';
          ctx.beginPath();
          ctx.moveTo(poseAnchorX, groundTopY - 5);
          ctx.lineTo(poseAnchorX + 5, groundTopY);
          ctx.lineTo(poseAnchorX, groundTopY + 5);
          ctx.lineTo(poseAnchorX - 5, groundTopY);
          ctx.closePath();
          ctx.fill();
        }
        ctx.strokeStyle = '#F59E0B';
        ctx.lineWidth = 1.5;
        ctx.setLineDash([4, 3]);
        ctx.beginPath();
        ctx.moveTo(Math.round(W / 2) - 86, heroFootLineY + 0.5);
        ctx.lineTo(Math.round(W / 2) + 86, heroFootLineY + 0.5);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.fillStyle = '#B45309';
        ctx.fillRect(W - 96, heroFootLineY - 17, 88, 15);
        ctx.fillStyle = '#FFFFFF';
        ctx.fillText('Линия стоп', W - 90, heroFootLineY - 6);
      }
      ctx.restore();
    }

    // 8. Real game scale badge
    ctx.save();
    const badgeLabel = isPoseAlignMode
      ? `Размер позы: ${Math.round(poseScale * 100)}% · X ${poseOffsetX} · Y ${poseOffsetY}`
      : isDecorMode && decorSpan
        ? `Масштаб: ${Math.round(visualScale * 100)}% · ${decorSpan.widthCells}×${decorSpan.heightCells} кл`
        : `Масштаб: ${Math.round(visualScale * 100)}% · 1 кл`;
    ctx.fillStyle = 'rgba(38, 61, 69, 0.82)';
    ctx.fillRect(8, 8, isPoseAlignMode || (isDecorMode && decorSpan) ? 212 : 148, 18);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '700 10px Onest, sans-serif';
    ctx.fillText(badgeLabel, 14, 20);
    ctx.restore();
  }, [
    compact,
    backdropTone,
    mode,
    isDecorMode,
    isPoseAlignMode,
    heroPoseAlign,
    heroReferenceMetrics,
    alignVirtualSize,
    poseOffsetX,
    poseOffsetY,
    poseScale,
    showOnionGhost,
    spanCols,
    platformSize,
    enemyMovementType,
    showGrid,
    showContainerFrame,
    showBounds,
    showSupportLine,
    showHeroRef,
    loadedImgs,
    visualScale,
    visualOffsetX,
    visualOffsetY,
    surfaceOffsetPx,
    baselineOffset,
    decorPlacement,
  ]);

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    dragRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      initOffsetX: isPoseAlignMode ? poseOffsetX : visualOffsetX,
      initOffsetY: isPoseAlignMode ? poseOffsetY : visualOffsetY,
      initBaseline: baselineOffset,
      initSurfaceOffset: surfaceOffsetPx,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const drag = dragRef.current;
    if (!drag?.active) return;
    const dx = Math.round((e.clientX - drag.startX) * 0.5);
    const dy = Math.round((e.clientY - drag.startY) * 0.5);

    if (isPoseAlignMode && heroPoseAlign) {
      const nextX = Math.max(
        SPRITE_SETTINGS_LIMITS.minOffset,
        Math.min(SPRITE_SETTINGS_LIMITS.maxOffset, drag.initOffsetX + dx),
      );
      const nextY = Math.max(
        SPRITE_SETTINGS_LIMITS.minOffset,
        Math.min(SPRITE_SETTINGS_LIMITS.maxOffset, drag.initOffsetY + dy),
      );
      heroPoseAlign.onChangePoseMeta({
        offsetX: nextX,
        offsetY: nextY,
        scale: poseScale,
      });
    } else if (mode === 'hero') {
      const nextBase = Math.max(-24, Math.min(24, drag.initBaseline + dy));
      const nextX = Math.max(-40, Math.min(40, drag.initOffsetX + dx));
      onChange({
        ...value,
        baselineOffset: nextBase,
        visualOffsetX: nextX,
      });
    } else if (mode === 'platform') {
      const nextSurf = Math.max(-28, Math.min(28, drag.initSurfaceOffset + dy));
      const nextX = Math.max(-32, Math.min(32, drag.initOffsetX + dx));
      onChange({
        ...value,
        visualOffsetX: nextX,
        surfaceOffsetPx: nextSurf,
      });
    } else {
      onChange({
        ...value,
        visualOffsetX: Math.max(limits.minOffset, Math.min(limits.maxOffset, drag.initOffsetX + dx)),
        visualOffsetY: Math.max(limits.minOffset, Math.min(limits.maxOffset, drag.initOffsetY + dy)),
      });
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (dragRef.current?.active) {
      dragRef.current = null;
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    }
  };

  const getRecommendedScale = () => {
    if (isDecorMode && loadedImgs.main && loadedImgs.main.naturalWidth > 0) {
      const mb = computeImageOpaqueRect(loadedImgs.main);
      return computeSmartDefaultDecorScale(mb.w, mb.h);
    }
    return 1;
  };

  const handleResetPlacement = () => {
    if (isPoseAlignMode && heroPoseAlign) {
      heroPoseAlign.onChangePoseMeta({ offsetX: 0, offsetY: 0, scale: 1 });
      return;
    }
    onChange({
      ...value,
      visualScale: isDecorMode ? getRecommendedScale() : 1,
      visualOffsetX: 0,
      visualOffsetY: 0,
      surfaceOffsetPx: 0,
      ...(mode === 'hero' ? { baselineOffset: 0 } : {}),
    });
  };

  const handleAutoFit = () => {
    if (isPoseAlignMode && heroPoseAlign) {
      heroPoseAlign.onChangePoseMeta({ offsetX: 0, offsetY: 0, scale: 1 });
      return;
    }
    onChange({
      ...value,
      visualScale: isDecorMode ? getRecommendedScale() : 1,
      visualOffsetX: 0,
      visualOffsetY: 0,
      surfaceOffsetPx: 0,
      ...(mode === 'hero' ? { baselineOffset: 0 } : {}),
      ...(isDecorMode && !value.decorPlacement ? { decorPlacement: 'ground' } : {}),
    });
  };

  const stepSize = (delta: number) => {
    if (isPoseAlignMode && heroPoseAlign) {
      const nextScale = Number(
        Math.max(
          SPRITE_SETTINGS_LIMITS.minStateScale,
          Math.min(SPRITE_SETTINGS_LIMITS.maxStateScale, poseScale + delta),
        ).toFixed(2),
      );
      heroPoseAlign.onChangePoseMeta({ offsetX: poseOffsetX, offsetY: poseOffsetY, scale: nextScale });
      return;
    }
    const next =
      Math.round(Math.max(limits.minScale, Math.min(limits.maxScale, visualScale + delta)) * 100) / 100;
    onChange({ ...value, visualScale: next });
  };

  const nudgeY = (delta: number) => {
    if (isPoseAlignMode && heroPoseAlign) {
      const nextY = Math.max(
        SPRITE_SETTINGS_LIMITS.minOffset,
        Math.min(SPRITE_SETTINGS_LIMITS.maxOffset, poseOffsetY + delta),
      );
      heroPoseAlign.onChangePoseMeta({ offsetX: poseOffsetX, offsetY: nextY, scale: poseScale });
      return;
    }
    if (mode === 'hero') {
      onChange({
        ...value,
        baselineOffset: Math.max(-24, Math.min(24, baselineOffset + delta)),
      });
      return;
    }
    if (mode === 'platform') {
      onChange({
        ...value,
        surfaceOffsetPx: Math.max(-28, Math.min(28, surfaceOffsetPx + delta)),
      });
      return;
    }
    onChange({
      ...value,
      visualOffsetY: Math.max(limits.minOffset, Math.min(limits.maxOffset, visualOffsetY + delta)),
    });
  };

  const nudgeX = (delta: number) => {
    if (isPoseAlignMode && heroPoseAlign) {
      const nextX = Math.max(
        SPRITE_SETTINGS_LIMITS.minOffset,
        Math.min(SPRITE_SETTINGS_LIMITS.maxOffset, poseOffsetX + delta),
      );
      heroPoseAlign.onChangePoseMeta({ offsetX: nextX, offsetY: poseOffsetY, scale: poseScale });
      return;
    }
    onChange({
      ...value,
      visualOffsetX: Math.max(limits.minOffset, Math.min(limits.maxOffset, visualOffsetX + delta)),
    });
  };

  const verticalDisplayValue =
    isPoseAlignMode
      ? poseOffsetY
      : mode === 'hero'
        ? baselineOffset
        : mode === 'platform'
          ? surfaceOffsetPx
          : visualOffsetY;

  return (
    <div
      data-testid="unified-asset-transform-editor"
      className="rounded-2xl border border-[#DFE9E7] bg-white p-3.5 space-y-3 text-[#263D45]"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Move className="w-4 h-4 text-[#168E86]" />
          <span className="text-xs sm:text-sm font-extrabold text-[#263D45]">
            {title ||
              (mode === 'hero'
                ? 'Выравнивание героя на платформе'
                : mode === 'platform'
                  ? 'Размер и верхний край платформы'
                  : mode === 'decor'
                    ? 'Расположение и размер декора'
                    : 'Размер и положение объекта')}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setBackdropTone((t) => (t === 'game' ? 'checker' : 'game'))}
            className="px-2.5 py-1 rounded-lg border border-[#DFE9E7] bg-[#F8FBFA] hover:border-[#20B5A7] text-[11px] font-bold text-[#4C656C] cursor-pointer"
          >
            {backdropTone === 'game' ? 'Фон: как в игре' : 'Фон: клеточка'}
          </button>
          <button
            type="button"
            onClick={handleAutoFit}
            className="px-2.5 py-1 rounded-lg bg-[#EAF8F6] hover:bg-[#D5F2EE] border border-[#20B5A7]/40 text-[11px] font-extrabold text-[#116E67] inline-flex items-center gap-1 cursor-pointer"
          >
            <Sparkles className="w-3 h-3" />
            <span>Автоматически подогнать</span>
          </button>
        </div>
      </div>

      {/* Kid-friendly animation alignment guide (onion-skinning explanation) */}
      {isPoseAlignMode && (
        <div
          data-testid="hero-animation-onion-skin-guide"
          className="rounded-xl border border-[#20B5A7]/35 bg-[#F4FBF9] p-3 space-y-1.5 text-xs text-[#263D45]"
        >
          <div className="font-extrabold text-[#116E67]">
            Как аниматоры проверяют, чтобы позы сочетались:
          </div>
          <p className="text-[11px] sm:text-xs text-[#4C656C] leading-snug">
            Включи полупрозрачную прошлую позу позади героя (как кальку в анимации) и сравни две позы сразу:
            посмотри, чтобы <strong>ноги стояли на одной зелёной линии</strong>, а <strong>голова и рост героя</strong> оставались примерно на одной высоте.
            Если поза атаки чуть выше или крупнее — <strong>подними, опусти, сдвинь её или подгони размер (%)</strong>.
            А если обычная поза опоры (Idle) из прошлых уроков стоит неровно — переключись на неё сверху и поправь или замени прямо здесь.
          </p>
        </div>
      )}

      {/* Hero animation state selector when checking feet alignment */}
      {mode === 'hero' && heroPoseOptions && heroPoseOptions.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-bold text-[#4C656C] mr-1">
              {isPoseAlignMode ? 'Выбери позу для настройки:' : 'Проверить позу:'}
            </span>
            {heroPoseOptions.map((p) => (
              <button
                key={p.id}
                type="button"
                disabled={!p.src}
                data-testid={`hero-align-pose-tab-${p.id}`}
                onClick={() => {
                  setSelectedPoseId(p.id);
                  onSelectHeroPose?.(p.id);
                }}
                className={`min-h-[30px] px-2.5 py-1 rounded-lg border text-[11px] font-bold cursor-pointer disabled:opacity-40 ${
                  (activeHeroPose?.id || 'idle') === p.id
                    ? 'bg-[#20B5A7] border-[#20B5A7] text-white'
                    : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#263D45]'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          {isPoseAlignMode && heroPoseAlign && (
            <div className="flex flex-wrap items-center gap-1.5">
              {heroPoseAlign.ghostPose && (
                <label className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-[#9679DD]/40 bg-[#F8F5FD] text-[11px] font-bold text-[#5B40A6] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showOnionGhost}
                    onChange={(e) => setShowOnionGhost(e.target.checked)}
                    className="accent-[#6E52B8]"
                  />
                  <span>Полупрозрачная поза: {heroPoseAlign.ghostPose.label}</span>
                </label>
              )}
              {heroPoseAlign.onOpenModalForActivePose && (
                <button
                  type="button"
                  onClick={heroPoseAlign.onOpenModalForActivePose}
                  className="px-2.5 py-1 rounded-lg border border-[#DFE9E7] bg-white hover:border-[#20B5A7] text-[11px] font-bold text-[#168E86] inline-flex items-center gap-1 cursor-pointer"
                >
                  <SlidersHorizontal className="w-3 h-3" />
                  <span>Окно и очистка фона</span>
                </button>
              )}
              {heroPoseAlign.onReplaceActivePose && (
                <button
                  type="button"
                  onClick={heroPoseAlign.onReplaceActivePose}
                  className="px-2.5 py-1 rounded-lg border border-[#DFE9E7] bg-white hover:border-[#20B5A7] text-[11px] font-bold text-[#263D45] inline-flex items-center gap-1 cursor-pointer"
                >
                  <Upload className="w-3 h-3 text-[#168E86]" />
                  <span>{heroPoseAlign.replaceActivePoseLabel || 'Заменить картинку'}</span>
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* Decor placement mode selector */}
      {mode === 'decor' && (
        <div className="space-y-1.5" data-testid="decor-placement-mode-selector">
          <div className="text-[11px] font-bold text-[#4C656C]">Где стоит декор в игре:</div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
            {DECOR_PLACEMENT_OPTIONS.map((opt) => {
              const active = decorPlacement === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onChange({ ...value, decorPlacement: opt.id })}
                  title={opt.hint}
                  className={`p-2 rounded-xl border text-left cursor-pointer transition-colors ${
                    active
                      ? 'bg-[#EAF8F6] border-[#20B5A7] text-[#116E67]'
                      : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#263D45] hover:border-[#20B5A7]/60'
                  }`}
                >
                  <div className="text-[11px] font-extrabold leading-tight">{opt.label}</div>
                  <div className="text-[10px] text-[#667D82] leading-tight mt-0.5">{opt.hint}</div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Kid-friendly explanation for platform surface alignment */}
      {mode === 'platform' && (
        <div
          data-testid="platform-alignment-guide"
          className="rounded-xl border border-[#20B5A7]/35 bg-[#F4FBF9] p-3 space-y-1.5 text-xs text-[#263D45]"
        >
          <div className="font-extrabold text-[#116E67]">
            Как подогнать платформу под ноги героя:
          </div>
          <ul className="space-y-1 text-[11px] sm:text-xs text-[#4C656C] leading-snug">
            <li>
              <span className="font-extrabold text-[#263D45]">Что сделать: </span>
              поставь платформу так, чтобы ботинки героя стояли прямо на её твёрдой поверхности — не висели в воздухе и не проваливались внутрь.
            </li>
            <li>
              <span className="font-extrabold text-[#263D45]">Как сделать: </span>
              потяни платформу мышкой чуть <span className="font-bold text-[#263D45]">вверх</span> или нажимай{' '}
              <span className="font-bold text-[#116E67]">«↑ Подтянуть под ноги»</span>, пока зелёная линия{' '}
              <span className="font-bold text-[#065F46]">«Верх платформы»</span> не совпадёт с поверхностью под ногами. Если нужно — измени «Размер в кадре».
            </li>
            <li>
              <span className="font-extrabold text-[#263D45]">Зачем это нужно: </span>
              в игре герой опирается ногами ровно на зелёную линию. Если у картинки сверху есть травинки или скруглённые края, без подгонки герой будет словно парить над платформой!
            </li>
          </ul>
        </div>
      )}

      {/* Interactive Preview Canvas + Editor Overlay Toggles */}
      <div className="rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] p-2 space-y-2">
        <canvas
          ref={canvasRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          aria-label={`Область настройки положения (${imageAlt})`}
          className="w-full h-auto rounded-lg cursor-grab active:cursor-grabbing block touch-none"
        />
        <div className="flex flex-wrap items-center justify-between gap-1.5 text-[11px]">
          <span className="text-[#4C656C] font-semibold">
            Потяни мышкой объект на холсте или используй кнопки ниже
          </span>
          <div className="flex flex-wrap items-center gap-1">
            {[
              { id: 'grid', label: 'Сетка', active: showGrid, toggle: () => setShowGrid((v) => !v), icon: Grid3x3 },
              { id: 'line', label: 'Линия опоры', active: showSupportLine, toggle: () => setShowSupportLine((v) => !v), icon: Layers },
              { id: 'bounds', label: 'Границы', active: showBounds, toggle: () => setShowBounds((v) => !v), icon: Eye },
              ...(mode !== 'hero'
                ? [
                    {
                      id: 'hero',
                      label: 'Герой рядом',
                      active: showHeroRef,
                      toggle: () => setShowHeroRef((v) => !v),
                      icon: Maximize2,
                    },
                  ]
                : []),
              {
                id: 'frame',
                label: 'Рамка клетки',
                active: showContainerFrame,
                toggle: () => setShowContainerFrame((v) => !v),
                icon: Minimize2,
              },
            ].map((tog) => {
              const Icon = tog.icon;
              return (
                <button
                  key={tog.id}
                  type="button"
                  onClick={tog.toggle}
                  aria-pressed={tog.active}
                  className={`px-2 py-1 rounded-lg border font-bold inline-flex items-center gap-1 cursor-pointer ${
                    tog.active
                      ? 'bg-[#EAF8F6] border-[#20B5A7] text-[#116E67]'
                      : 'bg-white border-[#DFE9E7] text-[#667D82]'
                  }`}
                >
                  <Icon className="w-3 h-3" />
                  <span>{tog.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Size & Position Controls */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
        {/* Size Controls */}
        <div className="p-2.5 rounded-xl bg-[#F8FBFA] border border-[#DFE9E7] space-y-2">
          <div className="flex items-center justify-between">
            <span className="font-bold text-[#263D45]">
              {isPoseAlignMode ? 'Точный размер этой позы' : 'Размер в кадре'}
            </span>
            <span className="font-extrabold text-[#168E86] tabular-nums">
              {Math.round((isPoseAlignMode ? poseScale : visualScale) * 100)}%
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              aria-label="Уменьшить размер"
              onClick={() => stepSize(isDecorMode && !isPoseAlignMode ? -0.2 : -0.05)}
              className="w-8 h-8 rounded-lg border border-[#DFE9E7] bg-white hover:border-[#20B5A7] font-extrabold cursor-pointer shrink-0"
            >
              −
            </button>
            <input
              type="range"
              aria-label={isPoseAlignMode ? 'Точный размер этой позы' : 'Размер объекта'}
              min={isPoseAlignMode ? SPRITE_SETTINGS_LIMITS.minStateScale : limits.minScale}
              max={isPoseAlignMode ? SPRITE_SETTINGS_LIMITS.maxStateScale : limits.maxScale}
              step={isPoseAlignMode ? 0.05 : isDecorMode ? 0.05 : 0.02}
              value={isPoseAlignMode ? poseScale : visualScale}
              onChange={(e) => {
                const nextScale = Number(e.target.value);
                if (isPoseAlignMode && heroPoseAlign) {
                  heroPoseAlign.onChangePoseMeta({
                    offsetX: poseOffsetX,
                    offsetY: poseOffsetY,
                    scale: nextScale,
                  });
                } else {
                  onChange({ ...value, visualScale: nextScale });
                }
              }}
              className="flex-1 accent-[#20B5A7]"
            />
            <button
              type="button"
              aria-label="Увеличить размер"
              onClick={() => stepSize(isDecorMode && !isPoseAlignMode ? 0.2 : 0.05)}
              className="w-8 h-8 rounded-lg border border-[#DFE9E7] bg-white hover:border-[#20B5A7] font-extrabold cursor-pointer shrink-0"
            >
              +
            </button>
          </div>
          {isDecorMode && !isPoseAlignMode && (
            <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
              {[1, 2, 3, 4, 5].map((presetVal) => {
                const active = Math.abs(visualScale - presetVal) < 0.06;
                return (
                  <button
                    key={presetVal}
                    type="button"
                    onClick={() => onChange({ ...value, visualScale: presetVal })}
                    className={`px-2 py-1 rounded-lg border text-[11px] font-extrabold cursor-pointer transition-colors ${
                      active
                        ? 'bg-[#20B5A7] border-[#20B5A7] text-white'
                        : 'bg-white border-[#DFE9E7] text-[#263D45] hover:border-[#20B5A7]'
                    }`}
                  >
                    {presetVal * 100}%
                  </button>
                );
              })}
            </div>
          )}
          {isPoseAlignMode && heroPoseAlign && (
            <div className="pt-2 border-t border-[#EDF3F2] space-y-1.5">
              <div className="flex items-center justify-between text-[11px] font-bold text-[#263D45] tabular-nums">
                <span>Смещение по горизонтали (X)</span>
                <span className="text-[#168E86]">{poseOffsetX > 0 ? `+${poseOffsetX}` : poseOffsetX} px</span>
              </div>
              <input
                type="range"
                aria-label="Смещение по горизонтали (X)"
                min={SPRITE_SETTINGS_LIMITS.minOffset}
                max={SPRITE_SETTINGS_LIMITS.maxOffset}
                step={1}
                value={poseOffsetX}
                onChange={(e) =>
                  heroPoseAlign.onChangePoseMeta({
                    offsetX: Number(e.target.value),
                    offsetY: poseOffsetY,
                    scale: poseScale,
                  })
                }
                className="w-full accent-[#20B5A7]"
              />
            </div>
          )}
        </div>

        {/* Position / Vertical Surface Alignment Controls */}
        <div className="p-2.5 rounded-xl bg-[#F8FBFA] border border-[#DFE9E7] space-y-2">
          <div className="flex items-center justify-between">
            <span className="font-bold text-[#263D45]">
              {isPoseAlignMode
                ? 'Смещение по вертикали (Y)'
                : mode === 'hero'
                  ? 'Положение ног над опорой'
                  : mode === 'platform'
                    ? 'Выравнивание верха опоры'
                    : 'Смещение X / Y'}
            </span>
            <span className="font-extrabold text-[#168E86] tabular-nums">
              {isPoseAlignMode
                ? `${poseOffsetY > 0 ? `+${poseOffsetY}` : poseOffsetY} px`
                : mode === 'hero'
                  ? `${verticalDisplayValue > 0 ? '+' : ''}${verticalDisplayValue} px`
                  : `X ${visualOffsetX} · Y ${verticalDisplayValue} px`}
            </span>
          </div>
          {isPoseAlignMode && heroPoseAlign && (
            <input
              type="range"
              aria-label="Смещение по вертикали (Y)"
              min={SPRITE_SETTINGS_LIMITS.minOffset}
              max={SPRITE_SETTINGS_LIMITS.maxOffset}
              step={1}
              value={poseOffsetY}
              onChange={(e) =>
                heroPoseAlign.onChangePoseMeta({
                  offsetX: poseOffsetX,
                  offsetY: Number(e.target.value),
                  scale: poseScale,
                })
              }
              className="w-full accent-[#20B5A7]"
            />
          )}
          <div className="flex flex-wrap items-center gap-1.5">
            {mode === 'hero' ? (
              <>
                <button
                  type="button"
                  aria-label="Сдвинуть героя влево"
                  onClick={() => nudgeX(-2)}
                  className="w-8 h-8 rounded-lg border border-[#DFE9E7] bg-white hover:border-[#20B5A7] inline-flex items-center justify-center cursor-pointer shrink-0"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  aria-label="Сдвинуть героя вправо"
                  onClick={() => nudgeX(2)}
                  className="w-8 h-8 rounded-lg border border-[#DFE9E7] bg-white hover:border-[#20B5A7] inline-flex items-center justify-center cursor-pointer shrink-0"
                >
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => nudgeY(1)}
                  className="flex-1 min-h-[32px] px-2.5 py-1 rounded-lg border border-[#20B5A7]/50 bg-[#EAF8F6] hover:bg-[#D5F2EE] text-[#116E67] font-extrabold inline-flex items-center justify-center gap-1 cursor-pointer"
                >
                  <ArrowDown className="w-3.5 h-3.5" />
                  <span>Опустить героя</span>
                </button>
                <button
                  type="button"
                  onClick={() => nudgeY(-1)}
                  className="flex-1 min-h-[32px] px-2.5 py-1 rounded-lg border border-[#DFE9E7] bg-white hover:border-[#20B5A7] text-[#263D45] font-bold inline-flex items-center justify-center gap-1 cursor-pointer"
                >
                  <ArrowUp className="w-3.5 h-3.5" />
                  <span>Поднять героя</span>
                </button>
              </>
            ) : mode === 'platform' ? (
              <>
                <button
                  type="button"
                  aria-label="Сдвинуть влево"
                  onClick={() => nudgeX(-2)}
                  className="w-8 h-8 rounded-lg border border-[#DFE9E7] bg-white hover:border-[#20B5A7] inline-flex items-center justify-center cursor-pointer shrink-0"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  aria-label="Сдвинуть вправо"
                  onClick={() => nudgeX(2)}
                  className="w-8 h-8 rounded-lg border border-[#DFE9E7] bg-white hover:border-[#20B5A7] inline-flex items-center justify-center cursor-pointer shrink-0"
                >
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => nudgeY(-2)}
                  className="flex-1 min-h-[32px] px-2.5 py-1 rounded-lg border border-[#20B5A7]/50 bg-[#EAF8F6] hover:bg-[#D5F2EE] text-[#116E67] font-extrabold inline-flex items-center justify-center gap-1 cursor-pointer"
                >
                  <ArrowUp className="w-3.5 h-3.5" />
                  <span>Подтянуть под ноги</span>
                </button>
                <button
                  type="button"
                  onClick={() => nudgeY(2)}
                  className="flex-1 min-h-[32px] px-2.5 py-1 rounded-lg border border-[#DFE9E7] bg-white hover:border-[#20B5A7] text-[#263D45] font-bold inline-flex items-center justify-center gap-1 cursor-pointer"
                >
                  <ArrowDown className="w-3.5 h-3.5" />
                  <span>Опустить</span>
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  aria-label="Сдвинуть влево"
                  onClick={() => nudgeX(isDecorMode ? -6 : -2)}
                  className="w-8 h-8 rounded-lg border border-[#DFE9E7] bg-white hover:border-[#20B5A7] inline-flex items-center justify-center cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  aria-label="Сдвинуть вправо"
                  onClick={() => nudgeX(isDecorMode ? 6 : 2)}
                  className="w-8 h-8 rounded-lg border border-[#DFE9E7] bg-white hover:border-[#20B5A7] inline-flex items-center justify-center cursor-pointer"
                >
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  aria-label="Поднять вверх"
                  onClick={() => nudgeY(isDecorMode ? -6 : -2)}
                  className="w-8 h-8 rounded-lg border border-[#DFE9E7] bg-white hover:border-[#20B5A7] inline-flex items-center justify-center cursor-pointer"
                >
                  <ArrowUp className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  aria-label="Опустить вниз"
                  onClick={() => nudgeY(isDecorMode ? 6 : 2)}
                  className="w-8 h-8 rounded-lg border border-[#DFE9E7] bg-white hover:border-[#20B5A7] inline-flex items-center justify-center cursor-pointer"
                >
                  <ArrowDown className="w-3.5 h-3.5" />
                </button>
              </>
            )}
          </div>
          {mode === 'platform' && (
            <p className="text-[10px] text-[#667D82] leading-snug">
              Если под ногами героя виден пустой зазор — нажми «↑ Подтянуть под ноги», чтобы зелёная линия легла на твёрдый край платформы.
            </p>
          )}
        </div>
      </div>

      {/* Action Footer: Reset position & Reversible Original Restore */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[#EDF3F2]">
        <button
          type="button"
          onClick={handleResetPlacement}
          className="px-3 py-1.5 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] hover:border-[#20B5A7] text-xs font-bold text-[#4C656C] hover:text-[#263D45] inline-flex items-center gap-1.5 cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Сбросить положение</span>
        </button>

        {canRevertOriginal && onRevertOriginal && (
          <button
            type="button"
            disabled={revertingOriginal}
            onClick={onRevertOriginal}
            data-testid="revert-original-asset-btn"
            className="px-3 py-1.5 rounded-xl border border-[#9679DD]/45 bg-[#F8F5FD] hover:bg-[#EFE8FC] text-xs font-extrabold text-[#5B3FA8] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <Undo2 className="w-3.5 h-3.5" />
            <span>
              {revertingOriginal ? 'Возвращаем…' : 'Вернуть оригинал'}
            </span>
          </button>
        )}
      </div>
    </div>
  );
}
