import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Coins,
  Crown,
  HelpCircle,
  Lock,
  Play,
  RotateCcw,
  Rocket,
  SlidersHorizontal,
  Wrench,
} from 'lucide-react';
import {
  awardLesson4Level3Bonus,
  computeCampaignMapSignature,
  computeLevelMapVersion,
  getLesson4State,
  getRunnerDisplayConfig,
  isFullAdventureVerifiedForCampaign,
  isLevelEnginePassedForMap,
  isLevelMarkedPassed,
  isLevelTestStale,
  updateLevelTestRecord,
  withLesson4State,
} from '../../../data/lesson4Config';
import { THEME_PACKS } from '../../../assets/starterLibrary';
import type { RunnerEngineSnapshot } from '../../../engine/gameRuntime';
import type {
  PlaytestDeviceMode,
  Project,
  RunnerDisplayConfig,
  RunnerLevelConfig,
  SaveStatus,
} from '../../../types/project';
import { describeLevelGoalForChild, resolveLevelPrimaryGoal } from '../../../utils/lesson2MarkQuests';
import { soundFx } from '../../../utils/soundFx';
import { AssetBlobImage, SpriteImage } from '../../common/SpriteImage';
import {
  DevicePlaytestFrame,
  type PhoneOrientationMode,
} from '../../game-builder/DevicePlaytestFrame';
import { TilemapEditor } from '../../game-builder/TilemapEditor';
import { Lesson4AdaptationPreviewGrid } from './Lesson4AdaptationPreviewGrid';
import { Lesson4AdaptationWrapUpQuiz } from './Lesson4AdaptationWrapUpQuiz';
import { Lesson4EditorTaskOverlay } from './Lesson4EditorTaskOverlay';

interface Lesson4PlaytestStepProps {
  project: Project;
  saveStatus?: SaveStatus;
  onSaveProjectNow?: () => Promise<void> | void;
  onUpdateProject: (updater: (prev: Project) => Project) => void;
  onGoToStepId?: (stepId: string) => void;
  onOpenStartScreenEditor?: () => void;
}

type PreviewSessionState =
  | {
      mode: 'level';
      levelIdx: number;
      device: PlaytestDeviceMode;
      orientation?: PhoneOrientationMode;
      nonce: number;
    }
  | {
      mode: 'full';
      levelIdx: 0;
      device: PlaytestDeviceMode;
      orientation?: PhoneOrientationMode;
      nonce: number;
    }
  | {
      mode: 'adapt';
      levelIdx: 0;
      device: PlaytestDeviceMode;
      orientation?: PhoneOrientationMode;
      initialScreenPhase: 'menu' | 'intro' | 'level' | 'pause';
      nonce: number;
    };

function getTestKey(idx: number): 'level1Test' | 'level2Test' | 'level3Test' {
  if (idx === 0) return 'level1Test';
  if (idx === 1) return 'level2Test';
  return 'level3Test';
}

function LevelCoverThumb({
  projectId,
  assetRef,
  alt,
}: {
  projectId: string;
  assetRef: string;
  alt: string;
}) {
  if (assetRef.startsWith('blob:')) {
    return (
      <AssetBlobImage
        projectId={projectId}
        assetId={assetRef}
        alt={alt}
        className="w-full h-full object-cover"
      />
    );
  }
  return (
    <SpriteImage
      spriteKey={assetRef.replace(/^preset:/, '')}
      alt={alt}
      className="w-full h-full object-cover"
    />
  );
}

export function Lesson4PlaytestStep({
  project,
  saveStatus = 'saved',
  onSaveProjectNow,
  onUpdateProject,
}: Lesson4PlaytestStepProps) {
  const l4 = getLesson4State(project);
  const disp = getRunnerDisplayConfig(project);
  const levels = project.runnerGame.levels || [];
  const hasL3 = levels.length >= 3;
  const introEnabled = Boolean(
    project.runnerGame.introStory?.enabled &&
      (project.runnerGame.introStory?.text?.trim() ||
        project.runnerGame.introStory?.title?.trim()),
  );

  const [activePart, setActivePart] = useState<1 | 2 | 3>(l4.activePlaytestPart || 1);
  const [previewSession, setPreviewSession] = useState<PreviewSessionState | null>(null);
  const [editorLevelIdx, setEditorLevelIdx] = useState<number | null>(null);
  const [levelAttemptFeedback, setLevelAttemptFeedback] = useState<
    Record<number, { status: 'failed' | 'exited' | 'passed'; message: string }>
  >({});
  const [fullRunLivePhases, setFullRunLivePhases] = useState<string[]>([]);
  const [fullRunOutcomeMsg, setFullRunOutcomeMsg] = useState<string | null>(null);
  const [bonusToast, setBonusToast] = useState<string | null>(null);

  const sessionWinRecordedRef = useRef(false);
  const sessionFailRecordedRef = useRef(false);
  const fullRunPhasesRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (l4.activePlaytestPart && l4.activePlaytestPart !== activePart) {
      setActivePart(l4.activePlaytestPart);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [l4.activePlaytestPart]);

  const switchPart = (next: 1 | 2 | 3) => {
    soundFx.playClick();
    setActivePart(next);
    onUpdateProject((prev) => withLesson4State(prev, { activePlaytestPart: next }));
  };

  const previewedDevices = l4.previewedDevices || [];
  const confirmedDevices = l4.confirmedDevices || [];
  const allScreensDone =
    confirmedDevices.includes('desktop') &&
    confirmedDevices.includes('tablet') &&
    confirmedDevices.includes('phone');

  const quizPassed = Boolean(l4.adaptationQuizPassed);

  const lvl1 = levels[0];
  const lvl2 = levels[1];
  const lvl3 = levels[2];

  const l1Passed = isLevelEnginePassedForMap(lvl1, l4.level1Test);
  const l2Passed = isLevelEnginePassedForMap(lvl2, l4.level2Test);
  const l3Passed = isLevelEnginePassedForMap(lvl3, l4.level3Test) || isLevelMarkedPassed(l4.level3Test);
  const l1Stale = isLevelTestStale(lvl1, l4.level1Test);
  const l2Stale = isLevelTestStale(lvl2, l4.level2Test);

  const fullRunVerified = isFullAdventureVerifiedForCampaign(l4, levels);
  const fullRunUnlocked = l1Passed && l2Passed;

  const themePack =
    THEME_PACKS.find((t) => t.id === project.runnerGame.themeId) || THEME_PACKS[0];

  const updateDisplayConfig = useCallback(
    (patch: Partial<RunnerDisplayConfig>) => {
      onUpdateProject((prev) => ({
        ...prev,
        runnerGame: {
          ...prev.runnerGame,
          display: {
            ...(prev.runnerGame.display || {}),
            ...getRunnerDisplayConfig(prev),
            ...patch,
          },
        },
      }));
    },
    [onUpdateProject],
  );

  const updateAdaptationQuiz = useCallback(
    (nextAnswers: Record<string, string[]>, passed: boolean) => {
      onUpdateProject((prev) =>
        withLesson4State(prev, {
          adaptationQuizAnswers: nextAnswers,
          adaptationQuizPassed: passed,
        }),
      );
    },
    [onUpdateProject],
  );

  const recordPreviewDevice = useCallback(
    (device: PlaytestDeviceMode) => {
      onUpdateProject((prev) =>
        withLesson4State(prev, (prevL4) => {
          const prevPreviewed = prevL4.previewedDevices || [];
          const prevTested = prevL4.testedDevices || [];
          return {
            previewedDevices: prevPreviewed.includes(device)
              ? prevPreviewed
              : [...prevPreviewed, device],
            testedDevices: prevTested.includes(device) ? prevTested : [...prevTested, device],
          };
        }),
      );
    },
    [onUpdateProject],
  );

  const recordConfirmDevice = useCallback(
    (device: PlaytestDeviceMode) => {
      onUpdateProject((prev) =>
        withLesson4State(prev, (prevL4) => {
          const prevPreviewed = prevL4.previewedDevices || [];
          const prevConfirmed = prevL4.confirmedDevices || [];
          return {
            previewedDevices: prevPreviewed.includes(device)
              ? prevPreviewed
              : [...prevPreviewed, device],
            confirmedDevices: prevConfirmed.includes(device)
              ? prevConfirmed
              : [...prevConfirmed, device],
          };
        }),
      );
    },
    [onUpdateProject],
  );

  const recordStageCheck = useCallback(
    (
      device: PlaytestDeviceMode,
      phase: 'menu' | 'intro' | 'level' | 'pause',
      checkId: string,
      checked: boolean,
    ) => {
      onUpdateProject((prev) =>
        withLesson4State(prev, (prevL4) => ({
          deviceScreenChecks: {
            ...(prevL4.deviceScreenChecks || {}),
            [device]: {
              ...(prevL4.deviceScreenChecks?.[device] || {}),
              [phase]: {
                ...(prevL4.deviceScreenChecks?.[device]?.[phase] || {}),
                [checkId]: checked,
              },
            },
          },
        })),
      );
    },
    [onUpdateProject],
  );

  const recordTouchAction = useCallback(
    (action: 'move' | 'jump' | 'attack') => {
      onUpdateProject((prev) =>
        withLesson4State(prev, (prevL4) => ({
          touchLiveTested: true,
          touchTestChecks: {
            ...(prevL4.touchTestChecks || {}),
            ...(action === 'move' ? { moved: true } : {}),
            ...(action === 'jump' ? { jumped: true } : {}),
            ...(action === 'attack' ? { attacked: true } : {}),
          },
        })),
      );
    },
    [onUpdateProject],
  );

  const recordLevelOutcomeFromEngine = useCallback(
    (idx: number, outcome: 'passed' | 'failed' | 'exited') => {
      if (idx < 0 || idx > 2) return;
      const key = getTestKey(idx);
      onUpdateProject((prev) => {
        const targetLvl = prev.runnerGame.levels?.[idx];
        const mapVer = computeLevelMapVersion(targetLvl);
        let updated = withLesson4State(prev, (prevL4) => ({
          [key]: updateLevelTestRecord(prevL4[key], outcome, outcome === 'passed' ? mapVer : undefined),
        }));
        if (idx === 2 && outcome === 'passed') {
          const res = awardLesson4Level3Bonus(updated);
          updated = res.project;
          if (res.awardedNow) {
            setBonusToast('Начислено +5 бонусных киберонов за прохождение Уровня 3!');
          }
        }
        return updated;
      });
    },
    [onUpdateProject],
  );

  const launchLevelTest = (idx: number) => {
    soundFx.playClick();
    sessionWinRecordedRef.current = false;
    sessionFailRecordedRef.current = false;
    setPreviewSession({
      mode: 'level',
      levelIdx: idx,
      device: 'desktop',
      nonce: Date.now(),
    });
  };

  const launchDeviceModal = (
    device: PlaytestDeviceMode,
    orientation: PhoneOrientationMode = 'landscape',
  ) => {
    soundFx.playClick();
    recordPreviewDevice(device);
    sessionWinRecordedRef.current = false;
    sessionFailRecordedRef.current = false;
    setPreviewSession({
      mode: 'adapt',
      levelIdx: 0,
      device,
      orientation,
      initialScreenPhase: 'menu',
      nonce: Date.now(),
    });
  };

  const launchFullAdventureRun = () => {
    soundFx.playClick();
    sessionWinRecordedRef.current = false;
    sessionFailRecordedRef.current = false;
    fullRunPhasesRef.current = new Set(['menu']);
    setFullRunLivePhases(['menu']);
    setFullRunOutcomeMsg(null);
    onUpdateProject((prev) =>
      withLesson4State(prev, {
        fullRunStartedAt: new Date().toISOString(),
        fullRunTested: false,
        fullRunCompletedAt: undefined,
      }),
    );
    setPreviewSession({
      mode: 'full',
      levelIdx: 0,
      device: 'desktop',
      nonce: Date.now(),
    });
  };

  const handleLaunchPhaseChange = useCallback(
    (phase: 'menu' | 'intro' | 'level') => {
      if (previewSession?.mode !== 'full') return;
      if (phase === 'menu' || phase === 'intro') {
        fullRunPhasesRef.current.add(phase);
        setFullRunLivePhases(Array.from(fullRunPhasesRef.current));
      }
    },
    [previewSession?.mode],
  );

  const handleEngineSnapshot = useCallback(
    (snap: RunnerEngineSnapshot) => {
      if (!previewSession || previewSession.mode === 'adapt') return;

      if (previewSession.mode === 'level') {
        const idx = previewSession.levelIdx;
        if (
          snap.levelIndex === idx &&
          (snap.mode === 'levelComplete' || snap.mode === 'victory')
        ) {
          if (!sessionWinRecordedRef.current) {
            sessionWinRecordedRef.current = true;
            soundFx.playSuccess();
            recordLevelOutcomeFromEngine(idx, 'passed');
            setLevelAttemptFeedback((prev) => ({
              ...prev,
              [idx]: {
                status: 'passed',
                message: `Уровень ${idx + 1} пройден до финиша!`,
              },
            }));
          }
        } else if (snap.mode === 'gameOver') {
          if (!sessionFailRecordedRef.current && !sessionWinRecordedRef.current) {
            sessionFailRecordedRef.current = true;
            recordLevelOutcomeFromEngine(idx, 'failed');
            setLevelAttemptFeedback((prev) => ({
              ...prev,
              [idx]: {
                status: 'failed',
                message:
                  'Герой потерял все жизни. Попробуй пройти ещё раз или поправь сложное место в редакторе.',
              },
            }));
          }
        }
        return;
      }

      // Full adventure run tracking
      if (snap.mode === 'playing') {
        const phaseTag = `level${snap.levelIndex + 1}`;
        if (!fullRunPhasesRef.current.has(phaseTag)) {
          fullRunPhasesRef.current.add(phaseTag);
          setFullRunLivePhases(Array.from(fullRunPhasesRef.current));
        }
      }
      if (snap.mode === 'levelComplete') {
        const clearedTag = `level${snap.levelIndex + 1}`;
        fullRunPhasesRef.current.add(clearedTag);
        setFullRunLivePhases(Array.from(fullRunPhasesRef.current));
      }
      if (snap.mode === 'victory') {
        fullRunPhasesRef.current.add('level1');
        fullRunPhasesRef.current.add('level2');
        if (hasL3) fullRunPhasesRef.current.add('level3');
        fullRunPhasesRef.current.add('victory');
        const reachedList = Array.from(fullRunPhasesRef.current);
        setFullRunLivePhases(reachedList);

        if (!sessionWinRecordedRef.current) {
          sessionWinRecordedRef.current = true;
          soundFx.playSuccess();
          const sig = computeCampaignMapSignature(levels);
          onUpdateProject((prev) =>
            withLesson4State(prev, {
              fullRunTested: true,
              fullRunReachedPhases: reachedList,
              fullRunCompletedAt: new Date().toISOString(),
              fullRunMapSignature: sig,
            }),
          );
          setFullRunOutcomeMsg(
            'Полное прохождение от главного меню до победы подтверждено!',
          );
        }
      } else if (snap.mode === 'gameOver') {
        if (!sessionFailRecordedRef.current && !sessionWinRecordedRef.current) {
          sessionFailRecordedRef.current = true;
          setFullRunOutcomeMsg(
            `Приключение прервалось на Уровне ${snap.levelIndex + 1}. Попробуй ещё раз или поправь уровень.`,
          );
        }
      }
    },
    [previewSession, recordLevelOutcomeFromEngine, hasL3, levels, onUpdateProject],
  );

  const handleClosePreviewModal = () => {
    if (previewSession?.mode === 'level' && !sessionWinRecordedRef.current && !sessionFailRecordedRef.current) {
      const idx = previewSession.levelIdx;
      recordLevelOutcomeFromEngine(idx, 'exited');
      setLevelAttemptFeedback((prev) => ({
        ...prev,
        [idx]: {
          status: 'exited',
          message:
            'Проверка закрыта до финиша. Чтобы засчитать уровень, нужно дойти до победы.',
        },
      }));
    } else if (previewSession?.mode === 'full' && !sessionWinRecordedRef.current) {
      setFullRunOutcomeMsg(
        'Полное прохождение закрыто до победы. Дойди от главного меню до финальной победы, чтобы подтвердить игру.',
      );
    }
    setPreviewSession(null);
  };

  const handleUpdateLevel = (idx: number, patch: Partial<RunnerLevelConfig>) => {
    onUpdateProject((prev) => {
      const nextLevels = [...(prev.runnerGame.levels || [])];
      if (!nextLevels[idx]) return prev;
      nextLevels[idx] = { ...nextLevels[idx], ...patch };
      const testKey = getTestKey(idx);
      const prevL4 = getLesson4State(prev);
      const existingTest = prevL4[testKey];
      const nextL4 = existingTest?.lastOutcome === 'passed' || existingTest?.passed
        ? {
            [testKey]: {
              ...existingTest,
              editedSincePass: true,
            },
          }
        : {};
      return withLesson4State(
        {
          ...prev,
          runnerGame: {
            ...prev.runnerGame,
            levels: nextLevels,
          },
        },
        nextL4,
      );
    });
  };

  const activeEditorLevel =
    editorLevelIdx !== null ? project.runnerGame.levels[editorLevelIdx] : undefined;

  const coreLevelCards = [
    {
      idx: 0,
      label: 'Уровень 1',
      desc: 'Здесь игрок знакомится с управлением, учится прыгать, собирать предметы и преодолевать первые препятствия',
      level: lvl1,
      passed: l1Passed,
      stale: l1Stale,
      unlocked: true,
      lockReason: '',
    },
    {
      idx: 1,
      label: 'Уровень 2',
      desc: 'Здесь игрок отправляется в новое приключение, использует новые возможности героя и проходит более интересные испытания',
      level: lvl2,
      passed: l2Passed,
      stale: l2Stale,
      unlocked: l1Passed,
      lockReason: 'Сначала проверь Уровень 1',
    },
  ];

  const sequenceNodes = [
    { id: 'menu', label: 'Главное меню' },
    ...(introEnabled ? [{ id: 'intro', label: 'История' }] : []),
    { id: 'level1', label: 'Уровень 1' },
    { id: 'level2', label: 'Уровень 2' },
    ...(hasL3 ? [{ id: 'level3', label: 'Уровень 3' }] : []),
    { id: 'victory', label: 'Победа' },
  ];
  const verifiedSequenceSet = new Set(
    fullRunVerified ? sequenceNodes.map((n) => n.id) : fullRunLivePhases,
  );

  return (
    <div className="space-y-5" data-testid="lesson4-playtest-step">
      {/* Clean 3-Part Workspace Stepper (shows ONLY active part below) */}
      <nav
        aria-label="Этапы проверки игры"
        className="grid grid-cols-1 sm:grid-cols-3 gap-2.5"
        data-testid="lesson4-playtest-part-tabs"
      >
        {[
          {
            id: 1 as const,
            title: 'Часть 1 · Экраны и управление',
            sub: `${confirmedDevices.length}/3 экранов`,
            done: allScreensDone,
            icon: SlidersHorizontal,
          },
          {
            id: 2 as const,
            title: 'Часть 2 · Итоги и вопросы',
            sub: quizPassed ? 'Вопросы пройдены ✓' : 'Короткий квиз',
            done: quizPassed,
            icon: HelpCircle,
          },
          {
            id: 3 as const,
            title: 'Часть 3 · Прохождение',
            sub: fullRunVerified
              ? 'Игра пройдена ✓'
              : `${(l1Passed ? 1 : 0) + (l2Passed ? 1 : 0)}/2 уровней`,
            done: l1Passed && l2Passed && fullRunVerified,
            icon: Rocket,
          },
        ].map((tab) => {
          const Icon = tab.icon;
          const isActive = activePart === tab.id;
          const part2Unlocked = allScreensDone || quizPassed || l1Passed;
          const part3Unlocked = (allScreensDone && quizPassed) || l1Passed || fullRunVerified;
          const isLockedTab =
            (tab.id === 2 && !part2Unlocked) || (tab.id === 3 && !part3Unlocked);
          return (
            <button
              key={tab.id}
              type="button"
              data-testid={`lesson4-part-tab-${tab.id}`}
              disabled={isLockedTab}
              title={
                isLockedTab
                  ? tab.id === 2
                    ? 'Сначала проверь все 3 экрана по очереди'
                    : 'Сначала ответь на вопросы в Части 2'
                  : tab.title
              }
              onClick={() => switchPart(tab.id)}
              className={`rounded-2xl border-2 px-4 py-3 text-left flex items-center justify-between gap-2.5 transition-colors ${
                isLockedTab
                  ? 'border-[#CFD8D6] bg-[#EAEFEF] text-[#7D9297] opacity-65 cursor-not-allowed'
                  : isActive
                    ? 'border-[#20B5A7] bg-[#EAF8F6] text-[#116E67] cursor-pointer'
                    : tab.done
                      ? 'border-[#20B5A7]/40 bg-[#F8FBFA] text-[#263D45] hover:border-[#20B5A7] cursor-pointer'
                      : 'border-[#DFE9E7] bg-white text-[#4C656C] hover:border-[#20B5A7]/60 cursor-pointer'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <div
                  className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                    isLockedTab
                      ? 'bg-[#DDE5E4] text-[#6B7E83]'
                      : isActive
                        ? 'bg-[#20B5A7] text-white'
                        : tab.done
                          ? 'bg-[#EAF8F6] text-[#168E86]'
                          : 'bg-[#F4F8F7] text-[#667D82]'
                  }`}
                >
                  {isLockedTab ? <Lock className="w-4 h-4" /> : <Icon className="w-4 h-4" />}
                </div>
                <div className="min-w-0">
                  <div className="font-display font-extrabold text-xs sm:text-sm truncate">
                    {tab.title}
                  </div>
                  <div className="text-[11px] font-semibold opacity-80 truncate">
                    {isLockedTab
                      ? tab.id === 2
                        ? 'Откроется после Части 1'
                        : 'Откроется после Части 2'
                      : tab.sub}
                  </div>
                </div>
              </div>
              {tab.done && !isLockedTab && (
                <CheckCircle2 className="w-4 h-4 text-[#20B5A7] shrink-0" />
              )}
            </button>
          );
        })}
      </nav>

      {bonusToast && (
        <div className="rounded-2xl bg-[#F5F2FC] border border-[#9679DD]/50 px-4 py-3 flex items-center gap-2.5 text-xs sm:text-sm font-extrabold text-[#4B3687]">
          <Coins className="w-4 h-4 text-[#6E52B8] shrink-0" />
          <span>{bonusToast}</span>
        </div>
      )}

      {/* PART 1 (Screens + Touch Controls inside preview editor) OR PART 2 (Wrap-Up + Quiz) */}
      {activePart !== 3 && (
        <div className="space-y-4">
          {activePart === 1 ? (
            <Lesson4AdaptationPreviewGrid
              project={project}
              previewedDevices={previewedDevices}
              confirmedDevices={confirmedDevices}
              onPreviewDevice={recordPreviewDevice}
              onConfirmDevice={recordConfirmDevice}
              onLaunchDeviceModal={launchDeviceModal}
            />
          ) : (
            <Lesson4AdaptationWrapUpQuiz
              confirmedDevices={confirmedDevices}
              answers={l4.adaptationQuizAnswers}
              quizPassed={quizPassed}
              onUpdateAnswers={updateAdaptationQuiz}
            />
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            {activePart === 2 ? (
              <button
                type="button"
                onClick={() => switchPart(1)}
                className="min-h-[42px] px-4 py-2 rounded-xl border border-[#DFE9E7] bg-white hover:bg-[#F4F8F7] text-xs font-extrabold text-[#263D45] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Назад к Части 1</span>
              </button>
            ) : (
              <span className="text-xs text-[#667D82]">
                Шаг 1 из 3 · дальше короткий итог и вопросы для проверки
              </span>
            )}

            {(() => {
              const nextPartReady =
                activePart === 1
                  ? allScreensDone || quizPassed || l1Passed
                  : (allScreensDone && quizPassed) || l1Passed || fullRunVerified;
              return (
                <button
                  type="button"
                  data-testid={`lesson4-goto-part-${activePart + 1}-btn`}
                  disabled={!nextPartReady}
                  onClick={() => switchPart(activePart === 1 ? 2 : 3)}
                  className={`min-h-[44px] px-5 py-2 rounded-2xl text-xs sm:text-sm font-extrabold inline-flex items-center gap-2 transition-colors ${
                    nextPartReady
                      ? 'btn-game btn-game-primary cursor-pointer'
                      : 'bg-[#E2E9E8] text-[#7D9297] border border-[#CFD8D6] cursor-not-allowed'
                  }`}
                >
                  {!nextPartReady && <Lock className="w-4 h-4 shrink-0" />}
                  <span>
                    {activePart === 1
                      ? nextPartReady
                        ? 'Перейти к Части 2 · Итоги и вопросы'
                        : 'Сначала проверь все 3 экрана выше'
                      : nextPartReady
                        ? 'Перейти к Части 3 · Прохождение'
                        : 'Сначала ответь на все 3 вопроса выше'}
                  </span>
                  {nextPartReady && <ArrowRight className="w-4 h-4" />}
                </button>
              );
            })()}
          </div>
        </div>
      )}

      {/* PART 3: Real Gameplay Verification of Levels 1 & 2 (+ Optional Level 3) + Full Adventure Run */}
      {activePart === 3 && (
        <div className="space-y-5" data-testid="lesson4-part3-playthrough">
          <div className="rounded-3xl bg-white border border-[#DFE9E7] p-5 space-y-4">
            <div className="space-y-1.5">
              <h2 className="font-display font-extrabold text-xl text-[#263D45]">
                3. Сможешь ли ты пройти собственную игру?
              </h2>
              <p className="text-sm text-[#4C656C] leading-relaxed">
                Теперь забудь, что ты её создатель, и представь, что ты обычный игрок. Запусти каждый уровень и попробуй добраться до финиша. Если где-то застрянешь или упадёшь, вернись в редактор и исправь маршрут.
              </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {coreLevelCards.map((card) => {
                const bgRef =
                  card.level?.backgroundRef ||
                  project.runnerGame.startScreen.backgroundRef ||
                  `preset:bg:${themePack.id}`;
                const goalLabel = card.level
                  ? describeLevelGoalForChild(
                      resolveLevelPrimaryGoal(card.level, project.runnerGame.gameRules),
                    )
                  : 'Уровень не найден';
                const attemptInfo = levelAttemptFeedback[card.idx];

                return (
                  <section
                    key={card.idx}
                    data-testid={`lesson4-level-card-${card.idx + 1}`}
                    className={`rounded-3xl border-2 p-5 flex flex-col justify-between gap-4 transition-colors ${
                      !card.unlocked
                        ? 'border-[#DFE9E7] bg-[#F4F8F7]'
                        : card.passed
                          ? 'border-[#20B5A7]/60 bg-[#F2FBF9]'
                          : 'border-[#DFE9E7] bg-white'
                    }`}
                  >
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#168E86]">
                            {card.label}
                          </div>
                          <h3 className="font-display font-extrabold text-lg text-[#263D45] leading-snug">
                            {card.level?.name || card.label}
                          </h3>
                        </div>

                        {!card.unlocked ? (
                          <span
                            data-testid={`lesson4-level${card.idx + 1}-locked-badge`}
                            className="px-2.5 py-1 rounded-lg bg-white border border-[#DFE9E7] text-[#667D82] text-[11px] font-extrabold inline-flex items-center gap-1 shrink-0"
                          >
                            <Lock className="w-3 h-3" />
                            <span>{card.lockReason}</span>
                          </span>
                        ) : card.passed ? (
                          <span
                            data-testid={`lesson4-level${card.idx + 1}-passed-badge`}
                            className="px-2.5 py-1 rounded-lg bg-[#EAF8F6] border border-[#20B5A7]/45 text-[#116E67] text-[11px] font-extrabold inline-flex items-center gap-1 shrink-0"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5 text-[#20B5A7]" />
                            <span>{card.label} пройден ✓</span>
                          </span>
                        ) : card.stale ? (
                          <span
                            data-testid={`lesson4-level${card.idx + 1}-stale-badge`}
                            className="px-2.5 py-1 rounded-lg bg-[#FFF9E8] border border-[#F3C54A] text-[#7D5700] text-[11px] font-extrabold inline-flex items-center gap-1 shrink-0"
                          >
                            <AlertTriangle className="w-3.5 h-3.5" />
                            <span>Нужно перепроверить</span>
                          </span>
                        ) : (
                          <span className="px-2.5 py-1 rounded-lg bg-[#F4F8F7] border border-[#DFE9E7] text-[#667D82] text-[11px] font-bold shrink-0">
                            Не пройден
                          </span>
                        )}
                      </div>

                      {/* Real Cover Artwork + Goal */}
                      <div className="rounded-2xl overflow-hidden border border-[#DFE9E7] bg-[#12242C] aspect-[16/7] relative">
                        <LevelCoverThumb
                          projectId={project.projectId}
                          assetRef={bgRef}
                          alt={card.level?.name || card.label}
                        />
                        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#0D1A20]/90 via-[#0D1A20]/55 to-transparent px-3 py-2 text-white text-xs font-bold">
                          Цель: {goalLabel}
                        </div>
                      </div>

                      <p className="text-xs sm:text-sm text-[#4C656C] leading-relaxed">
                        {card.desc}
                      </p>

                      {card.stale && !card.passed && (
                        <div className="rounded-xl bg-[#FFF9E8] border border-[#F3C54A] px-3 py-2 text-xs text-[#6E5109] font-semibold">
                          Ты изменил карту этого уровня после прошлой проверки — пройди уровень заново до финиша.
                        </div>
                      )}

                      {attemptInfo && attemptInfo.status !== 'passed' && card.unlocked && !card.passed && (
                        <div className="rounded-xl bg-[#FFF5F0] border border-[#F28C69]/60 px-3 py-2 text-xs text-[#9B3B1E] font-semibold">
                          {attemptInfo.message}
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        data-testid={`lesson4-test-level-${card.idx + 1}-btn`}
                        disabled={!card.unlocked || !card.level}
                        onClick={() => launchLevelTest(card.idx)}
                        className={`flex-1 min-w-[180px] min-h-[44px] px-4 py-2 rounded-xl text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-2 transition-colors ${
                          card.unlocked && card.level
                            ? card.passed
                              ? 'bg-[#263D45] hover:bg-[#192B31] text-white cursor-pointer'
                              : 'bg-[#20B5A7] hover:bg-[#19998D] text-white cursor-pointer'
                            : 'bg-[#E5EEEC] text-[#8FA4A9] cursor-not-allowed'
                        }`}
                      >
                        {attemptInfo?.status === 'failed' ? (
                          <RotateCcw className="w-4 h-4" />
                        ) : (
                          <Play className="w-4 h-4 fill-current" />
                        )}
                        <span>
                          {card.passed
                            ? `Пройти ещё раз`
                            : attemptInfo?.status === 'failed'
                              ? 'Попробовать снова'
                              : `Играть и проверить ${card.label}`}
                        </span>
                      </button>

                      <button
                        type="button"
                        data-testid={`lesson4-edit-level-${card.idx + 1}-btn`}
                        disabled={!card.level}
                        onClick={() => {
                          soundFx.playClick();
                          setEditorLevelIdx(card.idx);
                        }}
                        className="min-h-[44px] px-3.5 py-2 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] hover:bg-[#EAF8F6] hover:border-[#20B5A7]/50 text-xs font-extrabold text-[#263D45] inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-45"
                      >
                        <Wrench className="w-3.5 h-3.5 text-[#168E86]" />
                        <span>Редактор</span>
                      </button>
                    </div>
                  </section>
                );
              })}
            </div>

            {/* Optional Level 3 Bonus Card (when student created Level 3 with boss) */}
            {hasL3 && lvl3 && (
              <div
                data-testid="lesson4-level-card-3"
                className="rounded-2xl border border-dashed border-[#9679DD]/55 bg-[#FAF9FE] p-4 flex flex-wrap items-center justify-between gap-3"
              >
                <div className="space-y-1 max-w-2xl">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-2 py-0.5 rounded-lg bg-[#EFEAFB] text-[#4B3687] text-[11px] font-extrabold inline-flex items-center gap-1">
                      <Crown className="w-3 h-3" />
                      <span>Дополнительный Уровень 3 · +5 киберонов</span>
                    </span>
                    {l3Passed && (
                      <span className="text-xs font-extrabold text-[#116E67]">
                        Уровень 3 пройден ✓
                      </span>
                    )}
                  </div>
                  <div className="font-display font-extrabold text-base text-[#263D45]">
                    {lvl3.name || 'Уровень 3 · Финальный босс'}
                  </div>
                  <p className="text-xs text-[#4C656C]">
                    Если прошёл(а) первые два уровня, можешь сразу протестировать и свой бонусный третий уровень.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    data-testid="lesson4-edit-level-3-btn"
                    onClick={() => {
                      soundFx.playClick();
                      setEditorLevelIdx(2);
                    }}
                    className="min-h-[40px] px-3.5 py-1.5 rounded-xl border border-[#9679DD]/40 bg-white text-xs font-extrabold text-[#4B3687] inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Wrench className="w-3.5 h-3.5" />
                    <span>Редактор</span>
                  </button>
                  <button
                    type="button"
                    data-testid="lesson4-test-level-3-btn"
                    disabled={!l2Passed}
                    onClick={() => launchLevelTest(2)}
                    className="min-h-[40px] px-4 py-1.5 rounded-xl bg-[#6E52B8] hover:bg-[#5A40A0] disabled:bg-[#DDD6F3] disabled:text-[#8E7DB8] text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer disabled:cursor-not-allowed"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    <span>Играть Уровень 3</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Full Adventure Run Card */}
          <section
            data-testid="lesson4-full-run-card"
            className={`rounded-3xl border-2 p-5 sm:p-6 space-y-4 transition-colors ${
              !fullRunUnlocked
                ? 'border-[#DFE9E7] bg-[#F4F8F7]'
                : fullRunVerified
                  ? 'border-[#20B5A7] bg-[#EAF8F6]'
                  : 'border-[#20B5A7]/45 bg-gradient-to-br from-[#EAF8F6] via-white to-[#FFFDF4]'
            }`}
          >
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="space-y-1.5 max-w-2xl">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-2.5 py-0.5 rounded-lg bg-white border border-[#DFE9E7] text-[11px] font-extrabold text-[#168E86]">
                    Финальный прогон игры
                  </span>
                  {!fullRunUnlocked ? (
                    <span className="text-xs font-bold text-[#667D82] inline-flex items-center gap-1">
                      <Lock className="w-3.5 h-3.5" />
                      <span>Откроется после прохождения Уровня 1 и Уровня 2</span>
                    </span>
                  ) : fullRunVerified ? (
                    <span
                      data-testid="lesson4-full-run-verified-badge"
                      className="text-xs font-extrabold text-[#116E67] inline-flex items-center gap-1"
                    >
                      <CheckCircle2 className="w-4 h-4 text-[#20B5A7]" />
                      <span>Приключение пройдено от начала до конца ✓</span>
                    </span>
                  ) : null}
                </div>
                <h3 className="font-display font-extrabold text-xl text-[#263D45]">
                  Проверь всё приключение от начала до конца
                </h3>
                <p className="text-xs sm:text-sm text-[#4C656C] leading-relaxed">
                  Запусти игру с самого начала. Убедись, что главное меню, история и оба уровня соединяются в правильной последовательности.
                </p>
              </div>

              <button
                type="button"
                data-testid="lesson4-launch-full-game-btn"
                disabled={!fullRunUnlocked}
                onClick={launchFullAdventureRun}
                className={`btn-game min-h-[48px] px-5 py-2.5 text-sm inline-flex items-center justify-center gap-2 shrink-0 ${
                  fullRunUnlocked
                    ? 'btn-game-primary cursor-pointer'
                    : 'bg-[#DFE9E7] text-[#8FA4A9] cursor-not-allowed'
                }`}
              >
                <Rocket className="w-4 h-4" />
                <span>{fullRunVerified ? 'Запустить ещё раз' : 'Запустить игру с начала'}</span>
              </button>
            </div>

            {/* Live Adventure Chain Indicators */}
            <div className="flex flex-wrap items-center gap-2 pt-1">
              {sequenceNodes.map((node, i) => {
                const reached = verifiedSequenceSet.has(node.id);
                return (
                  <div key={node.id} className="flex items-center gap-2">
                    <span
                      className={`px-3 py-1 rounded-xl border text-xs font-extrabold ${
                        reached
                          ? 'bg-[#20B5A7] border-[#20B5A7] text-white'
                          : 'bg-white border-[#DFE9E7] text-[#667D82]'
                      }`}
                    >
                      {node.label} {reached ? '✓' : ''}
                    </span>
                    {i < sequenceNodes.length - 1 && (
                      <ArrowRight className="w-3.5 h-3.5 text-[#9AAEB2]" />
                    )}
                  </div>
                );
              })}
            </div>

            {fullRunOutcomeMsg && !fullRunVerified && (
              <div className="rounded-xl bg-[#FFF5F0] border border-[#F28C69]/60 px-3.5 py-2 text-xs font-semibold text-[#9B3B1E]">
                {fullRunOutcomeMsg}
              </div>
            )}
          </section>

          <div className="flex items-center justify-start">
            <button
              type="button"
              onClick={() => switchPart(2)}
              className="min-h-[42px] px-4 py-2 rounded-xl border border-[#DFE9E7] bg-white hover:bg-[#F4F8F7] text-xs font-extrabold text-[#263D45] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Назад к Части 2</span>
            </button>
          </div>
        </div>
      )}

      {/* Fullscreen Playtest Frame */}
      {previewSession && (
        <DevicePlaytestFrame
          key={`${previewSession.mode}-${previewSession.levelIdx}-${previewSession.nonce}`}
          project={project}
          activeLevelIndex={previewSession.levelIdx}
          previewTarget={
            previewSession.mode === 'full'
              ? 'menu'
              : previewSession.mode === 'adapt' && previewSession.initialScreenPhase === 'level'
                ? 'level'
                : previewSession.mode === 'adapt'
                  ? 'menu'
                  : 'level'
          }
          autoStartLevel={
            previewSession.mode === 'level' ||
            (previewSession.mode === 'adapt' && previewSession.initialScreenPhase === 'level')
          }
          initialDevice={previewSession.device}
          initialOrientation={previewSession.orientation}
          initialScreenPhase={
            previewSession.mode === 'adapt' ? previewSession.initialScreenPhase : undefined
          }
          enableLayoutEditor={previewSession.mode === 'adapt'}
          sequentialDeviceLock={previewSession.mode === 'adapt' && activePart === 1}
          confirmedDevices={confirmedDevices}
          deviceScreenChecks={l4.deviceScreenChecks}
          onUpdateStageCheck={recordStageCheck}
          onConfirmDevice={recordConfirmDevice}
          onUpdateProject={onUpdateProject}
          title={
            previewSession.mode === 'full'
              ? `Полный тест: ${project.runnerGame.startScreen.title || 'Моя игра'}`
              : previewSession.mode === 'adapt'
                ? `Предпросмотр и макет: ${project.runnerGame.startScreen.title || 'Моя игра'}`
                : `Проверка: Уровень ${previewSession.levelIdx + 1}`
          }
          onClose={handleClosePreviewModal}
          onEngineSnapshot={handleEngineSnapshot}
          onLaunchPhaseChange={handleLaunchPhaseChange}
          onDeviceChange={recordPreviewDevice}
          onTouchInteractionTested={recordTouchAction}
          onChangeTouchMoveSide={(side) => updateDisplayConfig({ touchMoveSide: side })}
        />
      )}

      {/* Inline Fullscreen Level Editor (preserves all Step 5 & project state) */}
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
                'Поправь сложные прыжки, платформы или расположение предметов.',
                'Сохрани изменения и пройди уровень в проверке ещё раз.',
              ]}
              hint="Выход из редактора — кнопка сверху или клавиша Esc."
              statusLabel={
                isLevelEnginePassedForMap(activeEditorLevel, l4[getTestKey(editorLevelIdx)])
                  ? 'Уровень пройден ✓'
                  : 'Редактирование'
              }
              isCompleted={isLevelEnginePassedForMap(
                activeEditorLevel,
                l4[getTestKey(editorLevelIdx)],
              )}
              returnButtonLabel="Вернуться к проверке"
              onReturnToLesson={() => setEditorLevelIdx(null)}
            />
          }
        />
      )}
    </div>
  );
}
