import { useEffect, useRef, useState } from 'react';
import { resolvePresetAssetDataUrlAsync } from '../../../assets/starterLibrary';
import { getAssetBlob } from '../../../storage/indexeddb';
import type { SpriteNormalizationMeta } from '../../../types/project';
import {
  DEFAULT_VIRTUAL_SPRITE_SIZE,
  computeUnifiedSpriteBoundsForImages,
  computeVirtualSpriteDrawRect,
  measureHtmlImageOpaqueBounds,
  type SpriteOpaqueBounds,
} from '../../../utils/characterSprites';
import { getExtractedSpriteUrl } from '../../../utils/spriteAssets';

export interface ResolvedSpriteAsset {
  src: string;
  objectUrlToRevoke?: string;
}

export async function resolveSpriteRefToSrc(
  projectId: string,
  spriteRef: string,
): Promise<ResolvedSpriteAsset | null> {
  if (!spriteRef) return null;
  if (spriteRef.startsWith('blob:')) {
    const stored = await getAssetBlob(projectId, spriteRef.slice(5));
    if (!stored) return null;
    const url = URL.createObjectURL(stored.blob);
    return { src: url, objectUrlToRevoke: url };
  }
  if (spriteRef.startsWith('preset:')) {
    try {
      const url = await getExtractedSpriteUrl(spriteRef.replace('preset:', ''));
      if (url) return { src: url };
    } catch {
      // Fallback to starterLibrary resolver
    }
    const fallback = await resolvePresetAssetDataUrlAsync(spriteRef);
    return fallback ? { src: fallback } : null;
  }
  return { src: spriteRef };
}

export function loadImageFromSrc(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Не удалось загрузить изображение спрайта.'));
    img.src = src;
  });
}

export function paintStageBackdrop(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  bgMode: 'checker' | 'light' | 'dark',
) {
  if (bgMode === 'light') {
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, w, h);
    return;
  }
  if (bgMode === 'dark') {
    ctx.fillStyle = '#1D2D34';
    ctx.fillRect(0, 0, w, h);
    return;
  }
  const cell = 12;
  for (let y = 0; y < h; y += cell) {
    for (let x = 0; x < w; x += cell) {
      ctx.fillStyle = ((x / cell + y / cell) | 0) % 2 === 0 ? '#FFFFFF' : '#EAF0EF';
      ctx.fillRect(x, y, cell, cell);
    }
  }
}

export function getSequenceAlignedBounds(
  imgs: Array<HTMLImageElement | null>,
  activeIdx: number,
  activeMeta?: SpriteNormalizationMeta | null,
): SpriteOpaqueBounds | null {
  const activeImg = imgs[activeIdx];
  if (!activeImg || !activeImg.complete || !activeImg.naturalWidth || !activeImg.naturalHeight) {
    return null;
  }
  const validImgs = imgs.filter(
    (im): im is HTMLImageElement => Boolean(im && im.complete && im.naturalWidth > 0 && im.naturalHeight > 0),
  );
  if (validImgs.length >= 2) {
    const unified = computeUnifiedSpriteBoundsForImages(
      validImgs,
      activeImg.naturalWidth,
      activeImg.naturalHeight,
    );
    if (unified) return unified;
  }
  if (
    activeMeta &&
    activeMeta.naturalWidth === activeImg.naturalWidth &&
    activeMeta.naturalHeight === activeImg.naturalHeight
  ) {
    const b = activeMeta.bounds;
    return {
      x: b.minX,
      y: b.minY,
      w: b.width,
      h: b.height,
      footW: b.width,
      anchorX: b.minX + b.width * b.anchorXRatio,
      anchorXRatio: b.anchorXRatio,
      isEmpty: false,
    };
  }
  return measureHtmlImageOpaqueBounds(activeImg);
}

interface NormalizedSpritePreviewProps {
  projectId: string;
  frameRefs: string[];
  frameMetas?: Array<SpriteNormalizationMeta | undefined>;
  animState?: string;
  virtualSize?: number;
  characterScale?: number;
  bgMode?: 'checker' | 'light' | 'dark';
  showGroundLine?: boolean;
  showVirtualBox?: boolean;
  playing?: boolean;
  fps?: number;
  activeIndexOverride?: number;
  onFrameIndexChange?: (idx: number) => void;
  width?: number;
  height?: number;
  airborneLiftPx?: number;
  className?: string;
}

export function NormalizedSpritePreview({
  projectId,
  frameRefs,
  frameMetas = [],
  animState = 'idle',
  virtualSize = DEFAULT_VIRTUAL_SPRITE_SIZE,
  characterScale = 1,
  bgMode = 'checker',
  showGroundLine = true,
  showVirtualBox = false,
  playing = false,
  fps = 8,
  activeIndexOverride,
  onFrameIndexChange,
  width = 240,
  height = 172,
  airborneLiftPx = 0,
  className = '',
}: NormalizedSpritePreviewProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [tickIdx, setTickIdx] = useState(0);
  const [loadedImgs, setLoadedImgs] = useState<Array<HTMLImageElement | null>>([]);
  const refsKey = frameRefs.join('|');

  useEffect(() => {
    setTickIdx(0);
  }, [refsKey]);

  useEffect(() => {
    if (!playing || frameRefs.length <= 1 || activeIndexOverride !== undefined) return;
    const ms = Math.max(60, Math.round(1000 / Math.max(3, fps || 8)));
    const id = window.setInterval(() => {
      setTickIdx((prev) => {
        const next = (prev + 1) % frameRefs.length;
        onFrameIndexChange?.(next);
        return next;
      });
    }, ms);
    return () => window.clearInterval(id);
  }, [playing, fps, frameRefs.length, activeIndexOverride, onFrameIndexChange]);

  useEffect(() => {
    let active = true;
    const objectUrls: string[] = [];

    const loadAll = async () => {
      if (frameRefs.length === 0) {
        if (active) setLoadedImgs([]);
        return;
      }
      const result: Array<HTMLImageElement | null> = await Promise.all(
        frameRefs.map(async (ref) => {
          try {
            const resolved = await resolveSpriteRefToSrc(projectId, ref);
            if (!resolved) return null;
            if (resolved.objectUrlToRevoke) objectUrls.push(resolved.objectUrlToRevoke);
            return await loadImageFromSrc(resolved.src);
          } catch {
            return null;
          }
        }),
      );
      if (active) {
        setLoadedImgs(result);
      } else {
        for (const u of objectUrls) URL.revokeObjectURL(u);
      }
    };

    void loadAll();
    return () => {
      active = false;
      for (const u of objectUrls) URL.revokeObjectURL(u);
    };
  }, [projectId, refsKey]);

  const currentIdx =
    frameRefs.length > 0
      ? (activeIndexOverride !== undefined ? activeIndexOverride : tickIdx) % frameRefs.length
      : 0;

  const dpr = typeof window !== 'undefined' ? Math.min(2, Math.max(1, window.devicePixelRatio || 1)) : 1;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const targetW = Math.round(width * dpr);
    const targetH = Math.round(height * dpr);
    if (canvas.width !== targetW) canvas.width = targetW;
    if (canvas.height !== targetH) canvas.height = targetH;
    if (typeof ctx.setTransform === 'function') {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    const cw = width;
    const ch = height;
    ctx.clearRect(0, 0, cw, ch);
    paintStageBackdrop(ctx, cw, ch, bgMode);

    const safeCharScale = Math.max(0.7, Math.min(1.4, characterScale || 1));
    const groundY = showGroundLine ? ch - 24 : ch - 10;
    const baseBox = Math.round(Math.min(cw * 0.62, ch * 0.68) * (0.88 + (safeCharScale - 1) * 0.35));
    const boxSide = Math.max(48, Math.min(groundY - 8, baseBox));
    const anchorX = cw * 0.5;

    if (showVirtualBox) {
      ctx.save();
      ctx.strokeStyle = 'rgba(32, 181, 167, 0.45)';
      ctx.lineWidth = 1.25;
      ctx.setLineDash([4, 4]);
      ctx.strokeRect(anchorX - boxSide * 0.5, groundY - boxSide, boxSide, boxSide);
      ctx.restore();
    }

    if (showGroundLine) {
      ctx.save();
      ctx.strokeStyle = bgMode === 'dark' ? 'rgba(92, 225, 212, 0.75)' : 'rgba(32, 181, 167, 0.75)';
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.moveTo(12, groundY);
      ctx.lineTo(cw - 12, groundY);
      ctx.stroke();
      ctx.restore();
    }

    const activeImg = loadedImgs[currentIdx];
    if (activeImg && activeImg.complete && activeImg.naturalWidth > 0) {
      const meta = frameMetas[currentIdx];
      const bounds = getSequenceAlignedBounds(loadedImgs, currentIdx, meta);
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
        maxW: boxSide * 0.85,
        targetH: boxSide,
        anchorX,
        groundY: groundY - airborneLiftPx,
        animState,
        virtualSize,
        offsetX: meta?.offsetX ?? 0,
        offsetY: meta?.offsetY ?? 0,
        stateScale: meta?.scale ?? 1,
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
  }, [
    loadedImgs,
    currentIdx,
    frameMetas,
    animState,
    virtualSize,
    characterScale,
    bgMode,
    showGroundLine,
    showVirtualBox,
    airborneLiftPx,
    width,
    height,
    dpr,
  ]);

  const hasCustomLayoutClass = /\b(w-full|h-full|max-h-|max-w-|aspect-)\b/.test(className);

  return (
    <canvas
      ref={canvasRef}
      width={Math.round(width * dpr)}
      height={Math.round(height * dpr)}
      style={hasCustomLayoutClass ? { aspectRatio: `${width} / ${height}` } : { width, height }}
      className={className}
    />
  );
}
