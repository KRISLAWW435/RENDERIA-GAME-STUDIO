import { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  Lock,
  Maximize2,
  Play,
  RotateCcw,
  ShieldCheck,
  X,
} from 'lucide-react';
import { resolvePresetAssetDataUrl } from '../../assets/starterLibrary';
import { LESSON2_MAX_COINS } from '../../data/rewardsConfig';
import { awardCoinsIdempotent, unlockAchievementOnce } from '../../storage/projectFactory';
import type { MissionStepConfig, Project } from '../../types/project';
import {
  awardLesson2CoinsWithCap,
  getMission2CoinsEarned,
} from '../../utils/lesson2MarkQuests';
import { soundFx } from '../../utils/soundFx';
import {
  getPinLockState,
  setStoredMentorPin,
  verifyMentorPinAttempt,
} from '../../utils/mentorAccess';
import { AssetBlobImage, SpriteImage } from '../common/SpriteImage';
import { PlayPreviewStage } from '../game-builder/PlayPreviewStage';
import { StartScreenStaticPreview } from '../game-builder/StartScreenStaticPreview';
import { LessonCompletionCelebration } from '../mission-runner/steps/LessonCompletionCelebration';
import { LessonCompletionScreen } from '../mission-runner/steps/LessonCompletionScreen';

interface MentorApprovalPanelProps {
  project: Project;
  step: MissionStepConfig;
  onUpdateProject: (updater: (prev: Project) => Project) => void;
  onExportZip: () => void;
  onMissionCompleted?: () => void;
  onContinueCreating?: () => void;
  onGoToStudio?: () => void;
}

const LESSON_LABELS: Record<string, string> = {
  'mission-01': 'Урок 1 · Идея и стартовый экран',
  'mission-02': 'Урок 2 · Герой, враги и правила',
  'mission-03': 'Урок 3 · Свой игровой мир и Уровень 2',
  'mission-04': 'Урок 4 · Финальная мастерская и релиз',
};

function RefThumb({
  projectId,
  assetRef,
  alt,
  className,
}: {
  projectId: string;
  assetRef?: string;
  alt: string;
  className: string;
}) {
  if (!assetRef || !assetRef.trim()) {
    return (
      <div className={`bg-[#EAF3F2] flex items-center justify-center text-[10px] text-[#667D82] ${className}`}>
        Нет
      </div>
    );
  }
  if (assetRef.startsWith('blob:')) {
    return <AssetBlobImage projectId={projectId} assetId={assetRef.slice(5)} alt={alt} className={className} />;
  }
  const resolvedSrc = assetRef.startsWith('preset:')
    ? resolvePresetAssetDataUrl(assetRef)
    : assetRef;
  if (!resolvedSrc) {
    return (
      <div className={`bg-[#EAF3F2] flex items-center justify-center text-[10px] text-[#667D82] ${className}`}>
        Нет
      </div>
    );
  }
  return <img src={resolvedSrc} alt={alt} className={className} />;
}

export function MentorApprovalPanel({
  project,
  step,
  onUpdateProject,
  onExportZip,
  onMissionCompleted,
  onContinueCreating,
  onGoToStudio,
}: MentorApprovalPanelProps) {
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState('');
  const [mentorUnlocked, setMentorUnlocked] = useState(false);
  const [newPinDraft, setNewPinDraft] = useState('');
  const [pinSavedMsg, setPinSavedMsg] = useState('');
  const [checkedCriteria, setCheckedCriteria] = useState<string[]>([]);
  const [comment, setComment] = useState('');
  const [revisionError, setRevisionError] = useState('');
  const [livePlayMode, setLivePlayMode] = useState(false);
  const [lightboxOpen, setLightboxOpen] = useState(false);

  const missionProgress = project.missions[step.missionId];
  const stepState = missionProgress?.steps?.[step.id];
  const currentStatus = stepState?.status ?? 'not_started';

  const criteria = (step.content.criteria as string[]) ?? [];
  const brief = project.gameBrief;
  const pipe = project.startScreenPipeline;
  const lvl1 = project.runnerGame.levels[0];

  // Lesson-scoped factual checks
  const getScopedAutoChecks = (): Array<{ label: string; ok: boolean }> => {
    if (step.missionId === 'mission-01') {
      return [
        {
          label: 'Заполнен паспорт идеи (название, герой, мир, цель)',
          ok:
            brief.title.trim().length >= 2 &&
            brief.hero.trim().length >= 2 &&
            brief.world.trim().length >= 2 &&
            brief.goal.trim().length >= 2,
        },
        {
          label: 'Выбраны мир и композиция стартового экрана',
          ok: Boolean(pipe?.compositionChosen) && brief.world.trim().length >= 2,
        },
        {
          label: 'Фон мира и базовый герой проверены (16:9 + Alpha PNG)',
          ok: Boolean(pipe?.backgroundReady) && Boolean(pipe?.heroReady),
        },
        {
          label: 'Создана цельная заставка с героем (16:9)',
          ok: Boolean(pipe?.artworkReady) && Boolean(project.runnerGame.startScreen.startScreenArtworkRef),
        },
        {
          label: 'Настроены заголовок, кнопка и протестирован старт',
          ok:
            project.runnerGame.startScreen.title.trim().length >= 2 &&
            project.runnerGame.startScreen.buttonText.trim().length > 0 &&
            Boolean(pipe?.previewTested),
        },
      ];
    }

    if (step.missionId === 'mission-02') {
      const hasObjects =
        (lvl1?.collectibleRefs.length ?? 0) > 0 &&
        ((lvl1?.obstacleRefs.length ?? 0) > 0 || (lvl1?.enemyRefs?.length ?? 0) > 0);
      return [
        {
          label: 'Подключены все 5 поз героя (idle/runA/runB/jump/fall)',
          ok: Object.values(project.runnerGame.character.poses).every((p) => p.length > 0),
        },
        {
          label: 'Настроены предметы, преграды или враг на Уровне 1',
          ok: hasObjects,
        },
        {
          label: 'Выбраны правила и цель уровня',
          ok: Boolean(project.runnerGame.gameRules?.goalTemplateId),
        },
        {
          label: 'Подключена звуковая система (Sound Lab)',
          ok: Boolean(project.runnerGame.audio.gameplayMusicId),
        },
      ];
    }

    if (step.missionId === 'mission-03') {
      const l3 = project.missions?.['mission-03']?.lesson3;
      const lvl2 = project.runnerGame.levels[1];
      return [
        {
          label: 'Создана поза атаки героя и выбран тип атаки (удар/выстрел)',
          ok: Boolean(project.runnerGame.character.poses.attack),
        },
        {
          label: 'Созданы свои платформа, бонус с эффектом и декор',
          ok: Boolean(l3?.customPlatformRef && l3?.customBonusRef && l3?.customDecorRef),
        },
        {
          label: 'Создана панорама и собран Уровень 2 (при сохранении Уровня 1)',
          ok: Boolean(lvl2 && l3?.level2Verified),
        },
      ];
    }

    return [
      {
        label: 'Создана и сохранена афиша игры (PNG)',
        ok: Boolean(project.runnerGame.poster.savedAssetId),
      },
      {
        label: 'Записан отзыв друга после тестирования (Playtest)',
        ok: project.reflections.some((r) => Boolean(r.playtesterNote?.trim())),
      },
      {
        label: 'Скачан автономный HTML-файл игры',
        ok: Boolean(project.lastHtmlExportAt),
      },
      {
        label: 'Скачан резервный ZIP-архив проекта',
        ok: Boolean(project.lastZipExportAt),
      },
    ];
  };

  const autoChecks = getScopedAutoChecks();

  const handleCallMentor = () => {
    soundFx.playClick();
    onUpdateProject((prev) => {
      const mId = step.missionId;
      const prevMission = prev.missions[mId] ?? {
        missionId: mId,
        status: 'in_progress',
        steps: {},
      };
      const prevStep = prevMission.steps[step.id] ?? {
        stepId: step.id,
        status: 'in_progress',
        completedChecklist: [],
        updatedAt: new Date().toISOString(),
      };
      return {
        ...prev,
        missions: {
          ...prev.missions,
          [mId]: {
            ...prevMission,
            steps: {
              ...prevMission.steps,
              [step.id]: {
                ...prevStep,
                status: 'awaiting_mentor',
                updatedAt: new Date().toISOString(),
              },
            },
          },
        },
      };
    });
  };

  const handleUnlockPin = (e: React.FormEvent) => {
    e.preventDefault();
    const res = verifyMentorPinAttempt(pinInput);
    if (res.ok) {
      setMentorUnlocked(true);
      setPinError('');
      setPinInput('');
      soundFx.playSuccess();
    } else {
      setPinError(res.error || 'Неверный код доступа');
      soundFx.playError();
    }
  };

  const lockState = getPinLockState();
  const isPinLocked = lockState.lockedUntilMs > Date.now();

  const handleDecision = (decision: 'approved' | 'needs_revision') => {
    if (decision === 'needs_revision' && comment.trim().length < 3) {
      setRevisionError(
        'Напиши конкретный комментарий для ученика (минимум пару слов), что именно нужно доработать.',
      );
      soundFx.playError();
      return;
    }
    setRevisionError('');

    const now = new Date().toISOString();
    const baseCoins = step.coinReward ?? 10;

    onUpdateProject((prev) => {
      const mId = step.missionId;
      const prevMission = prev.missions[mId] ?? {
        missionId: mId,
        status: 'in_progress',
        steps: {},
      };
      const prevStep = prevMission.steps[step.id] ?? {
        stepId: step.id,
        status: 'awaiting_mentor',
        completedChecklist: [],
        updatedAt: now,
      };

      let nextCoins = prev.coins;
      let nextAchievements = prev.achievements;
      let nextCheckpoints = prev.checkpoints;

      if (decision === 'approved') {
        if (mId === 'mission-02') {
          nextCoins = awardLesson2CoinsWithCap(
            nextCoins,
            baseCoins,
            `Приёмка этапа: ${step.checkpointLabel || step.title}`,
            `approve-${mId}-${step.id}`,
            step.id,
          ).wallet;
        } else {
          nextCoins = awardCoinsIdempotent(
            nextCoins,
            baseCoins,
            `Приёмка этапа: ${step.checkpointLabel || step.title}`,
            `approve-${mId}-${step.id}`,
            mId,
            step.id,
          );
        }
        if (step.achievementId) {
          nextAchievements = unlockAchievementOnce(nextAchievements, step.achievementId, mId);
        }
        if (
          step.checkpointId &&
          !nextCheckpoints.some((c) => c.checkpointId === step.checkpointId)
        ) {
          nextCheckpoints = [
            ...nextCheckpoints,
            {
              checkpointId: step.checkpointId,
              label: step.checkpointLabel || step.title,
              missionId: mId,
              createdAt: now,
            },
          ];
        }
      }

      const approvalRecord = {
        id: `appr-${Date.now()}`,
        missionId: mId,
        stepId: step.id,
        checkpointId: step.checkpointId,
        decision,
        comment:
          comment.trim() || 'Отличная работа! Этап принят.',
        checkedCriteria,
        bonusCoins: 0,
        createdAt: now,
      };

      const feedbackRecord = {
        id: `fb-${Date.now()}`,
        missionId: mId,
        stepId: step.id,
        author: 'mentor' as const,
        text: approvalRecord.comment,
        createdAt: now,
      };

      return {
        ...prev,
        missions: {
          ...prev.missions,
          [mId]: {
            ...prevMission,
            status: decision === 'approved' ? 'completed' : 'in_progress',
            steps: {
              ...prevMission.steps,
              [step.id]: {
                ...prevStep,
                status: decision,
                updatedAt: now,
              },
            },
          },
        },
        mentorApprovals: [approvalRecord, ...prev.mentorApprovals],
        mentorFeedback: [feedbackRecord, ...prev.mentorFeedback],
        coins: nextCoins,
        achievements: nextAchievements,
        checkpoints: nextCheckpoints,
      };
    });

    if (decision === 'approved') {
      soundFx.playReward();
      setMentorUnlocked(false);
      onMissionCompleted?.();
    } else {
      soundFx.playError();
      setMentorUnlocked(false);
    }
  };

  if (currentStatus === 'approved') {
    return (
      <div className="space-y-5">
        <div className="p-6 rounded-3xl bg-gradient-to-br from-[#EAF8F6] to-[#FFFDF4] border border-[#20B5A7] flex flex-col sm:flex-row items-center gap-5">
          <SpriteImage
            spriteKey="recoin"
            alt="Награда ReCoins"
            className="w-24 h-24 object-contain shrink-0"
          />
          <div className="space-y-2 text-center sm:text-left">
            <div className="text-xs font-bold text-[#168E86]">Контрольная точка принята!</div>
            <h3 className="font-display font-extrabold text-2xl text-[#263D45]">
              {step.missionId === 'mission-02' && (step.coinReward ?? 0) === 0
                ? `Награды Урока 2: ${getMission2CoinsEarned(project.coins)} / ${LESSON2_MAX_COINS} ReCoins`
                : `Награда начислена: +${step.coinReward ?? 10} ReCoins`}
            </h3>
            <p className="text-sm text-[#263D45]">
              Контрольная копия готова! Обязательно скачай свежий ZIP-архив, чтобы перенести проект на любой другой компьютер.
            </p>
            <div className="pt-2 flex flex-wrap justify-center sm:justify-start gap-3">
              <button
                type="button"
                onClick={() => {
                  soundFx.playClick();
                  onExportZip();
                }}
                className="min-h-[46px] px-5 py-2.5 rounded-xl bg-[#20B5A7] hover:bg-[#168E86] text-white font-display font-bold text-sm inline-flex items-center gap-2 cursor-pointer shadow-sm"
              >
                <Download className="w-4 h-4" />
                <span>Скачать контрольный ZIP</span>
              </button>
            </div>
          </div>
        </div>

        {(onContinueCreating || onGoToStudio) && (
          <LessonCompletionScreen
            project={project}
            missionId={step.missionId}
            onContinueCreating={() => onContinueCreating?.()}
            onGoToStudio={() => onGoToStudio?.()}
            onExportZip={onExportZip}
          />
        )}

        {step.missionId === 'mission-01' && (
          <LessonCompletionCelebration
            project={project}
            mode="mentor-approved"
            onExportZip={onExportZip}
          />
        )}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {currentStatus === 'needs_revision' && (
        <div className="p-4 rounded-2xl bg-[#FFF3EF] border border-[#F28C69] text-sm text-[#8E351B] flex items-start gap-3">
          <RotateCcw className="w-5 h-5 shrink-0 mt-0.5 text-[#F28C69]" />
          <div>
            <div className="font-bold">Наставник попросил немного доработать проект</div>
            <div className="mt-1">
              {project.mentorFeedback.find((f) => f.stepId === step.id)?.text ||
                'Поправь детали по комментарию и позови наставника снова.'}
            </div>
          </div>
        </div>
      )}

      {/* Step 1: Call Mentor */}
      {!mentorUnlocked && (
        <div className="p-5 rounded-2xl bg-[#F8FBFA] border border-[#DFE9E7] space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-display font-extrabold text-lg text-[#263D45]">
                Передать работу на проверку наставнику
              </h3>
              <p className="text-xs text-[#667D82] mt-1">
                Наставник посмотрит презентацию проекта, запустит Play Preview и начислит ReCoins.
              </p>
            </div>
            {currentStatus !== 'awaiting_mentor' && (
              <button
                type="button"
                onClick={handleCallMentor}
                className="min-h-[46px] px-5 py-2.5 rounded-xl bg-[#9679DD] hover:bg-[#7D60C5] text-white font-display font-bold text-sm cursor-pointer"
              >
                Позвать наставника
              </button>
            )}
          </div>

          {currentStatus === 'awaiting_mentor' && (
            <div className="p-4 rounded-2xl bg-white border border-[#9679DD]/40 space-y-3">
              <div className="text-sm font-bold text-[#6E52B8] flex items-center gap-2">
                <Lock className="w-4 h-4" />
                <span>Передай ноутбук наставнику — вход в режим проверки</span>
              </div>
              <form onSubmit={handleUnlockPin} className="flex flex-wrap items-center gap-2.5">
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={16}
                  disabled={isPinLocked}
                  value={pinInput}
                  onChange={(e) => {
                    setPinInput(e.target.value);
                    setPinError('');
                  }}
                  placeholder="Код наставника"
                  className="min-h-[44px] px-3.5 py-2 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] text-sm font-mono-code w-48"
                />
                <button
                  type="submit"
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-[#263D45] hover:bg-[#192A30] text-white font-bold text-sm cursor-pointer"
                >
                  Открыть проверку
                </button>
              </form>
              {pinError && <p className="text-xs text-[#C64528] font-semibold">{pinError}</p>}
              <p className="text-[11px] text-[#667D82]">
                Локальный барьер от случайных нажатий в классе (действует в этом браузере на этом устройстве).
              </p>
            </div>
          )}
        </div>
      )}

      {/* Step 2: Unlocked Mentor Review Console + Presentation Showcase */}
      {mentorUnlocked && (
        <div className="p-5 rounded-3xl bg-white border-2 border-[#9679DD] space-y-5 shadow-md">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#EDF3F2]">
            <div className="flex items-center gap-2 text-[#6E52B8]">
              <ShieldCheck className="w-5 h-5" />
              <span className="font-display font-extrabold text-lg">
                Панель приёмки наставника
              </span>
            </div>
            <div className="text-xs font-bold text-[#6E52B8] bg-[#F5F2FC] px-3 py-1 rounded-xl">
              {LESSON_LABELS[step.missionId] || step.missionId}
            </div>
          </div>

          {/* Presentation Showcase */}
          <div className="rounded-2xl border border-[#DFE9E7] bg-[#F8FBFA] p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-[11px] font-bold text-[#667D82]">
                  {project.studentDisplayName} · {project.badgeId}
                </div>
                <h4 className="font-game-title font-extrabold text-xl text-[#263D45]">
                  {project.runnerGame.startScreen.title || brief.title || 'Проект без названия'}
                </h4>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    soundFx.playClick();
                    setLivePlayMode((v) => !v);
                  }}
                  className={`min-h-[36px] px-3 py-1.5 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                    livePlayMode
                      ? 'bg-[#20B5A7] border-[#20B5A7] text-white'
                      : 'bg-white border-[#DFE9E7] text-[#263D45] hover:border-[#20B5A7]'
                  }`}
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>{livePlayMode ? 'Показать макет заставки' : 'Запустить Play Preview'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    soundFx.playClick();
                    setLightboxOpen(true);
                  }}
                  className="min-h-[36px] px-3 py-1.5 rounded-xl border border-[#DFE9E7] bg-white hover:border-[#9679DD] text-xs font-bold text-[#6E52B8] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Maximize2 className="w-3.5 h-3.5" />
                  <span>Открыть крупно</span>
                </button>
              </div>
            </div>

            {livePlayMode ? (
              <PlayPreviewStage
                project={project}
                activeLevelIndex={0}
                previewTarget={step.missionId === 'mission-01' ? 'menu' : 'level'}
                allowDebugToggles={false}
              />
            ) : (
              <StartScreenStaticPreview
                project={project}
                allowPlaceholderZeroLeakage={false}
                backgroundReady={Boolean(project.runnerGame.startScreen.backgroundRef)}
                heroReady={Boolean(project.runnerGame.character.poses.idle)}
                artworkReady={Boolean(project.runnerGame.startScreen.startScreenArtworkRef)}
                showSafeZones={false}
              />
            )}

            {/* Assets + Brief Summary */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="p-2.5 rounded-xl bg-white border border-[#DFE9E7] flex items-center gap-2.5">
                <div className="w-16 aspect-video rounded-lg overflow-hidden border border-[#DFE9E7] shrink-0">
                  <RefThumb
                    projectId={project.projectId}
                    assetRef={project.runnerGame.startScreen.backgroundRef}
                    alt="Фон мира"
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="min-w-0 text-[11px]">
                  <div className="font-bold text-[#263D45]">Фон мира</div>
                  <div className="text-[#168E86] truncate">
                    {pipe?.backgroundCheck
                      ? `${pipe.backgroundCheck.width}×${pipe.backgroundCheck.height} px`
                      : 'Готовый фон'}
                  </div>
                </div>
              </div>

              <div className="p-2.5 rounded-xl bg-white border border-[#DFE9E7] flex items-center gap-2.5">
                <div className="w-16 aspect-video rounded-lg overflow-hidden border border-[#DFE9E7] shrink-0">
                  <RefThumb
                    projectId={project.projectId}
                    assetRef={project.runnerGame.startScreen.startScreenArtworkRef}
                    alt="Цельная заставка"
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="min-w-0 text-[11px]">
                  <div className="font-bold text-[#263D45]">Заставка 16:9</div>
                  <div className="text-[#168E86] truncate">
                    {project.runnerGame.startScreen.startScreenArtworkRef
                      ? pipe?.artworkCheck
                        ? `${pipe.artworkCheck.width}×${pipe.artworkCheck.height} px`
                        : 'Готова'
                      : 'Не загружена'}
                  </div>
                </div>
              </div>

              <div className="p-2.5 rounded-xl bg-white border border-[#DFE9E7] flex items-center gap-2.5">
                <div
                  className="w-12 h-12 rounded-lg overflow-hidden border border-[#DFE9E7] shrink-0 flex items-center justify-center p-1"
                  style={{
                    backgroundImage:
                      'linear-gradient(45deg, #eef3f2 25%, transparent 25%), linear-gradient(-45deg, #eef3f2 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #eef3f2 75%), linear-gradient(-45deg, transparent 75%, #eef3f2 75%)',
                    backgroundSize: '10px 10px',
                    backgroundPosition: '0 0, 0 5px, 5px -5px, -5px 0px',
                  }}
                >
                  <RefThumb
                    projectId={project.projectId}
                    assetRef={project.runnerGame.character.poses.idle}
                    alt="Герой"
                    className="h-full w-auto object-contain"
                  />
                </div>
                <div className="min-w-0 text-[11px]">
                  <div className="font-bold text-[#263D45]">Герой</div>
                  <div className="text-[#168E86] truncate">
                    {pipe?.heroCheck
                      ? pipe.heroCheck.hasAlpha
                        ? 'Alpha PNG ✓'
                        : 'Без прозрачности'
                      : project.runnerGame.character.name}
                  </div>
                </div>
              </div>

              <div className="p-2.5 rounded-xl bg-white border border-[#DFE9E7] text-[11px] space-y-0.5">
                <div className="font-bold text-[#263D45] truncate">
                  Мир: {brief.world || '—'}
                </div>
                <div className="text-[#667D82] truncate">
                  Стиль: {brief.visualStyle || '—'}
                </div>
                <div className="text-[#667D82] truncate">
                  Цель: {brief.goal || '—'}
                </div>
              </div>
            </div>
          </div>

          {/* Automated fact checks scoped to lesson */}
          <div className="space-y-2">
            <div className="text-xs font-bold text-[#263D45]">
              Автоматическая проверка по текущему уроку:
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {autoChecks.map((chk) => (
                <div
                  key={chk.label}
                  className={`px-3 py-2 rounded-xl border text-xs flex items-center gap-2 ${
                    chk.ok
                      ? 'bg-[#EAF8F6] border-[#20B5A7]/40 text-[#168E86]'
                      : 'bg-[#FFF9E8] border-[#F3C54A] text-[#6E500B]'
                  }`}
                >
                  {chk.ok ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                  ) : (
                    <AlertCircle className="w-4 h-4 shrink-0" />
                  )}
                  <span>{chk.label}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Mentor Visual Check Criteria */}
          <div className="space-y-2">
            <div className="text-xs font-bold text-[#263D45]">
              Визуальная и игровая проверка наставником:
            </div>
            <div className="space-y-1.5">
              {criteria.map((item) => {
                const checked = checkedCriteria.includes(item);
                return (
                  <label
                    key={item}
                    className="flex items-center gap-2.5 p-2.5 rounded-xl bg-[#F8FBFA] border border-[#DFE9E7] text-xs text-[#263D45] cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        setCheckedCriteria((prev) =>
                          prev.includes(item)
                            ? prev.filter((x) => x !== item)
                            : [...prev, item],
                        )
                      }
                      className="w-4 h-4 accent-[#20B5A7]"
                    />
                    <span>{item}</span>
                  </label>
                );
              })}
            </div>
          </div>

          {/* Quick Feedback Templates + Comment */}
          <div className="space-y-3">
            <div>
              <div className="text-xs font-bold text-[#263D45] mb-1.5">
                Быстрые шаблоны обратной связи (можно дополнить вручную):
              </div>
              <div className="flex flex-wrap gap-1.5">
                {[
                  { text: 'Всё супер!', tone: 'positive' },
                  { text: 'Отличная работа!', tone: 'positive' },
                  { text: 'Классная идея!', tone: 'positive' },
                  { text: 'Хорошо получилось!', tone: 'positive' },
                  { text: 'Вижу твои старания!', tone: 'positive' },
                  { text: 'Почти готово — осталось немного поправить', tone: 'revision' },
                  { text: 'Давай улучшим читаемость', tone: 'revision' },
                  { text: 'Попробуй ещё раз проверить героя и фон', tone: 'revision' },
                ].map((tpl) => (
                  <button
                    key={tpl.text}
                    type="button"
                    onClick={() => {
                      soundFx.playClick();
                      setComment(tpl.text);
                      if (revisionError) setRevisionError('');
                    }}
                    className={`px-3 py-1.5 rounded-xl border text-xs font-bold cursor-pointer transition-colors ${
                      comment === tpl.text
                        ? tpl.tone === 'positive'
                          ? 'bg-[#20B5A7] border-[#20B5A7] text-white'
                          : 'bg-[#F28C69] border-[#F28C69] text-white'
                        : tpl.tone === 'positive'
                          ? 'bg-[#EAF8F6] border-[#20B5A7]/40 text-[#168E86] hover:border-[#20B5A7]'
                          : 'bg-[#FFF9E8] border-[#F3C54A]/70 text-[#6E500B] hover:border-[#F28C69]'
                    }`}
                  >
                    {tpl.text}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-[#263D45] mb-1">
                Комментарий наставника (обязателен при возврате на доработку)
              </label>
              <input
                type="text"
                value={comment}
                onChange={(e) => {
                  setComment(e.target.value);
                  if (revisionError) setRevisionError('');
                }}
                placeholder="Выбери быстрый ответ выше или напиши комментарий..."
                className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] text-sm"
              />
              {revisionError && (
                <p className="text-xs font-bold text-[#C64528] mt-1">{revisionError}</p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <span className="text-xs text-[#667D82]">
              {step.missionId === 'mission-02' && (step.coinReward ?? 0) === 0 ? (
                <>
                  За Урок 2 начислено:{' '}
                  <strong>
                    {getMission2CoinsEarned(project.coins)} / {LESSON2_MAX_COINS} ReCoins
                  </strong>{' '}
                  (5 за движения героя + 10 за задания уровня)
                </>
              ) : (
                <>
                  Награда за этап: <strong>+{step.coinReward ?? 10} ReCoins</strong> (начисляется
                  автоматически один раз)
                </>
              )}
            </span>
            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => handleDecision('needs_revision')}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-[#FFF3EF] border border-[#F28C69] text-[#B54325] font-bold text-sm cursor-pointer"
              >
                Вернуть на доработку
              </button>
              <button
                type="button"
                onClick={() => handleDecision('approved')}
                className="min-h-[44px] px-6 py-2 rounded-xl bg-[#20B5A7] hover:bg-[#168E86] text-white font-display font-bold text-sm cursor-pointer shadow-sm"
              >
                {step.missionId === 'mission-02' && (step.coinReward ?? 0) === 0
                  ? 'Принять этап и завершить Урок 2'
                  : `Принять этап и выдать ${step.coinReward ?? 10} ReCoins`}
              </button>
            </div>
          </div>

          <div className="pt-3 border-t border-[#EDF3F2] flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-[#667D82]">
              Сменить локальный PIN наставника для этого браузера:
            </span>
            <div className="flex items-center gap-2">
              <input
                type="password"
                maxLength={16}
                value={newPinDraft}
                onChange={(e) => {
                  setNewPinDraft(e.target.value);
                  setPinSavedMsg('');
                }}
                placeholder="Новый PIN (от 2 симв.)"
                className="min-h-[34px] px-2.5 py-1 rounded-lg border border-[#DFE9E7] bg-[#F8FBFA] font-mono-code text-xs w-40"
              />
              <button
                type="button"
                onClick={() => {
                  const res = setStoredMentorPin(newPinDraft);
                  if (res.ok) {
                    setNewPinDraft('');
                    setPinSavedMsg('PIN сохранён локально.');
                    soundFx.playSuccess();
                  } else {
                    setPinSavedMsg(res.error || 'Ошибка');
                  }
                }}
                className="min-h-[34px] px-3 py-1 rounded-lg bg-[#F4F8F7] border border-[#DFE9E7] hover:border-[#20B5A7] font-bold text-xs text-[#263D45] cursor-pointer"
              >
                Сохранить PIN
              </button>
            </div>
            {pinSavedMsg && <span className="text-[#168E86] font-bold">{pinSavedMsg}</span>}
          </div>
        </div>
      )}

      {/* Lightbox Large Preview Modal */}
      {lightboxOpen && (
        <div
          className="fixed inset-0 z-50 bg-[#1B2C32]/70 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Крупный просмотр работы"
        >
          <div className="bg-white rounded-3xl border border-[#DFE9E7] shadow-2xl max-w-5xl w-full p-5 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h3 className="font-display font-extrabold text-lg text-[#263D45]">
                  {project.runnerGame.startScreen.title || brief.title || 'Макет игры'}
                </h3>
                <p className="text-xs text-[#667D82]">
                  {project.studentDisplayName} · {LESSON_LABELS[step.missionId]}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setLightboxOpen(false)}
                className="min-h-[40px] min-w-[40px] rounded-xl bg-[#F4F8F7] hover:bg-[#EAF3F2] flex items-center justify-center text-[#263D45] cursor-pointer"
                aria-label="Закрыть просмотр"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <PlayPreviewStage
              project={project}
              activeLevelIndex={0}
              previewTarget={step.missionId === 'mission-01' ? 'menu' : 'level'}
              allowDebugToggles={true}
            />
          </div>
        </div>
      )}
    </div>
  );
}

