import { useCallback, useEffect, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  CheckSquare,
  Coins,
  Crown,
  Gamepad2,
  HelpCircle,
  Home,
  Maximize2,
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
  LESSON4_TOUCH_PLACEMENT_QUESTION,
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
  DEVICE_CHECK_IDS,
  Lesson4AdaptationPreviewGrid,
  TouchButtonsLivePreview,
  type AdaptationPreviewScene,
} from './Lesson4AdaptationPreviewGrid';
import { Lesson4EditorTaskOverlay } from './Lesson4EditorTaskOverlay';
import { Lesson3SequentialStage } from './Lesson3SequentialStage';

interface Lesson4PlaytestStepProps {
  project: Project;
  saveStatus?: SaveStatus;
  onSaveProjectNow?: () => Promise<void> | void;
  onUpdateProject: (updater: (prev: Project) => Project) => void;
  onGoToStepId?: (stepId: string) => void;
  onOpenStartScreenEditor?: () => void;
}

type LevelIdx = 0 | 1 | 2;

export function Lesson4PlaytestStep({
  project,
  saveStatus = 'saved',
  onSaveProjectNow,
  onUpdateProject,
  onGoToStepId,
  onOpenStartScreenEditor,
}: Lesson4PlaytestStepProps) {
  const l4 = getLesson4State(project);
  const displayCfg = getRunnerDisplayConfig(project);
  const adaptationChecked = l4.adaptationTaskChecked ?? [];
  const testedDevices = l4.testedDevices ?? [];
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
  const [bgTouched, setBgTouched] = useState(false);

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

  const recordTestedDevice = useCallback(
    (device: PlaytestDeviceMode) => {
      onUpdateProject((prev) =>
        withLesson4State(prev, (prevL4) => {
          const existing = prevL4.testedDevices ?? [];
          if (existing.includes(device)) return {};
          return { testedDevices: [...existing, device] };
        }),
      );
    },
    [onUpdateProject],
  );

  const handleSelectTouchQuizAnswer = (optionId: string, correct: boolean) => {
    if (correct) soundFx.playSuccess();
    else soundFx.playClick();
    onUpdateProject((prev) =>
      withLesson4State(prev, { touchPlacementAnswer: optionId }),
    );
  };

  const toggleFullGameConfirmed = () => {
    const nextVal = !l4.fullGamePlayableConfirmed;
    if (nextVal) soundFx.playSuccess();
    else soundFx.playClick();
    onUpdateProject((prev) =>
      withLesson4State(prev, { fullGamePlayableConfirmed: nextVal }),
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
    onUpdateProject((prev) =>
      withLesson4State(prev, (prevL4) => {
        const existing = prevL4.testedDevices ?? [];
        return {
          fullRunTested: true,
          testedDevices: existing.includes(device) ? existing : [...existing, device],
        };
      }),
    );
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
  const fullGameConfirmed = Boolean(l4.fullGamePlayableConfirmed);
  const requiredPassedCount = (l1Done ? 1 : 0) + (l2Done ? 1 : 0);

  const selectedQuizOpt = LESSON4_TOUCH_PLACEMENT_QUESTION.options.find(
    (o) => o.id === l4.touchPlacementAnswer,
  );
  const quizAnsweredCorrect = Boolean(selectedQuizOpt?.correct);

  const allDevicesChecked =
    adaptationChecked.includes(DEVICE_CHECK_IDS.desktop) &&
    adaptationChecked.includes(DEVICE_CHECK_IDS.phone) &&
    adaptationChecked.includes(DEVICE_CHECK_IDS.tablet);

  const touchSectionUnlocked = Boolean(
    bgTouched ||
      adaptationChecked.length > 0 ||
      l4.touchPlacementAnswer ||
      l4.fullRunTested ||
      l1Done ||
      l2Done,
  );

  const fullscreenSectionUnlocked = Boolean(
    quizAnsweredCorrect || l4.fullRunTested || l1Done || l2Done || allDevicesChecked,
  );

  const canGoToStep6FromOverlay =
    allDevicesChecked &&
    adaptationChecked.includes('touch-side-tested') &&
    l1Done &&
    l2Done &&
    fullGameConfirmed;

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
            role: 'Дополнительный финальный бой (+5 киберонов)',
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
      {/* 1. Background & Adaptation Task with Methodology + Mini-Preview Grid Directly Below */}
      <section
        data-testid="lesson4-adaptation-task"
        className="rounded-3xl bg-white border border-[#DFE9E7] p-5 sm:p-6 space-y-5"
      >
        <div className="space-y-2 max-w-3xl">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg bg-[#EAF8F6] border border-[#20B5A7]/30 text-[11px] font-extrabold text-[#116E67]">
            <Monitor className="w-3.5 h-3.5" />
            <span>Задача 1 · Настрой фон и вид игры на разных экранах</span>
          </div>
          <h2 className="font-display font-extrabold text-xl text-[#263D45]">
            Адаптируй игру под компьютер, телефон и планшет
          </h2>
          <p className="text-xs sm:text-sm text-[#4C656C] leading-relaxed">
            <strong>Методология:</strong> у игроков разные экраны — широкий компьютер (16:9), вытянутый телефон (19.5:9) и высокий планшет (4:3). Игровой мир нельзя растягивать, иначе герой и платформы станут плоскими. И нельзя ставить вторую копию фона по бокам — тогда появляются двойные деревья и некрасивые швы.
          </p>
          <p className="text-xs font-extrabold text-[#116E67] bg-[#EAF8F6]/70 border border-[#20B5A7]/25 rounded-xl px-3.5 py-2">
            Сейчас проходить уровни до конца не обязательно — просто выбери вид фона и посмотри в мини-превью ниже, чтобы игра везде смотрелась ровно и красиво!
          </p>
        </div>

        {/* Unified Background Adaptation Control: ONE simple choice for both start screen and gameplay */}
        <div className="rounded-2xl bg-[#F8FBFA] border border-[#DFE9E7] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs sm:text-sm font-extrabold text-[#263D45]">
              Выбери, как подстроить фон под телефон и планшет:
            </div>
            <span className="text-[11px] font-semibold text-[#5B737B]">
              Герой, кнопки и предметы всегда остаются ровными
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            <button
              type="button"
              data-testid="lesson4-adapt-bg-cover"
              onClick={() => {
                soundFx.playClick();
                setBgTouched(true);
                updateDisplayConfig({
                  backgroundFit: 'cover-bleed',
                  startScreenFit: 'cover-fill',
                });
              }}
              className={`min-h-[68px] px-4 py-3 rounded-2xl border-2 text-left cursor-pointer transition-colors ${
                displayCfg.backgroundFit === 'cover-bleed'
                  ? 'bg-[#EAF8F6] border-[#20B5A7] text-[#116E67]'
                  : 'bg-white border-[#DFE9E7] text-[#263D45] hover:border-[#20B5A7]/50'
              }`}
            >
              <div className="text-xs sm:text-sm font-extrabold">
                1. Фон на весь экран
              </div>
              <div className="text-[11px] opacity-85 mt-0.5 leading-snug">
                Фон тянется до самых краёв экрана без чёрных полос и дублей. Персонаж и предметы внутри не искажаются.
              </div>
            </button>

            <button
              type="button"
              data-testid="lesson4-adapt-bg-margin"
              onClick={() => {
                soundFx.playClick();
                setBgTouched(true);
                updateDisplayConfig({
                  backgroundFit: 'soft-margin',
                  startScreenFit: 'ambient-fill',
                  edgeMarginPct: Math.max(1, Math.min(5, displayCfg.edgeMarginPct || 2)),
                });
              }}
              className={`min-h-[68px] px-4 py-3 rounded-2xl border-2 text-left cursor-pointer transition-colors ${
                displayCfg.backgroundFit === 'soft-margin'
                  ? 'bg-[#EAF8F6] border-[#20B5A7] text-[#116E67]'
                  : 'bg-white border-[#DFE9E7] text-[#263D45] hover:border-[#20B5A7]/50'
              }`}
            >
              <div className="text-xs sm:text-sm font-extrabold">
                2. Маленькие отступы по краям
              </div>
              <div className="text-[11px] opacity-85 mt-0.5 leading-snug">
                По краям экрана остаются аккуратные маленькие поля (1–5%). Весь кадр 16:9 виден целиком.
              </div>
            </button>
          </div>

          {displayCfg.backgroundFit === 'soft-margin' && (
            <div className="rounded-xl bg-white border border-[#DFE9E7] px-3.5 py-2.5 space-y-1.5 max-w-md">
              <div className="flex items-center justify-between text-[11px] font-bold text-[#263D45]">
                <span>Размер маленьких отступов по краям</span>
                <span className="text-[#168E86] font-extrabold">
                  {Math.max(1, Math.min(5, displayCfg.edgeMarginPct || 2))}%
                </span>
              </div>
              <input
                type="range"
                data-testid="lesson4-adapt-margin-slider"
                min={1}
                max={5}
                step={1}
                value={Math.max(1, Math.min(5, displayCfg.edgeMarginPct || 2))}
                onChange={(e) => {
                  setBgTouched(true);
                  updateDisplayConfig({ edgeMarginPct: Number(e.target.value) });
                }}
                className="w-full accent-[#20B5A7]"
              />
            </div>
          )}
        </div>

        {/* Live 3-Device Mini-Preview Grid DIRECTLY beneath the task */}
        <Lesson4AdaptationPreviewGrid
          project={project}
          displayCfg={displayCfg}
          scene={adaptPreviewScene}
          onChangeScene={setAdaptPreviewScene}
          checkedIds={adaptationChecked}
          onToggleCheck={toggleAdaptationCheck}
          onLaunchDevice={handleLaunchFullGame}
        />

        {/* Start Screen Quick Edit Card */}
        {onOpenStartScreenEditor && (
          <div className="rounded-2xl bg-[#F8FBFA] border border-[#DFE9E7] p-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <Home className="w-4 h-4 text-[#168E86] shrink-0" />
              <span className="text-xs font-semibold text-[#4C656C]">
                Стартовый экран: <strong className="text-[#263D45]">{project.runnerGame.startScreen.title || 'Моя игра'}</strong> — если кнопка или заголовок сдвинулись, можно быстро поправить.
              </span>
            </div>
            <button
              type="button"
              data-testid="lesson4-edit-start-screen-btn"
              onClick={() => {
                soundFx.playClick();
                onOpenStartScreenEditor();
              }}
              className="min-h-[38px] px-3.5 rounded-xl border border-[#DFE9E7] bg-white hover:bg-[#EAF8F6] hover:border-[#20B5A7]/50 text-xs font-extrabold text-[#263D45] inline-flex items-center gap-1.5 cursor-pointer shrink-0"
            >
              <Wrench className="w-3.5 h-3.5 text-[#168E86]" />
              <span>Исправить стартовый экран</span>
            </button>
          </div>
        )}
      </section>

      {/* 2. Touch Buttons Task + Two Layout Options + Methodology & Quiz */}
      <Lesson3SequentialStage
        subtleLocked
        testId="lesson4-playtest-stage-adaptation"
        unlocked={touchSectionUnlocked}
        completed={quizAnsweredCorrect && displayCfg.touchControlsEnabled}
        lockHint="Сначала попробуй настройки фона или отметь одно из мини-превью выше — тогда откроется настройка сенсорных кнопок!"
      >
        <section
          data-testid="lesson4-touch-settings-panel"
          className="rounded-3xl bg-white border border-[#DFE9E7] p-5 sm:p-6 space-y-5"
        >
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="space-y-1.5 max-w-2xl">
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg bg-[#FFF7ED] border border-[#F28C69]/40 text-[11px] font-extrabold text-[#9B3B1E]">
                <Gamepad2 className="w-3.5 h-3.5" />
                <span>Задача 2 · Кнопки для сенсорного экрана</span>
              </div>
              <h3 className="font-display font-extrabold text-lg text-[#263D45]">
                А теперь добавь кнопки в игру, чтобы в неё можно было играть на сенсорном экране!
              </h3>
              <p className="text-xs sm:text-sm text-[#4C656C] leading-relaxed">
                На телефоне и планшете нет клавиатуры. Включи сенсорные кнопки и выбери один из двух удобных вариантов расположения — они появятся только во время игры (на заставке они мешать не будут).
              </p>
            </div>
            <button
              type="button"
              data-testid="lesson4-toggle-touch-controls-btn"
              onClick={() => {
                soundFx.playSuccess();
                updateDisplayConfig({ touchControlsEnabled: !displayCfg.touchControlsEnabled });
              }}
              className={`min-h-[44px] px-4 py-2 rounded-2xl border text-xs font-extrabold inline-flex items-center gap-2 cursor-pointer shrink-0 transition-colors ${
                displayCfg.touchControlsEnabled
                  ? 'bg-[#EAF8F6] border-[#20B5A7] text-[#116E67]'
                  : 'bg-[#20B5A7] border-[#20B5A7] text-white'
              }`}
            >
              {displayCfg.touchControlsEnabled ? (
                <>
                  <CheckCircle2 className="w-4 h-4 text-[#20B5A7]" />
                  <span>Кнопки добавлены в игру</span>
                </>
              ) : (
                <>
                  <Smartphone className="w-4 h-4" />
                  <span>Добавить кнопки в игру</span>
                </>
              )}
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-center">
            <div className="space-y-4">
              {/* Two Layout Variants */}
              <div className="space-y-1.5">
                <div className="text-xs font-extrabold text-[#263D45]">
                  Выбери один из двух вариантов расположения:
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    data-testid="lesson4-adapt-touch-left"
                    onClick={() => {
                      soundFx.playClick();
                      updateDisplayConfig({ touchMoveSide: 'left', touchControlsEnabled: true });
                    }}
                    className={`min-h-[60px] px-3.5 py-2.5 rounded-2xl border text-left cursor-pointer transition-colors ${
                      displayCfg.touchMoveSide === 'left'
                        ? 'bg-[#EAF8F6] border-[#20B5A7] text-[#116E67]'
                        : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#263D45] hover:border-[#20B5A7]/50'
                    }`}
                  >
                    <div className="text-xs font-extrabold">Вариант 1 · Стандарт</div>
                    <div className="text-[11px] opacity-85 mt-0.5">
                      ← → слева, Атака и Прыжок справа
                    </div>
                  </button>
                  <button
                    type="button"
                    data-testid="lesson4-adapt-touch-right"
                    onClick={() => {
                      soundFx.playClick();
                      updateDisplayConfig({ touchMoveSide: 'right', touchControlsEnabled: true });
                    }}
                    className={`min-h-[60px] px-3.5 py-2.5 rounded-2xl border text-left cursor-pointer transition-colors ${
                      displayCfg.touchMoveSide === 'right'
                        ? 'bg-[#EAF8F6] border-[#20B5A7] text-[#116E67]'
                        : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#263D45] hover:border-[#20B5A7]/50'
                    }`}
                  >
                    <div className="text-xs font-extrabold">Вариант 2 · Зеркальный</div>
                    <div className="text-[11px] opacity-85 mt-0.5">
                      Атака слева, ← → и Прыжок справа
                    </div>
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
                            : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#4C656C] hover:border-[#20B5A7]/50'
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
                            : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#4C656C] hover:border-[#20B5A7]/50'
                        }`}
                      >
                        <div className="text-xs font-extrabold">{opt.label}</div>
                        <div className="text-[10px] opacity-80 leading-tight">{opt.desc}</div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <TouchButtonsLivePreview project={project} displayCfg={displayCfg} />
          </div>

          {/* Methodology Explanation + Child Question: Why NOT top or middle? */}
          <div
            data-testid="lesson4-touch-position-quiz"
            className="rounded-2xl bg-[#FAF9FE] border border-[#9679DD]/40 p-4 space-y-3"
          >
            <div className="space-y-1">
              <div className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#4B3687]">
                <HelpCircle className="w-4 h-4 text-[#6E52B8]" />
                <span>Почему кнопки стоят внизу по углам, а не сверху и не посередине?</span>
              </div>
              <p className="text-xs text-[#4C656C] leading-relaxed">
                Когда человек держит телефон двумя руками, его большие пальцы сами ложатся в нижние углы экрана. Сверху до кнопок трудно дотянуться (там обычно сердечки и счёт), а если поставить их посередине — пальцы закроют героя, врагов и платформы!
              </p>
            </div>

            <div className="text-xs font-extrabold text-[#263D45]">
              Ответь на вопрос: {LESSON4_TOUCH_PLACEMENT_QUESTION.question}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
              {LESSON4_TOUCH_PLACEMENT_QUESTION.options.map((opt) => {
                const selected = l4.touchPlacementAnswer === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    data-testid={`lesson4-touch-quiz-${opt.id}`}
                    onClick={() => handleSelectTouchQuizAnswer(opt.id, opt.correct)}
                    className={`rounded-xl border p-3 text-left text-xs font-semibold leading-snug cursor-pointer transition-colors ${
                      selected
                        ? opt.correct
                          ? 'bg-[#EAF8F6] border-[#20B5A7] text-[#116E67]'
                          : 'bg-[#FFF5F0] border-[#F28C69] text-[#9B3B1E]'
                        : 'bg-white border-[#DFE9E7] text-[#263D45] hover:border-[#9679DD]/60'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>

            {selectedQuizOpt && (
              <div
                className={`rounded-xl px-3.5 py-2 text-xs font-semibold ${
                  selectedQuizOpt.correct
                    ? 'bg-[#EAF8F6] text-[#116E67] border border-[#20B5A7]/35'
                    : 'bg-[#FFF5F0] text-[#9B3B1E] border border-[#F28C69]/45'
                }`}
              >
                {selectedQuizOpt.feedback}
              </div>
            )}
          </div>
        </section>
      </Lesson3SequentialStage>

      {/* 3. Fullscreen Preview Launcher with Docked Task Panel Inside Preview */}
      <Lesson3SequentialStage
        subtleLocked
        testId="lesson4-playtest-stage-fullscreen"
        unlocked={fullscreenSectionUnlocked}
        completed={allDevicesChecked}
        lockHint="Ответь на вопрос про расположение кнопок выше — и откроется проверка на весь экран!"
      >
        <section className="rounded-3xl bg-gradient-to-br from-[#EAF8F6] via-white to-[#FFFDF4] border border-[#20B5A7]/40 p-5 sm:p-6 space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1.5 max-w-2xl">
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg bg-white border border-[#20B5A7]/30 text-[11px] font-extrabold text-[#116E67]">
                <Maximize2 className="w-3.5 h-3.5 text-[#20B5A7]" />
                <span>Задача 3 · Проверка на весь экран</span>
              </div>
              <h3 className="font-display font-extrabold text-xl text-[#263D45]">
                Открой игру на весь экран и проверь все устройства
              </h3>
              <p className="text-xs sm:text-sm text-[#4C656C] leading-relaxed">
                Справа внутри полноэкранного окна появится список задач: переключай сверху <strong>Компьютер → Телефон → Планшет</strong> и ставь галочки, всё ли ровно работает и удобно ли нажимать кнопки. Когда пройдёшь оба уровня и всё отметишь — прямо там откроется кнопка <strong>«Далее на шаг 6»</strong>!
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                data-testid="lesson4-launch-full-game-btn"
                onClick={() => handleLaunchFullGame('desktop')}
                className="btn-game btn-game-primary min-h-[48px] px-4 py-2.5 text-xs sm:text-sm inline-flex items-center gap-2"
              >
                <Maximize2 className="w-4 h-4" />
                <span>Проверить на весь экран</span>
              </button>
              <button
                type="button"
                data-testid="lesson4-launch-phone-preview-btn"
                onClick={() => handleLaunchFullGame('phone')}
                className="min-h-[48px] px-4 py-2.5 rounded-2xl bg-[#263D45] hover:bg-[#1A2C32] text-white text-xs sm:text-sm font-extrabold inline-flex items-center gap-2 cursor-pointer"
              >
                <Smartphone className="w-4 h-4 text-[#4EE1D2]" />
                <span>Телефон</span>
              </button>
              <button
                type="button"
                data-testid="lesson4-launch-tablet-preview-btn"
                onClick={() => handleLaunchFullGame('tablet')}
                className="min-h-[48px] px-4 py-2.5 rounded-2xl bg-white hover:bg-[#EAF8F6] border border-[#20B5A7]/45 text-[#116E67] text-xs sm:text-sm font-extrabold inline-flex items-center gap-2 cursor-pointer"
              >
                <Tablet className="w-4 h-4" />
                <span>Планшет</span>
              </button>
            </div>
          </div>

          {/* Quick mirror of the adaptation self-check checklist on the step page */}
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
                      : 'bg-white border-[#DFE9E7] text-[#263D45] hover:border-[#20B5A7]/50'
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
      </Lesson3SequentialStage>

      {/* 4. Two Core Levels Playability Check + Mandatory Final Confirmation */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display font-extrabold text-lg text-[#263D45]">
              Проверка 2 уровней на проходимость ({requiredPassedCount} из 2)
            </h3>
            <p className="text-xs text-[#4C656C]">
              Базовая игра состоит из 2 уровней. Пройди оба и обязательно отметь ниже, что игру можно пройти до конца.
            </p>
          </div>
          {!hasL3 && (
            <span className="text-[11px] font-bold text-[#6E52B8] bg-[#FAF9FE] border border-dashed border-[#9679DD]/45 px-3 py-1 rounded-xl">
              Уровень 3 с боссом — необязательное дополнение на шаге 3 (доп.)
            </span>
          )}
        </div>

        <div className={`grid grid-cols-1 ${hasL3 ? 'lg:grid-cols-3' : 'lg:grid-cols-2'} gap-4`}>
          {levelCards.map(({ idx, label, role, optional, done, level, editedNote }) => {
            const sawEngineWin = Boolean(engineHintLevel[idx]);
            const cardUnlocked =
              idx === 0
                ? true
                : idx === 1
                  ? l1Done || l2Done
                  : l2Done || l3Done;
            const cardLockHint =
              idx === 1
                ? 'Сначала отметь Уровень 1 пройденным — откроется Уровень 2.'
                : 'Сначала отметь Уровень 2 пройденным — откроется дополнительный Уровень 3.';
            return (
              <Lesson3SequentialStage
                key={idx}
                subtleLocked
                testId={`lesson4-level-stage-${idx + 1}`}
                unlocked={cardUnlocked}
                completed={done}
                lockHint={cardLockHint}
              >
                <section
                  data-testid={`lesson4-level-card-${idx + 1}`}
                  className={`h-full rounded-3xl bg-white border p-5 flex flex-col justify-between gap-4 ${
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
                      <h4 className="font-display font-extrabold text-lg text-[#263D45]">
                        {label} · {level?.name || label}
                      </h4>
                      <p className="text-xs text-[#4C656C] mt-0.5">{role}</p>
                    </div>

                    {/* Manual Self-Check Toggle */}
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
              </Lesson3SequentialStage>
            );
          })}
        </div>

        {/* Mandatory Explicit Confirmation: Game Works & Can Be Completed to the End */}
        <button
          type="button"
          data-testid="lesson4-confirm-game-completable"
          onClick={toggleFullGameConfirmed}
          className={`w-full rounded-2xl border-2 p-4 text-left flex items-center gap-3.5 cursor-pointer transition-colors ${
            fullGameConfirmed
              ? 'bg-[#EAF8F6] border-[#20B5A7] text-[#116E67]'
              : 'bg-[#FFFDF4] border-[#F3C54A] text-[#4C3A0D] hover:border-[#20B5A7]'
          }`}
        >
          {fullGameConfirmed ? (
            <CheckSquare className="w-6 h-6 text-[#20B5A7] shrink-0" />
          ) : (
            <Square className="w-6 h-6 text-[#9AAEB2] shrink-0" />
          )}
          <div className="space-y-0.5">
            <div className="text-sm font-display font-extrabold">
              Подтверждаю: игра работает, и её можно пройти до конца!
            </div>
            <div className="text-xs opacity-85">
              Обязательная отметка тестировщика: я проверил(а) оба уровня и убедился(лась), что нет тупиков и игра доходит до победы.
            </div>
          </div>
        </button>
      </div>

      {/* Device Playtest Frame Modal with Docked Side Task Panel */}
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
          onDeviceChange={recordTestedDevice}
          onChangeTouchMoveSide={(side) => updateDisplayConfig({ touchMoveSide: side })}
          taskPanel={({ device, close }) => (
            <div className="space-y-3.5 text-white" data-testid="lesson4-fullscreen-task-panel">
              <div className="space-y-1">
                <div className="text-[11px] font-extrabold uppercase tracking-wide text-[#4EE1D2]">
                  Задача проверки
                </div>
                <h4 className="font-display font-extrabold text-sm sm:text-base leading-snug">
                  Переключай экраны и ставь галочки
                </h4>
                <p className="text-[11px] text-white/75 leading-relaxed">
                  Переключай форматы сверху: <strong>Компьютер → Телефон → Планшет</strong>. Проверь, что фон без дублей, а кнопки удобные!
                </p>
              </div>

              {/* Visited devices pills */}
              <div className="flex flex-wrap gap-1.5">
                {([
                  { id: 'desktop' as const, label: 'ПК', icon: Monitor },
                  { id: 'phone' as const, label: 'Телефон', icon: Smartphone },
                  { id: 'tablet' as const, label: 'Планшет', icon: Tablet },
                ]).map((d) => {
                  const Icon = d.icon;
                  const seen = testedDevices.includes(d.id) || device === d.id;
                  return (
                    <span
                      key={d.id}
                      className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-extrabold border ${
                        seen
                          ? 'bg-[#20B5A7]/25 border-[#4EE1D2]/60 text-[#B8F5ED]'
                          : 'bg-white/5 border-white/15 text-white/55'
                      }`}
                    >
                      <Icon className="w-3 h-3" />
                      <span>{d.label}</span>
                    </span>
                  );
                })}
              </div>

              {/* Interactive Checklist right inside Fullscreen Preview */}
              <div className="space-y-1.5">
                <div className="text-[11px] font-bold text-white/80">1. Проверка экранов:</div>
                {([
                  { id: DEVICE_CHECK_IDS.desktop, label: 'На компьютере всё ровно' },
                  { id: DEVICE_CHECK_IDS.phone, label: 'На телефоне фон без дублей, кнопки удобны' },
                  { id: DEVICE_CHECK_IDS.tablet, label: 'На планшете ничего не растянуто' },
                  { id: 'touch-side-tested', label: 'Управлять удобно и ничего не мешает' },
                ]).map((item) => {
                  const checked = adaptationChecked.includes(item.id);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      data-testid={`fullscreen-check-${item.id}`}
                      onClick={() => toggleAdaptationCheck(item.id)}
                      className={`w-full px-2.5 py-2 rounded-xl border text-left flex items-start gap-2 cursor-pointer transition-colors ${
                        checked
                          ? 'bg-[#20B5A7]/25 border-[#4EE1D2]/70 text-white'
                          : 'bg-white/5 border-white/15 text-white/80 hover:bg-white/10'
                      }`}
                    >
                      {checked ? (
                        <CheckSquare className="w-4 h-4 text-[#4EE1D2] shrink-0 mt-0.5" />
                      ) : (
                        <Square className="w-4 h-4 text-white/45 shrink-0 mt-0.5" />
                      )}
                      <span className="text-[11px] font-semibold leading-snug">{item.label}</span>
                    </button>
                  );
                })}
              </div>

              <div className="space-y-1.5">
                <div className="text-[11px] font-bold text-white/80">2. Проходимость уровней:</div>
                <button
                  type="button"
                  onClick={() => toggleManualPass(0)}
                  className={`w-full px-2.5 py-2 rounded-xl border text-left flex items-center gap-2 cursor-pointer ${
                    l1Done
                      ? 'bg-[#20B5A7]/25 border-[#4EE1D2]/70 text-white'
                      : 'bg-white/5 border-white/15 text-white/80 hover:bg-white/10'
                  }`}
                >
                  {l1Done ? <CheckSquare className="w-4 h-4 text-[#4EE1D2] shrink-0" /> : <Square className="w-4 h-4 text-white/45 shrink-0" />}
                  <span className="text-[11px] font-semibold">Уровень 1 проходится</span>
                </button>
                <button
                  type="button"
                  onClick={() => toggleManualPass(1)}
                  className={`w-full px-2.5 py-2 rounded-xl border text-left flex items-center gap-2 cursor-pointer ${
                    l2Done
                      ? 'bg-[#20B5A7]/25 border-[#4EE1D2]/70 text-white'
                      : 'bg-white/5 border-white/15 text-white/80 hover:bg-white/10'
                  }`}
                >
                  {l2Done ? <CheckSquare className="w-4 h-4 text-[#4EE1D2] shrink-0" /> : <Square className="w-4 h-4 text-white/45 shrink-0" />}
                  <span className="text-[11px] font-semibold">Уровень 2 проходится</span>
                </button>
                <button
                  type="button"
                  onClick={toggleFullGameConfirmed}
                  className={`w-full px-2.5 py-2 rounded-xl border text-left flex items-start gap-2 cursor-pointer ${
                    fullGameConfirmed
                      ? 'bg-[#20B5A7]/25 border-[#4EE1D2]/70 text-white'
                      : 'bg-[#F3C54A]/15 border-[#F3C54A]/50 text-[#FFF3C4] hover:bg-[#F3C54A]/25'
                  }`}
                >
                  {fullGameConfirmed ? <CheckSquare className="w-4 h-4 text-[#4EE1D2] shrink-0 mt-0.5" /> : <Square className="w-4 h-4 text-[#F3C54A] shrink-0 mt-0.5" />}
                  <span className="text-[11px] font-bold leading-snug">
                    Игра работает и проходится до конца!
                  </span>
                </button>
              </div>

              <div className="pt-2 border-t border-white/12 space-y-2">
                <button
                  type="button"
                  data-testid="lesson4-fullscreen-next-step6-btn"
                  disabled={!canGoToStep6FromOverlay}
                  onClick={() => {
                    soundFx.playSuccess();
                    close();
                    onGoToStepId?.('m4-s5-poster');
                  }}
                  className={`w-full min-h-[44px] px-4 py-2 rounded-xl text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition-all ${
                    canGoToStep6FromOverlay
                      ? 'bg-[#20B5A7] hover:bg-[#19998D] text-white cursor-pointer shadow-lg'
                      : 'bg-white/10 text-white/40 cursor-not-allowed'
                  }`}
                >
                  <span>Далее на шаг 6</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
                {!canGoToStep6FromOverlay && (
                  <p className="text-[10px] text-white/55 text-center leading-snug">
                    Отметь все пункты выше, чтобы перейти к афише (шаг 6).
                  </p>
                )}
              </div>
            </div>
          )}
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
