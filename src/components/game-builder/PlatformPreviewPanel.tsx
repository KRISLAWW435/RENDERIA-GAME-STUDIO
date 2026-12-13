import { useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, Eye, Gamepad2, Grid, Play, Sparkles } from 'lucide-react';
import { getAssetBlob } from '../../storage/indexeddb';
import type { ObjectItemSettings, PlatformSizeId, Project, ThemeId } from '../../types/project';
import { getPlatformSizeSpec } from '../../utils/lesson3Prompts';
import { inferThemeIdFromWorld } from '../../utils/levelEditorLibrary';
import { BACKGROUND_PRESETS, resolvePresetAssetDataUrl } from '../../assets/starterLibrary';
import {
  computeProportionalPlatformFit,
  mapSampledBoundsToNaturalRect,
  resolveLevelBackgroundContrastVeil,
} from '../../utils/platformNormalization';
import { soundFx } from '../../utils/soundFx';

export type PlatformPreviewTab = 'transparency' | 'grid' | 'ingame';

interface PlatformPreviewPanelProps {
  project: Project;
  platformRef?: string;
  previewSrc?: string;
  sizeId: PlatformSizeId;
  hasAlpha?: boolean;
  width?: number;
  height?: number;
  themeId?: ThemeId;
  variant?: 'light' | 'dark';
  defaultTab?: PlatformPreviewTab;
  title?: string;
  large?: boolean;
  normalizationNote?: string;
  aspectWarning?: string;
  transformOverride?: Pick<
    ObjectItemSettings,
    'visualScale' | 'visualOffsetX' | 'visualOffsetY' | 'surfaceOffsetPx'
  >;
}

const WORLD_SKY_COLORS: Record<ThemeId, [string, string]> = {
  forest: ['#9CDDF0', '#E4F7E6'],
  space: ['#0B152A', '#1E3156'],
  desert: ['#FDE0A6', '#FFF3D6'],
  underwater: ['#166C9C', '#5EC4DF'],
  cyber: ['#0D182E', '#193556'],
  ice: ['#CBE9FA', '#F2FAFF'],
  clouds: ['#8FD5F7', '#F4FBFF'],
};

function computeOpaqueCropBounds(img: HTMLImageElement) {
  const w = Math.max(1, img.naturalWidth || 1);
  const h = Math.max(1, img.naturalHeight || 1);
  const fallback = { sx: 0, sy: 0, sw: w, sh: h };
  try {
    const scale = Math.min(1, 200 / Math.max(w, h));
    const sw = Math.max(1, Math.round(w * scale));
    const sh = Math.max(1, Math.round(h * scale));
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
        if (data[(y * sw + x) * 4 + 3] >= 24) {
          if (x < minX) minX = x;
          if (y < minY) minY = y;
          if (x > maxX) maxX = x;
          if (y > maxY) maxY = y;
        }
      }
    }
    const mapped = mapSampledBoundsToNaturalRect({
      minX,
      minY,
      maxX,
      maxY,
      sampleWidth: sw,
      sampleHeight: sh,
      naturalWidth: w,
      naturalHeight: h,
    });
    return {
      sx: mapped.x,
      sy: mapped.y,
      sw: mapped.w,
      sh: mapped.h,
    };
  } catch {
    return fallback;
  }
}

async function loadRefAsImage(
  projectId: string,
  ref: string | undefined,
  explicitSrc?: string,
): Promise<{ img: HTMLImageElement | null; objectUrl: string | null }> {
  const srcCandidate = explicitSrc || (ref?.startsWith('preset:') ? resolvePresetAssetDataUrl(ref) : '');
  if (srcCandidate) {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => resolve({ img, objectUrl: null });
      img.onerror = () => resolve({ img: null, objectUrl: null });
      img.src = srcCandidate;
    });
  }
  if (ref && ref.startsWith('blob:')) {
    try {
      const rec = await getAssetBlob(projectId, ref.slice(5));
      if (!rec) return { img: null, objectUrl: null };
      const url = URL.createObjectURL(rec.blob);
      return await new Promise((resolve) => {
        const img = new Image();
        img.onload = () => resolve({ img, objectUrl: url });
        img.onerror = () => {
          URL.revokeObjectURL(url);
          resolve({ img: null, objectUrl: null });
        };
        img.src = url;
      });
    } catch {
      return { img: null, objectUrl: null };
    }
  }
  return { img: null, objectUrl: null };
}

export function PlatformPreviewPanel({
  project,
  platformRef,
  previewSrc,
  sizeId,
  hasAlpha,
  width,
  height,
  themeId,
  variant = 'light',
  defaultTab = 'transparency',
  title,
  large = false,
  normalizationNote,
  aspectWarning,
  transformOverride,
}: PlatformPreviewPanelProps) {
  const isDark = variant === 'dark';
  const sizeSpec = useMemo(() => getPlatformSizeSpec(sizeId), [sizeId]);
  const [activeTab, setActiveTab] = useState<PlatformPreviewTab>(defaultTab);
  const [resolvedPlatformSrc, setResolvedPlatformSrc] = useState<string>(previewSrc || '');
  const [jumpDemoActive, setJumpDemoActive] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const activeThemeId: ThemeId =
    themeId ||
    project.runnerGame.levels[0]?.themeId ||
    inferThemeIdFromWorld(project.gameBrief.world || '');

  // Resolve platformRef (blob: or preset:) to display URL when previewSrc isn't supplied directly
  useEffect(() => {
    if (previewSrc) {
      setResolvedPlatformSrc(previewSrc);
      return;
    }
    if (!platformRef) {
      setResolvedPlatformSrc('');
      return;
    }
    if (platformRef.startsWith('preset:')) {
      setResolvedPlatformSrc(resolvePresetAssetDataUrl(platformRef));
      return;
    }
    if (platformRef.startsWith('blob:')) {
      let active = true;
      let createdUrl: string | null = null;
      getAssetBlob(project.projectId, platformRef.slice(5))
        .then((rec) => {
          if (!active || !rec) return;
          createdUrl = URL.createObjectURL(rec.blob);
          setResolvedPlatformSrc(createdUrl);
        })
        .catch(() => {
          if (active) setResolvedPlatformSrc('');
        });
      return () => {
        active = false;
        if (createdUrl) URL.revokeObjectURL(createdUrl);
      };
    }
    setResolvedPlatformSrc(platformRef);
  }, [platformRef, previewSrc, project.projectId]);

  const hasVisual = Boolean(resolvedPlatformSrc);

  // Live "Посмотреть в игре" canvas renderer
  useEffect(() => {
    if (activeTab !== 'ingame') return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let cancelled = false;
    let rafId = 0;
    const ownedUrls: string[] = [];

    const heroRef = project.runnerGame.character.poses.idle || 'preset:char:forest-fox:idle';
    const bgRef =
      project.runnerGame.levels[1]?.backgroundRef ||
      project.runnerGame.levels[0]?.backgroundRef ||
      BACKGROUND_PRESETS.find((b) => b.themeId === activeThemeId)?.ref ||
      BACKGROUND_PRESETS[0].ref;
    const neighborByTheme: Record<ThemeId, string> = {
      forest: 'preset:tile:grass',
      space: 'preset:tile:stone',
      desert: 'preset:tile:stone',
      underwater: 'preset:tile:ice',
      cyber: 'preset:tile:stone',
      ice: 'preset:tile:ice',
      clouds: 'preset:tile:wood',
    };
    const neighborTileRef =
      project.runnerGame.levels[0]?.tilemap?.cells.find((c) => c.kind === 'solid')?.ref ||
      neighborByTheme[activeThemeId] ||
      'preset:tile:grass';

    Promise.all([
      loadRefAsImage(project.projectId, platformRef, resolvedPlatformSrc),
      loadRefAsImage(project.projectId, heroRef),
      loadRefAsImage(project.projectId, bgRef),
      loadRefAsImage(project.projectId, neighborTileRef),
    ]).then(([platRes, heroRes, bgRes, neighborRes]) => {
      if (cancelled) {
        [platRes, heroRes, bgRes, neighborRes].forEach((r) => {
          if (r.objectUrl) URL.revokeObjectURL(r.objectUrl);
        });
        return;
      }
      [platRes, heroRes, bgRes, neighborRes].forEach((r) => {
        if (r.objectUrl) ownedUrls.push(r.objectUrl);
      });

      const platBounds = platRes.img ? computeOpaqueCropBounds(platRes.img) : null;
      const heroBounds = heroRes.img ? computeOpaqueCropBounds(heroRes.img) : null;

      const W = canvas.width;
      const H = canvas.height;
      const cellPx = large ? 62 : 46;
      const spanCols = sizeSpec.widthCells;
      const platColsTotalW = spanCols * cellPx;
      const platX = Math.round((W - platColsTotalW) / 2);
      const platY = Math.round(H * 0.64);
      const startTime = performance.now();

      const drawScene = (now: number) => {
        if (cancelled) return;
        const tSec = (now - startTime) / 1000;
        ctx.clearRect(0, 0, W, H);

        // 1. Background
        const [skyTop, skyBot] = WORLD_SKY_COLORS[activeThemeId] || WORLD_SKY_COLORS.forest;
        const grad = ctx.createLinearGradient(0, 0, 0, H);
        grad.addColorStop(0, skyTop);
        grad.addColorStop(1, skyBot);
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, W, H);

        if (bgRes.img && bgRes.img.complete && bgRes.img.naturalWidth > 0) {
          const aspect = bgRes.img.naturalWidth / Math.max(1, bgRes.img.naturalHeight);
          const drawW = Math.max(W, H * aspect);
          ctx.save();
          ctx.globalAlpha = 0.85;
          ctx.drawImage(bgRes.img, (W - drawW) / 2, 0, drawW, H);
          ctx.restore();
        }
        const contrastLevel = project.runnerGame.levels[1] ?? project.runnerGame.levels[0];
        const contrastVeil = resolveLevelBackgroundContrastVeil(contrastLevel?.backgroundContrast ?? 'softer');
        if (contrastVeil.alpha > 0) {
          ctx.fillStyle = contrastVeil.color;
          ctx.fillRect(0, 0, W, H);
        }

        // Subtle grid guide behind scene
        ctx.save();
        ctx.strokeStyle = 'rgba(255,255,255,0.12)';
        ctx.lineWidth = 1;
        for (let gx = platX % cellPx; gx < W; gx += cellPx) {
          ctx.beginPath();
          ctx.moveTo(gx, 0);
          ctx.lineTo(gx, H);
          ctx.stroke();
        }
        ctx.restore();

        // 2. Left & Right connecting world platforms (to show scale & walkable level)
        const leftPlatX = platX - cellPx * 2.35;
        const leftPlatY = platY + 18;
        const rightPlatX = platX + platColsTotalW + cellPx * 1.1;
        const rightPlatY = platY + 10;

        const drawNeighborBlock = (bx: number, by: number, count: number) => {
          for (let i = 0; i < count; i++) {
            const x = bx + i * cellPx;
            if (neighborRes.img && neighborRes.img.complete && neighborRes.img.naturalWidth > 0) {
              ctx.drawImage(neighborRes.img, x, by, cellPx + 0.5, cellPx);
            } else {
              ctx.fillStyle = '#4E7E4C';
              ctx.fillRect(x, by, cellPx, cellPx);
              ctx.fillStyle = '#7CC46B';
              ctx.fillRect(x, by, cellPx, 7);
            }
          }
        };
        drawNeighborBlock(leftPlatX, leftPlatY, 2);
        drawNeighborBlock(rightPlatX, rightPlatY, 2);

        // 3. Created Platform (proportional top-aligned fit inside exact spanCols * cellPx grid box + manual visual transform)
        const storedPlatSettings = platformRef
          ? project.runnerGame.objectSettings?.[platformRef]
          : undefined;
        const pVisScale = Math.max(
          0.5,
          Math.min(1.8, transformOverride?.visualScale ?? storedPlatSettings?.visualScale ?? 1),
        );
        const unitScale = cellPx / 96;
        const pOffX =
          (transformOverride?.visualOffsetX ?? storedPlatSettings?.visualOffsetX ?? 0) * unitScale;
        const pOffY =
          ((transformOverride?.surfaceOffsetPx ?? storedPlatSettings?.surfaceOffsetPx ?? 0) +
            (transformOverride?.visualOffsetY ?? storedPlatSettings?.visualOffsetY ?? 0)) *
          unitScale;

        if (platRes.img && platBounds) {
          const fit = computeProportionalPlatformFit(
            platBounds.sw,
            platBounds.sh,
            platColsTotalW,
            cellPx,
          );
          const drawW = fit.drawW * pVisScale;
          const drawH = fit.drawH * pVisScale;
          const drawX = platX + (platColsTotalW - drawW) / 2 + pOffX;
          const drawY = platY + pOffY;
          ctx.save();
          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = 'high';
          ctx.drawImage(
            platRes.img,
            platBounds.sx,
            platBounds.sy,
            platBounds.sw,
            platBounds.sh,
            drawX,
            drawY,
            drawW,
            drawH,
          );
          ctx.restore();
        } else {
          // Placeholder cohesive platform silhouette when user hasn't uploaded yet
          ctx.save();
          ctx.fillStyle = 'rgba(32, 181, 167, 0.25)';
          ctx.strokeStyle = '#20B5A7';
          ctx.setLineDash([5, 4]);
          ctx.lineWidth = 2;
          ctx.fillRect(platX, platY, platColsTotalW, cellPx);
          ctx.strokeRect(platX, platY, platColsTotalW, cellPx);
          ctx.setLineDash([]);
          ctx.fillStyle = '#FFFFFF';
          ctx.font = '700 11px Onest, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(
            `Твоя платформа ${sizeSpec.ratioLabel}`,
            platX + platColsTotalW / 2,
            platY + cellPx / 2 + 4,
          );
          ctx.restore();
        }

        // Top collision guide line
        ctx.save();
        ctx.strokeStyle = '#10B981';
        ctx.lineWidth = 2;
        ctx.setLineDash([4, 3]);
        ctx.beginPath();
        ctx.moveTo(platX, platY);
        ctx.lineTo(platX + platColsTotalW, platY);
        ctx.stroke();
        ctx.restore();

        // 4. Hero standing / jumping onto the platform (aligned to platform top & hero foot baseline)
        let heroCenterX = platX + platColsTotalW / 2;
        let heroFeetY = platY;
        if (jumpDemoActive) {
          const cycle = (tSec % 2.8) / 2.8;
          if (cycle < 0.34) {
            // Jump from left neighbor onto platform
            const p = cycle / 0.34;
            const startX = leftPlatX + cellPx * 1.3;
            const endX = platX + Math.min(cellPx * 0.65, platColsTotalW * 0.32);
            heroCenterX = startX + (endX - startX) * p;
            const linearY = leftPlatY + (platY - leftPlatY) * p;
            heroFeetY = linearY - Math.sin(p * Math.PI) * 52;
          } else if (cycle < 0.72) {
            // Walk across the platform
            const p = (cycle - 0.34) / 0.38;
            const walkStart = platX + Math.min(cellPx * 0.65, platColsTotalW * 0.32);
            const walkEnd = platX + platColsTotalW - Math.min(cellPx * 0.5, platColsTotalW * 0.25);
            heroCenterX = walkStart + (walkEnd - walkStart) * p;
            heroFeetY = platY - Math.abs(Math.sin(p * Math.PI * 3)) * 3;
          } else {
            // Hop cleanly in place on the platform
            const p = (cycle - 0.72) / 0.28;
            heroCenterX = platX + platColsTotalW - Math.min(cellPx * 0.5, platColsTotalW * 0.25);
            heroFeetY = platY - Math.sin(p * Math.PI) * 34;
          }
        }

        const charCfg = project.runnerGame.character;
        const heroScale = Math.max(0.6, Math.min(1.8, charCfg.scale ?? 1));
        const heroBaselineY =
          (charCfg.baselineOffset ?? charCfg.spriteSettings?.offsetY ?? 0) * unitScale;
        const heroOffsetX = (charCfg.spriteSettings?.offsetX ?? 0) * unitScale;
        const heroBoxH = cellPx * 1.58 * heroScale;
        const heroBoxW = cellPx * 1.38 * heroScale;
        if (heroRes.img && heroBounds) {
          const scale = Math.min(
            heroBoxW / Math.max(1, heroBounds.sw),
            heroBoxH / Math.max(1, heroBounds.sh),
          );
          const dw = heroBounds.sw * scale;
          const dh = heroBounds.sh * scale;
          ctx.drawImage(
            heroRes.img,
            heroBounds.sx,
            heroBounds.sy,
            heroBounds.sw,
            heroBounds.sh,
            heroCenterX - dw / 2 + heroOffsetX,
            heroFeetY + heroBaselineY - dh,
            dw,
            dh,
          );
        } else {
          ctx.fillStyle = '#F59E0B';
          ctx.fillRect(heroCenterX - 14 + heroOffsetX, heroFeetY + heroBaselineY - 46, 28, 46);
        }

        // Size & scale pill label inside preview footer
        ctx.save();
        ctx.fillStyle = 'rgba(11, 18, 24, 0.72)';
        ctx.fillRect(10, 10, 214, 24);
        ctx.fillStyle = '#FFFFFF';
        ctx.font = '700 11px Onest, sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText(
          `Размер ${sizeSpec.ratioLabel} · ${sizeSpec.placementLabel}`,
          18,
          26,
        );
        ctx.restore();

        if (jumpDemoActive) {
          rafId = requestAnimationFrame(drawScene);
        }
      };

      drawScene(startTime);
    });

    return () => {
      cancelled = true;
      if (rafId) cancelAnimationFrame(rafId);
      ownedUrls.forEach((u) => URL.revokeObjectURL(u));
    };
  }, [
    activeTab,
    activeThemeId,
    jumpDemoActive,
    large,
    platformRef,
    project,
    resolvedPlatformSrc,
    sizeSpec,
    transformOverride,
  ]);

  const tabBtnClass = (active: boolean) =>
    `min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
      active
        ? 'bg-[#20B5A7] text-white'
        : isDark
          ? 'bg-[#0D1620] text-[#CBD5E1] border border-[#2C4157] hover:border-[#20B5A7]'
          : 'bg-white text-[#4C656C] border border-[#DFE9E7] hover:border-[#20B5A7]'
    }`;

  return (
    <div
      className={`rounded-2xl border p-4 space-y-3 ${
        isDark ? 'bg-[#0E1722] border-[#26384B]' : 'bg-[#F8FBFA] border-[#DFE9E7]'
      }`}
    >
      {/* Header + 3 Preview Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div
          className={`font-display font-extrabold ${large ? 'text-base' : 'text-sm'} ${
            isDark ? 'text-white' : 'text-[#263D45]'
          }`}
        >
          {title || `Предпросмотр платформы (${sizeSpec.ratioLabel})`}
        </div>
        {hasVisual && (
          <span
            className={`text-xs font-bold inline-flex items-center gap-1 ${
              hasAlpha === false
                ? 'text-amber-600'
                : isDark
                  ? 'text-[#5EEAD4]'
                  : 'text-[#168E86]'
            }`}
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>
              {width && height ? `${width}×${height} px` : 'Готово'}
              {hasAlpha === true ? ' · прозрачный фон' : ''}
            </span>
          </span>
        )}
      </div>

      <div className="flex flex-wrap gap-1.5" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'transparency'}
          onClick={() => {
            soundFx.playClick();
            setActiveTab('transparency');
          }}
          className={tabBtnClass(activeTab === 'transparency')}
        >
          <Eye className="w-3.5 h-3.5" />
          <span>Фон и края</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'grid'}
          onClick={() => {
            soundFx.playClick();
            setActiveTab('grid');
          }}
          className={tabBtnClass(activeTab === 'grid')}
        >
          <Grid className="w-3.5 h-3.5" />
          <span>Сетка и стыковка</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'ingame'}
          onClick={() => {
            soundFx.playClick();
            setActiveTab('ingame');
          }}
          className={tabBtnClass(activeTab === 'ingame')}
        >
          <Gamepad2 className="w-3.5 h-3.5" />
          <span>Посмотреть в игре</span>
        </button>
      </div>

      {/* Mode 1: Checkerboard Transparency & Edge Check */}
      {activeTab === 'transparency' && (
        <div className="space-y-2">
          <div
            className={`${large ? 'h-60' : 'h-44'} rounded-xl border border-[#B7D1CD]/60 flex items-center justify-center p-4 overflow-hidden`}
            style={{
              backgroundColor: '#E8EFF1',
              backgroundImage:
                'linear-gradient(45deg, #D5E2E6 25%, transparent 25%), linear-gradient(-45deg, #D5E2E6 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #D5E2E6 75%), linear-gradient(-45deg, transparent 75%, #D5E2E6 75%)',
              backgroundSize: '18px 18px',
              backgroundPosition: '0 0, 0 9px, 9px -9px, -9px 0',
            }}
          >
            {hasVisual ? (
              <img
                src={resolvedPlatformSrc}
                alt="Проверка прозрачности платформы"
                className={`${large ? 'max-h-52' : 'max-h-36'} max-w-full object-contain drop-shadow-sm`}
              />
            ) : (
              <div className="rounded-xl bg-white/90 px-4 py-3 text-center max-w-xs space-y-1">
                <Sparkles className="w-5 h-5 text-[#20B5A7] mx-auto" />
                <div className="text-xs font-bold text-[#263D45]">
                  Здесь появится платформа на шахматном фоне
                </div>
                <div className="text-[11px] text-[#667D82]">
                  Если вокруг видны шашечки без белого квадрата — фон удалён идеально.
                </div>
              </div>
            )}
          </div>
          <p className={`text-[11px] ${isDark ? 'text-[#94A3B8]' : 'text-[#667D82]'}`}>
            На шахматной сетке сразу видно, прозрачный ли фон вокруг платформы и ровные ли края.
          </p>
        </div>
      )}

      {/* Mode 2: Real Grid & Snapping Check */}
      {activeTab === 'grid' && (
        <div className="space-y-2.5">
          <div
            className={`${large ? 'h-60' : 'h-44'} rounded-xl border flex flex-col items-center justify-center p-4 ${
              isDark
                ? 'border-[#2C4157] bg-[#0B141D]'
                : 'border-[#DFE9E7] bg-gradient-to-b from-[#EAF6FB] to-white'
            }`}
          >
            <div className="text-xs font-bold text-[#168E86] mb-2">
              {sizeSpec.widthCells === 1
                ? '1×1: три модульных блока в ряд без швов'
                : `${sizeSpec.ratioLabel}: одна цельная платформа на ${sizeSpec.widthCells} клетки`}
            </div>

            {/* Grid guide overlay showing exact column count */}
            <div className="relative border-t-2 border-dashed border-[#10B981]">
              {sizeSpec.widthCells === 1 ? (
                <div className="flex">
                  {[0, 1, 2].map((idx) => (
                    <div
                      key={idx}
                      className={`${large ? 'w-20 h-20' : 'w-14 h-14'} border border-[#20B5A7]/40 bg-white/30 flex items-center justify-center overflow-hidden`}
                    >
                      {hasVisual ? (
                        <img
                          src={resolvedPlatformSrc}
                          alt={`Блок ${idx + 1}`}
                          className="w-full h-full object-contain object-top"
                        />
                      ) : (
                        <span className="text-[10px] font-bold text-[#667D82]">1×1</span>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <div
                  className={`relative ${large ? 'h-20' : 'h-14'} border border-[#20B5A7]/45 bg-white/30 flex items-center justify-center overflow-hidden`}
                  style={{ width: `${sizeSpec.widthCells * (large ? 80 : 56)}px` }}
                >
                  {/* Column grid lines inside cohesive platform */}
                  <div className="absolute inset-0 grid pointer-events-none"
                    style={{ gridTemplateColumns: `repeat(${sizeSpec.widthCells}, minmax(0, 1fr))` }}
                  >
                    {Array.from({ length: sizeSpec.widthCells }).map((_, idx) => (
                      <div key={idx} className="border-r last:border-r-0 border-dashed border-[#20B5A7]/35" />
                    ))}
                  </div>
                  {hasVisual ? (
                    <img
                      src={resolvedPlatformSrc}
                      alt={`Цельная платформа ${sizeSpec.ratioLabel}`}
                      className="w-full h-full object-contain object-top relative z-10"
                    />
                  ) : (
                    <span className="text-xs font-extrabold text-[#168E86]">
                      Цельная платформа {sizeSpec.ratioLabel}
                    </span>
                  )}
                </div>
              )}
            </div>
          </div>
          <p className={`text-[11px] ${isDark ? 'text-[#94A3B8]' : 'text-[#667D82]'}`}>
            {sizeSpec.widthCells === 1
              ? 'Каждый квадрат занимает 1 клетку и стыкуется с соседними в длинную дорогу.'
              : `В редакторе уровня эта платформа сразу ставится целиком на ${sizeSpec.widthCells} клетки и не растягивается.`}
          </p>
        </div>
      )}

      {/* Mode 3: In-Game Preview with Project Hero */}
      {activeTab === 'ingame' && (
        <div className="space-y-2">
          <div className="relative rounded-xl overflow-hidden border border-[#20B5A7]/40 bg-[#0D1620]">
            <canvas
              ref={canvasRef}
              width={large ? 720 : 460}
              height={large ? 300 : 220}
              className="w-full h-auto block"
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className={`text-[11px] ${isDark ? 'text-[#94A3B8]' : 'text-[#667D82]'}`}>
              Пунктир сверху — линия опоры, на которой твёрдо стоят ноги твоего героя.
            </p>
            <button
              type="button"
              onClick={() => {
                soundFx.playClick();
                setJumpDemoActive((v) => !v);
              }}
              className={`min-h-[34px] px-3 py-1 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
                jumpDemoActive
                  ? 'bg-[#6E52B8] text-white'
                  : 'bg-[#20B5A7] hover:bg-[#168E86] text-white'
              }`}
            >
              <Play className="w-3.5 h-3.5" />
              <span>{jumpDemoActive ? 'Остановить тест' : 'Проверить прыжок'}</span>
            </button>
          </div>
        </div>
      )}

      {normalizationNote && (
        <div
          className={`rounded-xl border px-3 py-2 text-[11px] font-semibold ${
            isDark
              ? 'bg-[#12232B] border-[#20B5A7]/40 text-[#CCFBF1]'
              : 'bg-[#EAF8F6] border-[#20B5A7]/40 text-[#168E86]'
          }`}
        >
          {normalizationNote}
        </div>
      )}

      {aspectWarning && (
        <div
          className={`rounded-xl border px-3 py-2 text-[11px] font-semibold ${
            isDark
              ? 'bg-amber-500/15 border-amber-400/40 text-amber-200'
              : 'bg-[#FFFDF4] border-[#F3C54A] text-[#8A6108]'
          }`}
        >
          {aspectWarning}
        </div>
      )}
    </div>
  );
}
