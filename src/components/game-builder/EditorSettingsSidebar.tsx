import { useRef, useState, type ReactNode, type RefObject } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Heart,
  Image as ImageIcon,
  Maximize2,
  Minus,
  Palette,
  Plus,
  RotateCcw,
  ShieldCheck,
  Target,
  Trash2,
  Trophy,
  Upload,
  User,
} from 'lucide-react';
import { createDefaultGameRules, migrateGameRulesToV5, primaryGoalToLegacyTemplate } from '../../storage/projectFactory';
import type {
  GameRulesConfig,
  GameUiConfig,
  GameUiThemeId,
  GameUiVisibility,
  LevelBackgroundContrast,
  PlatformerDifficultyPreset,
  PrimaryGoalConfig,
  Project,
  RunnerLevelConfig,
  TilemapLevelData,
  TimerMode,
} from '../../types/project';
import {
  GAME_UI_THEMES,
  applyThemePresetPreservingSettings,
  normalizeGameUiConfig,
} from '../../utils/gameUiThemes';
import { HERO_LIMITS } from '../../utils/heroConfig';
import { describeLevelGoalForChild } from '../../utils/lesson2MarkQuests';
import { analyzeTilemapShrink } from '../../utils/lesson3Prompts';
import { PLATFORMER_PRESETS } from '../../utils/platformerPassability';
import { soundFx } from '../../utils/soundFx';
import { MissionConstructorPanel } from './MissionConstructorPanel';

export type EditorSettingsSectionId = 'rules' | 'goal' | 'map' | 'hud' | 'background' | 'hero';

export interface CustomBgEntry {
  ref: string;
  label: string;
  isPanorama: boolean;
}

export interface PresetBgEntry {
  ref: string;
  title: string;
  groundColor: string;
  groundAccentColor: string;
}

interface EditorSettingsSidebarProps {
  project: Project;
  level: RunnerLevelConfig;
  levelIndex: number;
  tilemap: TilemapLevelData;
  minLevelCols: number;
  maxLevelCols: number;
  canResizeMap: boolean;
  simplifiedLesson2: boolean;
  showAllWorlds: boolean;
  currentWorldName: string;
  bgRef: string;
  activeBackgroundTitle: string;
  uploadingBg: boolean;
  bgUploadError: string | null;
  bgUploadInputRef: RefObject<HTMLInputElement | null>;
  customBackgroundEntries: CustomBgEntry[];
  visiblePresetBackgrounds: PresetBgEntry[];
  heroIdleRef: string;
  heroPreviewCanvasRef: RefObject<HTMLCanvasElement | null>;
  heroWorldMetrics: { hitW: number; hitH: number; drawBoxH: number };
  heroTileSize: number;
  heroScale: number;
  heroMoveSpeed: number;
  heroJumpHeightCells: number;
  currentFps: number;
  activeSectionHint?: EditorSettingsSectionId | null;
  confirmTemplate: boolean;
  confirmClear: boolean;
  setConfirmTemplate: (v: boolean) => void;
  setConfirmClear: (v: boolean) => void;
  renderPaletteVisual: (ref: string, title: string, className: string) => ReactNode;
  onUpdateLevel: (
    patch: Partial<RunnerLevelConfig>,
    eventLabel?: string,
    eventDetail?: string,
  ) => void;
  onUpdateLives?: (lives: number) => void;
  onUpdateProject?: (updater: (prev: Project) => Project) => void;
  onApplyDifficultyPreset: (preset: PlatformerDifficultyPreset) => void;
  onResizeMapWidth: (nextCols: number) => void;
  onLoadSampleTemplate: () => void;
  onClearLevel: () => void;
  onOpenFullUiThemeStudio: () => void;
  onUpdateHeroScaleAndPhysics: (patch: {
    scale?: number;
    moveSpeedPxSec?: number;
    jumpHeightCells?: number;
  }) => void;
  onUpdateAnimFps: (fps: number) => void;
  onResetHeroParams: () => void;
  onChangePrimaryGoal: (nextGoal: PrimaryGoalConfig) => void;
  onConfirmLevelGoal: () => void;
  onJumpToMaterialTab: (tab: 'blocks' | 'decor' | 'bonuses' | 'hazards' | 'enemies' | 'my-materials') => void;
}

const HUD_VISIBILITY_ITEMS: Array<{ key: keyof GameUiVisibility; label: string }> = [
  { key: 'showLives', label: 'Жизни' },
  { key: 'showHealth', label: 'Здоровье' },
  { key: 'showCoins', label: 'Монеты' },
  { key: 'showScore', label: 'Очки' },
  { key: 'showGoal', label: 'Цель' },
  { key: 'showTimer', label: 'Таймер' },
  { key: 'showLevelProgress', label: 'Прогресс' },
  { key: 'showPauseButton', label: 'Пауза' },
];

const CLEAR_POINT_OPTIONS: Array<0 | 50 | 100 | 150 | 250 | 500> = [0, 50, 100, 150, 250, 500];
const MAP_PRESET_LENGTHS = [32, 48, 64, 80, 96, 120] as const;

export function EditorSettingsSidebar({
  project,
  level,
  levelIndex,
  tilemap,
  minLevelCols,
  maxLevelCols,
  canResizeMap,
  simplifiedLesson2,
  showAllWorlds,
  currentWorldName,
  bgRef,
  activeBackgroundTitle,
  uploadingBg,
  bgUploadError,
  bgUploadInputRef,
  customBackgroundEntries,
  visiblePresetBackgrounds,
  heroIdleRef,
  heroPreviewCanvasRef,
  heroWorldMetrics,
  heroTileSize,
  heroScale,
  heroMoveSpeed,
  heroJumpHeightCells,
  currentFps,
  confirmTemplate,
  confirmClear,
  setConfirmTemplate,
  setConfirmClear,
  renderPaletteVisual,
  onUpdateLevel,
  onUpdateLives,
  onUpdateProject,
  onApplyDifficultyPreset,
  onResizeMapWidth,
  onLoadSampleTemplate,
  onClearLevel,
  onOpenFullUiThemeStudio,
  onUpdateHeroScaleAndPhysics,
  onUpdateAnimFps,
  onResetHeroParams,
  onChangePrimaryGoal,
  onConfirmLevelGoal,
  onJumpToMaterialTab,
}: EditorSettingsSidebarProps) {
  const [pendingShrinkCols, setPendingShrinkCols] = useState<number | null>(null);
  const rulesRef = useRef<HTMLDivElement>(null);
  const goalRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<HTMLDivElement>(null);
  const hudRef = useRef<HTMLDivElement>(null);
  const bgRefEl = useRef<HTMLDivElement>(null);
  const heroRefEl = useRef<HTMLDivElement>(null);

  const rules: GameRulesConfig = migrateGameRulesToV5(
    project.runnerGame.gameRules || createDefaultGameRules(),
  );
  const currentLives = Math.max(1, Math.min(5, project.runnerGame.lives || 3));
  const currentClearPts = rules.levelClearBonusPoints ?? 100;
  const currentTimerMode: TimerMode = rules.timerMode || 'off';
  const currentDiff = (tilemap.difficultyPreset || 'easy') as PlatformerDifficultyPreset;
  const uiConfig: GameUiConfig = normalizeGameUiConfig(
    project.runnerGame.uiConfig,
    project.runnerGame.themeId,
  );
  const currentGoal: PrimaryGoalConfig =
    level.primaryGoal ||
    rules.primaryGoal || {
      type: 'portal',
      label: 'Добраться до финишного портала',
    };

  const scrollToSection = (section: EditorSettingsSectionId) => {
    soundFx.playClick();
    const map: Record<EditorSettingsSectionId, HTMLDivElement | null> = {
      rules: rulesRef.current,
      goal: goalRef.current,
      map: mapRef.current,
      hud: hudRef.current,
      background: bgRefEl.current,
      hero: heroRefEl.current,
    };
    map[section]?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const patchGameRules = (patch: Partial<GameRulesConfig>, nextGoal?: PrimaryGoalConfig) => {
    if (nextGoal) {
      onUpdateLevel(
        { primaryGoal: nextGoal },
        'Обновлены правила уровня',
        describeLevelGoalForChild(nextGoal),
      );
    }
    if (!onUpdateProject) return;
    onUpdateProject((prev) => {
      const prevRules = migrateGameRulesToV5(
        prev.runnerGame.gameRules || createDefaultGameRules(),
      );
      const mergedGoal = nextGoal ?? prevRules.primaryGoal;
      return {
        ...prev,
        runnerGame: {
          ...prev.runnerGame,
          gameRules: {
            ...prevRules,
            ...patch,
            ...(nextGoal
              ? {
                  primaryGoal: mergedGoal,
                  goalTemplateId: primaryGoalToLegacyTemplate(nextGoal.type),
                }
              : {}),
            gameSetupConfigured: true,
          },
        },
      };
    });
  };

  const patchUiConfig = (updater: (curr: GameUiConfig) => GameUiConfig) => {
    if (!onUpdateProject) return;
    onUpdateProject((prev) => {
      const curr = normalizeGameUiConfig(prev.runnerGame.uiConfig, prev.runnerGame.themeId);
      return {
        ...prev,
        runnerGame: {
          ...prev.runnerGame,
          uiConfig: updater(curr),
        },
      };
    });
  };

  const requestMapWidthChange = (rawNextCols: number) => {
    const nextCols = Math.max(minLevelCols, Math.min(maxLevelCols, Math.round(rawNextCols)));
    if (nextCols === tilemap.cols) return;
    if (nextCols > tilemap.cols) {
      setPendingShrinkCols(null);
      onResizeMapWidth(nextCols);
      return;
    }
    const analysis = analyzeTilemapShrink(tilemap, nextCols);
    if (analysis.totalRemovedObjects > 0 || analysis.portalWillMove || analysis.spawnWillMove) {
      setPendingShrinkCols(nextCols);
      return;
    }
    setPendingShrinkCols(null);
    onResizeMapWidth(nextCols);
  };

  const pendingShrinkAnalysis =
    pendingShrinkCols !== null ? analyzeTilemapShrink(tilemap, pendingShrinkCols) : null;

  const availablePresets = MAP_PRESET_LENGTHS.filter(
    (len) => len >= minLevelCols && len <= maxLevelCols,
  );

  return (
    <div data-testid="editor-settings-sidebar" className="space-y-3 text-xs pb-4">
      {/* Quick section jump buttons */}
      <div className="grid grid-cols-3 gap-1">
        <button
          type="button"
          onClick={() => scrollToSection('rules')}
          className="min-h-[30px] px-1.5 rounded-lg border border-[#DFE9E7] bg-white hover:border-[#20B5A7] hover:bg-[#EAF8F6] text-[11px] font-bold text-[#263D45] inline-flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap"
        >
          <Heart className="w-3 h-3 text-[#EF4444] shrink-0" />
          <span>Правила</span>
        </button>
        <button
          type="button"
          onClick={() => scrollToSection('map')}
          className="min-h-[30px] px-1.5 rounded-lg border border-[#DFE9E7] bg-white hover:border-[#20B5A7] hover:bg-[#EAF8F6] text-[11px] font-bold text-[#263D45] inline-flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap"
        >
          <Maximize2 className="w-3 h-3 text-[#168E86] shrink-0" />
          <span>Карта</span>
        </button>
        <button
          type="button"
          onClick={() => scrollToSection('hud')}
          className="min-h-[30px] px-1.5 rounded-lg border border-[#DFE9E7] bg-white hover:border-[#20B5A7] hover:bg-[#EAF8F6] text-[11px] font-bold text-[#263D45] inline-flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap"
        >
          <Palette className="w-3 h-3 text-[#9679DD] shrink-0" />
          <span>HUD</span>
        </button>
        {!simplifiedLesson2 && (
          <>
            <button
              type="button"
              data-testid="editor-tab-hero"
              onClick={() => scrollToSection('hero')}
              className="min-h-[30px] px-1.5 rounded-lg border border-[#DFE9E7] bg-white hover:border-[#20B5A7] hover:bg-[#EAF8F6] text-[11px] font-bold text-[#263D45] inline-flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <User className="w-3 h-3 text-[#168E86] shrink-0" />
              <span>Герой</span>
            </button>
            <button
              type="button"
              data-testid="editor-tab-goal"
              onClick={() => scrollToSection('goal')}
              className="min-h-[30px] px-1.5 rounded-lg border border-[#DFE9E7] bg-white hover:border-[#20B5A7] hover:bg-[#EAF8F6] text-[11px] font-bold text-[#263D45] inline-flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <Target className="w-3 h-3 text-[#168E86] shrink-0" />
              <span>Цель</span>
            </button>
            <button
              type="button"
              data-testid="editor-tab-background"
              onClick={() => scrollToSection('background')}
              className="min-h-[30px] px-1.5 rounded-lg border border-[#DFE9E7] bg-white hover:border-[#20B5A7] hover:bg-[#EAF8F6] text-[11px] font-bold text-[#263D45] inline-flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <ImageIcon className="w-3 h-3 text-[#168E86] shrink-0" />
              <span>Фон</span>
            </button>
          </>
        )}
      </div>

      {/* 1. Lives, Points, Timer & Difficulty */}
      <section
        ref={rulesRef}
        id="editor-section-rules"
        data-testid="editor-settings-rules"
        className="p-3 rounded-2xl bg-white border border-[#DFE9E7] space-y-3"
      >
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-xs font-extrabold text-[#263D45] inline-flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-[#168E86] shrink-0" />
            <span>Жизни, очки и таймер</span>
          </h3>
        </div>

        {/* Lives */}
        {onUpdateLives && (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px] font-bold text-[#263D45]">
              <span className="inline-flex items-center gap-1">
                <Heart className="w-3.5 h-3.5 text-[#EF4444]" />
                Жизни героя
              </span>
              <span className="tabular-nums text-[#168E86] font-extrabold">{currentLives}</span>
            </div>
            <div className="grid grid-cols-5 gap-1">
              {[1, 2, 3, 4, 5].map((lv) => (
                <button
                  key={lv}
                  type="button"
                  data-testid={`settings-lives-${lv}`}
                  onClick={() => {
                    soundFx.playClick();
                    onUpdateLives(lv);
                  }}
                  className={`min-h-[34px] rounded-xl border font-extrabold cursor-pointer tabular-nums transition-colors ${
                    currentLives === lv
                      ? 'bg-[#EF4444] border-[#EF4444] text-white'
                      : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#263D45] hover:border-[#EF4444]/60'
                  }`}
                >
                  {lv}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Level Clear Bonus Points */}
        {onUpdateProject && (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px] font-bold text-[#263D45]">
              <span className="inline-flex items-center gap-1">
                <Trophy className="w-3.5 h-3.5 text-[#F59E0B]" />
                Очки за победу
              </span>
              <span className="tabular-nums text-[#7E57C2] font-extrabold">
                +{currentClearPts}
              </span>
            </div>
            <div className="grid grid-cols-3 gap-1">
              {CLEAR_POINT_OPTIONS.map((pts) => (
                <button
                  key={pts}
                  type="button"
                  data-testid={`settings-clear-pts-${pts}`}
                  onClick={() => {
                    soundFx.playClick();
                    patchGameRules({ levelClearBonusPoints: pts });
                  }}
                  className={`min-h-[30px] rounded-lg border text-[11px] font-extrabold cursor-pointer tabular-nums transition-colors ${
                    currentClearPts === pts
                      ? 'bg-[#9679DD] border-[#9679DD] text-white'
                      : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#263D45] hover:border-[#9679DD]/70'
                  }`}
                >
                  {pts === 0 ? 'Нет' : `+${pts}`}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Timer */}
        {onUpdateProject && (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px] font-bold text-[#263D45]">
              <span className="inline-flex items-center gap-1">
                <Clock className="w-3.5 h-3.5 text-[#F28C69]" />
                Таймер уровня
              </span>
              <span className="tabular-nums text-[#168E86] font-extrabold">
                {currentTimerMode === 'off' ? 'Выкл' : `${rules.timerSeconds || 60} с`}
              </span>
            </div>
            <div className="grid grid-cols-5 gap-1">
              {(
                [
                  { id: 'off', label: 'Выкл', seconds: 60 },
                  { id: '60', label: '60с', seconds: 60 },
                  { id: '90', label: '90с', seconds: 90 },
                  { id: '120', label: '120с', seconds: 120 },
                  { id: 'custom', label: 'Своё', seconds: 75 },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  data-testid={`settings-timer-${t.id}`}
                  onClick={() => {
                    soundFx.playClick();
                    const secs =
                      t.id === 'custom'
                        ? Math.max(15, Number(rules.timerSeconds) || 75)
                        : t.seconds;
                    const nextGoal =
                      currentGoal.type === 'timed'
                        ? {
                            ...currentGoal,
                            timerSeconds: secs,
                            label: `Пройти маршрут за ${secs} сек`,
                          }
                        : undefined;
                    patchGameRules({ timerMode: t.id, timerSeconds: secs }, nextGoal);
                  }}
                  className={`min-h-[30px] px-1 rounded-lg border text-[11px] font-extrabold cursor-pointer tabular-nums ${
                    currentTimerMode === t.id
                      ? 'bg-[#20B5A7] border-[#20B5A7] text-white'
                      : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#263D45] hover:border-[#20B5A7]'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
            {currentTimerMode === 'custom' && (
              <div className="flex items-center gap-2 pt-0.5">
                <label className="text-[11px] font-semibold text-[#4C656C]">Секунды:</label>
                <input
                  type="number"
                  min={15}
                  max={300}
                  value={rules.timerSeconds || 75}
                  onChange={(e) => {
                    const secs = Math.max(15, Math.min(300, Number(e.target.value) || 60));
                    const nextGoal =
                      currentGoal.type === 'timed'
                        ? {
                            ...currentGoal,
                            timerSeconds: secs,
                            label: `Пройти маршрут за ${secs} сек`,
                          }
                        : undefined;
                    patchGameRules({ timerMode: 'custom', timerSeconds: secs }, nextGoal);
                  }}
                  className="w-20 min-h-[30px] px-2 rounded-lg border border-[#DFE9E7] bg-[#F8FBFA] font-extrabold tabular-nums text-[#263D45]"
                />
              </div>
            )}
            {currentTimerMode !== 'off' && (
              <div className="flex items-center justify-between gap-1.5 pt-0.5">
                <span className="text-[11px] font-semibold text-[#4C656C]">Если время вышло:</span>
                <div className="inline-flex gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      soundFx.playClick();
                      patchGameRules({ timeUpOutcome: 'retry' });
                    }}
                    className={`min-h-[28px] px-2 rounded-lg border text-[11px] font-bold cursor-pointer ${
                      (rules.timeUpOutcome || 'retry') === 'retry'
                        ? 'bg-[#EAF8F6] border-[#20B5A7] text-[#116E67]'
                        : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#4C656C]'
                    }`}
                  >
                    Повтор
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      soundFx.playClick();
                      patchGameRules({ timeUpOutcome: 'finish' });
                    }}
                    className={`min-h-[28px] px-2 rounded-lg border text-[11px] font-bold cursor-pointer ${
                      rules.timeUpOutcome === 'finish'
                        ? 'bg-[#EAF8F6] border-[#20B5A7] text-[#116E67]'
                        : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#4C656C]'
                    }`}
                  >
                    Завершить
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Difficulty */}
        <div className="space-y-1.5">
          <div className="text-[11px] font-bold text-[#263D45]">Сложность движения</div>
          <div className="grid grid-cols-3 gap-1">
            {(['easy', 'medium', 'hard'] as const).map((pid) => {
              const p = PLATFORMER_PRESETS[pid];
              const active = currentDiff === pid;
              return (
                <button
                  key={pid}
                  type="button"
                  onClick={() => onApplyDifficultyPreset(pid)}
                  className={`min-h-[32px] px-1.5 rounded-xl border text-[11px] font-extrabold cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-[#20B5A7] border-[#20B5A7] text-white'
                      : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#263D45] hover:border-[#20B5A7]'
                  }`}
                >
                  {p.label}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* 2. Map Size (Expand AND Shrink) & Reset */}
      <section
        ref={mapRef}
        id="editor-section-map"
        data-testid="editor-settings-map"
        className="p-3 rounded-2xl bg-white border border-[#DFE9E7] space-y-2.5"
      >
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-xs font-extrabold text-[#263D45] inline-flex items-center gap-1.5">
            <Maximize2 className="w-4 h-4 text-[#168E86] shrink-0" />
            <span>Размер карты уровня</span>
          </h3>
          <span
            data-testid="map-size-readout"
            className="text-[11px] font-extrabold text-[#116E67] tabular-nums"
          >
            {tilemap.cols} × {tilemap.rows} кл.
          </span>
        </div>

        {canResizeMap ? (
          <div className="space-y-2">
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                data-testid="shrink-map-width-btn"
                disabled={tilemap.cols <= minLevelCols}
                onClick={() => {
                  soundFx.playClick();
                  requestMapWidthChange(tilemap.cols - 16);
                }}
                className="min-h-[34px] px-2.5 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] hover:border-[#20B5A7] hover:bg-[#EAF8F6] text-[#263D45] text-[11px] font-extrabold inline-flex items-center justify-center gap-1 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap"
              >
                <Minus className="w-3.5 h-3.5 text-[#168E86] shrink-0" />
                <span>Уменьшить (−16)</span>
              </button>
              <button
                type="button"
                data-testid="expand-map-width-btn"
                disabled={tilemap.cols >= maxLevelCols}
                onClick={() => {
                  soundFx.playClick();
                  requestMapWidthChange(tilemap.cols + 16);
                }}
                className="min-h-[34px] px-2.5 rounded-xl border border-[#20B5A7]/45 bg-[#EAF8F6] hover:bg-[#D5F3EE] text-[#116E67] text-[11px] font-extrabold inline-flex items-center justify-center gap-1 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5 shrink-0" />
                <span>Увеличить (+16)</span>
              </button>
            </div>

            <div className="flex flex-wrap gap-1">
              {availablePresets.map((len) => {
                const active = tilemap.cols === len;
                return (
                  <button
                    key={len}
                    type="button"
                    data-testid={`map-length-preset-${len}`}
                    onClick={() => {
                      soundFx.playClick();
                      requestMapWidthChange(len);
                    }}
                    className={`min-h-[28px] flex-1 min-w-[40px] px-1 rounded-lg border text-[11px] font-extrabold cursor-pointer tabular-nums ${
                      active
                        ? 'bg-[#20B5A7] border-[#20B5A7] text-white'
                        : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#4C656C] hover:border-[#20B5A7] hover:text-[#263D45]'
                    }`}
                  >
                    {len}
                  </button>
                );
              })}
            </div>

            {pendingShrinkCols !== null && pendingShrinkAnalysis && (
              <div
                data-testid="shrink-map-confirm-bar"
                className="p-2.5 rounded-xl bg-[#FFF8EB] border border-[#F3C54A] space-y-2 text-[11px] text-[#6E4900]"
              >
                <div className="flex items-start gap-1.5 font-bold leading-snug">
                  <AlertTriangle className="w-4 h-4 text-[#D97706] shrink-0 mt-0.5" />
                  <span>
                    Уменьшить карту до {pendingShrinkCols} кл.?
                    {pendingShrinkAnalysis.totalRemovedObjects > 0
                      ? ` За краем уберётся объектов: ${pendingShrinkAnalysis.totalRemovedObjects}.`
                      : ''}
                    {pendingShrinkAnalysis.portalWillMove
                      ? ' Финишный портал перенесётся к новому краю.'
                      : ''}
                    {' '}Можно отменить (Ctrl+Z).
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    data-testid="confirm-shrink-map-btn"
                    onClick={() => {
                      const target = pendingShrinkCols;
                      setPendingShrinkCols(null);
                      onResizeMapWidth(target);
                    }}
                    className="min-h-[30px] flex-1 px-2.5 rounded-lg bg-[#D97706] hover:bg-[#B45309] text-white font-extrabold cursor-pointer"
                  >
                    Уменьшить
                  </button>
                  <button
                    type="button"
                    onClick={() => setPendingShrinkCols(null)}
                    className="min-h-[30px] px-2.5 rounded-lg border border-[#F3C54A] bg-white text-[#263D45] font-bold cursor-pointer"
                  >
                    Отмена
                  </button>
                </div>
              </div>
            )}
          </div>
        ) : (
          <p className="text-[11px] text-[#667D82] leading-snug">
            Размер откроется после свободного режима строительства.
          </p>
        )}

        {/* Reset / Sample Template actions */}
        <div className="pt-2 border-t border-[#EDF3F2] space-y-1.5">
          {confirmTemplate ? (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={onLoadSampleTemplate}
                className="min-h-[32px] flex-1 px-2.5 rounded-xl bg-[#20B5A7] text-white text-[11px] font-extrabold cursor-pointer"
              >
                Заменить на пример?
              </button>
              <button
                type="button"
                onClick={() => setConfirmTemplate(false)}
                className="min-h-[32px] px-2.5 rounded-xl border border-[#DFE9E7] bg-white text-[#4C656C] text-[11px] font-bold cursor-pointer"
              >
                Отмена
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmTemplate(true)}
              className="w-full min-h-[32px] px-2.5 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] hover:bg-[#EAF8F6] hover:border-[#20B5A7] text-[#116E67] text-[11px] font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Готовый пример уровня</span>
            </button>
          )}

          {confirmClear ? (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={onClearLevel}
                className="min-h-[32px] flex-1 px-2.5 rounded-xl bg-[#EF4444] text-white text-[11px] font-extrabold cursor-pointer"
              >
                Точно очистить
              </button>
              <button
                type="button"
                onClick={() => setConfirmClear(false)}
                className="min-h-[32px] px-2.5 rounded-xl border border-[#DFE9E7] bg-white text-[#4C656C] text-[11px] font-bold cursor-pointer"
              >
                Отмена
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmClear(true)}
              className="w-full min-h-[32px] px-2.5 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] hover:border-[#F28C69] text-[#B54325] text-[11px] font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Очистить карту</span>
            </button>
          )}
        </div>
      </section>

      {/* 3. Game Interface (HUD) — moved right into Settings */}
      {!simplifiedLesson2 && onUpdateProject && (
        <section
          ref={hudRef}
          id="editor-section-hud"
          data-testid="editor-settings-hud"
          className="p-3 rounded-2xl bg-white border border-[#DFE9E7] space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-extrabold text-[#263D45] inline-flex items-center gap-1.5">
              <Palette className="w-4 h-4 text-[#9679DD] shrink-0" />
              <span>Интерфейс игры (HUD)</span>
            </h3>
          </div>

          {/* Theme Preset Grid */}
          <div className="grid grid-cols-2 gap-1.5">
            {GAME_UI_THEMES.map((preset) => {
              const active = uiConfig.themeId === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  data-testid={`settings-hud-theme-${preset.id}`}
                  onClick={() => {
                    soundFx.playClick();
                    patchUiConfig((curr) =>
                      applyThemePresetPreservingSettings(curr, preset.id as GameUiThemeId),
                    );
                  }}
                  className={`min-h-[36px] px-2 py-1.5 rounded-xl border text-left flex items-center gap-2 cursor-pointer transition-colors ${
                    active
                      ? 'bg-[#EAF8F6] border-[#20B5A7] ring-1 ring-[#20B5A7]/35'
                      : 'bg-[#F8FBFA] border-[#DFE9E7] hover:border-[#20B5A7]/70'
                  }`}
                >
                  <span
                    className="w-4 h-4 rounded-md border border-black/15 shrink-0"
                    style={{
                      background: `linear-gradient(135deg, ${preset.previewSwatches[0]} 50%, ${preset.previewSwatches[1]} 50%)`,
                    }}
                  />
                  <span className="text-[11px] font-extrabold text-[#263D45] truncate">
                    {preset.name}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Health Display Mode */}
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold text-[#263D45]">Вид здоровья:</span>
            <div className="inline-flex gap-1">
              {(
                [
                  { id: 'hearts', label: 'Сердечки' },
                  { id: 'bar', label: 'Полоска' },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    soundFx.playClick();
                    patchUiConfig((curr) => ({ ...curr, healthMode: m.id }));
                  }}
                  className={`min-h-[28px] px-2 rounded-lg border text-[11px] font-bold cursor-pointer ${
                    uiConfig.healthMode === m.id
                      ? 'bg-[#20B5A7] border-[#20B5A7] text-white'
                      : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#4C656C]'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          {/* HUD Scale */}
          <label className="space-y-1 block">
            <div className="flex justify-between text-[11px] font-bold text-[#263D45]">
              <span>Размер панелей HUD</span>
              <span className="tabular-nums text-[#168E86]">
                {Math.round((uiConfig.hudScale || 1) * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={75}
              max={125}
              step={5}
              value={Math.round((uiConfig.hudScale || 1) * 100)}
              onChange={(e) => {
                const nextScale = Number(e.target.value) / 100;
                patchUiConfig((curr) => ({ ...curr, hudScale: nextScale }));
              }}
              className="w-full accent-[#20B5A7] cursor-pointer"
            />
          </label>

          {/* Visibility Toggles */}
          <div className="space-y-1.5">
            <div className="text-[11px] font-bold text-[#263D45]">Что показывать в игре:</div>
            <div className="grid grid-cols-2 gap-1">
              {HUD_VISIBILITY_ITEMS.map((item) => {
                const checked = Boolean(uiConfig.visibility[item.key]);
                return (
                  <button
                    key={item.key}
                    type="button"
                    aria-pressed={checked}
                    data-testid={`settings-hud-toggle-${item.key}`}
                    onClick={() => {
                      soundFx.playClick();
                      patchUiConfig((curr) => ({
                        ...curr,
                        visibility: {
                          ...curr.visibility,
                          [item.key]: !curr.visibility[item.key],
                        },
                      }));
                    }}
                    className={`min-h-[30px] px-2 rounded-lg border text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer text-left ${
                      checked
                        ? 'bg-[#EAF8F6] border-[#20B5A7] text-[#116E67]'
                        : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#667D82]'
                    }`}
                  >
                    <span
                      className={`w-2 h-2 rounded-full shrink-0 ${
                        checked ? 'bg-[#20B5A7]' : 'bg-[#CBD5E1]'
                      }`}
                    />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <button
            type="button"
            data-testid="editor-ui-theme-btn"
            onClick={() => {
              soundFx.playClick();
              onOpenFullUiThemeStudio();
            }}
            className="w-full min-h-[36px] px-3 rounded-xl border border-[#20B5A7]/45 bg-[#EAF8F6] hover:bg-[#D5F3EE] text-[#116E67] text-[11px] font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Palette className="w-3.5 h-3.5 shrink-0" />
            <span>Настроить экран подробно</span>
          </button>
        </section>
      )}

      {/* 4. Level Goal (Mission Constructor) */}
      {!simplifiedLesson2 && (
        <section
          ref={goalRef}
          id="editor-section-goal"
          data-testid="editor-goal-panel"
          className="space-y-2"
        >
          <MissionConstructorPanel
            project={project}
            level={level}
            rules={project.runnerGame.gameRules}
            simplifiedLesson2={simplifiedLesson2}
            onChangePrimaryGoal={onChangePrimaryGoal}
            onJumpToEditorTab={(tab) => onJumpToMaterialTab(tab)}
          />
          {simplifiedLesson2 && (
            <button
              type="button"
              data-testid="confirm-level-goal-btn"
              onClick={onConfirmLevelGoal}
              className="w-full min-h-[40px] px-4 py-2 rounded-xl bg-[#20B5A7] hover:bg-[#168E86] text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer shadow-xs"
            >
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>Подтвердить цель уровня</span>
            </button>
          )}
        </section>
      )}

      {/* 5. Background Settings (Brightness, Seamless Mode, Upload, Gallery) */}
      {!simplifiedLesson2 && (
        <section
          ref={bgRefEl}
          id="editor-section-background"
          data-testid="editor-background-panel"
          className="p-3 rounded-2xl bg-white border border-[#DFE9E7] space-y-2.5"
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-extrabold text-[#263D45] inline-flex items-center gap-1.5 truncate">
              <ImageIcon className="w-4 h-4 text-[#168E86] shrink-0" />
              <span className="truncate">Фон · {level.name || `Уровень ${levelIndex + 1}`}</span>
            </h3>
          </div>

          <div className="relative aspect-video w-full rounded-xl overflow-hidden border border-[#C6D8D5] bg-[#132933]">
            {bgRef ? (
              renderPaletteVisual(bgRef, activeBackgroundTitle, 'w-full h-full object-cover')
            ) : (
              <div className="w-full h-full flex items-center justify-center text-xs text-slate-300">
                Фон не выбран
              </div>
            )}
          </div>

          <div className="text-[11px] font-semibold text-[#4C656C] truncate">
            {activeBackgroundTitle}
          </div>

          <button
            type="button"
            data-testid="editor-bg-upload-btn"
            disabled={uploadingBg}
            onClick={() => bgUploadInputRef.current?.click()}
            className="w-full min-h-[36px] px-3 rounded-xl bg-[#20B5A7] hover:bg-[#168E86] text-white text-[11px] font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
          >
            <Upload className="w-3.5 h-3.5 shrink-0" />
            <span>{uploadingBg ? 'Загружаем картинку...' : 'Загрузить картинку фона'}</span>
          </button>

          {bgUploadError && (
            <div className="p-2 rounded-xl bg-[#FFF3EF] border border-[#F28C69] text-[11px] font-bold text-[#B54325]">
              {bgUploadError}
            </div>
          )}

          {/* Brightness */}
          <div className="space-y-1">
            <div className="text-[11px] font-bold text-[#263D45]">Яркость фона:</div>
            <div className="grid grid-cols-3 gap-1">
              {(
                [
                  { id: 'natural', label: 'Насыщ.' },
                  { id: 'softer', label: 'Светлее' },
                  { id: 'lighter', label: 'Светлый' },
                ] as Array<{ id: LevelBackgroundContrast; label: string }>
              ).map((opt) => {
                const active = (level.backgroundContrast ?? 'softer') === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      soundFx.playClick();
                      onUpdateLevel(
                        { backgroundContrast: opt.id },
                        `Яркость фона (${opt.label})`,
                      );
                    }}
                    className={`min-h-[30px] px-1.5 rounded-lg border text-[11px] font-bold cursor-pointer ${
                      active
                        ? 'bg-[#20B5A7] border-[#20B5A7] text-white'
                        : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#263D45] hover:border-[#20B5A7]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Seamless Scroll Mode */}
          <div className="space-y-1">
            <div className="text-[11px] font-bold text-[#263D45]">Прокрутка в игре (без стыков):</div>
            <div className="grid grid-cols-3 gap-1">
              {(
                [
                  { id: 'auto', label: 'Авто' },
                  { id: 'mirror', label: 'Зеркально' },
                  { id: 'panorama', label: 'Панорама' },
                ] as const
              ).map((opt) => {
                const active = (level.backgroundScrollMode ?? 'auto') === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    data-testid={`settings-bg-mode-${opt.id}`}
                    onClick={() => {
                      soundFx.playClick();
                      onUpdateLevel(
                        { backgroundScrollMode: opt.id },
                        `Режим фона (${opt.label})`,
                      );
                    }}
                    className={`min-h-[30px] px-1.5 rounded-lg border text-[11px] font-bold cursor-pointer ${
                      active
                        ? 'bg-[#20B5A7] border-[#20B5A7] text-white'
                        : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#263D45] hover:border-[#20B5A7]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {customBackgroundEntries.length > 0 && (
            <div className="space-y-1.5 pt-1">
              <div className="text-[11px] font-bold text-[#263D45]">Твои фоны и панорамы</div>
              <div className="grid grid-cols-2 gap-1.5">
                {customBackgroundEntries.map((item) => {
                  const selected = bgRef === item.ref;
                  return (
                    <button
                      key={item.ref}
                      type="button"
                      data-testid={`editor-custom-bg-${item.ref}`}
                      onClick={() => {
                        soundFx.playClick();
                        onUpdateLevel(
                          {
                            backgroundRef: item.ref,
                            backgroundScrollMode: item.isPanorama ? 'panorama' : 'auto',
                          },
                          `Фон уровня ${levelIndex + 1}`,
                          `Выбран фон «${item.label}».`,
                        );
                      }}
                      className={`rounded-xl border overflow-hidden text-left cursor-pointer transition-all ${
                        selected
                          ? 'border-[#20B5A7] ring-2 ring-[#20B5A7]/35 bg-[#EAF8F6]'
                          : 'border-[#DFE9E7] bg-[#F8FBFA] hover:border-[#20B5A7]'
                      }`}
                    >
                      <div className="aspect-video w-full bg-[#132933] overflow-hidden">
                        {renderPaletteVisual(item.ref, item.label, 'w-full h-full object-cover')}
                      </div>
                      <div className="px-2 py-1 text-[10px] font-extrabold text-[#263D45] truncate">
                        {item.label}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="space-y-1.5 pt-1">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold text-[#263D45]">Готовые фоны</span>
              <span className="text-[10px] font-semibold text-[#667D82]">
                {showAllWorlds ? 'Все миры' : currentWorldName}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {visiblePresetBackgrounds.map((bg) => {
                const selected = bgRef === bg.ref;
                return (
                  <button
                    key={bg.ref}
                    type="button"
                    data-testid={`editor-preset-bg-${bg.ref}`}
                    onClick={() => {
                      soundFx.playClick();
                      onUpdateLevel(
                        {
                          backgroundRef: bg.ref,
                          groundColor: bg.groundColor,
                          groundAccentColor: bg.groundAccentColor,
                          backgroundScrollMode: 'auto',
                        },
                        `Фон уровня ${levelIndex + 1}`,
                        `Выбран фон «${bg.title}».`,
                      );
                    }}
                    className={`rounded-xl border overflow-hidden text-left cursor-pointer transition-all ${
                      selected
                        ? 'border-[#20B5A7] ring-2 ring-[#20B5A7]/35 bg-[#EAF8F6]'
                        : 'border-[#DFE9E7] bg-[#F8FBFA] hover:border-[#20B5A7]'
                    }`}
                  >
                    <div className="aspect-video w-full bg-[#132933] overflow-hidden">
                      {renderPaletteVisual(bg.ref, bg.title, 'w-full h-full object-cover')}
                    </div>
                    <div className="px-2 py-1 text-[10px] font-extrabold text-[#263D45] truncate">
                      {bg.title}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* 6. Hero Parameters */}
      {!simplifiedLesson2 && (
        <section
          ref={heroRefEl}
          id="editor-section-hero"
          data-testid="editor-hero-panel"
          className="p-3 rounded-2xl bg-white border border-[#DFE9E7] space-y-3"
        >
          <div className="flex items-center gap-2.5">
            {renderPaletteVisual(
              heroIdleRef,
              project.runnerGame.character.name || 'Мой герой',
              'w-11 h-11 object-contain shrink-0 rounded-xl bg-[#EAF8F6] border border-[#C6E8E3] p-1',
            )}
            <div className="min-w-0 flex-1">
              <div className="text-xs font-extrabold text-[#263D45] truncate">
                {project.runnerGame.character.name || 'Мой герой'}
              </div>
              <div className="text-[11px] font-semibold text-[#4C656C] tabular-nums">
                {heroWorldMetrics.hitW} × {heroWorldMetrics.hitH} px (~
                {(heroWorldMetrics.drawBoxH / heroTileSize).toFixed(1)} кл.)
              </div>
            </div>
          </div>

          <div className="rounded-xl overflow-hidden border border-[#C6D8D5] bg-[#E8F5FD]">
            <canvas
              ref={heroPreviewCanvasRef}
              width={288}
              height={136}
              className="w-full h-[136px] block"
            />
          </div>

          <div className="space-y-2.5">
            <label className="space-y-1 block">
              <div className="flex justify-between font-bold text-[#263D45]">
                <span>Масштаб героя</span>
                <span className="tabular-nums text-[#168E86]">{Math.round(heroScale * 100)}%</span>
              </div>
              <input
                type="range"
                min={70}
                max={140}
                step={5}
                value={Math.round(heroScale * 100)}
                onChange={(e) =>
                  onUpdateHeroScaleAndPhysics({ scale: Number(e.target.value) / 100 })
                }
                className="w-full accent-[#20B5A7] cursor-pointer"
              />
            </label>

            <label className="space-y-1 block">
              <div className="flex justify-between font-bold text-[#263D45]">
                <span>Скорость бега</span>
                <span className="tabular-nums text-[#168E86]">
                  {Math.round(heroMoveSpeed)} px/с
                </span>
              </div>
              <input
                type="range"
                min={180}
                max={400}
                step={5}
                value={Math.round(heroMoveSpeed)}
                onChange={(e) =>
                  onUpdateHeroScaleAndPhysics({ moveSpeedPxSec: Number(e.target.value) })
                }
                className="w-full accent-[#20B5A7] cursor-pointer"
              />
            </label>

            <label className="space-y-1 block">
              <div className="flex justify-between font-bold text-[#263D45]">
                <span>Высота прыжка</span>
                <span className="tabular-nums text-[#168E86]">
                  {heroJumpHeightCells.toFixed(1)} кл.
                </span>
              </div>
              <input
                type="range"
                min={HERO_LIMITS.minJumpHeightCells}
                max={HERO_LIMITS.maxJumpHeightCells}
                step={0.1}
                value={heroJumpHeightCells}
                onChange={(e) =>
                  onUpdateHeroScaleAndPhysics({ jumpHeightCells: Number(e.target.value) })
                }
                className="w-full accent-[#20B5A7] cursor-pointer"
              />
            </label>

            <label className="space-y-1 block">
              <div className="flex justify-between font-bold text-[#263D45]">
                <span>Скорость анимации</span>
                <span className="tabular-nums text-[#168E86]">{currentFps} к/с</span>
              </div>
              <input
                type="range"
                min={6}
                max={16}
                step={1}
                value={currentFps}
                onChange={(e) => onUpdateAnimFps(Number(e.target.value))}
                className="w-full accent-[#20B5A7] cursor-pointer"
              />
            </label>

            <button
              type="button"
              onClick={onResetHeroParams}
              className="w-full min-h-[34px] px-3 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] hover:border-[#20B5A7] text-[#263D45] text-[11px] font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Сбросить параметры</span>
            </button>
          </div>
        </section>
      )}
    </div>
  );
}
