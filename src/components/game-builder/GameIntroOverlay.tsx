import { useCallback, useEffect, useRef, useState } from 'react';
import { Play, RotateCcw, SkipForward, Volume2, VolumeX } from 'lucide-react';
import {
  resolvePresetAssetDataUrl,
  resolvePresetAssetDataUrlAsync,
} from '../../assets/starterLibrary';
import { introVoice, type IntroVoicePlaybackState } from '../../audio/introVoiceEngine';
import { LOGICAL_STAGE_HEIGHT, LOGICAL_STAGE_WIDTH } from '../../engine/startScreenLayout';
import type { Project } from '../../types/project';
import { resolveGameIntroVisualStyle } from '../../utils/gameIntroTheme';
import { AssetBlobImage, SpriteImage } from '../common/SpriteImage';

interface GameIntroOverlayProps {
  project: Project;
  title?: string;
  text?: string;
  backgroundRef?: string;
  stageScale?: number;
  audioUrlMap?: Record<string, string>;
  voicePreviewEnabled?: boolean;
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
        className="absolute inset-0 w-full h-full object-cover object-center"
      />
    );
  }

  if (bgRef.startsWith('blob:')) {
    return (
      <AssetBlobImage
        projectId={projectId}
        assetId={bgRef.slice(5)}
        alt="Фон вступления игры"
        className="absolute inset-0 w-full h-full object-cover object-center"
      />
    );
  }

  if (presetUrl) {
    return (
      <img
        src={presetUrl}
        alt="Фон вступления игры"
        referrerPolicy="no-referrer"
        className="absolute inset-0 w-full h-full object-cover object-center"
      />
    );
  }

  return (
    <SpriteImage
      spriteKey="world-forest"
      alt="Фон вступления игры"
      className="absolute inset-0 w-full h-full object-cover object-center"
    />
  );
}

export function GameIntroOverlay({
  project,
  title,
  text,
  backgroundRef,
  stageScale: propStageScale,
  audioUrlMap,
  voicePreviewEnabled = true,
  onStartAdventure,
  onSkip,
  testId = 'game-intro-story-overlay',
}: GameIntroOverlayProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const [measuredScale, setMeasuredScale] = useState<number>(propStageScale ?? 1);
  const cfg = project.runnerGame;
  const intro = cfg.introStory;
  const level1 = cfg.levels[0];
  const resolvedBgRef =
    backgroundRef ||
    intro?.backgroundAssetId ||
    level1?.backgroundRef ||
    cfg.startScreen.backgroundRef ||
    'preset:bg:forest';

  const resolvedContrast =
    intro?.panelContrast ||
    project.missions?.['mission-03']?.lesson3?.storyPanelContrast ||
    'medium';

  const visual = resolveGameIntroVisualStyle(
    cfg.uiConfig,
    level1?.themeId || cfg.themeId || 'forest',
    resolvedContrast,
  );

  const gameLabel =
    cfg.startScreen.title?.trim() ||
    project.gameBrief.title?.trim() ||
    'Начало приключения';
  const displayTitle = (title ?? intro?.title ?? '').trim() || gameLabel;
  const displayText = (text ?? intro?.text ?? '').trim();
  const bodyText =
    displayText ||
    'Приключение вот-вот начнётся. Собери смелость и сделай первый шаг в игровой мир!';

  const resolvedAudioUrl =
    intro?.audioAssetId && audioUrlMap?.[intro.audioAssetId]
      ? audioUrlMap[intro.audioAssetId]
      : undefined;

  const voiceConfigured = Boolean(intro?.voiceEnabled && resolvedAudioUrl);
  const [voiceMuted, setVoiceMuted] = useState<boolean>(!voicePreviewEnabled);
  const [voiceState, setVoiceState] = useState<IntroVoicePlaybackState>('idle');
  const displayTitleRef = useRef(displayTitle);
  displayTitleRef.current = displayTitle;
  const bodyTextRef = useRef(bodyText);
  bodyTextRef.current = bodyText;
  const overlayStartedAudioRef = useRef(false);

  useEffect(() => {
    setVoiceMuted(!voicePreviewEnabled);
  }, [voicePreviewEnabled]);

  useEffect(() => {
    if (typeof propStageScale === 'number' && propStageScale > 0) {
      setMeasuredScale(propStageScale);
      return;
    }
    const el = rootRef.current;
    if (!el) return;
    const sync = () => {
      if (el.clientWidth > 0) {
        setMeasuredScale(el.clientWidth / LOGICAL_STAGE_WIDTH);
      }
    };
    sync();
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(sync);
      ro.observe(el);
      return () => ro.disconnect();
    }
    window.addEventListener('resize', sync);
    return () => window.removeEventListener('resize', sync);
  }, [propStageScale]);

  useEffect(() => {
    return introVoice.subscribe(setVoiceState);
  }, []);

  const triggerNarration = useCallback(() => {
    if (!voiceConfigured || !resolvedAudioUrl) return;
    overlayStartedAudioRef.current = true;
    introVoice.speak({
      title: displayTitleRef.current,
      text: bodyTextRef.current,
      voiceSource: 'audio',
      audioUrl: resolvedAudioUrl,
    });
  }, [voiceConfigured, resolvedAudioUrl]);

  // Play narration after user opened the intro screen (if voice is enabled and not muted)
  useEffect(() => {
    if (!voiceConfigured || voiceMuted || !resolvedAudioUrl) {
      if (overlayStartedAudioRef.current) {
        overlayStartedAudioRef.current = false;
        introVoice.stop();
      }
      return;
    }
    if (introVoice.isPlayingAudioUrl(resolvedAudioUrl)) {
      overlayStartedAudioRef.current = true;
      return;
    }
    triggerNarration();
  }, [voiceConfigured, voiceMuted, resolvedAudioUrl, triggerNarration]);

  // Guarantee speech stops when leaving the intro screen
  useEffect(() => {
    return () => {
      if (overlayStartedAudioRef.current) {
        overlayStartedAudioRef.current = false;
        introVoice.stop();
      }
    };
  }, []);

  const handleStartClick = () => {
    overlayStartedAudioRef.current = false;
    introVoice.stop();
    onStartAdventure();
  };

  const handleSkipClick = () => {
    overlayStartedAudioRef.current = false;
    introVoice.stop();
    onSkip();
  };

  const handleToggleVoice = () => {
    const nextMuted = !voiceMuted;
    if (nextMuted) {
      overlayStartedAudioRef.current = false;
      introVoice.stop();
    }
    setVoiceMuted(nextMuted);
  };

  const handleReplayVoice = () => {
    if (voiceMuted) {
      setVoiceMuted(false);
      return;
    }
    triggerNarration();
  };

  const stageScale =
    typeof propStageScale === 'number' && propStageScale > 0
      ? propStageScale
      : measuredScale;

  // Adaptive logical typography inside 960x540 space so stories fit cleanly with zero internal scrollbars
  const charLen = bodyText.length;
  const bodyFontSizePx = charLen > 420 ? 12 : charLen > 320 ? 13 : charLen > 230 ? 14 : 15;
  const titleFontSizePx = displayTitle.length > 34 ? 19 : 22;
  const panelWidthPx = charLen > 340 ? 748 : 700;
  const panelMaxWidthPct = charLen > 340 ? '82%' : '74%';
  const panelPaddingCss = charLen > 340 ? '14px 20px' : '16px 22px';

  return (
    <div
      ref={rootRef}
      data-testid={testId}
      role="dialog"
      aria-modal="true"
      aria-label={displayTitle}
      className="absolute inset-0 z-35 overflow-hidden select-none"
      style={{ fontFamily: visual.fontFamilyCss }}
    >
      {/* Full-stage World / Custom Backdrop */}
      <IntroBackdropLayer
        projectId={project.projectId}
        bgRef={resolvedBgRef}
      />

      {/* World-tinted Atmospheric Scrim (keeps upper world vivid, darkens lower third for crisp text) */}
      <div
        aria-hidden="true"
        className="absolute inset-0"
        style={{ background: visual.scrimGradientCss }}
      />

      {/* Subtle Ambient Light Motes in Upper Sky */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        <span
          className="absolute top-[14%] left-[14%] w-2 h-2 rounded-full animate-pulse opacity-55 blur-[0.5px]"
          style={{ backgroundColor: visual.moteColor }}
        />
        <span
          className="absolute top-[20%] right-[18%] w-2.5 h-2.5 rounded-full animate-pulse opacity-45 blur-[1px]"
          style={{ backgroundColor: visual.moteColor, animationDelay: '650ms' }}
        />
      </div>

      {/* 960x540 Scaled Logical Layer — 1:1 parity across editor preview, fullscreen, and HTML export */}
      <div
        className="pointer-events-none absolute top-0 left-0 z-10"
        style={{
          width: `${LOGICAL_STAGE_WIDTH}px`,
          height: `${LOGICAL_STAGE_HEIGHT}px`,
          transform: `scale(${stageScale})`,
          transformOrigin: 'top left',
        }}
      >
        {/* Option A: Sleek Lower Story Panel (<= 74% stage width, open world artwork above) */}
        <div
          data-testid="game-intro-story-panel"
          className="pointer-events-auto absolute left-1/2 -translate-x-1/2 backdrop-blur-md text-left"
          style={{
            bottom: '20px',
            width: `${panelWidthPx}px`,
            maxWidth: panelMaxWidthPct,
            padding: panelPaddingCss,
            background: visual.panelBgCss,
            border: visual.panelBorderCss,
            borderRadius: visual.panelRadiusCss,
            boxShadow: visual.panelShadowCss,
          }}
        >
          {/* Compact Top Row: Quiet Game Title + Optional Voice Controls */}
          <div className="flex items-center justify-between gap-3 mb-1.5">
            <div className="flex items-center gap-2 min-w-0">
              <span
                className="inline-block w-2 h-2 rounded-full shrink-0"
                style={{ backgroundColor: visual.eyebrowColor }}
                aria-hidden="true"
              />
              <span
                className="text-[11px] font-bold tracking-wide truncate"
                style={{ color: visual.eyebrowColor }}
              >
                {gameLabel}
              </span>
            </div>

            {voiceConfigured && (
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  data-testid="game-intro-voice-toggle-btn"
                  onClick={handleToggleVoice}
                  title={voiceMuted ? 'Включить озвучку' : 'Выключить озвучку'}
                  className="h-[26px] px-2.5 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer transition-opacity hover:opacity-90 whitespace-nowrap"
                  style={{
                    background: visual.skipBgCss,
                    color: visual.skipFgColor,
                    border: visual.skipBorderCss,
                  }}
                >
                  {voiceMuted ? (
                    <VolumeX className="w-3 h-3 shrink-0" />
                  ) : (
                    <Volume2 className="w-3 h-3 shrink-0" />
                  )}
                  <span>{voiceMuted ? 'Озвучка выкл.' : voiceState === 'speaking' ? 'Звучит рассказ' : 'Озвучка вкл.'}</span>
                </button>
                <button
                  type="button"
                  data-testid="game-intro-voice-replay-btn"
                  onClick={handleReplayVoice}
                  title="Повторить озвучку"
                  className="h-[26px] px-2 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer transition-opacity hover:opacity-90 whitespace-nowrap"
                  style={{
                    background: visual.skipBgCss,
                    color: visual.skipFgColor,
                    border: visual.skipBorderCss,
                  }}
                >
                  <RotateCcw className="w-3 h-3 shrink-0" />
                  <span>Повтор</span>
                </button>
              </div>
            )}
          </div>

          {/* Story Title (up to 2 lines, balanced) */}
          <div className="mb-2">
            <h3
              className="font-extrabold leading-tight tracking-tight line-clamp-2"
              style={{
                color: visual.titleColor,
                fontFamily: visual.displayFontCss,
                fontSize: `${titleFontSizePx}px`,
                textWrap: 'balance',
              }}
            >
              {displayTitle}
            </h3>
            <div
              aria-hidden="true"
              className="h-[2px] w-16 rounded-full mt-1.5"
              style={{ background: visual.dividerCss }}
            />
          </div>

          {/* Story Narrative (adaptive sizing, no internal vertical scrollbar) */}
          <p
            data-testid="game-intro-story-text"
            className="whitespace-pre-line font-medium"
            style={{
              color: visual.textColor,
              fontSize: `${bodyFontSizePx}px`,
              lineHeight: charLen > 340 ? 1.38 : 1.46,
              overflowY: 'visible',
            }}
          >
            {bodyText}
          </p>

          {/* Action Buttons */}
          <div className="flex items-center justify-end gap-2.5 mt-3">
            <button
              type="button"
              data-testid="game-intro-skip-btn"
              onClick={handleSkipClick}
              className="h-[34px] px-3.5 rounded-xl text-[12px] font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-opacity hover:opacity-90 whitespace-nowrap"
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
              onClick={handleStartClick}
              className="h-[36px] px-4.5 rounded-xl text-[13px] font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-transform hover:brightness-105 active:translate-y-[1px] whitespace-nowrap"
              style={{
                background: visual.ctaBgCss,
                color: visual.ctaFgColor,
                border: visual.ctaBorderCss,
                boxShadow: visual.ctaShadowCss,
              }}
            >
              <Play className="w-3.5 h-3.5 fill-current shrink-0" />
              <span>Начать приключение</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
