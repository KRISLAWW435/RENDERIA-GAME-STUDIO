import { useEffect, useState } from 'react';
import { Play, SkipForward, Sparkles } from 'lucide-react';
import {
  resolvePresetAssetDataUrl,
  resolvePresetAssetDataUrlAsync,
} from '../../assets/starterLibrary';
import type { Project } from '../../types/project';
import { resolveGameIntroVisualStyle } from '../../utils/gameIntroTheme';
import { AssetBlobImage, SpriteImage } from '../common/SpriteImage';

interface GameIntroOverlayProps {
  project: Project;
  title?: string;
  text?: string;
  backgroundRef?: string;
  onStartAdventure: () => void;
  onSkip: () => void;
  testId?: string;
}

function IntroBackdropLayer({
  projectId,
  bgRef,
  preloadedBlobUrl,
}: {
  projectId: string;
  bgRef: string;
  preloadedBlobUrl?: string;
}) {
  const [presetUrl, setPresetUrl] = useState<string>(() =>
    bgRef.startsWith('preset:') ? resolvePresetAssetDataUrl(bgRef) : '',
  );

  useEffect(() => {
    let active = true;
    if (!bgRef.startsWith('preset:')) {
      setPresetUrl('');
      return;
    }
    void resolvePresetAssetDataUrlAsync(bgRef)
      .then((url) => {
        if (active && url) setPresetUrl(url);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [bgRef]);

  if (preloadedBlobUrl) {
    return (
      <img
        src={preloadedBlobUrl}
        alt="Фон вступления игры"
        referrerPolicy="no-referrer"
        className="absolute inset-0 w-full h-full object-cover scale-[1.03]"
      />
    );
  }

  if (bgRef.startsWith('blob:')) {
    return (
      <AssetBlobImage
        projectId={projectId}
        assetId={bgRef.slice(5)}
        alt="Фон вступления игры"
        className="absolute inset-0 w-full h-full object-cover scale-[1.03]"
      />
    );
  }

  if (presetUrl) {
    return (
      <img
        src={presetUrl}
        alt="Фон вступления игры"
        referrerPolicy="no-referrer"
        className="absolute inset-0 w-full h-full object-cover scale-[1.03]"
      />
    );
  }

  return (
    <SpriteImage
      spriteKey="world-forest"
      alt="Фон вступления игры"
      className="absolute inset-0 w-full h-full object-cover scale-[1.03]"
    />
  );
}

export function GameIntroOverlay({
  project,
  title,
  text,
  backgroundRef,
  onStartAdventure,
  onSkip,
  testId = 'game-intro-story-overlay',
}: GameIntroOverlayProps) {
  const cfg = project.runnerGame;
  const level1 = cfg.levels[0];
  const resolvedBgRef =
    backgroundRef ||
    cfg.introStory?.backgroundAssetId ||
    level1?.backgroundRef ||
    cfg.startScreen.backgroundRef ||
    'preset:bg:forest';

  const visual = resolveGameIntroVisualStyle(
    cfg.uiConfig,
    level1?.themeId || cfg.themeId || 'forest',
  );

  const gameLabel =
    cfg.startScreen.title?.trim() ||
    project.gameBrief.title?.trim() ||
    'Начало приключения';
  const displayTitle =
    (title ?? cfg.introStory?.title ?? '').trim() || gameLabel;
  const displayText = (text ?? cfg.introStory?.text ?? '').trim();

  return (
    <div
      data-testid={testId}
      role="dialog"
      aria-modal="true"
      aria-label={displayTitle}
      className="absolute inset-0 z-35 overflow-hidden flex items-center justify-center p-3 sm:p-5 md:p-7"
      style={{ fontFamily: visual.fontFamilyCss }}
    >
      {/* Level 1 World / Custom Backdrop */}
      <IntroBackdropLayer
        projectId={project.projectId}
        bgRef={resolvedBgRef}
      />

      {/* World-tinted Atmospheric Scrim for Crisp Readability */}
      <div
        aria-hidden="true"
        className="absolute inset-0"
        style={{ background: visual.scrimGradientCss }}
      />

      {/* Subtle Ambient Light Motes (non-distracting decorative accents) */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        <span
          className="absolute top-[14%] left-[12%] w-2.5 h-2.5 rounded-full animate-pulse opacity-65 blur-[1px]"
          style={{ backgroundColor: visual.moteColor }}
        />
        <span
          className="absolute top-[22%] right-[16%] w-2 h-2 rounded-full animate-pulse opacity-55 blur-[0.5px]"
          style={{ backgroundColor: visual.moteColor, animationDelay: '450ms' }}
        />
        <span
          className="absolute bottom-[18%] left-[20%] w-2 h-2 rounded-full animate-pulse opacity-50 blur-[0.5px]"
          style={{ backgroundColor: visual.moteColor, animationDelay: '900ms' }}
        />
        <span
          className="absolute bottom-[20%] right-[14%] w-3 h-3 rounded-full animate-pulse opacity-45 blur-[1px]"
          style={{ backgroundColor: visual.moteColor, animationDelay: '1300ms' }}
        />
      </div>

      {/* Scroll-safe Cinematic Story Card */}
      <div
        className="relative z-10 w-full max-w-[580px] max-h-full overflow-y-auto backdrop-blur-md p-4 sm:p-6 md:p-7 text-left space-y-3 sm:space-y-4"
        style={{
          background: visual.panelBgCss,
          border: visual.panelBorderCss,
          borderRadius: visual.panelRadiusCss,
          boxShadow: visual.panelShadowCss,
        }}
      >
        <div
          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-extrabold tracking-wide uppercase"
          style={{
            color: visual.eyebrowColor,
            background: visual.eyebrowBgCss,
            border: visual.eyebrowBorderCss,
          }}
        >
          <Sparkles className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate max-w-[340px]">{gameLabel}</span>
        </div>

        <div className="space-y-2">
          <h3
            className="text-lg sm:text-xl md:text-2xl font-extrabold leading-tight tracking-tight"
            style={{
              color: visual.titleColor,
              fontFamily: visual.displayFontCss,
            }}
          >
            {displayTitle}
          </h3>
          <div
            aria-hidden="true"
            className="h-[2px] w-24 rounded-full"
            style={{ background: visual.dividerCss }}
          />
        </div>

        <p
          className="text-xs sm:text-sm md:text-[15px] leading-relaxed whitespace-pre-line font-medium"
          style={{ color: visual.textColor }}
        >
          {displayText ||
            'Приключение вот-вот начнётся. Собери смелость и сделай первый шаг в игровой мир!'}
        </p>

        <div className="flex flex-wrap items-center justify-end gap-2.5 pt-1 sm:pt-2">
          <button
            type="button"
            data-testid="game-intro-skip-btn"
            onClick={onSkip}
            className="min-h-[40px] px-4 py-2 rounded-xl text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-opacity hover:opacity-90 whitespace-nowrap"
            style={{
              background: visual.skipBgCss,
              color: visual.skipFgColor,
              border: visual.skipBorderCss,
            }}
          >
            <SkipForward className="w-3.5 h-3.5 shrink-0" />
            <span>Пропустить</span>
          </button>

          <button
            type="button"
            data-testid="game-intro-start-btn"
            onClick={onStartAdventure}
            className="min-h-[42px] px-5 py-2 rounded-xl text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer transition-transform hover:brightness-105 active:translate-y-[1px] whitespace-nowrap"
            style={{
              background: visual.ctaBgCss,
              color: visual.ctaFgColor,
              border: visual.ctaBorderCss,
              boxShadow: visual.ctaShadowCss,
            }}
          >
            <Play className="w-4 h-4 fill-current shrink-0" />
            <span>Начать приключение</span>
          </button>
        </div>
      </div>
    </div>
  );
}
