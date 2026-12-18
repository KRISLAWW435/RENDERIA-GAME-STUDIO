import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Maximize2,
  Play,
  RotateCcw,
  Wrench,
  X,
} from 'lucide-react';
import {
  LESSON4_MISSION_ID,
  LESSON4_TROUBLESHOOTING_TIPS,
  getLesson4State,
  updateLevelTestRecord,
  withLesson4State,
} from '../../../data/lesson4Config';
import type { RunnerEngineSnapshot } from '../../../engine/gameRuntime';
import {
  ensureLesson3Level2FromLevel1,
  unlockAchievementOnce,
} from '../../../storage/projectFactory';
import type { Project, RunnerLevelConfig, SaveStatus } from '../../../types/project';
import { soundFx } from '../../../utils/soundFx';
import { PlayPreviewStage } from '../../game-builder/PlayPreviewStage';
import { TilemapEditor } from '../../game-builder/TilemapEditor';
import { Lesson4EditorTaskOverlay } from './Lesson4EditorTaskOverlay';

interface Lesson4PlaytestStepProps {
  project: Project;
  saveStatus?: SaveStatus;
  onSaveProjectNow?: () => Promise<void> | void;
  onUpdateProject: (updater: (prev: Project) => Project) => void;
}

type LevelIdx = 0 | 1;

export function Lesson4PlaytestStep({
  project,
  saveStatus = 'saved',
  onSaveProjectNow,
  onUpdateProject,
}: Lesson4PlaytestStepProps) {
  const l4 = getLesson4State(project);
  const [editorLevelIdx, setEditorLevelIdx] = useState<LevelIdx | null>(null);
  const [testSession, setTestSession] = useState<{
    levelIdx: LevelIdx;
    fullscreen: boolean;
    nonce: number;
  } | null>(null);

  const sessionPassedRef = useRef(false);
  const sessionSawGameOverRef = useRef(false);
  const sessionTargetIdxRef = useRef<LevelIdx | null>(null);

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

  const recordOutcome = useCallback(
    (levelIdx: LevelIdx, outcome: 'passed' | 'failed' | 'exited') => {
      if (outcome === 'passed') {
        soundFx.playSuccess();
      }
      onUpdateProject((prev) => {
        const key = levelIdx === 0 ? 'level1Test' : 'level2Test';
        const nextProj = withLesson4State(prev, (prevL4) => ({
          [key]: updateLevelTestRecord(prevL4[key], outcome),
        }));
        const nextL4 = getLesson4State(nextProj);
        if (nextL4.level1Test?.passed && nextL4.level2Test?.passed) {
          return {
            ...nextProj,
            achievements: unlockAchievementOnce(
              nextProj.achievements,
              'tester',
              LESSON4_MISSION_ID,
            ),
          };
        }
        return nextProj;
      });
    },
    [onUpdateProject],
  );

  const startTest = (levelIdx: LevelIdx, fullscreen: boolean) => {
    soundFx.playClick();
    sessionPassedRef.current = false;
    sessionSawGameOverRef.current = false;
    sessionTargetIdxRef.current = levelIdx;
    setTestSession({ levelIdx, fullscreen, nonce: Date.now() });
  };

  const closeTest = useCallback(() => {
    const target = sessionTargetIdxRef.current;
    if (target !== null && !sessionPassedRef.current) {
      recordOutcome(target, sessionSawGameOverRef.current ? 'failed' : 'exited');
    }
    sessionTargetIdxRef.current = null;
    if (typeof document !== 'undefined' && document.fullscreenElement) {
      void document.exitFullscreen().catch(() => {});
    }
    setTestSession(null);
  }, [recordOutcome]);

  const handleEngineSnapshot = useCallback(
    (snap: RunnerEngineSnapshot) => {
      const target = sessionTargetIdxRef.current;
      if (target === null) return;
      if (snap.levelIndex === target && (snap.mode === 'levelComplete' || snap.mode === 'victory')) {
        if (!sessionPassedRef.current) {
          sessionPassedRef.current = true;
          recordOutcome(target, 'passed');
        }
      } else if (snap.mode === 'gameOver') {
        sessionSawGameOverRef.current = true;
      }
    },
    [recordOutcome],
  );

  const handleUpdateLevel = useCallback(
    (levelIdx: LevelIdx, patch: Partial<RunnerLevelConfig>) => {
      onUpdateProject((prev) => {
        const nextLevels = [...(prev.runnerGame.levels || [])];
        const current = nextLevels[levelIdx];
        if (!current) return prev;
        nextLevels[levelIdx] = { ...current, ...patch };
        const key = levelIdx === 0 ? 'level1Test' : 'level2Test';
        const withEdit = withLesson4State(prev, (prevL4) =>
          prevL4[key]?.passed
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

  const l1Rec = l4.level1Test;
  const l2Rec = l4.level2Test;
  const passedCount = (l1Rec?.passed ? 1 : 0) + (l2Rec?.passed ? 1 : 0);

  const levelCards: Array<{
    idx: LevelIdx;
    label: string;
    role: string;
    level: RunnerLevelConfig | undefined;
    record: typeof l1Rec;
  }> = [
    {
      idx: 0,
      label: 'Уровень 1',
      role: 'Обучение и знакомство с управлением',
      level: project.runnerGame.levels[0],
      record: l1Rec,
    },
    {
      idx: 1,
      label: 'Уровень 2',
      role: 'Основное испытание приключения',
      level: project.runnerGame.levels[1],
      record: l2Rec,
    },
  ];

  const needsTroubleshooting = levelCards.some(
    (c) =>
      !c.record?.passed &&
      (c.record?.lastOutcome === 'failed' || c.record?.lastOutcome === 'exited'),
  );

  const activeEditorLevel =
    editorLevelIdx !== null ? project.runnerGame.levels[editorLevelIdx] : undefined;
  const activeEditorRecord = editorLevelIdx === 0 ? l1Rec : editorLevelIdx === 1 ? l2Rec : undefined;

  return (
    <div className="space-y-5" data-testid="lesson4-playtest-step">
      {/* Status Banner */}
      <div
        className={`rounded-2xl border p-4 flex flex-wrap items-center justify-between gap-3 ${
          passedCount === 2
            ? 'bg-[#EAF8F6] border-[#20B5A7]/50 text-[#116E67]'
            : 'bg-[#FFFDF4] border-[#F3C54A]/60 text-[#6E5109]'
        }`}
      >
        <div className="flex items-center gap-2.5">
          {passedCount === 2 ? (
            <CheckCircle2 className="w-5 h-5 text-[#20B5A7] shrink-0" />
          ) : (
            <Play className="w-5 h-5 text-[#D97706] shrink-0" />
          )}
          <div className="text-xs sm:text-sm font-extrabold">
            {passedCount === 2
              ? 'Отлично! Оба обязательных уровня пройдены до финиша!'
              : `Пройдено уровней: ${passedCount} из 2 (обязательно)`}
          </div>
        </div>
        <span className="text-[11px] font-bold opacity-85">
          Засчитывается только реальное прохождение до финиша
        </span>
      </div>

      {/* Level 1 & Level 2 Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {levelCards.map(({ idx, label, role, level, record }) => {
          const passed = Boolean(record?.passed);
          const failed = !passed && (record?.lastOutcome === 'failed' || record?.lastOutcome === 'exited');
          const cols = level?.tilemap?.cols ?? 48;
          return (
            <section
              key={idx}
              data-testid={`lesson4-level-card-${idx + 1}`}
              className={`rounded-3xl bg-white border p-5 flex flex-col justify-between gap-4 ${
                passed
                  ? 'border-[#20B5A7]/60'
                  : failed
                    ? 'border-[#F28C69]/70'
                    : 'border-[#DFE9E7]'
              }`}
            >
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="px-2.5 py-0.5 rounded-lg bg-[#EAF8F6] text-[#116E67] text-[11px] font-extrabold">
                    Обязательно
                  </span>
                  <span
                    className={`px-2.5 py-1 rounded-xl border text-xs font-extrabold inline-flex items-center gap-1 ${
                      passed
                        ? record?.editedSincePass
                          ? 'bg-[#FFF9E8] border-[#F3C54A] text-[#7D5700]'
                          : 'bg-[#EAF8F6] border-[#20B5A7]/50 text-[#116E67]'
                        : failed
                          ? 'bg-[#FFF2EC] border-[#F28C69]/60 text-[#9B3B1E]'
                          : 'bg-[#F4F8F7] border-[#DFE9E7] text-[#5B737B]'
                    }`}
                  >
                    {passed && <CheckCircle2 className="w-3.5 h-3.5" />}
                    {passed
                      ? record?.editedSincePass
                        ? 'Пройден (изменён — проверь ещё раз)'
                        : 'Пройден в тесте'
                      : failed
                        ? 'Пока не пройден'
                        : 'Ждёт проверки'}
                  </span>
                </div>

                <div>
                  <h3 className="font-display font-extrabold text-lg text-[#263D45]">
                    {label} · {level?.name || label}
                  </h3>
                  <p className="text-xs text-[#4C656C] mt-0.5">{role}</p>
                </div>

                <div className="flex flex-wrap items-center gap-3 text-[11px] font-bold text-[#667D82]">
                  <span>Длина: {cols} клеток</span>
                  <span>Попыток теста: {record?.attempts ?? 0}</span>
                  <span>Ограничений по количеству блоков нет</span>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row flex-wrap gap-2">
                <button
                  type="button"
                  data-testid={`lesson4-edit-level-${idx + 1}-btn`}
                  disabled={!level}
                  onClick={() => {
                    soundFx.playClick();
                    setEditorLevelIdx(idx);
                  }}
                  className="min-h-[42px] px-3.5 py-2 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] hover:bg-[#EAF8F6] hover:border-[#20B5A7]/50 text-xs font-extrabold text-[#263D45] inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-45"
                >
                  <Wrench className="w-3.5 h-3.5 text-[#168E86]" />
                  <span>Открыть редактор</span>
                </button>
                <button
                  type="button"
                  data-testid={`lesson4-test-level-${idx + 1}-btn`}
                  disabled={!level}
                  onClick={() => startTest(idx, false)}
                  className="btn-game btn-game-primary min-h-[42px] px-4 py-2 text-xs flex-1 justify-center disabled:opacity-45"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  <span>{passed ? 'Пройти ещё раз' : 'Запустить тест'}</span>
                </button>
                <button
                  type="button"
                  data-testid={`lesson4-fullscreen-level-${idx + 1}-btn`}
                  disabled={!level}
                  onClick={() => startTest(idx, true)}
                  className="min-h-[42px] px-3.5 py-2 rounded-xl border border-[#20B5A7]/40 bg-white hover:bg-[#EAF8F6] text-xs font-extrabold text-[#116E67] inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-45"
                >
                  <Maximize2 className="w-3.5 h-3.5" />
                  <span>На весь экран</span>
                </button>
              </div>
            </section>
          );
        })}
      </div>

      {/* Troubleshooting Checklist shown after failed/exited attempt */}
      {needsTroubleshooting && (
        <section
          data-testid="lesson4-troubleshooting-panel"
          className="rounded-3xl bg-[#FFFDF4] border border-[#F3C54A]/80 p-5 space-y-3"
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="w-5 h-5 text-[#D97706] shrink-0 mt-0.5" />
            <div>
              <h3 className="font-display font-extrabold text-base text-[#6E5109]">
                Не получилось пройти с первого раза? Это нормально!
              </h3>
              <p className="text-xs text-[#6E5109]/85 mt-0.5">
                Даже у опытных студий уровни редко получаются идеальными сразу. Вот что можно проверить:
              </p>
            </div>
          </div>
          <ul className="space-y-1.5 text-xs text-[#4C3A0D] pl-5 list-disc">
            {LESSON4_TROUBLESHOOTING_TIPS.map((tip, i) => (
              <li key={i}>{tip}</li>
            ))}
          </ul>
          <div className="flex flex-wrap gap-2 pt-1">
            {levelCards
              .filter((c) => !c.record?.passed)
              .map((c) => (
                <button
                  key={c.idx}
                  type="button"
                  onClick={() => setEditorLevelIdx(c.idx)}
                  className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-white border border-[#F3C54A] text-xs font-extrabold text-[#6E5109] hover:bg-[#FFF9E8] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Исправить {c.label} в редакторе</span>
                </button>
              ))}
          </div>
        </section>
      )}

      {/* Inline Test Modal / Stage */}
      {testSession && !testSession.fullscreen && (
        <div
          data-testid="lesson4-inline-playtest-modal"
          className="fixed inset-0 z-50 bg-[#102026]/70 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6"
        >
          <div className="bg-white rounded-3xl border border-[#DFE9E7] shadow-2xl w-full max-w-5xl overflow-hidden flex flex-col max-h-[92dvh]">
            <div className="px-4 py-3 border-b border-[#DFE9E7] flex items-center justify-between gap-3 bg-[#F8FBFA]">
              <div className="text-sm font-display font-extrabold text-[#263D45]">
                Тест: Уровень {testSession.levelIdx + 1} — дойди до финишного портала!
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const idx = testSession.levelIdx;
                    closeTest();
                    setEditorLevelIdx(idx);
                  }}
                  className="min-h-[34px] px-3 py-1 rounded-xl border border-[#DFE9E7] bg-white hover:bg-[#EAF8F6] text-xs font-bold text-[#263D45] inline-flex items-center gap-1 cursor-pointer"
                >
                  <Wrench className="w-3.5 h-3.5 text-[#168E86]" />
                  <span>В редактор</span>
                </button>
                <button
                  type="button"
                  onClick={closeTest}
                  className="min-h-[34px] px-3 py-1 rounded-xl bg-[#263D45] hover:bg-[#1A2C32] text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>Закрыть тест</span>
                </button>
              </div>
            </div>
            <div className="p-3 sm:p-4 overflow-auto">
              <PlayPreviewStage
                key={`${testSession.levelIdx}-${testSession.nonce}`}
                project={project}
                activeLevelIndex={testSession.levelIdx}
                previewTarget="level"
                autoStartLevel={true}
                allowDebugToggles={false}
                defaultShowSafeZones={false}
                showIntroStory={false}
                onEngineSnapshot={handleEngineSnapshot}
              />
            </div>
          </div>
        </div>
      )}

      {/* Fullscreen Test Stage */}
      {testSession && testSession.fullscreen && (
        <div
          data-testid="lesson4-fullscreen-playtest"
          className="fixed inset-0 z-50 bg-[#0d191e] flex flex-col"
        >
          <PlayPreviewStage
            key={`fs-${testSession.levelIdx}-${testSession.nonce}`}
            project={project}
            activeLevelIndex={testSession.levelIdx}
            previewTarget="level"
            autoStartLevel={true}
            fullscreenOnly={true}
            standaloneFullscreen={true}
            allowDebugToggles={false}
            defaultShowSafeZones={false}
            showIntroStory={false}
            onCloseFullscreen={closeTest}
            onEngineSnapshot={handleEngineSnapshot}
          />
        </div>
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
          onLevelCompleted={() => recordOutcome(editorLevelIdx, 'passed')}
          onPlaytestSessionEnded={({ completed }) => {
            if (completed) recordOutcome(editorLevelIdx, 'passed');
          }}
          taskOverlay={
            <Lesson4EditorTaskOverlay
              badgeLabel={`Урок 4 · Проверка`}
              title={`Проверь Уровень ${editorLevelIdx + 1}`}
              steps={[
                'Поправь сложные прыжки, платформы или врагов, если мешают.',
                'При желании поставь чекпоинт (флажок).',
                'Нажми «Тест игры» вверху и дойди до финиша!',
              ]}
              hint="Можно закрыть редактор кнопкой выхода или клавишей Esc."
              statusLabel={
                activeEditorRecord?.passed
                  ? 'Уровень пройден ✓'
                  : 'Ожидает прохождения до финиша'
              }
              isCompleted={Boolean(activeEditorRecord?.passed)}
              returnButtonLabel={
                activeEditorRecord?.passed ? 'Готово — вернуться в урок' : 'Я проверил уровень'
              }
              onReturnToLesson={() => setEditorLevelIdx(null)}
            />
          }
        />
      )}
    </div>
  );
}
