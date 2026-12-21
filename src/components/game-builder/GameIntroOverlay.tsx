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
import { sanitizeIntroStoryText } from '../../utils/heroPromptBuilder';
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
  const resolvedStoryThemeId =
    intro?.storyThemeId ||
    project.missions?.['mission-03']?.lesson3?.storyThemeId;
  const resolvedPanelPosition =
    intro?.panelPosition ||
    project.missions?.['mission-03']?.lesson3?.storyPanelPosition ||
    'center';

  const visual = resolveGameIntroVisualStyle(
    cfg.uiConfig,
    level1?.themeId || cfg.themeId || 'forest',
    resolvedContrast,
    resolvedStoryThemeId,
    resolvedPanelPosition,
  );

  const gameLabel =
    cfg.startScreen.title?.trim() ||
    project.gameBrief.title?.trim() ||
    'Начало приключения';
  const displayTitle = (title ?? intro?.title ?? '').trim() || gameLabel;
  const displayText = sanitizeIntroStoryText((text ?? intro?.text ?? '').trim());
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
  const [typedCount, setTypedCount] = useState<number>(() => bodyText.length);
  const [isTyping, setIsTyping] = useState<boolean>(false);
  const typeTimerRef = useRef<number | null>(null);

  const stopTypewriter = useCallback((revealAll: boolean) => {
    if (typeTimerRef.current !== null) {
      window.clearTimeout(typeTimerRef.current);
      typeTimerRef.current = null;
    }
    setIsTyping(false);
    if (revealAll) setTypedCount(bodyTextRef.current.length);
  }, []);

  useEffect(() => {
    if (typeTimerRef.current !== null) {
      window.clearTimeout(typeTimerRef.current);
      typeTimerRef.current = null;
    }
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (!bodyText || reduced) {
      setTypedCount(bodyText.length);
      setIsTyping(false);
      return;
    }
    let idx = 0;
    setTypedCount(0);
    setIsTyping(true);
    const step = () => {
      idx += 1;
      setTypedCount(idx);
      if (idx >= bodyText.length) {
        typeTimerRef.current = null;
        setIsTyping(false);
        return;
      }
      const ch = bodyText[idx - 1];
      const nextCh = bodyText[idx];
      const isSentenceEnd =
        (ch === '.' || ch === '!' || ch === '?') && (nextCh === ' ' || nextCh === '\n');
      const isComma = (ch === ',' || ch === ';' || ch === ':' || ch === '—') && nextCh === ' ';
      const delay = isSentenceEnd ? 115 : isComma ? 60 : 28;
      typeTimerRef.current = window.setTimeout(step, delay);
    };
    typeTimerRef.current = window.setTimeout(step, 120);
    return () => {
      if (typeTimerRef.current !== null) {
        window.clearTimeout(typeTimerRef.current);
        typeTimerRef.current = null;
      }
    };
  }, [bodyText]);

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
    stopTypewriter(true);
    overlayStartedAudioRef.current = false;
    introVoice.stop();
    onStartAdventure();
  };

  const handleSkipClick = () => {
    stopTypewriter(true);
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
  const isLeftPanel = visual.panelPosition === 'left';
  const charLen = bodyText.length;
  const bodyFontSizePx = isLeftPanel
    ? charLen > 320
      ? 12.5
      : charLen > 230
        ? 13.5
        : 14.5
    : charLen > 420
      ? 12
      : charLen > 320
        ? 13
        : charLen > 230
          ? 14
          : 15;
  const titleFontSizePx = displayTitle.length > 34 ? 19 : 22;
  const panelWidthPx = isLeftPanel
    ? charLen > 340
      ? 540
      : 500
    : charLen > 340
      ? 748
      : 700;
  const panelMaxWidthPct = isLeftPanel ? '58%' : charLen > 340 ? '82%' : '74%';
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

      {/* World-tinted Atmospheric Scrim (keeps upper/right world vivid, darkens story zone for crisp text) */}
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
        <div
          data-testid="game-intro-story-panel"
          data-story-theme={visual.storyThemeId}
          data-panel-position={visual.panelPosition}
          className={`pointer-events-auto absolute backdrop-blur-md text-left overflow-hidden ${
            isLeftPanel ? '' : 'left-1/2 -translate-x-1/2'
          }`}
          style={{
            ...(isLeftPanel ? { left: '36px', bottom: '22px' } : { bottom: '20px' }),
            width: `${panelWidthPx}px`,
            maxWidth: panelMaxWidthPct,
            padding: visual.hasLeftSpineAccent
              ? charLen > 340
                ? '14px 20px 14px 26px'
                : '16px 22px 16px 28px'
              : panelPaddingCss,
            background: visual.panelBgCss,
            border: visual.panelBorderCss,
            ...(visual.panelLeftBorderCss ? { borderLeft: visual.panelLeftBorderCss } : {}),
            borderRadius: visual.panelRadiusCss,
            ...(visual.panelClipPathCss !== 'none' ? { clipPath: visual.panelClipPathCss } : {}),
            boxShadow: visual.panelShadowCss,
          }}
        >
          {/* Surface Pattern Overlay */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{
              backgroundImage: visual.panelPatternCss,
              backgroundSize: visual.panelPatternSizeCss,
              borderRadius: 'inherit',
            }}
          />

          {/* Theme decorative inner frame */}
          {visual.panelClipPathCss === 'none' && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-[5px]"
              style={{
                border: visual.panelInnerBorderCss,
                borderRadius: `calc(${visual.panelRadiusCss} - 4px)`,
                opacity: visual.decorationKind === 'cartoon' ? 0.65 : 0.85,
              }}
            />
          )}

          {/* Storybook left spine ribbon */}
          {visual.hasLeftSpineAccent && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute left-[11px] top-[14px] bottom-[14px] w-[4px] rounded-full opacity-85"
              style={{ background: visual.accentColor }}
            />
          )}

          {/* Theme corner ornaments */}
          {visual.decorationKind === 'scifi' && (
            <>
              <svg aria-hidden="true" className="pointer-events-none absolute top-0 left-0" width="18" height="18" viewBox="0 0 18 18">
                <line x1="0" y1="16.5" x2="16.5" y2="0" stroke={visual.accentColor} strokeWidth="3" />
              </svg>
              <svg aria-hidden="true" className="pointer-events-none absolute top-0 right-0" width="18" height="18" viewBox="0 0 18 18">
                <line x1="1.5" y1="0" x2="18" y2="16.5" stroke={visual.accentColor} strokeWidth="3" />
              </svg>
              <svg aria-hidden="true" className="pointer-events-none absolute bottom-0 right-0" width="18" height="18" viewBox="0 0 18 18">
                <line x1="18" y1="1.5" x2="1.5" y2="18" stroke={visual.accentColor} strokeWidth="3" />
              </svg>
              <svg aria-hidden="true" className="pointer-events-none absolute bottom-0 left-0" width="18" height="18" viewBox="0 0 18 18">
                <line x1="0" y1="1.5" x2="16.5" y2="18" stroke={visual.accentColor} strokeWidth="3" />
              </svg>
              <span
                aria-hidden="true"
                className="pointer-events-none absolute top-2.5 left-4 w-3 h-3 border-t-2 border-l-2 opacity-80"
                style={{ borderColor: visual.accentColor }}
              />
              <span
                aria-hidden="true"
                className="pointer-events-none absolute bottom-2.5 right-4 w-3 h-3 border-b-2 border-r-2 opacity-80"
                style={{ borderColor: visual.accentColor }}
              />
            </>
          )}
          {visual.decorationKind === 'retro' && (
            <>
              <span
                aria-hidden="true"
                className="pointer-events-none absolute top-1.5 left-1.5 w-1.5 h-1.5"
                style={{ backgroundColor: visual.accentColor }}
              />
              <span
                aria-hidden="true"
                className="pointer-events-none absolute top-1.5 right-1.5 w-1.5 h-1.5"
                style={{ backgroundColor: visual.accentColor }}
              />
              <span
                aria-hidden="true"
                className="pointer-events-none absolute bottom-1.5 left-1.5 w-1.5 h-1.5"
                style={{ backgroundColor: visual.accentColor }}
              />
              <span
                aria-hidden="true"
                className="pointer-events-none absolute bottom-1.5 right-1.5 w-1.5 h-1.5"
                style={{ backgroundColor: visual.accentColor }}
              />
            </>
          )}
          {visual.decorationKind === 'storybook' && (
            <>
              <span
                aria-hidden="true"
                className="pointer-events-none absolute top-2.5 right-3.5 text-[11px] leading-none opacity-85"
                style={{ color: visual.accentColor }}
              >
                ✦
              </span>
              <span
                aria-hidden="true"
                className="pointer-events-none absolute bottom-2.5 left-5 text-[10px] leading-none opacity-65"
                style={{ color: visual.accentColor }}
              >
                ✦
              </span>
            </>
          )}
          {visual.decorationKind === 'magic' && (
            <span
              aria-hidden="true"
              className="pointer-events-none absolute top-2.5 right-4 text-[12px] leading-none tracking-widest opacity-85"
              style={{ color: visual.accentColor }}
            >
              ✦✧
            </span>
          )}
          {visual.decorationKind === 'cartoon' && (
            <span
              aria-hidden="true"
              className="pointer-events-none absolute top-2 left-8 right-8 h-[3px] rounded-full opacity-35"
              style={{ backgroundColor: visual.isLightUi ? '#FFFFFF' : visual.accentColor }}
            />
          )}
          {visual.decorationKind === 'mystery' && (
            <span
              aria-hidden="true"
              className="pointer-events-none absolute top-2.5 right-3.5 text-[10px] leading-none opacity-75"
              style={{ color: visual.accentColor }}
            >
              ◆
            </span>
          )}

          {/* Compact Top Row: Quiet Game Title + Optional Voice Controls */}
          <div className="relative flex items-center justify-between gap-3 mb-1.5">
            <div className="flex items-center gap-2 min-w-0">
              <span
                className="inline-block w-2 h-2 shrink-0"
                style={{
                  backgroundColor: visual.eyebrowColor,
                  borderRadius:
                    visual.decorationKind === 'retro' || visual.decorationKind === 'scifi'
                      ? '1px'
                      : '9999px',
                  transform: visual.decorationKind === 'mystery' ? 'rotate(45deg)' : undefined,
                }}
                aria-hidden="true"
              />
              <span
                className="text-[11px] font-bold truncate"
                style={{
                  color: visual.eyebrowColor,
                  letterSpacing: visual.eyebrowLetterSpacingCss,
                  textTransform: visual.eyebrowTextTransformCss,
                }}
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
                  className="h-[26px] px-2.5 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer transition-opacity hover:opacity-90 whitespace-nowrap"
                  style={{
                    background: visual.skipBgCss,
                    color: visual.skipFgColor,
                    border: visual.skipBorderCss,
                    borderRadius: visual.ctaRadiusCss,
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
                  className="h-[26px] px-2 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer transition-opacity hover:opacity-90 whitespace-nowrap"
                  style={{
                    background: visual.skipBgCss,
                    color: visual.skipFgColor,
                    border: visual.skipBorderCss,
                    borderRadius: visual.ctaRadiusCss,
                  }}
                >
                  <RotateCcw className="w-3 h-3 shrink-0" />
                  <span>Повтор</span>
                </button>
              </div>
            )}
          </div>

          {/* Story Title (up to 2 lines, balanced) */}
          <div className="relative mb-2">
            <h3
              className="font-extrabold leading-tight line-clamp-2"
              style={{
                color: visual.titleColor,
                fontFamily: visual.displayFontCss,
                fontSize: `${titleFontSizePx}px`,
                letterSpacing: visual.titleLetterSpacingCss,
                fontStyle: visual.titleFontStyleCss,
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

          {/* Story Narrative (moderate typewriter effect with reserved height so panel never jumps) */}
          <p
            data-testid="game-intro-story-text"
            onClick={() => {
              if (isTyping) stopTypewriter(true);
            }}
            title={isTyping ? 'Нажми, чтобы показать весь текст сразу' : undefined}
            className={`relative whitespace-pre-line font-medium ${isTyping ? 'cursor-pointer' : ''}`}
            style={{
              color: visual.textColor,
              fontSize: `${bodyFontSizePx}px`,
              lineHeight: charLen > 340 ? 1.38 : 1.46,
              overflowY: 'visible',
            }}
          >
            <span className="invisible" aria-hidden="true">
              {bodyText}
            </span>
            <span className="absolute inset-0">
              {bodyText.slice(0, typedCount)}
              {isTyping && (
                <span
                  aria-hidden="true"
                  className="inline-block w-[2px] h-[0.95em] ml-[1px] align-[-0.12em] rounded-full animate-pulse"
                  style={{ backgroundColor: visual.accentColor }}
                />
              )}
            </span>
          </p>

          {/* Action Buttons */}
          <div className="relative flex items-center justify-end gap-2.5 mt-3">
            <button
              type="button"
              data-testid="game-intro-skip-btn"
              onClick={handleSkipClick}
              className="h-[34px] px-3.5 text-[12px] font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-opacity hover:opacity-90 whitespace-nowrap"
              style={{
                background: visual.skipBgCss,
                color: visual.skipFgColor,
                border: visual.skipBorderCss,
                borderRadius: visual.ctaRadiusCss,
              }}
            >
              <SkipForward className="w-3.5 h-3.5 shrink-0" />
              <span>Пропустить</span>
            </button>

            <button
              type="button"
              data-testid="game-intro-start-btn"
              onClick={handleStartClick}
              className="h-[36px] px-4.5 text-[13px] font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-transform hover:brightness-105 active:translate-y-[1px] whitespace-nowrap"
              style={{
                background: visual.ctaBgCss,
                color: visual.ctaFgColor,
                border: visual.ctaBorderCss,
                boxShadow: visual.ctaShadowCss,
                borderRadius: visual.ctaRadiusCss,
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
