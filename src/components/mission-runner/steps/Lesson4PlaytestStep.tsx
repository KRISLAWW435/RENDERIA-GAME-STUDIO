import { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  CheckSquare,
  Coins,
  Crown,
  Home,
  Monitor,
  Play,
  Smartphone,
  Square,
  Tablet,
  Wrench,
} from 'lucide-react';
import {
  LESSON4_ADAPTATION_CHECKLIST,
  LESSON4_MISSION_ID,
  LESSON4_TOUCH_OPACITY_OPTIONS,
  LESSON4_TOUCH_SCALE_OPTIONS,
  awardLesson4Level3Bonus,
  getLesson4State,
  getRunnerDisplayConfig,
  isLevelMarkedPassed,
  setLevelManualPassed,
  updateLevelTestRecord,
  withLesson4State,
} from '../../../data/lesson4Config';
import type { RunnerEngineSnapshot } from '../../../engine/gameRuntime';
import {
  ensureLesson3Level2FromLevel1,
  unlockAchievementOnce,
} from '../../../storage/projectFactory';
import type {
  Project,
  RunnerDisplayConfig,
  RunnerLevelConfig,
  SaveStatus,
} from '../../../types/project';
import { soundFx } from '../../../utils/soundFx';
import {
  DevicePlaytestFrame,
  type PlaytestDeviceMode,
} from '../../game-builder/DevicePlaytestFrame';
import { TilemapEditor } from '../../game-builder/TilemapEditor';
import {
  Lesson4AdaptationPreviewGrid,
  TouchButtonsLivePreview,
  type AdaptationPreviewScene,
} from './Lesson4AdaptationPreviewGrid';
import { Lesson4EditorTaskOverlay } from './Lesson4EditorTaskOverlay';

interface Lesson4PlaytestStepProps {
  project: Project;
  saveStatus?: SaveStatus;
  onSaveProjectNow?: () => Promise<void> | void;
  onUpdateProject: (updater: (prev: Project) => Project) => void;
  onOpenStartScreenEditor?: () => void;
}

type LevelIdx = 0 | 1 | 2;

export function Lesson4PlaytestStep({
  project,
  saveStatus = 'saved',
  onSaveProjectNow,
  onUpdateProject,
  onOpenStartScreenEditor,
}: Lesson4PlaytestStepProps) {
  const l4 = getLesson4State(project);
  const displayCfg = getRunnerDisplayConfig(project);
  const adaptationChecked = l4.adaptationTaskChecked ?? [];
  const hasL3 = (project.runnerGame.levels || []).length >= 3;
  const [editorLevelIdx, setEditorLevelIdx] = useState<LevelIdx | null>(null);
  const [previewSession, setPreviewSession] = useState<{
    mode: 'full' | 'level';
    levelIdx: LevelIdx;
    device: PlaytestDeviceMode;
    nonce: number;
  } | null>(null);
  const [engineHintLevel, setEngineHintLevel] = useState<Record<number, boolean>>({});
  const [adaptPreviewScene, setAdaptPreviewScene] = useState<AdaptationPreviewScene>('level');

  const updateDisplayConfig = useCallback(
    (patch: Partial<RunnerDisplayConfig>) => {
      onUpdateProject((prev) => ({
        ...prev,
        runnerGame: {
          ...prev.runnerGame,
          display: {
            ...getRunnerDisplayConfig(prev),
            ...patch,
          },
        },
      }));
    },
    [onUpdateProject],
  );

  const toggleAdaptationCheck = (id: string) => {
    soundFx.playClick();
    onUpdateProject((prev) =>
      withLesson4State(prev, (prevL4) => {
        const list = prevL4.adaptationTaskChecked ?? [];
        return {
          adaptationTaskChecked: list.includes(id)
            ? list.filter((x) => x !== id)
            : [...list, id],
        };
      }),
    );
  };

  // Safely ensure Level 2 exists without modifying Level 1
  useEffect(() => {
    if ((project.runnerGame.levels || []).length >= 2) return;
    onUpdateProject((prev) => {
      if ((prev.runnerGame.levels || []).length >= 2) return prev;
      return {
        ...prev,
        runnerGame: {
          ...prev.runnerGame,
          levels: ensureLesson3Level2FromLevel1(prev.runnerGame),
        },
      };
    });
  }, [project.runnerGame.levels, onUpdateProject]);

  const getTestKey = (idx: LevelIdx) =>
    idx === 0 ? 'level1Test' : idx === 1 ? 'level2Test' : 'level3Test';

  const toggleManualPass = (idx: LevelIdx) => {
    const key = getTestKey(idx);
    const current = isLevelMarkedPassed(l4[key]);
    const nextChecked = !current;
    if (nextChecked) soundFx.playSuccess();
    else soundFx.playClick();

    onUpdateProject((prev) => {
      let nextProj = withLesson4State(prev, (prevL4) => ({
        [key]: setLevelManualPassed(prevL4[key], nextChecked),
      }));
      const nextL4 = getLesson4State(nextProj);
      if (isLevelMarkedPassed(nextL4.level1Test) && isLevelMarkedPassed(nextL4.level2Test)) {
        nextProj = {
          ...nextProj,
          achievements: unlockAchievementOnce(
            nextProj.achievements,
            'tester',
            LESSON4_MISSION_ID,
          ),
        };
      }
      if (idx === 2 && nextChecked) {
        nextProj = awardLesson4Level3Bonus(nextProj).project;
      }
      return nextProj;
    });
  };

  const handleLaunchFullGame = (device: PlaytestDeviceMode = 'desktop') => {
    soundFx.playClick();
    onUpdateProject((prev) => withLesson4State(prev, { fullRunTested: true }));
    setPreviewSession({ mode: 'full', levelIdx: 0, device, nonce: Date.now() });
  };

  const handleLaunchSingleLevel = (idx: LevelIdx, device: PlaytestDeviceMode = 'desktop') => {
    soundFx.playClick();
    setPreviewSession({ mode: 'level', levelIdx: idx, device, nonce: Date.now() });
  };

  const handleEngineSnapshot = useCallback(
    (snap: RunnerEngineSnapshot) => {
      if (snap.mode === 'levelComplete' || snap.mode === 'victory') {
        const idx = snap.levelIndex;
        if (idx === 0 || idx === 1 || idx === 2) {
          setEngineHintLevel((prev) => (prev[idx] ? prev : { ...prev, [idx]: true }));
          onUpdateProject((prev) => {
            const key = getTestKey(idx as LevelIdx);
            return withLesson4State(prev, (prevL4) => ({
              [key]: updateLevelTestRecord(prevL4[key], 'passed'),
            }));
          });
        }
      }
    },
    [onUpdateProject],
  );

  const handleUpdateLevel = useCallback(
    (levelIdx: LevelIdx, patch: Partial<RunnerLevelConfig>) => {
      onUpdateProject((prev) => {
        const nextLevels = [...(prev.runnerGame.levels || [])];
        const current = nextLevels[levelIdx];
        if (!current) return prev;
        nextLevels[levelIdx] = { ...current, ...patch };
        const key = getTestKey(levelIdx);
        // Never clear manualPassed when editing — only record a friendly reminder note
        const withEdit = withLesson4State(prev, (prevL4) =>
          isLevelMarkedPassed(prevL4[key])
            ? { [key]: { ...prevL4[key]!, editedSincePass: true } }
            : {},
        );
        return {
          ...withEdit,
          runnerGame: {
            ...withEdit.runnerGame,
            levels: nextLevels,
          },
        };
      });
    },
    [onUpdateProject],
  );

  const l1Done = isLevelMarkedPassed(l4.level1Test);
  const l2Done = isLevelMarkedPassed(l4.level2Test);
  const l3Done = isLevelMarkedPassed(l4.level3Test);
  const requiredPassedCount = (l1Done ? 1 : 0) + (l2Done ? 1 : 0);

  const levelCards: Array<{
    idx: LevelIdx;
    label: string;
    role: string;
    optional: boolean;
    done: boolean;
    level: RunnerLevelConfig | undefined;
    editedNote: boolean;
  }> = [
    {
      idx: 0,
      label: 'Уровень 1',
      role: 'Обучение и знакомство с управлением',
      optional: false,
      done: l1Done,
      level: project.runnerGame.levels[0],
      editedNote: Boolean(l4.level1Test?.editedSincePass),
    },
    {
      idx: 1,
      label: 'Уровень 2',
      role: 'Основное испытание приключения',
      optional: false,
      done: l2Done,
      level: project.runnerGame.levels[1],
      editedNote: Boolean(l4.level2Test?.editedSincePass),
    },
    ...(hasL3
      ? [
          {
            idx: 2 as LevelIdx,
            label: 'Уровень 3 · Босс',
            role: 'Бонусный финальный бой (+5 киберонов)',
            optional: true,
            done: l3Done,
            level: project.runnerGame.levels[2],
            editedNote: Boolean(l4.level3Test?.editedSincePass),
          },
        ]
      : []),
  ];

  const activeEditorLevel =
    editorLevelIdx !== null ? project.runnerGame.levels[editorLevelIdx] : undefined;

  return (
    <div className="space-y-5" data-testid="lesson4-playtest-step">
      {/* Main Full-Game Playtest Hero (with PC / Phone / Tablet launcher) */}
      <section className="rounded-3xl bg-gradient-to-br from-[#EAF8F6] via-white to-[#FFFDF4] border border-[#20B5A7]/40 p-5 sm:p-6 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5 max-w-2xl">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg bg-white border border-[#20B5A7]/30 text-[11px] font-extrabold text-[#116E67]">
              {requiredPassedCount === 2 ? (
                <CheckCircle2 className="w-3.5 h-3.5 text-[#20B5A7]" />
              ) : (
                <Play className="w-3.5 h-3.5 text-[#D97706]" />
              )}
              <span>
                {requiredPassedCount === 2
                  ? 'Оба обязательных уровня отмечены пройденными!'
                  : `Отмечено обязательных уровней: ${requiredPassedCount} из 2`}
              </span>
            </div>
            <h2 className="font-display font-extrabold text-xl text-[#263D45]">
              Запусти всю игру с самого начала
            </h2>
            <p className="text-xs sm:text-sm text-[#4C656C] leading-relaxed">
              Игра откроется с главного меню, со всей твоей музыкой и вступлением! Проверь, удобно ли играть на компьютере, телефоне и планшете. Когда пройдёшь уровень — просто поставь галочку ниже.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              data-testid="lesson4-launch-full-game-btn"
              onClick={() => handleLaunchFullGame('desktop')}
              className="btn-game btn-game-primary min-h-[48px] px-4 py-2.5 text-xs sm:text-sm inline-flex items-center gap-2"
            >
              <Monitor className="w-4 h-4" />
              <span>Протестировать на компьютере</span>
            </button>
            <button
              type="button"
              data-testid="lesson4-launch-phone-preview-btn"
              onClick={() => handleLaunchFullGame('phone')}
              className="min-h-[48px] px-4 py-2.5 rounded-2xl bg-[#263D45] hover:bg-[#1A2C32] text-white text-xs sm:text-sm font-extrabold inline-flex items-center gap-2 cursor-pointer"
            >
              <Smartphone className="w-4 h-4 text-[#4EE1D2]" />
              <span>Протестировать на телефоне</span>
            </button>
            <button
              type="button"
              data-testid="lesson4-launch-tablet-preview-btn"
              onClick={() => handleLaunchFullGame('tablet')}
              className="min-h-[48px] px-4 py-2.5 rounded-2xl bg-white hover:bg-[#EAF8F6] border border-[#20B5A7]/45 text-[#116E67] text-xs sm:text-sm font-extrabold inline-flex items-center gap-2 cursor-pointer"
            >
              <Tablet className="w-4 h-4" />
              <span>Протестировать на планшете</span>
            </button>
          </div>
        </div>
      </section>

      {/* Screen Adaptation Task, Live 3-Device Mini-Previews & Touch Controls Settings */}
      <section
        data-testid="lesson4-adaptation-task"
        className="rounded-3xl bg-white border border-[#DFE9E7] p-5 sm:p-6 space-y-5"
      >
        <div className="space-y-1.5 max-w-3xl">
          <h3 className="font-display font-extrabold text-lg text-[#263D45]">
            Задача: адаптируй игру под компьютер, телефон и планшет
          </h3>
          <p className="text-xs sm:text-sm text-[#4C656C] leading-relaxed">
            <strong>Зачем это нужно?</strong> У игроков разные экраны: компьютер (16:9), вытянутый телефон (19.5:9) и планшет (4:3). Игровой мир нельзя растягивать, иначе герой станет плоским или вытянутым! Поэтому под экран подстраивается <strong>только задний фон</strong> — чётко, без размытия и повторного дублирования. Попробуй варианты ниже и сразу посмотри в мини-превью, как меняется игра.
          </p>
        </div>

        {/* Part 1: Background & Start Screen Adaptation Controls */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {/* Background Fit */}
          <div className="rounded-2xl bg-[#F8FBFA] border border-[#DFE9E7] p-4 space-y-2.5">
            <div className="text-xs font-extrabold text-[#263D45]">1. Задний фон в игре</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              <button
                type="button"
                data-testid="lesson4-adapt-bg-cover"
                onClick={() => {
                  soundFx.playClick();
                  setAdaptPreviewScene('level');
                  updateDisplayConfig({ backgroundFit: 'cover-bleed' });
                }}
                className={`min-h-[42px] px-3 py-2 rounded-xl border text-left text-xs font-bold cursor-pointer transition-colors ${
                  displayCfg.backgroundFit === 'cover-bleed'
                    ? 'bg-[#EAF8F6] border-[#20B5A7] text-[#116E67]'
                    : 'bg-white border-[#DFE9E7] text-[#4C656C] hover:border-[#20B5A7]/50'
                }`}
              >
                На весь экран без дыр
              </button>
              <button
                type="button"
                data-testid="lesson4-adapt-bg-margin"
                onClick={() => {
                  soundFx.playClick();
                  setAdaptPreviewScene('level');
                  updateDisplayConfig({ backgroundFit: 'soft-margin' });
                }}
                className={`min-h-[42px] px-3 py-2 rounded-xl border text-left text-xs font-bold cursor-pointer transition-colors ${
                  displayCfg.backgroundFit === 'soft-margin'
                    ? 'bg-[#EAF8F6] border-[#20B5A7] text-[#116E67]'
                    : 'bg-white border-[#DFE9E7] text-[#4C656C] hover:border-[#20B5A7]/50'
                }`}
              >
                С небольшим отступом
              </button>
            </div>
            {displayCfg.backgroundFit === 'soft-margin' && (
              <div className="pt-1 space-y-1">
                <div className="flex items-center justify-between text-[11px] font-semibold text-[#4C656C]">
                  <span>Размер отступа по краям</span>
                  <span>{displayCfg.edgeMarginPct}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={8}
                  step={1}
                  value={displayCfg.edgeMarginPct}
                  onChange={(e) => {
                    setAdaptPreviewScene('level');
                    updateDisplayConfig({ edgeMarginPct: Number(e.target.value) });
                  }}
                  className="w-full accent-[#20B5A7]"
                />
              </div>
            )}
          </div>

          {/* Start Screen Fit */}
          <div className="rounded-2xl bg-[#F8FBFA] border border-[#DFE9E7] p-4 space-y-2.5">
            <div className="text-xs font-extrabold text-[#263D45]">2. Стартовая заставка</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              <button
                type="button"
                data-testid="lesson4-adapt-start-ambient"
                onClick={() => {
                  soundFx.playClick();
                  setAdaptPreviewScene('menu');
                  updateDisplayConfig({ startScreenFit: 'ambient-fill' });
                }}
                className={`min-h-[42px] px-3 py-2 rounded-xl border text-left text-xs font-bold cursor-pointer transition-colors ${
                  displayCfg.startScreenFit === 'ambient-fill'
                    ? 'bg-[#EAF8F6] border-[#20B5A7] text-[#116E67]'
                    : 'bg-white border-[#DFE9E7] text-[#4C656C] hover:border-[#20B5A7]/50'
                }`}
              >
                Формат 16:9 без обрезки
              </button>
              <button
                type="button"
                data-testid="lesson4-adapt-start-cover"
                onClick={() => {
                  soundFx.playClick();
                  setAdaptPreviewScene('menu');
                  updateDisplayConfig({ startScreenFit: 'cover-fill' });
                }}
                className={`min-h-[42px] px-3 py-2 rounded-xl border text-left text-xs font-bold cursor-pointer transition-colors ${
                  displayCfg.startScreenFit === 'cover-fill'
                    ? 'bg-[#EAF8F6] border-[#20B5A7] text-[#116E67]'
                    : 'bg-white border-[#DFE9E7] text-[#4C656C] hover:border-[#20B5A7]/50'
                }`}
              >
                На весь экран без дыр
              </button>
            </div>
          </div>
        </div>

        {/* Live 3-Device Mini-Preview Grid (PC, Phone, Tablet) */}
        <Lesson4AdaptationPreviewGrid
          project={project}
          displayCfg={displayCfg}
          scene={adaptPreviewScene}
          onChangeScene={setAdaptPreviewScene}
          checkedIds={adaptationChecked}
          onToggleCheck={toggleAdaptationCheck}
          onLaunchDevice={handleLaunchFullGame}
        />

        {/* Part 2: Touch Controls Customization with Explanation & Live Phone Preview */}
        <div
          data-testid="lesson4-touch-settings-panel"
          className="rounded-2xl bg-[#F8FBFA] border border-[#DFE9E7] p-4 sm:p-5 space-y-4"
        >
          <div className="space-y-1 max-w-3xl">
            <h4 className="font-display font-extrabold text-base text-[#263D45]">
              3. Настройки кнопок для телефона и планшета
            </h4>
            <p className="text-xs text-[#4C656C] leading-relaxed">
              <strong>Для чего это нужно?</strong> Разным игрокам удобно держать телефон по-разному: правшам обычно легче бегать левым пальцем и прыгать правым, а левшам — наоборот. Размер и прозрачность помогают, чтобы кнопки легко нажимались и при этом не закрывали героя, врагов и ловушки.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-center">
            <div className="space-y-3.5">
              {/* Side */}
              <div className="space-y-1.5">
                <div className="text-xs font-extrabold text-[#263D45]">
                  Где находятся кнопки движения ← →?
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button
                    type="button"
                    data-testid="lesson4-adapt-touch-left"
                    onClick={() => {
                      soundFx.playClick();
                      updateDisplayConfig({ touchMoveSide: 'left' });
                    }}
                    className={`min-h-[42px] px-3 py-2 rounded-xl border text-left text-xs font-bold cursor-pointer transition-colors ${
                      displayCfg.touchMoveSide === 'left'
                        ? 'bg-[#EAF8F6] border-[#20B5A7] text-[#116E67]'
                        : 'bg-white border-[#DFE9E7] text-[#4C656C] hover:border-[#20B5A7]/50'
                    }`}
                  >
                    ← → слева (стандарт)
                  </button>
                  <button
                    type="button"
                    data-testid="lesson4-adapt-touch-right"
                    onClick={() => {
                      soundFx.playClick();
                      updateDisplayConfig({ touchMoveSide: 'right' });
                    }}
                    className={`min-h-[42px] px-3 py-2 rounded-xl border text-left text-xs font-bold cursor-pointer transition-colors ${
                      displayCfg.touchMoveSide === 'right'
                        ? 'bg-[#EAF8F6] border-[#20B5A7] text-[#116E67]'
                        : 'bg-white border-[#DFE9E7] text-[#4C656C] hover:border-[#20B5A7]/50'
                    }`}
                  >
                    ← → справа (зеркально)
                  </button>
                </div>
              </div>

              {/* Scale */}
              <div className="space-y-1.5">
                <div className="text-xs font-extrabold text-[#263D45]">Размер кнопок</div>
                <div className="grid grid-cols-3 gap-2">
                  {LESSON4_TOUCH_SCALE_OPTIONS.map((opt) => {
                    const active = displayCfg.touchButtonScale === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        data-testid={`lesson4-adapt-scale-${opt.id}`}
                        onClick={() => {
                          soundFx.playClick();
                          updateDisplayConfig({ touchButtonScale: opt.id });
                        }}
                        className={`min-h-[48px] px-2.5 py-2 rounded-xl border text-left cursor-pointer transition-colors ${
                          active
                            ? 'bg-[#EAF8F6] border-[#20B5A7] text-[#116E67]'
                            : 'bg-white border-[#DFE9E7] text-[#4C656C] hover:border-[#20B5A7]/50'
                        }`}
                      >
                        <div className="text-xs font-extrabold">{opt.label}</div>
                        <div className="text-[10px] opacity-80 leading-tight">{opt.desc}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Opacity */}
              <div className="space-y-1.5">
                <div className="text-xs font-extrabold text-[#263D45]">Прозрачность кнопок</div>
                <div className="grid grid-cols-3 gap-2">
                  {LESSON4_TOUCH_OPACITY_OPTIONS.map((opt) => {
                    const active = displayCfg.touchButtonOpacity === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        data-testid={`lesson4-adapt-opacity-${opt.id}`}
                        onClick={() => {
                          soundFx.playClick();
                          updateDisplayConfig({ touchButtonOpacity: opt.id });
                        }}
                        className={`min-h-[48px] px-2.5 py-2 rounded-xl border text-left cursor-pointer transition-colors ${
                          active
                            ? 'bg-[#EAF8F6] border-[#20B5A7] text-[#116E67]'
                            : 'bg-white border-[#DFE9E7] text-[#4C656C] hover:border-[#20B5A7]/50'
                        }`}
                      >
                        <div className="text-xs font-extrabold">{opt.label}</div>
                        <div className="text-[10px] opacity-80 leading-tight">{opt.desc}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="text-[11px] text-[#667D82] leading-snug">
                Все настройки экрана и кнопок сохраняются в проекте, превью и итоговом HTML-файле.
              </div>
            </div>

            <TouchButtonsLivePreview project={project} displayCfg={displayCfg} />
          </div>
        </div>

        {/* Self-check checklist */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
          {LESSON4_ADAPTATION_CHECKLIST.map((item) => {
            const checked = adaptationChecked.includes(item.id);
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => toggleAdaptationCheck(item.id)}
                className={`min-h-[42px] px-3 py-2 rounded-xl border text-left flex items-center gap-2.5 cursor-pointer transition-colors ${
                  checked
                    ? 'bg-[#EAF8F6] border-[#20B5A7] text-[#116E67]'
                    : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#263D45] hover:border-[#20B5A7]/50'
                }`}
              >
                {checked ? (
                  <CheckSquare className="w-4 h-4 text-[#20B5A7] shrink-0" />
                ) : (
                  <Square className="w-4 h-4 text-[#9AAEB2] shrink-0" />
                )}
                <span className="text-xs font-semibold leading-snug">{item.label}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Start Screen Quick Edit Card */}
      <section className="rounded-2xl bg-white border border-[#DFE9E7] p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-[#EAF8F6] text-[#168E86] flex items-center justify-center shrink-0">
            <Home className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="text-sm font-extrabold text-[#263D45] truncate">
              Стартовый экран: {project.runnerGame.startScreen.title || 'Моя игра'}
            </div>
            <div className="text-xs text-[#5B737B]">
              Если кнопка «Начать» или заголовок смотрятся неровно — можно быстро поправить.
            </div>
          </div>
        </div>
        {onOpenStartScreenEditor && (
          <button
            type="button"
            data-testid="lesson4-edit-start-screen-btn"
            onClick={() => {
              soundFx.playClick();
              onOpenStartScreenEditor();
            }}
            className="min-h-[40px] px-4 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] hover:bg-[#EAF8F6] hover:border-[#20B5A7]/50 text-xs font-extrabold text-[#263D45] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Wrench className="w-3.5 h-3.5 text-[#168E86]" />
            <span>Исправить стартовый экран</span>
          </button>
        )}
      </section>

      {/* Created Levels Checklist & Quick Fix Cards */}
      <div className={`grid grid-cols-1 ${hasL3 ? 'lg:grid-cols-3' : 'lg:grid-cols-2'} gap-4`}>
        {levelCards.map(({ idx, label, role, optional, done, level, editedNote }) => {
          const sawEngineWin = Boolean(engineHintLevel[idx]);
          return (
            <section
              key={idx}
              data-testid={`lesson4-level-card-${idx + 1}`}
              className={`rounded-3xl bg-white border p-5 flex flex-col justify-between gap-4 ${
                done
                  ? 'border-[#20B5A7]/60'
                  : optional
                    ? 'border-dashed border-[#9679DD]/50'
                    : 'border-[#DFE9E7]'
              }`}
            >
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span
                    className={`px-2.5 py-0.5 rounded-lg text-[11px] font-extrabold inline-flex items-center gap-1 ${
                      optional
                        ? 'bg-[#EFEAFB] text-[#4B3687]'
                        : 'bg-[#EAF8F6] text-[#116E67]'
                    }`}
                  >
                    {optional && <Crown className="w-3 h-3" />}
                    <span>{optional ? 'Бонус +5 киберонов' : 'Обязательно'}</span>
                  </span>
                  {done && (
                    <span className="inline-flex items-center gap-1 text-xs font-extrabold text-[#116E67]">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Отмечено</span>
                    </span>
                  )}
                </div>

                <div>
                  <h3 className="font-display font-extrabold text-lg text-[#263D45]">
                    {label} · {level?.name || label}
                  </h3>
                  <p className="text-xs text-[#4C656C] mt-0.5">{role}</p>
                </div>

                {/* Manual Self-Check Toggle (NEVER blocked by engine detection!) */}
                <button
                  type="button"
                  data-testid={`lesson4-manual-check-level-${idx + 1}`}
                  onClick={() => toggleManualPass(idx)}
                  className={`w-full min-h-[50px] px-3.5 py-2.5 rounded-2xl border text-left flex items-center gap-3 cursor-pointer transition-colors ${
                    done
                      ? 'bg-[#EAF8F6] border-[#20B5A7] text-[#116E67]'
                      : 'bg-[#FFFDF4] border-[#F3C54A]/70 text-[#4C3A0D] hover:border-[#20B5A7]'
                  }`}
                >
                  {done ? (
                    <CheckSquare className="w-5 h-5 text-[#20B5A7] shrink-0" />
                  ) : (
                    <Square className="w-5 h-5 text-[#9AAEB2] shrink-0" />
                  )}
                  <div className="min-w-0">
                    <div className="text-xs font-extrabold leading-snug">
                      {done ? 'Я прошёл(а) этот уровень ✓' : 'Отметить: я прошёл(а) уровень'}
                    </div>
                    {optional && !done && (
                      <div className="text-[10px] font-bold text-[#6E52B8] inline-flex items-center gap-1 mt-0.5">
                        <Coins className="w-3 h-3" />
                        <span>Открой +5 бонусных киберонов!</span>
                      </div>
                    )}
                  </div>
                </button>

                {sawEngineWin && !done && (
                  <div className="text-[11px] font-bold text-[#116E67] bg-[#EAF8F6] rounded-xl px-3 py-1.5">
                    Мы заметили победу! Нажми на галочку выше, чтобы засчитать уровень.
                  </div>
                )}

                {editedNote && done && (
                  <div className="text-[11px] text-[#7D5700] bg-[#FFF9E8] rounded-xl px-3 py-1.5">
                    Ты редактировал(а) уровень после отметки — при желании пробеги ещё раз.
                  </div>
                )}
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  data-testid={`lesson4-edit-level-${idx + 1}-btn`}
                  disabled={!level}
                  onClick={() => {
                    soundFx.playClick();
                    setEditorLevelIdx(idx);
                  }}
                  className="flex-1 min-w-[130px] min-h-[42px] px-3 py-2 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] hover:bg-[#EAF8F6] hover:border-[#20B5A7]/50 text-xs font-extrabold text-[#263D45] inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-45"
                >
                  <Wrench className="w-3.5 h-3.5 text-[#168E86]" />
                  <span>Исправить</span>
                </button>
                <button
                  type="button"
                  data-testid={`lesson4-test-level-${idx + 1}-btn`}
                  disabled={!level}
                  onClick={() => handleLaunchSingleLevel(idx, 'desktop')}
                  className="flex-1 min-w-[130px] min-h-[42px] px-3 py-2 rounded-xl bg-[#20B5A7] hover:bg-[#19998D] text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-45"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  <span>Открыть уровень</span>
                </button>
              </div>
            </section>
          );
        })}
      </div>

      {/* Device Playtest Frame Modal */}
      {previewSession && (
        <DevicePlaytestFrame
          key={`${previewSession.mode}-${previewSession.levelIdx}-${previewSession.nonce}`}
          project={project}
          activeLevelIndex={previewSession.levelIdx}
          previewTarget={previewSession.mode === 'full' ? 'menu' : 'level'}
          autoStartLevel={previewSession.mode === 'level'}
          initialDevice={previewSession.device}
          title={
            previewSession.mode === 'full'
              ? `Полный тест: ${project.runnerGame.startScreen.title || 'Моя игра'}`
              : `Тест: Уровень ${previewSession.levelIdx + 1}`
          }
          onClose={() => setPreviewSession(null)}
          onEngineSnapshot={handleEngineSnapshot}
          onChangeTouchMoveSide={(side) => updateDisplayConfig({ touchMoveSide: side })}
        />
      )}

      {/* Fullscreen TilemapEditor with Semi-Transparent Task Overlay */}
      {editorLevelIdx !== null && activeEditorLevel && (
        <TilemapEditor
          project={project}
          level={activeEditorLevel}
          levelIndex={editorLevelIdx}
          defaultFullscreen={true}
          lesson3Level2Mode={true}
          saveStatus={saveStatus}
          onSaveRequest={onSaveProjectNow}
          onUpdateProject={onUpdateProject}
          onUpdateLevel={(patch) => handleUpdateLevel(editorLevelIdx, patch)}
          onExitFullscreen={() => setEditorLevelIdx(null)}
          taskOverlay={
            <Lesson4EditorTaskOverlay
              badgeLabel="Урок 4 · Исправление"
              title={`Уровень ${editorLevelIdx + 1}`}
              steps={[
                'Поправь сложные прыжки, платформы или врагов.',
                'Сохрани и вернись, чтобы отметить галочку прохождения.',
              ]}
              hint="Выход из редактора — кнопка сверху или Esc."
              statusLabel={
                isLevelMarkedPassed(l4[getTestKey(editorLevelIdx)])
                  ? 'Отмечен пройденным ✓'
                  : 'Редактирование'
              }
              isCompleted={isLevelMarkedPassed(l4[getTestKey(editorLevelIdx)])}
              returnButtonLabel="Вернуться в тест"
              onReturnToLesson={() => setEditorLevelIdx(null)}
            />
          }
        />
      )}
    </div>
  );
}
