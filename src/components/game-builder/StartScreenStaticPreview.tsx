import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Image as ImageIcon, Lock, User } from 'lucide-react';
import {
  resolvePresetAssetDataUrl,
  resolvePresetAssetDataUrlAsync,
} from '../../assets/starterLibrary';
import { getAllProjectBlobs } from '../../storage/indexeddb';
import type { Project, TitleEffectId, TitleFontId } from '../../types/project';

interface StartScreenStaticPreviewProps {
  project: Project;
  showSafeZones?: boolean;
  allowPlaceholderZeroLeakage?: boolean;
  backgroundReady?: boolean;
  heroReady?: boolean;
  disabledButtonHint?: string;
}

const FONT_CLASS_MAP: Record<TitleFontId, string> = {
  rubik: 'font-title-rubik font-extrabold',
  nunito: 'font-title-nunito font-black',
  onest: 'font-title-onest font-extrabold',
  manrope: 'font-title-manrope font-extrabold',
  jetbrains: 'font-title-jetbrains font-extrabold',
};

export function StartScreenStaticPreview({
  project,
  showSafeZones = true,
  allowPlaceholderZeroLeakage = true,
  backgroundReady = false,
  heroReady = false,
  disabledButtonHint = 'Сначала закончим оформление заставки',
}: StartScreenStaticPreviewProps) {
  const [blobUrls, setBlobUrls] = useState<Record<string, string>>({});
  const [blobsLoaded, setBlobsLoaded] = useState(false);
  const [presetUrls, setPresetUrls] = useState<Record<string, string>>({});
  const [bgImgError, setBgImgError] = useState(false);
  const [heroImgError, setHeroImgError] = useState(false);

  const sc = project.runnerGame.startScreen;
  const heroIdleRef = project.runnerGame.character.poses.idle;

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
    const refs = [sc.backgroundRef, heroIdleRef].filter((r) => r && r.startsWith('preset:'));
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
  }, [sc.backgroundRef, heroIdleRef]);

  useEffect(() => {
    setBgImgError(false);
  }, [sc.backgroundRef, project.projectId]);

  useEffect(() => {
    setHeroImgError(false);
  }, [heroIdleRef, project.projectId]);

  const showBg = !allowPlaceholderZeroLeakage || backgroundReady;
  const showHero = !allowPlaceholderZeroLeakage || heroReady;

  const bgMissingBlob = Boolean(
    showBg && sc.backgroundRef?.startsWith('blob:') && blobsLoaded && !blobUrls[sc.backgroundRef],
  );
  const heroMissingBlob = Boolean(
    showHero && heroIdleRef?.startsWith('blob:') && blobsLoaded && !blobUrls[heroIdleRef],
  );

  const bgSrc = useMemo(() => {
    if (!showBg || !sc.backgroundRef) return '';
    if (sc.backgroundRef.startsWith('preset:')) {
      return presetUrls[sc.backgroundRef] || resolvePresetAssetDataUrl(sc.backgroundRef);
    }
    return blobUrls[sc.backgroundRef] || '';
  }, [showBg, sc.backgroundRef, blobUrls, presetUrls]);

  const heroSrc = useMemo(() => {
    if (!showHero || !heroIdleRef) return '';
    if (heroIdleRef.startsWith('preset:')) {
      return presetUrls[heroIdleRef] || resolvePresetAssetDataUrl(heroIdleRef);
    }
    return blobUrls[heroIdleRef] || '';
  }, [showHero, heroIdleRef, blobUrls, presetUrls]);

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
          ? 'right-[8%] top-[22%] text-right max-w-[46%]'
          : 'left-[8%] top-[22%] text-left max-w-[46%]';

  const buttonPositionClass =
    sc.layoutPreset === 'hero-center'
      ? 'left-1/2 -translate-x-1/2 bottom-[7%]'
      : sc.layoutPreset === 'hero-bottom'
        ? 'right-[6%] bottom-[8%]'
        : sc.layoutPreset === 'hero-left'
          ? 'right-[8%] bottom-[12%]'
          : 'left-[8%] bottom-[12%]';

  const titleStyle = sc.titleStyle || 'playful';
  const resolvedFont: TitleFontId =
    sc.titleFont || (titleStyle === 'clean' ? 'onest' : 'rubik');
  const resolvedEffect: TitleEffectId =
    sc.titleEffect || (titleStyle === 'bold' ? 'outline' : 'shadow-3d');
  const useLocalBacking = resolvedEffect === 'pill-backing' || Boolean(sc.titleBacking);

  const fontClass = FONT_CLASS_MAP[resolvedFont] || FONT_CLASS_MAP.rubik;
  const textShadow =
    resolvedEffect === 'shadow-3d'
      ? '0 2px 0 rgba(20, 36, 44, 0.85), 0 4px 0 rgba(20, 36, 44, 0.55), 0 8px 16px rgba(0, 0, 0, 0.35)'
      : resolvedEffect === 'outline'
        ? '-2px -2px 0 rgba(20,36,44,0.92), 2px -2px 0 rgba(20,36,44,0.92), -2px 2px 0 rgba(20,36,44,0.92), 2px 2px 0 rgba(20,36,44,0.92), 0 5px 12px rgba(0,0,0,0.38)'
        : resolvedEffect === 'soft-shadow'
          ? '0 4px 16px rgba(15, 28, 34, 0.78)'
          : '0 2px 8px rgba(15, 28, 34, 0.45)';

  const btnBg = sc.buttonColor || '#F3C54A';
  const btnFg = sc.buttonTextColor || '#263D45';
  const btnShapeClass =
    sc.buttonSkin === 'pill'
      ? 'rounded-full'
      : sc.buttonSkin === 'chunky'
        ? 'rounded-2xl border-2 border-black/20'
        : sc.buttonSkin === 'square'
          ? 'rounded-md'
          : 'rounded-xl';

  return (
    <div className="relative aspect-video w-full rounded-2xl overflow-hidden border-2 border-[#DFE9E7] bg-[#F4F8F7] shadow-md select-none">
      {/* Static Background Layer (never dimmed globally) */}
      {showBg && (bgMissingBlob || bgImgError) ? (
        <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center bg-[#FFF3EF]">
          <div className="rounded-2xl bg-white border border-[#F28C69] px-5 py-4 shadow-sm max-w-sm">
            <AlertTriangle className="w-6 h-6 text-[#C64528] mx-auto mb-1.5" />
            <div className="text-xs font-extrabold text-[#8E351B]">
              Не удалось загрузить выбранный фон проекта
            </div>
            <div className="text-[11px] text-[#667D82] mt-1">
              Загрузи файл фона заново на этапе «2. Фон» или выбери готовый фон студии.
            </div>
          </div>
        </div>
      ) : bgSrc ? (
        <img
          src={bgSrc}
          alt="Фон стартового экрана"
          onError={() => setBgImgError(true)}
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
        {showHero && (heroMissingBlob || heroImgError) ? (
          <div className="w-full h-full rounded-2xl border-2 border-[#F28C69] bg-[#FFF3EF]/95 flex flex-col items-center justify-center p-2 text-center shadow-sm">
            <AlertTriangle className="w-5 h-5 text-[#C64528] mb-1" />
            <span className="text-[10px] font-bold text-[#8E351B] leading-tight">
              Файл героя не найден
            </span>
            <span className="text-[9px] text-[#667D82] leading-tight mt-0.5">
              Выбери снова на шаге 3
            </span>
          </div>
        ) : heroSrc ? (
          <img
            src={heroSrc}
            alt={project.runnerGame.character.name || 'Герой'}
            onError={() => setHeroImgError(true)}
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

      {/* Title & Subtitle Layer (local backing only when requested, never dimming full scene) */}
      <div className={`absolute z-20 pointer-events-none ${titlePositionClass}`}>
        <div
          className={
            useLocalBacking
              ? 'inline-block rounded-2xl bg-[#142228]/60 backdrop-blur-[2px] border border-white/25 px-4 py-2.5 shadow-md'
              : ''
          }
        >
          <div
            className={`${fontClass} leading-tight`}
            style={{
              color: sc.titleColor || (bgSrc ? '#FFFFFF' : '#263D45'),
              fontSize: `clamp(18px, ${(2.8 * (sc.titleScale || 1)).toFixed(2)}vw, ${Math.round(38 * (sc.titleScale || 1))}px)`,
              textShadow: bgSrc || useLocalBacking ? textShadow : 'none',
            }}
          >
            {sc.title || 'Название твоей игры'}
          </div>
          {sc.subtitle && (
            <div
              className="mt-1 text-xs sm:text-sm font-semibold"
              style={{
                color: bgSrc || useLocalBacking ? '#FFFFFF' : '#4C656C',
                textShadow: bgSrc || useLocalBacking ? '0 2px 8px rgba(15, 28, 34, 0.78)' : 'none',
              }}
            >
              {sc.subtitle}
            </div>
          )}
        </div>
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
          className={`px-5 py-2 sm:px-6 sm:py-2.5 font-display font-extrabold text-xs sm:text-sm inline-flex items-center gap-1.5 opacity-95 ${btnShapeClass} ${
            sc.buttonOutline ? 'ring-2 ring-white/85' : ''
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
