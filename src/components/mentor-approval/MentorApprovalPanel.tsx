import { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  Lock,
  RotateCcw,
  ShieldCheck,
} from 'lucide-react';
import { awardCoinsIdempotent, unlockAchievementOnce } from '../../storage/projectFactory';
import type { MissionStepConfig, Project } from '../../types/project';
import { soundFx } from '../../utils/soundFx';
import { SpriteImage } from '../common/SpriteImage';

const MENTOR_ACCESS_CODE = '17';

interface MentorApprovalPanelProps {
  project: Project;
  step: MissionStepConfig;
  onUpdateProject: (updater: (prev: Project) => Project) => void;
  onExportZip: () => void;
  onMissionCompleted?: () => void;
}

export function MentorApprovalPanel({
  project,
  step,
  onUpdateProject,
  onExportZip,
  onMissionCompleted,
}: MentorApprovalPanelProps) {
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState('');
  const [mentorUnlocked, setMentorUnlocked] = useState(false);
  const [checkedCriteria, setCheckedCriteria] = useState<string[]>([]);
  const [comment, setComment] = useState('');
  const [bonusCoins, setBonusCoins] = useState(0);

  const missionProgress = project.missions[step.missionId];
  const stepState = missionProgress?.steps?.[step.id];
  const currentStatus = stepState?.status ?? 'not_started';

  const criteria = (step.content.criteria as string[]) ?? [];

  // Automated factual checks for v3.0 Auto-Runner
  const autoChecks = [
    {
      label: 'Заполнено название и настроен стартовый экран',
      ok:
        project.runnerGame.startScreen.title.trim().length >= 2 &&
        project.runnerGame.startScreen.buttonText.trim().length > 0,
    },
    {
      label: 'Подключены 5 поз персонажа (idle/run/jump/fall)',
      ok: Object.values(project.runnerGame.character.poses).every((p) => p.length > 0),
    },
    {
      label: `Собрано уровней в игре: ${project.runnerGame.levels.length} (база — 3)`,
      ok: project.runnerGame.levels.length >= 3,
    },
    {
      label: 'Звуковая система настроена (Sound Lab)',
      ok: Boolean(project.runnerGame.audio.gameplayMusicId),
    },
  ];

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
    if (pinInput.trim() === MENTOR_ACCESS_CODE) {
      setMentorUnlocked(true);
      setPinError('');
      soundFx.playSuccess();
    } else {
      setPinError('Неверный код доступа');
      soundFx.playError();
    }
  };

  const handleDecision = (decision: 'approved' | 'needs_revision') => {
    const now = new Date().toISOString();
    const baseCoins = step.coinReward ?? 10;
    const totalBonus = decision === 'approved' ? Math.max(0, Math.min(20, bonusCoins)) : 0;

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
        nextCoins = awardCoinsIdempotent(
          nextCoins,
          baseCoins,
          `Приёмка этапа: ${step.checkpointLabel || step.title}`,
          `approve-${mId}-${step.id}`,
          mId,
          step.id,
        );
        if (totalBonus > 0) {
          nextCoins = awardCoinsIdempotent(
            nextCoins,
            totalBonus,
            `Бонус от наставника (${step.title})`,
            `bonus-${mId}-${step.id}-${Date.now()}`,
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
          comment.trim() ||
          (decision === 'approved'
            ? 'Отличная работа! Этап принят.'
            : 'Нужно немного доработать макет и показать снова.'),
        checkedCriteria,
        bonusCoins: totalBonus,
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
              Награда начислена: +{step.coinReward ?? 10} ReCoins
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
                Наставник посмотрит твою игру в Play Preview, проверит уровни и начислит ReCoins.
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
                  maxLength={8}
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
                Примечание: проверка защищена кодом наставника от случайных нажатий в классе.
              </p>
            </div>
          )}
        </div>
      )}

      {/* Step 2: Unlocked Mentor Review Console */}
      {mentorUnlocked && (
        <div className="p-5 rounded-3xl bg-white border-2 border-[#9679DD] space-y-5 shadow-md">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#EDF3F2]">
            <div className="flex items-center gap-2 text-[#6E52B8]">
              <ShieldCheck className="w-5 h-5" />
              <span className="font-display font-extrabold text-lg">
                Панель приёмки наставника
              </span>
            </div>
            <div className="text-xs text-[#667D82]">
              Ученик: <strong>{project.studentDisplayName}</strong> ({project.badgeId}) ·{' '}
              <strong>{project.gameBrief.title || 'Без названия'}</strong>
            </div>
          </div>

          {/* Automated fact checks */}
          <div className="space-y-2">
            <div className="text-xs font-bold text-[#263D45]">
              Автоматическая проверка заполнения:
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
              Визуальная и игровая проверка наставником (Play Preview):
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

          {/* Feedback & Bonus */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-xs font-bold text-[#263D45] mb-1">
                Комментарий наставника
              </label>
              <input
                type="text"
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder="Отличный герой и понятная кнопка старта!"
                className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#263D45] mb-1">
                Бонус ReCoins (сверх {step.coinReward ?? 10})
              </label>
              <input
                type="number"
                min={0}
                max={20}
                value={bonusCoins}
                onChange={(e) => setBonusCoins(Number(e.target.value) || 0)}
                className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] text-sm tabular-nums"
              />
            </div>
          </div>

          <div className="flex flex-wrap justify-end gap-3 pt-2">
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
              Принять этап и выдать { (step.coinReward ?? 10) + bonusCoins } ReCoins
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
