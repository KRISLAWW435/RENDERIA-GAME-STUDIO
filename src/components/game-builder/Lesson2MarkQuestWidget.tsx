import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Coins,
  Compass,
  HelpCircle,
  RotateCcw,
  Sparkles,
  X,
} from 'lucide-react';
import { LESSON2_MAX_COINS } from '../../data/rewardsConfig';
import type { Lesson2QuestId, MarkEmotion, Project } from '../../types/project';
import {
  LESSON2_FREE_BUILD_MESSAGE,
  LESSON2_MARK_QUESTS,
  evaluateLesson2QuestCondition,
  getCurrentMarkQuest,
  getMission2CoinsEarned,
  getNormalizedLesson2QuestState,
  verifyAndAdvanceLesson2Quest,
  type Lesson2QuestTargetTab,
} from '../../utils/lesson2MarkQuests';
import { soundFx } from '../../utils/soundFx';
import { getMarkSpriteKey } from '../../utils/spriteAssets';
import { SpriteImage } from '../common/SpriteImage';

interface Lesson2MarkQuestWidgetProps {
  project: Project;
  onUpdateProject: (updater: (prev: Project) => Project) => void;
  onNavigateEditorTarget: (
    targetTab: Lesson2QuestTargetTab,
    targetTool?: 'brush' | 'select' | 'playtest',
  ) => void;
  onReplayOnboarding?: () => void;
  openQuestAfterTourNonce?: number;
  insideFullscreenContainer?: boolean;
  suppressAutoPopup?: boolean;
  suppressAutoVerify?: boolean;
}

interface QuestDialogFeedback {
  questId: Lesson2QuestId;
  ok: boolean;
  message: string;
  markEmotion: MarkEmotion;
  coinsAwarded: number;
  allCompleted: boolean;
}

const COMPACT_ACTION_BY_QUEST: Record<Lesson2QuestId, string> = {
  q1_route: 'Построй дорогу минимум из 5 связанных блоков от зелёного старта к жёлтому финишу',
  q2_obstacle: 'Поставь 1 препятствие из «Опасности» на игровой маршрут',
  q3_decor: 'Добавь хотя бы 1 украшение из вкладки «Декор»',
  q4_collectible: 'Размести доступную награду из вкладки «Бонусы»',
  q5_enemy: 'Выбери и поставь 1 противника из вкладки «Враги»',
  q6_goal: 'Выбери и подтверди условие победы во вкладке «Цель уровня»',
  q6_playtest: 'Нажми «Тест игры», подвигайся и проверь путь до цели',
};

export function Lesson2MarkQuestWidget({
  project,
  onUpdateProject,
  onNavigateEditorTarget,
  onReplayOnboarding,
  openQuestAfterTourNonce = 0,
  insideFullscreenContainer = false,
  suppressAutoPopup = false,
  suppressAutoVerify = false,
}: Lesson2MarkQuestWidgetProps) {
  const questState = getNormalizedLesson2QuestState(project);
  const currentQuest = getCurrentMarkQuest(questState);
  const earnedM2Coins = getMission2CoinsEarned(project.coins);
  const completedCount = questState.completedIds.length;
  const totalQuests = LESSON2_MARK_QUESTS.length;
  const allCompleted =
    completedCount >= totalQuests || Boolean(questState.freeBuildUnlocked);
  const needsRecheck = allCompleted ? [] : (questState.needsRecheckIds ?? []);
  const progressPercent = allCompleted ? 100 : Math.round((completedCount / totalQuests) * 100);

  const [popupOpen, setPopupOpen] = useState(false);
  const [freeBuildModalOpen, setFreeBuildModalOpen] = useState(false);
  const [selectedQuestId, setSelectedQuestId] = useState<Lesson2QuestId>(currentQuest.id);
  const [feedback, setFeedback] = useState<QuestDialogFeedback | null>(null);
  const [recentCoinBurst, setRecentCoinBurst] = useState<number>(0);

  const latestProjectRef = useRef(project);
  latestProjectRef.current = project;
  const autoVerifiedSignatureRef = useRef<string | null>(null);

  useEffect(() => {
    setSelectedQuestId(currentQuest.id);
  }, [currentQuest.id]);

  // Auto-open Mark's Free Build unlock modal right after all 7 mandatory quests are completed
  useEffect(() => {
    if (suppressAutoPopup) return;
    if (popupOpen || feedback) return;
    if (!allCompleted) return;
    if (questState.freeBuildIntroShown) return;
    setFreeBuildModalOpen(true);
  }, [
    suppressAutoPopup,
    popupOpen,
    feedback,
    allCompleted,
    questState.freeBuildIntroShown,
  ]);

  // Auto-open Mark's briefing strictly AFTER onboarding finishes / when entering a new unlocked quest
  useEffect(() => {
    if (suppressAutoPopup) return;
    if (allCompleted) return;
    if (feedback) return;
    if (questState.completedIds.includes(currentQuest.id)) return;
    if (questState.dismissedPopupQuestId === currentQuest.id) return;
    setSelectedQuestId(currentQuest.id);
    setPopupOpen(true);
  }, [
    suppressAutoPopup,
    allCompleted,
    feedback,
    currentQuest.id,
    questState.completedIds,
    questState.dismissedPopupQuestId,
    openQuestAfterTourNonce,
  ]);

  useEffect(() => {
    if (recentCoinBurst <= 0 || typeof window === 'undefined') return;
    const t = window.setTimeout(() => setRecentCoinBurst(0), 2600);
    return () => window.clearTimeout(t);
  }, [recentCoinBurst]);

  const displayedQuest =
    LESSON2_MARK_QUESTS.find((q) => q.id === selectedQuestId) ?? currentQuest;

  const dismissPopupAndStart = (questId: Lesson2QuestId, navigateToTool: boolean) => {
    soundFx.playClick();
    const targetDef = LESSON2_MARK_QUESTS.find((q) => q.id === questId) ?? currentQuest;
    onUpdateProject((prev) => {
      const prevM2 = prev.missions['mission-02'] ?? {
        missionId: 'mission-02',
        status: 'in_progress' as const,
        steps: {},
      };
      const prevQ = getNormalizedLesson2QuestState(prev);
      return {
        ...prev,
        missions: {
          ...prev.missions,
          'mission-02': {
            ...prevM2,
            lesson2Quests: {
              ...prevQ,
              activeQuestId: targetDef.id,
              dismissedPopupQuestId: targetDef.id,
            },
          },
        },
      };
    });
    setFeedback(null);
    setPopupOpen(false);
    if (navigateToTool) {
      onNavigateEditorTarget(targetDef.targetTab, targetDef.targetTool);
    }
  };

  const dismissFreeBuildModal = () => {
    soundFx.playClick();
    setFreeBuildModalOpen(false);
    onUpdateProject((prev) => {
      const prevM2 = prev.missions['mission-02'] ?? {
        missionId: 'mission-02',
        status: 'in_progress' as const,
        steps: {},
      };
      const prevQ = getNormalizedLesson2QuestState(prev);
      return {
        ...prev,
        missions: {
          ...prev.missions,
          'mission-02': {
            ...prevM2,
            lesson2Quests: {
              ...prevQ,
              freeBuildUnlocked: true,
              freeBuildIntroShown: true,
            },
          },
        },
      };
    });
  };

  const applyQuestCompletion = useCallback(
    (questIdToVerify: Lesson2QuestId, showDialogOnFail: boolean) => {
      const snapshot = latestProjectRef.current;
      const outcome = verifyAndAdvanceLesson2Quest(snapshot, questIdToVerify);
      if (!outcome.result.ok && !showDialogOnFail) {
        return false;
      }
      onUpdateProject((prev) => verifyAndAdvanceLesson2Quest(prev, questIdToVerify).nextProject);

      if (outcome.result.ok) {
        soundFx.playReward();
        if (outcome.coinsAwarded > 0) {
          setRecentCoinBurst(outcome.coinsAwarded);
        }
      } else {
        soundFx.playError();
      }

      setSelectedQuestId(questIdToVerify);
      setFeedback({
        questId: outcome.result.questId,
        ok: outcome.result.ok,
        message: outcome.result.message,
        markEmotion: outcome.result.markEmotion,
        coinsAwarded: outcome.coinsAwarded,
        allCompleted: outcome.allCompleted,
      });
      setPopupOpen(true);
      return outcome.result.ok;
    },
    [onUpdateProject],
  );

  // Automatic sequential verification when map, goal, or playtest state satisfies active quest
  useEffect(() => {
    if (suppressAutoPopup || suppressAutoVerify) return;
    if (feedback) return;
    if (allCompleted) return;

    const targetQuestId = currentQuest.id;
    const isAlreadyDoneWithoutRecheck =
      questState.completedIds.includes(targetQuestId) && !needsRecheck.includes(targetQuestId);
    if (isAlreadyDoneWithoutRecheck) return;

    const check = evaluateLesson2QuestCondition(project, targetQuestId, questState);
    if (!check.ok) {
      autoVerifiedSignatureRef.current = null;
      return;
    }

    const signature = `${targetQuestId}:${questState.completedIds.join(',')}:${needsRecheck.join(',')}`;
    if (autoVerifiedSignatureRef.current === signature) return;

    const timer = window.setTimeout(() => {
      const latest = latestProjectRef.current;
      const latestState = getNormalizedLesson2QuestState(latest);
      const latestCheck = evaluateLesson2QuestCondition(latest, targetQuestId, latestState);
      if (!latestCheck.ok) return;
      autoVerifiedSignatureRef.current = signature;
      applyQuestCompletion(targetQuestId, false);
    }, 140);

    return () => window.clearTimeout(timer);
  }, [
    project,
    suppressAutoPopup,
    suppressAutoVerify,
    feedback,
    allCompleted,
    currentQuest.id,
    questState,
    needsRecheck,
    applyQuestCompletion,
  ]);

  const handleCheckQuest = (questIdToVerify: Lesson2QuestId) => {
    applyQuestCompletion(questIdToVerify, true);
  };

  const handleGoToNextQuest = () => {
    soundFx.playClick();
    const nextState = getNormalizedLesson2QuestState(project);
    const nextQ = getCurrentMarkQuest(nextState);
    setSelectedQuestId(nextQ.id);
    setFeedback(null);
    if (allCompleted) {
      setPopupOpen(false);
      return;
    }
    setPopupOpen(true);
  };

  const overlayPosClass = insideFullscreenContainer ? 'absolute' : 'fixed';

  return (
    <>
      {/* Compact Current-Mission Card inside Level Editor (wraps cleanly without clipping text) */}
      <div
        data-testid="lesson2-mark-quest-bar"
        className="relative z-20 px-3 py-1.5 bg-[#F4FBF9] border-b border-[#BCE6E0] flex flex-wrap items-center justify-between gap-2 shrink-0"
      >
        <div className="flex items-start sm:items-center gap-2 min-w-0 flex-1 basis-[280px]">
          <button
            type="button"
            onClick={() => {
              soundFx.playClick();
              setFeedback(null);
              setSelectedQuestId(currentQuest.id);
              setPopupOpen(true);
            }}
            className="w-8 h-8 rounded-lg bg-white border border-[#20B5A7]/40 overflow-hidden shrink-0 cursor-pointer hover:border-[#20B5A7] mt-0.5 sm:mt-0"
            title="Открыть подробности задания Марка"
          >
            <SpriteImage
              spriteKey={getMarkSpriteKey(allCompleted ? 'celebrating' : 'explaining')}
              alt="Марк"
              className="w-full h-full object-contain"
            />
          </button>

          <div className="min-w-0 flex-1 space-y-0.5">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <span className="text-[11px] font-extrabold text-[#168E86] whitespace-nowrap tabular-nums">
                {allCompleted
                  ? `${totalQuests}/${totalQuests}`
                  : `Задание ${currentQuest.order} из ${totalQuests}`}
              </span>
              <span className="text-xs font-extrabold text-[#263D45] leading-snug break-words">
                {allCompleted ? 'Все задания выполнены!' : currentQuest.shortTitle}
              </span>
              {allCompleted && questState.freeBuildNeedsRetest && (
                <span
                  data-testid="free-build-retest-badge"
                  className="px-1.5 py-0.5 rounded bg-[#FFF4DC] border border-[#F3C54A] text-[10px] font-extrabold text-[#9A6300] inline-flex items-center gap-1 whitespace-nowrap"
                >
                  <AlertTriangle className="w-3 h-3 shrink-0" />
                  <span>Протестируй обновлённый уровень</span>
                </span>
              )}
              {!allCompleted && needsRecheck.length > 0 && (
                <span className="px-1.5 py-0.5 rounded bg-[#FFF4DC] border border-[#F3C54A] text-[10px] font-extrabold text-[#9A6300] inline-flex items-center gap-1 whitespace-nowrap">
                  <AlertTriangle className="w-3 h-3 shrink-0" />
                  <span>Перепроверить</span>
                </span>
              )}
            </div>
            <p className="text-[11px] text-[#4C656C] font-medium leading-snug whitespace-normal break-words">
              {allCompleted
                ? questState.freeBuildNeedsRetest
                  ? 'Свободное строительство открыто! Ты обновил карту — проверь новый маршрут в «Тесте игры».'
                  : 'Свободное строительство открыто! Расширяй маршрут, двигай финиш и экспериментируй с объектами.'
                : COMPACT_ACTION_BY_QUEST[currentQuest.id]}
            </p>
          </div>
        </div>

        {/* Compact Progress + ReCoins + Controls */}
        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          <div
            className="hidden md:flex items-center gap-1.5 px-2 py-1 rounded-lg bg-white border border-[#DFE9E7] shrink-0"
            title={`Выполнено заданий: ${completedCount} из ${totalQuests}`}
          >
            <div className="w-14 h-1.5 rounded-full bg-[#E3EEEC] overflow-hidden">
              <div
                className="h-full bg-[#20B5A7] transition-all duration-300"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
            <span className="text-[11px] font-extrabold text-[#263D45] tabular-nums">
              {completedCount}/{totalQuests}
            </span>
          </div>

          <div
            data-testid="lesson2-recoins-badge"
            className={`min-h-[30px] px-2 py-1 rounded-lg bg-[#FFFDF4] border border-[#F3C54A] text-[#7D5700] text-xs font-extrabold inline-flex items-center gap-1 whitespace-nowrap shrink-0 ${
              recentCoinBurst > 0 ? 'animate-recoin-celebrate' : ''
            }`}
            title="Награда за Урок 2: до 15 ReCoins"
          >
            <Coins className={`w-3.5 h-3.5 text-[#D97706] shrink-0 ${recentCoinBurst > 0 ? 'animate-recoin-icon' : ''}`} />
            <span className="tabular-nums">
              {earnedM2Coins}/{LESSON2_MAX_COINS}
            </span>
            {recentCoinBurst > 0 && (
              <span className="text-[11px] font-extrabold text-[#168E86]">
                +{recentCoinBurst}
              </span>
            )}
          </div>

          {!allCompleted && (
            <button
              type="button"
              onClick={() => {
                soundFx.playClick();
                onNavigateEditorTarget(currentQuest.targetTab, currentQuest.targetTool);
              }}
              className="min-h-[30px] px-2 py-1 rounded-lg bg-white border border-[#DFE9E7] hover:border-[#20B5A7] text-[#263D45] text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
              title={`Перейти во вкладку «${currentQuest.targetTabLabel}»`}
            >
              <Compass className="w-3.5 h-3.5 text-[#168E86] shrink-0" />
              <span className="hidden xl:inline">{currentQuest.targetTabLabel}</span>
            </button>
          )}

          <button
            type="button"
            data-testid="mark-quest-help-btn"
            onClick={() => {
              soundFx.playClick();
              setFeedback(null);
              setSelectedQuestId(currentQuest.id);
              setPopupOpen(true);
            }}
            className="min-h-[30px] px-2 py-1 rounded-lg bg-white border border-[#DFE9E7] hover:border-[#20B5A7] text-[#263D45] text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
            title="Полное объяснение Марка"
          >
            <HelpCircle className="w-3.5 h-3.5 text-[#168E86] shrink-0" />
            <span className="hidden sm:inline">Помощь</span>
          </button>

          {onReplayOnboarding && (
            <button
              type="button"
              data-testid="replay-onboarding-btn"
              onClick={() => {
                soundFx.playClick();
                onReplayOnboarding();
              }}
              className="min-h-[30px] px-2 py-1 rounded-lg bg-white border border-[#DFE9E7] hover:border-[#20B5A7] text-[#4C656C] hover:text-[#263D45] text-xs font-bold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
              title="Повторить обучение по кнопкам редактора"
            >
              <RotateCcw className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden 2xl:inline">Повторить обучение</span>
            </button>
          )}

          {!allCompleted && (
            <button
              type="button"
              data-testid="mark-quest-check-btn"
              onClick={() => handleCheckQuest(currentQuest.id)}
              className="min-h-[30px] px-2.5 py-1 rounded-lg bg-[#20B5A7] hover:bg-[#168E86] text-white text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0 shadow-2xs"
              title="Проверить выполнение текущего задания"
            >
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              <span>Проверить</span>
            </button>
          )}
          {allCompleted && (
            <button
              type="button"
              data-testid="free-build-info-btn"
              onClick={() => {
                soundFx.playClick();
                setFreeBuildModalOpen(true);
              }}
              className="min-h-[30px] px-2.5 py-1 rounded-lg bg-[#20B5A7] hover:bg-[#168E86] text-white text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0 shadow-2xs"
            >
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
              <span>Свободное строительство</span>
            </button>
          )}
        </div>
      </div>

      {/* Mark Quest Briefing & Celebratory ReCoins Dialog — strictly above sidebar & workspace */}
      {popupOpen && (
        <div
          data-testid="mark-quest-dialog"
          role="dialog"
          aria-modal="true"
          className={`${overlayPosClass} inset-0 z-[70] bg-[#14282E]/50 backdrop-blur-xs flex items-center justify-center p-4`}
        >
          <div className="w-full max-w-lg max-h-[90dvh] overflow-y-auto rounded-3xl bg-white border-2 border-[#20B5A7]/50 text-[#263D45] p-5 space-y-4 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3 min-w-0">
                <div className="w-16 h-16 rounded-2xl bg-[#EAF8F6] border border-[#20B5A7]/30 overflow-hidden shrink-0 flex items-center justify-center">
                  <SpriteImage
                    spriteKey={getMarkSpriteKey(
                      feedback
                        ? feedback.markEmotion
                        : allCompleted
                          ? 'celebrating'
                          : 'explaining',
                    )}
                    alt="Марк"
                    className="w-full h-full object-contain animate-mark-pose"
                  />
                </div>
                <div className="min-w-0 space-y-1">
                  <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#168E86] tabular-nums">
                    Марк · Наставник уровня ({allCompleted ? totalQuests : completedCount}/{totalQuests})
                  </div>
                  <h3 className="font-display font-extrabold text-base sm:text-lg text-[#263D45] leading-snug">
                    {feedback
                      ? feedback.ok
                        ? 'Отлично! Задание выполнено'
                        : 'Почти готово — давай проверим'
                      : allCompleted
                        ? 'Все задания выполнены!'
                        : displayedQuest.title}
                  </h3>
                </div>
              </div>
              <button
                type="button"
                onClick={() => dismissPopupAndStart(displayedQuest.id, false)}
                aria-label="Закрыть окно Марка"
                className="p-1.5 rounded-xl bg-[#F4F8F7] text-[#4C656C] hover:text-[#263D45] cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {feedback ? (
              <div className="space-y-3">
                <div
                  data-testid="mark-quest-feedback"
                  className={`p-3.5 rounded-2xl border text-sm leading-relaxed font-medium ${
                    feedback.ok
                      ? 'bg-[#EAF8F6] border-[#20B5A7]/50 text-[#116E67]'
                      : 'bg-[#FFF9E8] border-[#F3C54A] text-[#6E4900]'
                  }`}
                >
                  {feedback.message}
                </div>

                {feedback.ok && feedback.coinsAwarded > 0 && (
                  <div
                    data-testid="mark-quest-recoin-celebration"
                    className="animate-recoin-celebrate flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-2xl bg-[#FFFDF4] border-2 border-[#F3C54A] text-xs font-extrabold text-[#7D5700] shadow-xs"
                  >
                    <div className="flex items-center gap-2">
                      <Sparkles className="w-4 h-4 text-[#D97706] shrink-0 animate-recoin-icon" />
                      <span>Начислено +{feedback.coinsAwarded} ReCoins!</span>
                    </div>
                    <span className="px-2 py-0.5 rounded-lg bg-[#FFF3CC] text-[#7D5700] tabular-nums">
                      Баланс Урока 2: {earnedM2Coins} / {LESSON2_MAX_COINS}
                    </span>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                  {!feedback.ok ? (
                    <>
                      <button
                        type="button"
                        onClick={() => dismissPopupAndStart(displayedQuest.id, true)}
                        className="min-h-[40px] px-4 py-2 rounded-xl bg-[#20B5A7] hover:bg-[#168E86] text-white text-xs font-extrabold cursor-pointer whitespace-nowrap"
                      >
                        К инструменту «{displayedQuest.targetTabLabel}»
                      </button>
                      <button
                        type="button"
                        onClick={() => dismissPopupAndStart(displayedQuest.id, false)}
                        className="min-h-[40px] px-4 py-2 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] text-[#263D45] text-xs font-extrabold cursor-pointer whitespace-nowrap"
                      >
                        Вернуться в редактор
                      </button>
                    </>
                  ) : feedback.allCompleted || allCompleted ? (
                    <button
                      type="button"
                      onClick={() => dismissPopupAndStart(displayedQuest.id, false)}
                      className="min-h-[40px] px-5 py-2 rounded-xl bg-[#20B5A7] hover:bg-[#168E86] text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                    >
                      <span>Готово! Продолжить</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      data-testid="mark-quest-next-btn"
                      onClick={handleGoToNextQuest}
                      className="min-h-[40px] px-5 py-2 rounded-xl bg-[#20B5A7] hover:bg-[#168E86] text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                    >
                      <span>Следующее задание</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            ) : allCompleted ? (
              <div className="space-y-3">
                <div className="p-3.5 rounded-2xl bg-[#EAF8F6] border border-[#20B5A7]/40 text-sm leading-relaxed font-medium text-[#116E67]">
                  {LESSON2_FREE_BUILD_MESSAGE}
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-[#FFFDF4] border border-[#F3C54A] text-xs font-extrabold text-[#7D5700]">
                    <Coins className="w-3.5 h-3.5 text-[#D97706]" />
                    <span>Награда Урока 2: {earnedM2Coins}/{LESSON2_MAX_COINS} ReCoins</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => dismissPopupAndStart(displayedQuest.id, false)}
                    className="min-h-[40px] px-4 py-2 rounded-xl bg-[#20B5A7] hover:bg-[#168E86] text-white text-xs font-extrabold cursor-pointer whitespace-nowrap"
                  >
                    Вернуться к строительству
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="p-3.5 rounded-2xl bg-[#F8FBFA] border border-[#DFE9E7] space-y-2 text-xs sm:text-sm">
                  <div>
                    <span className="font-extrabold text-[#168E86]">Что сделать: </span>
                    <span className="text-[#263D45] font-medium">{displayedQuest.whatToDo}</span>
                  </div>
                  <div>
                    <span className="font-extrabold text-[#168E86]">Зачем это нужно: </span>
                    <span className="text-[#4C656C]">{displayedQuest.whyNeeded}</span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-[#FFFDF4] border border-[#F3C54A] text-xs font-extrabold text-[#7D5700]">
                    <Coins className="w-3.5 h-3.5 text-[#D97706]" />
                    <span>Награда: +{displayedQuest.rewardCoins} ReCoins</span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleCheckQuest(displayedQuest.id)}
                      className="min-h-[40px] px-3.5 py-2 rounded-xl border border-[#20B5A7] bg-white hover:bg-[#EAF8F6] text-[#116E67] text-xs font-extrabold cursor-pointer whitespace-nowrap"
                    >
                      Проверить сейчас
                    </button>
                    <button
                      type="button"
                      data-testid="mark-quest-start-btn"
                      onClick={() => dismissPopupAndStart(displayedQuest.id, true)}
                      className="min-h-[40px] px-4 py-2 rounded-xl bg-[#20B5A7] hover:bg-[#168E86] text-white text-xs font-extrabold cursor-pointer whitespace-nowrap"
                    >
                      Понятно, начинаем
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Mark's Lesson 2 Post-Quest Free Build Unlock Modal */}
      {freeBuildModalOpen && (
        <div
          data-testid="lesson2-free-build-modal"
          role="dialog"
          aria-modal="true"
          className={`${overlayPosClass} inset-0 z-[72] bg-[#14282E]/55 backdrop-blur-xs flex items-center justify-center p-4`}
        >
          <div className="w-full max-w-lg max-h-[90dvh] overflow-y-auto rounded-3xl bg-white border-2 border-[#20B5A7]/55 text-[#263D45] p-5 space-y-4 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3 min-w-0">
                <div className="w-16 h-16 rounded-2xl bg-[#EAF8F6] border border-[#20B5A7]/30 overflow-hidden shrink-0 flex items-center justify-center">
                  <SpriteImage
                    spriteKey={getMarkSpriteKey('celebrating')}
                    alt="Марк"
                    className="w-full h-full object-contain animate-mark-pose"
                  />
                </div>
                <div className="min-w-0 space-y-1">
                  <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#168E86]">
                    Марк · Режим свободного строительства
                  </div>
                  <h3 className="font-display font-extrabold text-base sm:text-lg text-[#263D45] leading-snug">
                    Свободное строительство открыто!
                  </h3>
                </div>
              </div>
              <button
                type="button"
                onClick={dismissFreeBuildModal}
                aria-label="Закрыть окно Марка"
                className="p-1.5 rounded-xl bg-[#F4F8F7] text-[#4C656C] hover:text-[#263D45] cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 rounded-2xl bg-[#EAF8F6] border border-[#20B5A7]/40 text-sm leading-relaxed font-medium text-[#116E67]">
              {LESSON2_FREE_BUILD_MESSAGE}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
              <div className="p-2.5 rounded-xl bg-[#F8FBFA] border border-[#DFE9E7] text-[#263D45]">
                <strong className="text-[#168E86]">Новые возможности:</strong> расширение длины уровня («+16 кл.»), перенос финиша и до 3 врагов на уровне.
              </div>
              <div className="p-2.5 rounded-xl bg-[#FFFDF4] border border-[#F3C54A] text-[#7D5700]">
                <strong>Награда Урока 2:</strong> {earnedM2Coins} / {LESSON2_MAX_COINS} ReCoins получены (дополнительные правки награду не увеличивают).
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                data-testid="free-build-start-btn"
                onClick={dismissFreeBuildModal}
                className="min-h-[42px] px-5 py-2 rounded-xl bg-[#20B5A7] hover:bg-[#168E86] text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Sparkles className="w-4 h-4" />
                <span>Начать свободное строительство</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
