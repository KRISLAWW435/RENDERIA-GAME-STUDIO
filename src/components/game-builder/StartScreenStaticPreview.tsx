import { useEffect, useMemo, useState } from 'react';
import { Image as ImageIcon, Lock, User } from 'lucide-react';
import { resolvePresetAssetDataUrl } from '../../assets/starterLibrary';
import { getAllProjectBlobs } from '../../storage/indexeddb';
import type { Project } from '../../types/project';

interface StartScreenStaticPreviewProps {
  project: Project;
  showSafeZones?: boolean;
  allowPlaceholderZeroLeakage?: boolean;
  backgroundReady?: boolean;
  heroReady?: boolean;
  disabledButtonHint?: string;
}

export function StartScreenStaticPreview({
  project,
  showSafeZones = true,
  allowPlaceholderZeroLeakage = true,
  backgroundReady = false,
  heroReady = false,
  disabledButtonHint = 'Сначала закончим оформление заставки',
}: StartScreenStaticPreviewProps) {
  const [blobUrls, setBlobUrls] = useState<Record<string, string>>({});

  useEffect(() => {
    let active = true;
    const created: string[] = [];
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
      })
      .catch(() => {});

    return () => {
      active = false;
      created.forEach((u) => URL.revokeObjectURL(u));
    };
  }, [project.projectId, project.assets.length]);

  const sc = project.runnerGame.startScreen;
  const showBg = !allowPlaceholderZeroLeakage || backgroundReady;
  const showHero = !allowPlaceholderZeroLeakage || heroReady;

  const bgSrc = useMemo(() => {
    if (!showBg) return '';
    const ref = sc.backgroundRef;
    if (!ref) return '';
    if (ref.startsWith('preset:')) return resolvePresetAssetDataUrl(ref);
    return blobUrls[ref] || '';
  }, [showBg, sc.backgroundRef, blobUrls]);

  const heroSrc = useMemo(() => {
    if (!showHero) return '';
    const ref = project.runnerGame.character.poses.idle;
    if (!ref) return '';
    if (ref.startsWith('preset:')) return resolvePresetAssetDataUrl(ref);
    return blobUrls[ref] || '';
  }, [showHero, project.runnerGame.character.poses.idle, blobUrls]);

  const isTopCenter = sc.layoutPreset === 'hero-center' || sc.layoutPreset === 'hero-bottom';
  const heroPositionClass =
    sc.layoutPreset === 'hero-left'
      ? 'left-[10%] bottom-[8%]'
      : sc.layoutPreset === 'hero-center'
        ? 'left-1/2 -translate-x-1/2 bottom-[22%]'
        : sc.layoutPreset === 'hero-bottom'
          ? 'left-1/2 -translate-x-1/2 bottom-[5%]'
          : 'right-[10%] bottom-[8%]';

  const titlePositionClass =
    sc.layoutPreset === 'hero-bottom'
      ? 'left-1/2 -translate-x-1/2 top-[11%] text-center w-[84%]'
      : sc.layoutPreset === 'hero-center'
        ? 'left-1/2 -translate-x-1/2 top-[11%] text-center w-[84%]'
        : sc.layoutPreset === 'hero-left'
          ? 'right-[8%] top-[24%] text-right max-w-[46%]'
          : 'left-[8%] top-[24%] text-left max-w-[46%]';

  const buttonPositionClass =
    sc.layoutPreset === 'hero-center'
      ? 'left-1/2 -translate-x-1/2 bottom-[7%]'
      : sc.layoutPreset === 'hero-bottom'
        ? 'right-[6%] bottom-[8%]'
        : sc.layoutPreset === 'hero-left'
          ? 'right-[8%] bottom-[12%]'
          : 'left-[8%] bottom-[12%]';

  const titleStyle = sc.titleStyle || 'playful';
  const btnBg = sc.buttonColor || '#F3C54A';
  const btnFg = sc.buttonTextColor || '#263D45';

  return (
    <div className="relative aspect-video w-full rounded-2xl overflow-hidden border-2 border-[#DFE9E7] bg-[#F4F8F7] shadow-md select-none">
      {/* Static Background Layer (bright, never artificially dimmed) */}
      {bgSrc ? (
        <img
          src={bgSrc}
          alt="Фон стартового экрана"
          className="absolute inset-0 w-full h-full object-cover"
        />
      ) : (
        <div
          className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center"
          style={{
            backgroundImage:
              'linear-gradient(45deg, #EAF1F0 25%, transparent 25%), linear-gradient(-45deg, #EAF1F0 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #EAF1F0 75%), linear-gradient(-45deg, transparent 75%, #EAF1F0 75%)',
            backgroundSize: '28px 28px',
            backgroundPosition: '0 0, 0 14px, 14px -14px, -14px 0',
            backgroundColor: '#F7FAFA',
          }}
        >
          <div className="rounded-2xl bg-white/95 border border-dashed border-[#B7CBC7] px-5 py-3.5 shadow-sm max-w-xs">
            <ImageIcon className="w-6 h-6 text-[#20B5A7] mx-auto mb-1.5" />
            <div className="text-xs font-bold text-[#263D45]">Фон стартового экрана ещё не выбран</div>
            <div className="text-[11px] text-[#667D82] mt-0.5">
              Создай или загрузи свой фон на этапе «2. Фон»
            </div>
          </div>
        </div>
      )}

      {/* Safe Zone Framing Guide */}
      {showSafeZones && (
        <div className="pointer-events-none absolute inset-4 sm:inset-6 border-2 border-dashed border-white/65 rounded-xl z-10" />
      )}

      {/* Static Hero Layer */}
      <div
        className={`absolute z-10 flex items-end justify-center pointer-events-none ${heroPositionClass}`}
        style={{
          width: '21%',
          height: '45%',
          transform: `scale(${sc.heroScale || 1})`,
          transformOrigin: 'bottom center',
        }}
      >
        {heroSrc ? (
          <img
            src={heroSrc}
            alt={project.runnerGame.character.name || 'Герой'}
            className="w-full h-full object-contain drop-shadow-[0_10px_14px_rgba(0,0,0,0.28)]"
          />
        ) : (
          <div className="w-full h-full rounded-2xl border-2 border-dashed border-[#9BB6B2] bg-white/85 flex flex-col items-center justify-center p-2 text-center shadow-sm">
            <User className="w-7 h-7 text-[#667D82] mb-1" />
            <span className="text-[10px] font-bold text-[#263D45] leading-tight">
              Силуэт героя
            </span>
            <span className="text-[9px] text-[#667D82] leading-tight mt-0.5">
              Шаг 3
            </span>
          </div>
        )}
      </div>

      {/* Title & Subtitle Layer */}
      <div className={`absolute z-20 pointer-events-none ${titlePositionClass}`}>
        <div
          className={`${titleStyle === 'clean' ? 'font-display font-bold' : 'font-game-title font-extrabold'} leading-tight`}
          style={{
            color: sc.titleColor || (bgSrc ? '#FFFFFF' : '#263D45'),
            fontSize: `clamp(18px, ${(2.8 * (sc.titleScale || 1)).toFixed(2)}vw, ${Math.round(38 * (sc.titleScale || 1))}px)`,
            textShadow:
              titleStyle === 'bold'
                ? '0 3px 0 rgba(20, 36, 44, 0.85), 0 6px 14px rgba(0,0,0,0.35)'
                : bgSrc
                  ? '0 3px 14px rgba(15, 28, 34, 0.72)'
                  : 'none',
          }}
        >
          {sc.title || 'Название твоей игры'}
        </div>
        {sc.subtitle && (
          <div
            className="mt-1 text-xs sm:text-sm font-semibold"
            style={{
              color: bgSrc ? '#FFFFFF' : '#4C656C',
              textShadow: bgSrc ? '0 2px 8px rgba(15, 28, 34, 0.78)' : 'none',
            }}
          >
            {sc.subtitle}
          </div>
        )}
      </div>

      {/* Static Non-Playable CTA Preview */}
      <div className={`absolute z-20 ${buttonPositionClass}`}>
        <div
          title={disabledButtonHint}
          style={{
            transform: `scale(${sc.buttonScale || 1})`,
            backgroundColor: btnBg,
            color: btnFg,
            boxShadow: '0 4px 0 rgba(25, 42, 48, 0.3)',
            transformOrigin: isTopCenter ? 'bottom center' : 'bottom left',
          }}
          className={`px-5 py-2 sm:px-6 sm:py-2.5 font-display font-extrabold text-xs sm:text-sm inline-flex items-center gap-1.5 opacity-95 ${
            sc.buttonSkin === 'pill'
              ? 'rounded-full'
              : sc.buttonSkin === 'chunky'
                ? 'rounded-2xl border-2 border-black/15'
                : 'rounded-xl'
          }`}
        >
          <Lock className="w-3.5 h-3.5 opacity-75" />
          <span>{sc.buttonText || 'Начать игру'}</span>
        </div>
      </div>

      {/* Bottom informational badge */}
      <div className="absolute bottom-2.5 left-1/2 -translate-x-1/2 z-30 pointer-events-none hidden sm:block">
        <span className="px-3 py-1 rounded-full bg-white/92 border border-[#DFE9E7] text-[10px] font-bold text-[#4C656C] shadow-sm">
          {disabledButtonHint}
        </span>
      </div>
    </div>
  );
}
