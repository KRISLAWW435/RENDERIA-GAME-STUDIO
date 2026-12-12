import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AlertTriangle, Image as ImageIcon } from 'lucide-react';
import {
  resolvePresetAssetDataUrl,
  resolvePresetAssetDataUrlAsync,
} from '../../assets/starterLibrary';
import {
  LOGICAL_STAGE_HEIGHT,
  LOGICAL_STAGE_WIDTH,
  computeStartScreenZones,
  drawStartScreenCanvasFrame,
  resolveButtonMetrics,
} from '../../engine/startScreenLayout';
import { getAllProjectBlobs } from '../../storage/indexeddb';
import type { Project } from '../../types/project';

interface StartScreenStaticPreviewProps {
  project: Project;
  mode?: 'composition-mockup' | 'full';
  showSafeZones?: boolean;
  allowPlaceholderZeroLeakage?: boolean;
  backgroundReady?: boolean;
  heroReady?: boolean;
  artworkReady?: boolean;
  buttonPressedPreview?: boolean;
  interactiveOverlay?: ReactNode;
}

interface ImageDecodeOutcome {
  img: HTMLImageElement | null;
  failed: boolean;
}

function loadHtmlImage(src: string): Promise<ImageDecodeOutcome> {
  if (!src) return Promise.resolve({ img: null, failed: false });
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      if (img.naturalWidth > 0 && img.naturalHeight > 0) {
        if (typeof img.decode === 'function') {
          img
            .decode()
            .then(() => resolve({ img, failed: false }))
            .catch(() => resolve({ img, failed: false }));
        } else {
          resolve({ img, failed: false });
        }
      } else {
        resolve({ img: null, failed: true });
      }
    };
    img.onerror = () => resolve({ img: null, failed: true });
    img.src = src;
  });
}

export function StartScreenStaticPreview({
  project,
  mode = 'full',
  showSafeZones = true,
  allowPlaceholderZeroLeakage = true,
  backgroundReady = false,
  heroReady = false,
  artworkReady = false,
  buttonPressedPreview = false,
  interactiveOverlay,
}: StartScreenStaticPreviewProps) {
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const [stageScale, setStageScale] = useState(1);
  const [backingScale, setBackingScale] = useState(() => {
    const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
    return Math.min(2, Math.max(1, dpr));
  });
  const [blobUrls, setBlobUrls] = useState<Record<string, string>>({});
  const [blobsLoaded, setBlobsLoaded] = useState(false);
  const [presetUrls, setPresetUrls] = useState<Record<string, string>>({});
  const [loadedImgs, setLoadedImgs] = useState<{
    artworkImg: HTMLImageElement | null;
    levelBgImg: HTMLImageElement | null;
    heroImg: HTMLImageElement | null;
    artworkDecodeFailed: boolean;
  }>({
    artworkImg: null,
    levelBgImg: null,
    heroImg: null,
    artworkDecodeFailed: false,
  });
  const [brokenAssetError, setBrokenAssetError] = useState<string | null>(null);

  const sc = project.runnerGame.startScreen;
  const heroIdleRef = project.runnerGame.character.poses.idle;
  const artworkRef = sc.startScreenArtworkRef || '';

  // Maintain 1:1 logical 960x540 scaling for DOM CTA layer and HiDPI crisp canvas backing resolution
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const updateScale = () => {
      const w = el.clientWidth;
      const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
      if (w > 0) {
        const nextStageScale = w / LOGICAL_STAGE_WIDTH;
        setStageScale(nextStageScale);
        const nextBacking = Math.min(2, Math.max(1, Math.max(nextStageScale, 1) * dpr));
        setBackingScale((prev) => (Math.abs(prev - nextBacking) > 0.04 ? nextBacking : prev));
      }
    };
    updateScale();
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(updateScale);
      ro.observe(el);
      window.addEventListener('resize', updateScale);
      return () => {
        ro.disconnect();
        window.removeEventListener('resize', updateScale);
      };
    }
    window.addEventListener('resize', updateScale);
    return () => window.removeEventListener('resize', updateScale);
  }, []);

  useEffect(() => {
    let active = true;
    const created: string[] = [];
    setBlobsLoaded(false);
    getAllProjectBlobs(project.projectId)
      .then((records) => {
        if (!active) return;
        const map: Record<string, string> = {};
        for (const r of records) {
          const url = URL.createObjectURL(r.blob);
          created.push(url);
          map[`blob:${r.assetId}`] = url;
        }
        setBlobUrls(map);
        setBlobsLoaded(true);
      })
      .catch(() => {
        if (active) setBlobsLoaded(true);
      });

    return () => {
      active = false;
      created.forEach((u) => URL.revokeObjectURL(u));
    };
  }, [project.projectId, project.assets.length]);

  useEffect(() => {
    let active = true;
    const refs = [artworkRef, sc.backgroundRef, heroIdleRef].filter(
      (r): r is string => Boolean(r && r.startsWith('preset:')),
    );
    if (refs.length === 0) return;

    Promise.all(
      refs.map(async (ref) => {
        const url = await resolvePresetAssetDataUrlAsync(ref);
        return [ref, url] as const;
      }),
    )
      .then((pairs) => {
        if (!active) return;
        setPresetUrls((prev) => {
          const next = { ...prev };
          for (const [k, v] of pairs) {
            if (v) next[k] = v;
          }
          return next;
        });
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [artworkRef, sc.backgroundRef, heroIdleRef]);

  const showArtwork = Boolean(artworkRef) && (!allowPlaceholderZeroLeakage || artworkReady);
  const showBg = !allowPlaceholderZeroLeakage || backgroundReady;
  const showHero = !allowPlaceholderZeroLeakage || heroReady;

  const artworkSrc = useMemo(() => {
    if (mode === 'composition-mockup' || !showArtwork || !artworkRef) return '';
    if (artworkRef.startsWith('preset:')) {
      return presetUrls[artworkRef] || resolvePresetAssetDataUrl(artworkRef);
    }
    return blobUrls[artworkRef] || '';
  }, [mode, showArtwork, artworkRef, blobUrls, presetUrls]);

  const bgSrc = useMemo(() => {
    if (mode === 'composition-mockup' || !showBg || !sc.backgroundRef) return '';
    if (sc.backgroundRef.startsWith('preset:')) {
      return presetUrls[sc.backgroundRef] || resolvePresetAssetDataUrl(sc.backgroundRef);
    }
    return blobUrls[sc.backgroundRef] || '';
  }, [mode, showBg, sc.backgroundRef, blobUrls, presetUrls]);

  const heroSrc = useMemo(() => {
    if (mode === 'composition-mockup' || !showHero || !heroIdleRef) return '';
    if (heroIdleRef.startsWith('preset:')) {
      return presetUrls[heroIdleRef] || resolvePresetAssetDataUrl(heroIdleRef);
    }
    return blobUrls[heroIdleRef] || '';
  }, [mode, showHero, heroIdleRef, blobUrls, presetUrls]);

  // Preload actual HTMLImageElements for 1:1 shared Canvas renderer
  useEffect(() => {
    let active = true;
    Promise.all([loadHtmlImage(artworkSrc), loadHtmlImage(bgSrc), loadHtmlImage(heroSrc)]).then(
      ([artRes, bgRes, heroRes]) => {
        if (!active) return;
        setLoadedImgs({
          artworkImg: artRes.img,
          levelBgImg: bgRes.img,
          heroImg: heroRes.img,
          artworkDecodeFailed: artRes.failed,
        });
      },
    );
    return () => {
      active = false;
    };
  }, [artworkSrc, bgSrc, heroSrc]);

  // Check broken blob references or failed image decode in non-mockup mode
  useEffect(() => {
    if (mode === 'composition-mockup' || !blobsLoaded) {
      setBrokenAssetError(null);
      return;
    }
    if (showArtwork && artworkRef.startsWith('blob:') && !blobUrls[artworkRef]) {
      setBrokenAssetError('Не найден файл цельной заставки. Загрузи изображение на этапе 4.');
      return;
    }
    if (showArtwork && loadedImgs.artworkDecodeFailed) {
      setBrokenAssetError('Не удалось декодировать файл заставки. Попробуй загрузить изображение заново на этапе 4.');
      return;
    }
    if (!showArtwork && showBg && sc.backgroundRef?.startsWith('blob:') && !blobUrls[sc.backgroundRef]) {
      setBrokenAssetError('Не найден выбранный фон проекта. Выбери фон на этапе 2.');
      return;
    }
    if (!showArtwork && showHero && heroIdleRef?.startsWith('blob:') && !blobUrls[heroIdleRef]) {
      setBrokenAssetError('Не найден файл спрайта героя. Загрузи героя на этапе 3.');
      return;
    }
    setBrokenAssetError(null);
  }, [
    mode,
    blobsLoaded,
    showArtwork,
    artworkRef,
    loadedImgs.artworkDecodeFailed,
    showBg,
    sc.backgroundRef,
    showHero,
    heroIdleRef,
    blobUrls,
  ]);

  // Render canvas via the single source of truth layout engine (animated when decorative effects are enabled)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const targetW = Math.round(LOGICAL_STAGE_WIDTH * backingScale);
    const targetH = Math.round(LOGICAL_STAGE_HEIGHT * backingScale);
    if (canvas.width !== targetW) canvas.width = targetW;
    if (canvas.height !== targetH) canvas.height = targetH;

    const hasActiveEffects =
      mode !== 'composition-mockup' &&
      (sc.decorativeEffects?.enabledEffects?.length ?? 0) > 0;

    const renderFrame = (elapsedSec: number) => {
      if (typeof ctx.setTransform === 'function') {
        ctx.setTransform(backingScale, 0, 0, backingScale, 0, 0);
      }
      drawStartScreenCanvasFrame(ctx, {
        startScreen: {
          ...sc,
          title:
            mode === 'composition-mockup'
              ? sc.title.trim() || 'Название игры'
              : sc.title || 'Название твоей игры',
        },
        artworkImg: mode === 'composition-mockup' ? null : loadedImgs.artworkImg,
        levelBgImg: mode === 'composition-mockup' ? null : loadedImgs.levelBgImg,
        heroImg: mode === 'composition-mockup' ? null : loadedImgs.heroImg,
        drawTitleAndSubtitle: true,
        wireframe: mode === 'composition-mockup',
        elapsedSeconds: elapsedSec,
      });
    };

    if (!hasActiveEffects) {
      renderFrame(1.2);
      return;
    }

    let rafId = 0;
    const startTs = performance.now();
    const tick = (now: number) => {
      renderFrame((now - startTs) / 1000);
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [sc, mode, loadedImgs, backingScale]);

  const zones = useMemo(() => computeStartScreenZones(sc), [sc]);
  const btnMetrics = useMemo(() => resolveButtonMetrics(sc), [sc]);
  const isMockup = mode === 'composition-mockup';
  const hasAnyScene = !isMockup && Boolean(artworkSrc || bgSrc);

  return (
    <div
      ref={stageRef}
      className="relative aspect-video w-full rounded-2xl overflow-hidden border-2 border-[#DFE9E7] bg-[#F4F8F7] shadow-md select-none"
    >
      <canvas
        ref={canvasRef}
        width={Math.round(LOGICAL_STAGE_WIDTH * backingScale)}
        height={Math.round(LOGICAL_STAGE_HEIGHT * backingScale)}
        className="w-full h-full block"
      />

      {/* Safe Zone Framing Guide */}
      {showSafeZones && (
        <div
          className="pointer-events-none absolute border-2 border-dashed rounded-xl z-10"
          style={{
            left: `${(40 / LOGICAL_STAGE_WIDTH) * 100}%`,
            top: `${(32 / LOGICAL_STAGE_HEIGHT) * 100}%`,
            right: `${(40 / LOGICAL_STAGE_WIDTH) * 100}%`,
            bottom: `${(32 / LOGICAL_STAGE_HEIGHT) * 100}%`,
            borderColor: hasAnyScene ? 'rgba(255,255,255,0.58)' : 'rgba(32,181,167,0.38)',
          }}
        />
      )}

      {/* Logical 960x540 DOM Overlay Layer (Hero mockup silhouette + exact CTA button scaling + optional Stage 7 DND overlay) */}
      <div
        className={`${interactiveOverlay ? 'pointer-events-auto' : 'pointer-events-none'} absolute top-0 left-0 z-20`}
        style={{
          width: `${LOGICAL_STAGE_WIDTH}px`,
          height: `${LOGICAL_STAGE_HEIGHT}px`,
          transform: `scale(${stageScale})`,
          transformOrigin: 'top left',
        }}
      >
        {/* Clean Hero Zone Schematic Silhouette during Step 1 Composition Mockup */}
        {isMockup && (
          <div
            className="pointer-events-none absolute rounded-3xl border-2 border-dashed border-[#20B5A7] bg-[#EAF8F6]/90 flex flex-col items-center justify-center text-center shadow-sm px-4"
            style={{
              left: `${zones.heroCenterX - 98}px`,
              top: `${Math.max(48, zones.heroGroundY - (sc.layoutPreset === 'hero-bottom' ? 215 : 235))}px`,
              width: '196px',
              height: sc.layoutPreset === 'hero-bottom' ? '205px' : '230px',
            }}
          >
            <div className="w-16 h-16 rounded-full bg-[#20B5A7]/18 border-2 border-[#20B5A7]/45 flex items-center justify-center mb-2">
              <div className="w-7 h-7 rounded-full bg-[#20B5A7]" />
            </div>
            <div className="w-20 h-16 rounded-2xl bg-[#20B5A7]/22 mb-2" />
            <span className="text-sm font-extrabold text-[#168E86]">Зона героя</span>
            <span className="text-[11px] font-medium text-[#4C656C] mt-0.5">
              Главный акцент сцены
            </span>
          </div>
        )}

        {/* Exact Scaled CTA Button matching PlayPreviewStage & Standalone HTML 1:1 */}
        <div
          className="pointer-events-none"
          style={{
            position: 'absolute',
            ...zones.buttonSlotStyle,
          }}
        >
          <div
            style={{
              transform: `scale(${btnMetrics.scale})`,
              transformOrigin: zones.buttonSlotStyle.transformOrigin,
            }}
          >
            <div
              style={{
                backgroundColor: btnMetrics.bg,
                color: btnMetrics.fg,
                fontSize: `${btnMetrics.fontSizePx}px`,
                lineHeight: '1.2',
                padding: btnMetrics.paddingCss,
                maxWidth: `${btnMetrics.maxWidthPx}px`,
                borderRadius: `${btnMetrics.radiusPx}px`,
                border: btnMetrics.borderCss,
                boxShadow: buttonPressedPreview
                  ? btnMetrics.effect === 'glow'
                    ? `0 0 14px ${btnMetrics.bg}CC, 0 2px 0 rgba(20, 36, 44, 0.3)`
                    : '0 2px 0 rgba(20, 36, 44, 0.32)'
                  : btnMetrics.boxShadowCss,
                transform: buttonPressedPreview ? 'translateY(3px)' : 'translateY(0)',
                filter: buttonPressedPreview ? 'brightness(0.95)' : undefined,
                transition: 'transform 120ms ease, box-shadow 120ms ease, filter 120ms ease',
                fontFamily: 'Rubik, Onest, sans-serif',
                fontWeight: 800,
                whiteSpace: 'normal',
                textAlign: 'center',
                overflowWrap: 'anywhere',
              }}
            >
              {sc.buttonText || 'Начать игру'}
            </div>
          </div>
        </div>

        {interactiveOverlay}
      </div>

      {/* Empty Backdrop Prompt only in non-mockup mode when no artwork & no background yet */}
      {!isMockup && !artworkSrc && !bgSrc && !brokenAssetError && (
        <div className="pointer-events-none absolute top-3 right-3 z-20">
          <div className="rounded-xl bg-white/92 border border-[#DFE9E7] px-3 py-1.5 shadow-sm inline-flex items-center gap-1.5 text-[11px] font-bold text-[#4C656C]">
            <ImageIcon className="w-3.5 h-3.5 text-[#20B5A7]" />
            <span>Фон появится после этапа 2 или 4</span>
          </div>
        </div>
      )}

      {/* Missing Uploaded Blob Error */}
      {brokenAssetError && (
        <div className="absolute inset-0 z-30 flex items-center justify-center p-4 bg-[#FFF3EF]/90">
          <div className="rounded-2xl bg-white border border-[#F28C69] px-5 py-4 shadow-sm max-w-sm text-center">
            <AlertTriangle className="w-6 h-6 text-[#C64528] mx-auto mb-1.5" />
            <div className="text-xs font-extrabold text-[#8E351B]">{brokenAssetError}</div>
          </div>
        </div>
      )}
    </div>
  );
}
