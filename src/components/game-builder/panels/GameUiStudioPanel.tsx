import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Coins,
  Heart,
  LayoutTemplate,
  Palette,
  RotateCcw,
  Sliders,
  Sparkles,
  Target,
} from 'lucide-react';
import { BACKGROUND_PRESETS } from '../../../assets/starterLibrary';
import type { RunnerEngineSnapshot } from '../../../engine/gameRuntime';
import {
  LOGICAL_STAGE_HEIGHT,
  LOGICAL_STAGE_WIDTH,
} from '../../../engine/startScreenLayout';
import type {
  GameUiConfig,
  GameUiHealthMode,
  GameUiLayoutPreset,
  GameUiPanelShape,
  GameUiThemeId,
  GameUiVisibility,
  Project,
} from '../../../types/project';
import {
  GAME_UI_THEMES,
  GAME_UI_THEME_SWATCHES,
  applyThemePresetPreservingSettings,
  normalizeGameUiConfig,
  resetThemeToDefaults,
  resolveGameUiTokens,
} from '../../../utils/gameUiThemes';
import { soundFx } from '../../../utils/soundFx';
import { AssetBlobImage, SpriteImage } from '../../common/SpriteImage';
import { GameUiStageOverlay, GameUiSvgIcon } from '../GameUiStageOverlay';

interface GameUiStudioPanelProps {
  project: Project;
  activeLevelIdx?: number;
  onUpdateProject: (updater: (prev: Project) => Project) => void;
}

type PreviewModeState = 'playing' | 'paused' | 'victory' | 'gameOver';

const SHAPE_OPTIONS: Array<{ id: GameUiPanelShape; label: string }> = [
  { id: 'rounded', label: 'Скруглённая' },
  { id: 'pill', label: 'Капсула' },
  { id: 'chamfer', label: 'Скос' },
  { id: 'pixel', label: 'Пиксель' },
  { id: 'sharp', label: 'Прямая' },
];

const LAYOUT_OPTIONS: Array<{ id: GameUiLayoutPreset; label: string; desc: string }> = [
  { id: 'corners', label: 'По углам', desc: 'Классика: слева жизни/цель, справа монеты/очки' },
  { id: 'top-bar', label: 'Верхняя панель', desc: 'Единая полоса HUD вверху экрана' },
  { id: 'compact-split', label: 'Компактный', desc: 'Минимум элементов, максимум обзора' },
];

const VISIBILITY_TOGGLES: Array<{ key: keyof GameUiVisibility; label: string }> = [
  { key: 'showHealth', label: 'Здоровье' },
  { key: 'showLives', label: 'Счётчик жизней' },
  { key: 'showCoins', label: 'Монеты' },
  { key: 'showScore', label: 'Очки' },
  { key: 'showGoal', label: 'Цель уровня' },
  { key: 'showTimer', label: 'Таймер' },
  { key: 'showLevelProgress', label: 'Прогресс уровня' },
  { key: 'showPauseButton', label: 'Кнопка паузы' },
];

export function GameUiStudioPanel({
  project,
  activeLevelIdx = 0,
  onUpdateProject,
}: GameUiStudioPanelProps) {
  const cfg = project.runnerGame;
  const activeLevel = cfg.levels[activeLevelIdx] ?? cfg.levels[0];
  const uiConfig = useMemo(
    () => normalizeGameUiConfig(cfg.uiConfig, cfg.themeId),
    [cfg.uiConfig, cfg.themeId],
  );

  const stageRef = useRef<HTMLDivElement>(null);
  const [stageScale, setStageScale] = useState(0.5);

  // Interactive preview simulation state
  const [previewState, setPreviewState] = useState<PreviewModeState>('playing');
  const maxLives = Math.max(1, cfg.lives || 3);
  const [simLives, setSimLives] = useState(maxLives);
  const [simCoins, setSimCoins] = useState(4);
  const [simScore, setSimScore] = useState(140);
  const [simGoalCurrent, setSimGoalCurrent] = useState(3);
  const simGoalTarget = Math.max(1, Number(activeLevel?.primaryGoal?.targetCount ?? cfg.gameRules?.goalTargetCount) || 5);

  useEffect(() => {
    setSimLives(Math.max(1, cfg.lives || 3));
  }, [cfg.lives]);

  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const syncScale = () => {
      if (el.clientWidth > 0) {
        setStageScale(el.clientWidth / LOGICAL_STAGE_WIDTH);
      }
    };
    syncScale();
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(syncScale);
      ro.observe(el);
      return () => ro.disconnect();
    }
    window.addEventListener('resize', syncScale);
    return () => window.removeEventListener('resize', syncScale);
  }, []);

  const updateUiConfig = (updater: (prev: GameUiConfig) => GameUiConfig) => {
    onUpdateProject((prev) => {
      const current = normalizeGameUiConfig(prev.runnerGame.uiConfig, prev.runnerGame.themeId);
      return {
        ...prev,
        runnerGame: {
          ...prev.runnerGame,
          uiConfig: updater(current),
        },
      };
    });
  };

  const handleSelectTheme = (themeId: GameUiThemeId) => {
    soundFx.playClick();
    updateUiConfig((current) => applyThemePresetPreservingSettings(current, themeId));
  };

  const handleResetThemeDefaults = () => {
    soundFx.playClick();
    updateUiConfig((current) => resetThemeToDefaults(current.themeId));
  };

  const bgRef = activeLevel?.backgroundRef || cfg.startScreen.backgroundRef || 'preset:bg:forest-1';
  const bgPreset = BACKGROUND_PRESETS.find((b) => b.ref === bgRef);
  const heroSpriteRef =
    cfg.character.poses.idle ||
    cfg.character.idleFrames?.[0] ||
    cfg.character.poses.runA ||
    '';

  const previewSnap: RunnerEngineSnapshot = useMemo(
    () => ({
      mode: previewState,
      gameplayMode: activeLevel?.gameplayMode || 'platformer',
      levelIndex: activeLevelIdx,
      totalLevels: Math.max(1, cfg.levels.length),
      levelName: activeLevel?.name || 'Уровень 1',
      score: simScore,
      lives: simLives,
      maxLives,
      progress: 0.62,
      collectedCount: simGoalCurrent,
      coinsCount: simCoins,
      totalCoinsCount: simCoins,
      bonusPoints: 50,
      earnedStar: simGoalCurrent >= simGoalTarget,
      bonusGoalsResults: [
        {
          label: 'Собрать монеты на маршруте',
          achieved: simCoins >= 3,
          rewardType: 'points',
          rewardPoints: 25,
        },
        {
          label: 'Пройти без потери жизней',
          achieved: simLives >= maxLives,
          rewardType: 'star',
          rewardPoints: 25,
        },
      ],
      primaryGoalLabel:
        activeLevel?.primaryGoal?.label ||
        cfg.gameRules?.primaryGoal?.label ||
        `Собрать ${simGoalTarget} предметов и дойти до портала`,
      goalType: activeLevel?.primaryGoal?.type || cfg.gameRules?.primaryGoal?.type || 'collect_and_portal',
      goalCurrent: simGoalCurrent,
      goalTarget: simGoalTarget,
      goalAchieved: simGoalCurrent >= simGoalTarget,
      timeRemaining: (cfg.gameRules?.timerMode && cfg.gameRules.timerMode !== 'off') || previewState === 'playing' ? 38 : null,
      timeElapsed: 19,
      timeUp: false,
      levelCompleteReason:
        previewState === 'victory' ? 'Все испытания уровня успешно выполнены!' : '',
    }),
    [
      previewState,
      activeLevel,
      activeLevelIdx,
      cfg.levels.length,
      cfg.gameRules,
      simScore,
      simLives,
      maxLives,
      simGoalCurrent,
      simCoins,
      simGoalTarget,
    ],
  );

  const swatches = GAME_UI_THEME_SWATCHES[uiConfig.themeId];

  return (
    <div className="space-y-5" data-testid="game-ui-studio-panel">
      {/* Header + Reset */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display font-extrabold text-lg sm:text-xl text-[#263D45] flex items-center gap-2">
            <Palette className="w-5 h-5 text-[#20B5A7]" />
            <span>Интерфейс игры (HUD и экраны состояний)</span>
          </h2>
          <p className="text-xs text-[#667D82] mt-0.5">
            Выбери стиль интерфейса и настрой детали: оформление автоматически применится и к тесту, и к экспорту HTML.
          </p>
        </div>

        <button
          type="button"
          onClick={handleResetThemeDefaults}
          data-testid="reset-ui-theme-btn"
          className="min-h-[38px] px-3.5 py-1.5 rounded-xl border border-[#DFE9E7] bg-white hover:bg-[#F4F8F7] hover:border-[#20B5A7] text-[#263D45] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
        >
          <RotateCcw className="w-3.5 h-3.5 text-[#168E86]" />
          <span>Вернуть настройки темы</span>
        </button>
      </div>

      {/* Step 1: Theme Library (6 distinct themes) */}
      <div className="space-y-2.5">
        <div className="text-xs font-extrabold uppercase tracking-wider text-[#4C656C]">
          1. Библиотека готовых тем (6 стилей)
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {GAME_UI_THEMES.map((theme) => {
            const active = uiConfig.themeId === theme.id;
            const specimenConfig = normalizeGameUiConfig({
              themeId: theme.id,
              primaryColor: theme.defaultPrimaryColor,
              accentColor: theme.defaultAccentColor,
              panelShape: theme.defaultPanelShape,
              panelOpacity: theme.defaultPanelOpacity,
            });
            const specimenTokens = resolveGameUiTokens(specimenConfig);

            return (
              <button
                key={theme.id}
                type="button"
                data-testid={`ui-theme-card-${theme.id}`}
                onClick={() => handleSelectTheme(theme.id)}
                className={`text-left rounded-2xl border-2 p-3 transition-all cursor-pointer flex flex-col gap-2.5 ${
                  active
                    ? 'border-[#20B5A7] bg-[#EAF8F6]/70 shadow-sm'
                    : 'border-[#DFE9E7] bg-white hover:border-[#9FDAD3]'
                }`}
              >
                {/* Miniature visual HUD specimen */}
                <div
                  className="w-full rounded-xl px-2.5 py-2 flex items-center justify-between gap-2"
                  style={{
                    backgroundColor: specimenTokens.panelBg,
                    color: specimenTokens.panelText,
                    border: `2px solid ${specimenTokens.borderColor}`,
                    borderRadius: specimenTokens.radiusPx,
                    clipPath: specimenTokens.clipPathCss,
                    boxShadow: specimenTokens.panelShadowCss,
                    fontFamily: theme.fontFamilyCss,
                  }}
                >
                  <div className="flex items-center gap-1">
                    <span className="w-4 h-4 inline-flex">
                      <GameUiSvgIcon themeId={theme.id} kind="heart-full" tokens={specimenTokens} />
                    </span>
                    <span className="w-4 h-4 inline-flex">
                      <GameUiSvgIcon themeId={theme.id} kind="heart-full" tokens={specimenTokens} />
                    </span>
                    <span className="w-4 h-4 inline-flex opacity-45">
                      <GameUiSvgIcon themeId={theme.id} kind="heart-empty" tokens={specimenTokens} />
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 text-xs font-extrabold">
                    <span className="w-4 h-4 inline-flex">
                      <GameUiSvgIcon themeId={theme.id} kind="coin" tokens={specimenTokens} />
                    </span>
                    <span>12</span>
                    <span
                      className="ml-1 px-1.5 py-0.5 text-[10px] font-extrabold"
                      style={{
                        backgroundColor: specimenTokens.accentColor,
                        color: specimenTokens.accentText,
                        borderRadius: theme.defaultPanelShape === 'pixel' ? '0px' : '6px',
                      }}
                    >
                      II
                    </span>
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-display font-extrabold text-sm text-[#263D45]">
                      {theme.name}
                    </span>
                    <span className="text-[11px] font-bold text-[#168E86]">
                      {active ? '✓ Выбрана' : theme.tagline}
                    </span>
                  </div>
                  <p className="text-[11px] text-[#667D82] mt-0.5 leading-snug">
                    {theme.description}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Split: Interactive Preview (Left/Top) + Customization Controls (Right) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        {/* Interactive Preview Stage */}
        <div className="xl:col-span-7 bg-white rounded-3xl border border-[#DFE9E7] p-3.5 sm:p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-extrabold text-[#263D45]">
              2. Интерактивный предпросмотр 16:9
            </span>
            <div className="inline-flex rounded-xl border border-[#DFE9E7] bg-[#F4F8F7] p-0.5 gap-0.5 flex-wrap">
              {(
                [
                  { id: 'playing', label: 'Игра' },
                  { id: 'paused', label: 'Пауза' },
                  { id: 'victory', label: 'Победа' },
                  { id: 'gameOver', label: 'Поражение' },
                ] as Array<{ id: PreviewModeState; label: string }>
              ).map((st) => (
                <button
                  key={st.id}
                  type="button"
                  data-testid={`ui-preview-state-${st.id}`}
                  onClick={() => {
                    soundFx.playClick();
                    setPreviewState(st.id);
                  }}
                  className={`px-2.5 py-1 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                    previewState === st.id
                      ? 'bg-[#20B5A7] text-white shadow-xs'
                      : 'text-[#667D82] hover:text-[#263D45]'
                  }`}
                >
                  {st.label}
                </button>
              ))}
            </div>
          </div>

          {/* 16:9 Stage matching real game coordinate space 960x540 */}
          <div
            ref={stageRef}
            className="relative aspect-video w-full rounded-2xl overflow-hidden border-2 border-[#DFE9E7] bg-[#1D2D34] shadow-md select-none"
          >
            {/* World Background */}
            {bgRef ? (
              bgRef.startsWith('blob:') ? (
                <AssetBlobImage
                  projectId={project.projectId}
                  assetId={bgRef.slice(5)}
                  alt="Фон игры"
                  className="absolute inset-0 w-full h-full object-cover"
                />
              ) : (
                <SpriteImage
                  spriteKey={bgRef}
                  alt="Фон игры"
                  className="absolute inset-0 w-full h-full object-cover"
                />
              )
            ) : (
              <div className="absolute inset-0 bg-gradient-to-b from-[#316B7A] to-[#1D3E48]" />
            )}

            {/* Simple Platformer Ground Horizon for Authentic HUD Contrast Check */}
            <div
              className="absolute left-0 right-0 bottom-0 h-[18%]"
              style={{
                backgroundColor: activeLevel?.groundColor || bgPreset?.groundColor || '#3E6B48',
                borderTop: `5px solid ${activeLevel?.groundAccentColor || bgPreset?.groundAccentColor || '#66B05E'}`,
              }}
            />

            {/* Hero Sprite Standing on Ground */}
            {heroSpriteRef && (
              <div className="absolute left-[14%] bottom-[17%] w-[13%] h-[28%] flex items-end justify-center pointer-events-none">
                {heroSpriteRef.startsWith('blob:') ? (
                  <AssetBlobImage
                    projectId={project.projectId}
                    assetId={heroSpriteRef.slice(5)}
                    alt={cfg.character.name || 'Герой'}
                    className="max-w-full max-h-full object-contain drop-shadow-[0_6px_8px_rgba(0,0,0,0.35)]"
                  />
                ) : (
                  <SpriteImage
                    spriteKey={heroSpriteRef}
                    alt={cfg.character.name || 'Герой'}
                    className="max-w-full max-h-full object-contain drop-shadow-[0_6px_8px_rgba(0,0,0,0.35)]"
                  />
                )}
              </div>
            )}

            {/* Unified Themed HUD & Overlays */}
            <GameUiStageOverlay
              uiConfig={uiConfig}
              snap={previewSnap}
              stageScale={stageScale}
              previewAllowNextOnVictory
              onTogglePause={() => {
                soundFx.playClick();
                setPreviewState((s) => (s === 'paused' ? 'playing' : 'paused'));
              }}
              onContinue={() => {
                soundFx.playClick();
                setPreviewState('playing');
              }}
              onRestartLevel={() => {
                soundFx.playClick();
                setSimLives(maxLives);
                setSimCoins(0);
                setSimScore(0);
                setSimGoalCurrent(0);
                setPreviewState('playing');
              }}
              onNextLevel={() => {
                soundFx.playSuccess();
                setSimGoalCurrent(0);
                setPreviewState('playing');
              }}
              onRestartGame={() => {
                soundFx.playClick();
                setSimLives(maxLives);
                setSimCoins(0);
                setSimScore(0);
                setSimGoalCurrent(0);
                setPreviewState('playing');
              }}
              onReturnToMenu={() => {
                soundFx.playClick();
                setPreviewState('playing');
              }}
            />
          </div>

          {/* Interactive Live Animation Triggers */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <span className="text-[11px] font-bold text-[#667D82]">
              Проверь живые реакции интерфейса:
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  soundFx.playReward();
                  setPreviewState('playing');
                  setSimCoins((c) => c + 1);
                  setSimScore((s) => s + 10);
                  setSimGoalCurrent((g) => Math.min(simGoalTarget, g + 1));
                }}
                className="min-h-[32px] px-2.5 py-1 rounded-xl bg-[#FFF8E1] hover:bg-[#FDE68A] border border-[#F3C54A] text-[#785106] text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer"
              >
                <Coins className="w-3.5 h-3.5" />
                <span>+1 монета</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  soundFx.playClick();
                  setPreviewState('playing');
                  setSimLives((l) => {
                    const next = Math.max(0, l - 1);
                    if (next === 0) setPreviewState('gameOver');
                    return next;
                  });
                }}
                className="min-h-[32px] px-2.5 py-1 rounded-xl bg-[#FFF1F2] hover:bg-[#FFE4E6] border border-[#FDA4AF] text-[#9F1239] text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer"
              >
                <Heart className="w-3.5 h-3.5" />
                <span>-1 жизнь</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  soundFx.playSuccess();
                  setPreviewState('playing');
                  setSimLives((l) => Math.min(maxLives, l + 1));
                }}
                className="min-h-[32px] px-2.5 py-1 rounded-xl bg-[#ECFDF5] hover:bg-[#D1FAE5] border border-[#6EE7B7] text-[#065F46] text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>+1 жизнь</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  soundFx.playSuccess();
                  setPreviewState('playing');
                  setSimGoalCurrent(simGoalTarget);
                }}
                className="min-h-[32px] px-2.5 py-1 rounded-xl bg-[#EAF8F6] hover:bg-[#D1F2ED] border border-[#20B5A7]/50 text-[#116E67] text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer"
              >
                <Target className="w-3.5 h-3.5" />
                <span>Цель 100%</span>
              </button>
            </div>
          </div>
        </div>

        {/* Customization Controls */}
        <div className="xl:col-span-5 bg-white rounded-3xl border border-[#DFE9E7] p-4 space-y-4">
          <div className="text-xs font-extrabold uppercase tracking-wider text-[#4C656C] flex items-center gap-1.5">
            <Sliders className="w-4 h-4 text-[#20B5A7]" />
            <span>3. Настройка элементов HUD</span>
          </div>

          {/* Primary & Accent Colors */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <div className="text-xs font-bold text-[#263D45]">Основной цвет панелей</div>
              <div className="flex flex-wrap items-center gap-1.5">
                {swatches.primary.map((hex) => {
                  const selected = uiConfig.primaryColor.toUpperCase() === hex.toUpperCase();
                  return (
                    <button
                      key={hex}
                      type="button"
                      aria-label={`Основной цвет ${hex}`}
                      onClick={() =>
                        updateUiConfig((c) => ({ ...c, primaryColor: hex }))
                      }
                      style={{ backgroundColor: hex }}
                      className={`w-7 h-7 rounded-full border-2 cursor-pointer transition-transform ${
                        selected
                          ? 'border-[#20B5A7] scale-110 ring-2 ring-[#20B5A7]/30'
                          : 'border-[#CBD5E1]'
                      }`}
                    />
                  );
                })}
                <input
                  type="color"
                  aria-label="Свой основной цвет"
                  value={uiConfig.primaryColor}
                  onChange={(e) =>
                    updateUiConfig((c) => ({ ...c, primaryColor: e.target.value }))
                  }
                  className="w-7 h-7 rounded-lg border border-[#DFE9E7] cursor-pointer p-0 bg-transparent"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="text-xs font-bold text-[#263D45]">Акцентный цвет</div>
              <div className="flex flex-wrap items-center gap-1.5">
                {swatches.accent.map((hex) => {
                  const selected = uiConfig.accentColor.toUpperCase() === hex.toUpperCase();
                  return (
                    <button
                      key={hex}
                      type="button"
                      aria-label={`Акцентный цвет ${hex}`}
                      onClick={() =>
                        updateUiConfig((c) => ({ ...c, accentColor: hex }))
                      }
                      style={{ backgroundColor: hex }}
                      className={`w-7 h-7 rounded-full border-2 cursor-pointer transition-transform ${
                        selected
                          ? 'border-[#263D45] scale-110 ring-2 ring-[#20B5A7]/30'
                          : 'border-[#CBD5E1]'
                      }`}
                    />
                  );
                })}
                <input
                  type="color"
                  aria-label="Свой акцентный цвет"
                  value={uiConfig.accentColor}
                  onChange={(e) =>
                    updateUiConfig((c) => ({ ...c, accentColor: e.target.value }))
                  }
                  className="w-7 h-7 rounded-lg border border-[#DFE9E7] cursor-pointer p-0 bg-transparent"
                />
              </div>
            </div>
          </div>

          {/* Panel Shape */}
          <div className="space-y-1.5">
            <div className="text-xs font-bold text-[#263D45]">Форма панелей</div>
            <div className="flex flex-wrap gap-1.5">
              {SHAPE_OPTIONS.map((sh) => (
                <button
                  key={sh.id}
                  type="button"
                  onClick={() => {
                    soundFx.playClick();
                    updateUiConfig((c) => ({ ...c, panelShape: sh.id }));
                  }}
                  className={`min-h-[34px] px-2.5 rounded-xl border text-[11px] font-bold cursor-pointer whitespace-nowrap ${
                    uiConfig.panelShape === sh.id
                      ? 'bg-[#20B5A7] border-[#20B5A7] text-white'
                      : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#263D45] hover:border-[#20B5A7]'
                  }`}
                >
                  {sh.label}
                </button>
              ))}
            </div>
          </div>

          {/* HUD Layout & Health Mode */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <div className="text-xs font-bold text-[#263D45] flex items-center gap-1">
                <LayoutTemplate className="w-3.5 h-3.5 text-[#168E86]" />
                <span>Расположение HUD</span>
              </div>
              <div className="space-y-1">
                {LAYOUT_OPTIONS.map((lay) => (
                  <button
                    key={lay.id}
                    type="button"
                    onClick={() => {
                      soundFx.playClick();
                      updateUiConfig((c) => ({ ...c, hudLayout: lay.id }));
                    }}
                    className={`w-full text-left px-2.5 py-1.5 rounded-xl border text-xs cursor-pointer ${
                      uiConfig.hudLayout === lay.id
                        ? 'bg-[#EAF8F6] border-[#20B5A7] text-[#116E67]'
                        : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#263D45]'
                    }`}
                  >
                    <div className="font-extrabold">{lay.label}</div>
                    <div className="text-[10px] opacity-80 leading-tight">{lay.desc}</div>
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2.5">
              <div className="space-y-1.5">
                <div className="text-xs font-bold text-[#263D45]">Вид здоровья</div>
                <div className="grid grid-cols-2 gap-1.5">
                  {(
                    [
                      { id: 'hearts', label: 'Сердечки' },
                      { id: 'bar', label: 'Полоса HP' },
                    ] as Array<{ id: GameUiHealthMode; label: string }>
                  ).map((hm) => (
                    <button
                      key={hm.id}
                      type="button"
                      onClick={() => {
                        soundFx.playClick();
                        updateUiConfig((c) => ({ ...c, healthMode: hm.id }));
                      }}
                      className={`min-h-[34px] px-2 rounded-xl border text-xs font-bold cursor-pointer ${
                        uiConfig.healthMode === hm.id
                          ? 'bg-[#20B5A7] border-[#20B5A7] text-white'
                          : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#263D45]'
                      }`}
                    >
                      {hm.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Scales & Opacity */}
              <label className="block text-xs">
                <div className="flex justify-between font-bold text-[#263D45] tabular-nums mb-0.5">
                  <span>Размер HUD</span>
                  <span>{Math.round(uiConfig.hudScale * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={80}
                  max={125}
                  value={Math.round(uiConfig.hudScale * 100)}
                  onChange={(e) =>
                    updateUiConfig((c) => ({ ...c, hudScale: Number(e.target.value) / 100 }))
                  }
                  className="w-full accent-[#20B5A7]"
                />
              </label>

              <label className="block text-xs">
                <div className="flex justify-between font-bold text-[#263D45] tabular-nums mb-0.5">
                  <span>Размер иконок</span>
                  <span>{Math.round(uiConfig.iconScale * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={80}
                  max={135}
                  value={Math.round(uiConfig.iconScale * 100)}
                  onChange={(e) =>
                    updateUiConfig((c) => ({ ...c, iconScale: Number(e.target.value) / 100 }))
                  }
                  className="w-full accent-[#20B5A7]"
                />
              </label>

              <label className="block text-xs">
                <div className="flex justify-between font-bold text-[#263D45] tabular-nums mb-0.5">
                  <span>Прозрачность панелей</span>
                  <span>{Math.round(uiConfig.panelOpacity * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={65}
                  max={98}
                  value={Math.round(uiConfig.panelOpacity * 100)}
                  onChange={(e) =>
                    updateUiConfig((c) => ({
                      ...c,
                      panelOpacity: Number(e.target.value) / 100,
                    }))
                  }
                  className="w-full accent-[#20B5A7]"
                />
              </label>
            </div>
          </div>

          {/* Element Visibility Toggles */}
          <div className="space-y-1.5 pt-1 border-t border-[#EDF3F2]">
            <div className="text-xs font-bold text-[#263D45]">Показывать в игре</div>
            <div className="grid grid-cols-2 gap-1.5">
              {VISIBILITY_TOGGLES.map((vt) => {
                const checked = uiConfig.visibility[vt.key];
                return (
                  <label
                    key={vt.key}
                    className={`px-2.5 py-1.5 rounded-xl border text-xs font-bold flex items-center gap-2 cursor-pointer transition-colors ${
                      checked
                        ? 'bg-[#F4FBF9] border-[#A7E3DA] text-[#116E67]'
                        : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#667D82]'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) =>
                        updateUiConfig((c) => ({
                          ...c,
                          visibility: {
                            ...c.visibility,
                            [vt.key]: e.target.checked,
                          },
                        }))
                      }
                      className="accent-[#20B5A7] rounded"
                    />
                    <span className="truncate">{vt.label}</span>
                  </label>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
