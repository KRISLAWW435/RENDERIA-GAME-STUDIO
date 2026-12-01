import { useState } from 'react';
import {
  ArrowRight,
  BadgeCheck,
  CheckCircle2,
  Clock,
  Download,
  FolderUp,
  Gamepad2,
  HardDrive,
  KeyRound,
  LayoutTemplate,
  Lock,
  Play,
  ShieldCheck,
  X,
} from 'lucide-react';
import { ACHIEVEMENTS } from '../../data/achievements';
import { ALL_MISSIONS } from '../../data/missionsCatalog';
import { isMissionUnlocked } from '../../storage/projectFactory';
import type { MissionConfig, Project, SaveStatus } from '../../types/project';
import { soundFx } from '../../utils/soundFx';
import {
  setStoredMentorPin,
  verifyMentorPinAttempt,
} from '../../utils/mentorAccess';
import { SpriteImage } from '../common/SpriteImage';
import { StudioBadgeCard } from '../common/StudioBadgeCard';
import { AchievementMedalIcon } from '../rewards/AchievementMedalIcon';
import { MoodboardModal } from './MoodboardPanel';

interface StudioDashboardProps {
  project: Project;
  saveStatus: SaveStatus;
  onOpenMission: (missionId: string) => void;
  onUnlockMissionEarly: (missionId: string) => void;
  onOpenMentorBuilder?: () => void;
  onExportZip: () => void;
  onOpenZipImport: () => void;
  onOpenAchievements: () => void;
}

const LESSON_THUMBNAIL_SPRITE: Record<string, string> = {
  'mission-01': 'world-forest',
  'mission-02': 'world-space',
  'mission-03': 'world-cyber',
  'mission-04': 'world-clouds',
};

export function StudioDashboard({
  project,
  saveStatus,
  onOpenMission,
  onUnlockMissionEarly,
  onOpenMentorBuilder,
  onExportZip,
  onOpenZipImport,
  onOpenAchievements,
}: StudioDashboardProps) {
  const [badgeModalOpen, setBadgeModalOpen] = useState(false);
  const [moodboardOpen, setMoodboardOpen] = useState(false);
  const [lockedModalMission, setLockedModalMission] = useState<MissionConfig | null>(null);
  const [mentorModalOpen, setMentorModalOpen] = useState(false);
  const [mentorCodeInput, setMentorCodeInput] = useState('');
  const [mentorCodeError, setMentorCodeError] = useState('');
  const [mentorModeVerified, setMentorModeVerified] = useState(false);
  const [newPinDraft, setNewPinDraft] = useState('');
  const [pinUpdateMsg, setPinUpdateMsg] = useState('');

  const activeMission =
    ALL_MISSIONS.find((m) => m.id === project.activeMissionId) ?? ALL_MISSIONS[0];
  const activeMissionProgress = project.missions[activeMission.id];
  const totalSteps = activeMission.steps.length;
  const completedSteps = activeMission.steps.filter((s) => {
    const st = activeMissionProgress?.steps?.[s.id]?.status;
    return st === 'approved' || st === 'self_checked';
  }).length;
  const progressPercent = totalSteps > 0 ? Math.round((completedSteps / totalSteps) * 100) : 0;

  const unlockedSet = new Set(project.achievements.map((a) => a.achievementId));
  const enrolledDate = new Date(project.createdAt).toLocaleDateString('ru-RU', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });

  const handleVerifyMentorCode = (e: React.FormEvent) => {
    e.preventDefault();
    const res = verifyMentorPinAttempt(mentorCodeInput);
    if (!res.ok) {
      setMentorCodeError(res.error || 'Неверный код доступа');
      soundFx.playError();
      return;
    }
    soundFx.playSuccess();
    setMentorModeVerified(true);
    setMentorCodeInput('');
    setMentorCodeError('');
  };

  return (
    <div className="space-y-6">
      {/* Top Employee Profile Strip (Clickable Mini Badge + ReCoins + Game Label) */}
      <section className="bg-white rounded-3xl border border-[#DFE9E7] shadow-[0_8px_24px_rgba(38,61,69,0.04)] p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
        <button
          type="button"
          onClick={() => {
            soundFx.playClick();
            setBadgeModalOpen(true);
          }}
          className="group flex items-center gap-3.5 text-left rounded-2xl p-1.5 -m-1.5 hover:bg-[#F4F8F7] transition-colors cursor-pointer"
        >
          {/* Mini visual badge chip */}
          <div className="w-12 h-14 rounded-xl bg-gradient-to-b from-[#20B5A7] to-[#1E3B44] p-1 flex flex-col items-center justify-between shadow-sm border border-[#DFE9E7] shrink-0 group-hover:scale-105 transition-transform">
            <div className="w-4 h-1 rounded-full bg-white/70" />
            <BadgeCheck className="w-5 h-5 text-[#FFE58F]" />
            <span className="text-[9px] font-mono-code font-bold text-white leading-none">
              {project.badgeId}
            </span>
          </div>

          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-display font-extrabold text-lg text-[#263D45] leading-tight">
                {project.studentDisplayName}
              </span>
              <span className="text-[11px] font-bold text-[#168E86] bg-[#EAF8F6] border border-[#20B5A7]/30 px-2 py-0.5 rounded-lg">
                Junior Game Designer
              </span>
            </div>
            <div className="text-xs text-[#667D82] mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5">
              <span>В студии с {enrolledDate}</span>
              <span>·</span>
              <span>
                Твоя игра:{' '}
                <strong className="text-[#263D45]">
                  {project.gameBrief.title || 'Пока не названа'}
                </strong>
              </span>
              <span className="text-[#168E86] font-semibold underline decoration-dotted">
                Открыть бейдж
              </span>
            </div>
          </div>
        </button>

        <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
          <button
            type="button"
            onClick={() => {
              soundFx.playClick();
              setMoodboardOpen(true);
            }}
            className="min-h-[42px] px-3.5 py-2 rounded-2xl bg-[#F5F2FC] hover:bg-[#EAE3FA] border border-[#9679DD]/35 text-[#6E52B8] font-bold text-xs inline-flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <LayoutTemplate className="w-4 h-4" />
            <span>Мой мудборд</span>
          </button>

          <div className="flex items-center gap-2.5 px-4 py-2 rounded-2xl bg-[#FFF9E8] border border-[#F3C54A]/70 shadow-sm">
            <SpriteImage
              spriteKey="recoin"
              alt="Монеты ReCoins"
              className="w-8 h-8 object-contain"
            />
            <div>
              <div className="text-[10px] font-bold uppercase tracking-wide text-[#7A590C]">
                Копилка
              </div>
              <div className="font-display font-extrabold text-base text-[#263D45] tabular-nums leading-none">
                {project.coins.balance} ReCoins
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              soundFx.playClick();
              onOpenAchievements();
            }}
            className="hidden sm:flex flex-col items-end px-3.5 py-2 rounded-2xl bg-[#F8FBFA] hover:bg-[#EAF8F6] border border-[#DFE9E7] transition-colors cursor-pointer"
          >
            <span className="text-[10px] font-bold uppercase tracking-wide text-[#667D82]">
              Значки
            </span>
            <span className="font-display font-extrabold text-base text-[#263D45] tabular-nums leading-none">
              {project.achievements.length} / {ACHIEVEMENTS.length}
            </span>
          </button>
        </div>
      </section>

      {/* Single Compact "Текущий заказ" Status Bar (Zero duplicate Mark visual) */}
      {(() => {
        const mentorStep = activeMission.steps.find((s) => s.requiresMentorApproval);
        const mentorStepStatus = mentorStep
          ? activeMissionProgress?.steps?.[mentorStep.id]?.status
          : undefined;
        const waitingMentor =
          mentorStepStatus === 'awaiting_mentor' ||
          mentorStepStatus === 'ready_for_check' ||
          (mentorStep && project.activeStepId === mentorStep.id && mentorStepStatus !== 'approved');

        const ctaLabel =
          activeMissionProgress?.status === 'completed'
            ? 'Урок завершён · Открыть'
            : waitingMentor
              ? 'Показать работу наставнику'
              : completedSteps === 0
                ? 'Начать'
                : 'Продолжить';

        return (
          <section className="rounded-3xl border-2 border-[#20B5A7]/35 bg-white shadow-[0_8px_24px_rgba(38,61,69,0.05)] p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
            <div className="space-y-2.5 flex-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-extrabold uppercase tracking-wider px-2.5 py-1 rounded-xl bg-[#EAF8F6] text-[#168E86] border border-[#20B5A7]/30">
                  Текущий заказ · {activeMission.numberLabel}
                </span>
                <span className="text-xs font-bold text-[#667D82] tabular-nums">
                  {completedSteps} из {totalSteps} шагов ({progressPercent}%)
                </span>
              </div>

              <div>
                <h1 className="font-display font-extrabold text-xl sm:text-2xl text-[#263D45] leading-tight">
                  {activeMission.childTitle}
                </h1>
                <p className="text-xs sm:text-sm text-[#667D82] mt-1 leading-relaxed">
                  {activeMission.subtitle}
                </p>
              </div>

              <div className="w-full max-w-xl h-2.5 rounded-full bg-[#EDF3F2] overflow-hidden">
                <div
                  className="h-full bg-[#20B5A7] transition-all duration-300 rounded-full"
                  style={{ width: `${progressPercent}%` }}
                />
              </div>
            </div>

            <div className="shrink-0 flex justify-start lg:justify-end">
              <button
                type="button"
                onClick={() => {
                  soundFx.playClick();
                  onOpenMission(activeMission.id);
                }}
                className={`btn-game w-full sm:w-auto min-h-[54px] px-7 py-3 text-base whitespace-nowrap ${
                  waitingMentor
                    ? 'btn-game-lavender'
                    : activeMissionProgress?.status === 'completed'
                      ? 'btn-game-ghost'
                      : 'btn-game-primary'
                }`}
              >
                <Play className="w-4 h-4 fill-current" />
                <span>{ctaLabel}</span>
              </button>
            </div>
          </section>
        );
      })()}

      {/* 4-Lesson Map with Sequential Unlocking */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display font-extrabold text-xl text-[#263D45]">
            Карта из 4 уроков
          </h2>
          <span className="text-xs text-[#667D82]">
            Новые уроки открываются по очереди после завершения и приёмки предыдущего урока
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
          {ALL_MISSIONS.map((mission, idx) => {
            const progress = project.missions[mission.id];
            const isUnlocked = isMissionUnlocked(project, mission.id);
            const isCompleted = progress?.status === 'completed';
            const isActive = project.activeMissionId === mission.id && isUnlocked;

            const doneCount = mission.steps.filter((s) => {
              const st = progress?.steps?.[s.id]?.status;
              return st === 'approved' || st === 'self_checked';
            }).length;

            const thumbKey = LESSON_THUMBNAIL_SPRITE[mission.id] || 'world-forest';

            return (
              <div
                key={mission.id}
                className={`rounded-3xl border overflow-hidden flex flex-col justify-between transition-all ${
                  !isUnlocked
                    ? 'bg-[#F7FAF9] border-[#DFE9E7] opacity-85'
                    : isActive
                      ? 'bg-white border-[#20B5A7] shadow-[0_8px_24px_rgba(32,181,167,0.12)]'
                      : 'bg-white border-[#DFE9E7] shadow-sm'
                }`}
              >
                {/* Illustrated lesson preview banner */}
                <div className="relative h-24 w-full overflow-hidden bg-[#E7F2F0]">
                  <SpriteImage
                    spriteKey={thumbKey}
                    alt={mission.childTitle}
                    className={`w-full h-full object-cover ${!isUnlocked ? 'grayscale opacity-50' : ''}`}
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#183037]/75 via-[#183037]/20 to-transparent" />
                  <div className="absolute bottom-2.5 left-3.5 right-3.5 flex items-center justify-between gap-2 text-white">
                    <span className="text-xs font-extrabold tracking-wide uppercase">
                      {mission.numberLabel}
                    </span>
                    {!isUnlocked ? (
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold bg-[#263D45]/85 px-2 py-0.5 rounded-lg">
                        <Lock className="w-3 h-3" />
                        Закрыт
                      </span>
                    ) : isCompleted ? (
                      <CheckCircle2 className="w-5 h-5 text-[#7AE4D9]" />
                    ) : (
                      <Clock className="w-4 h-4 text-[#F3C54A]" />
                    )}
                  </div>
                </div>

                <div className="p-4 flex-1 flex flex-col justify-between gap-4">
                  <div className="space-y-1.5">
                    <h3 className="font-display font-extrabold text-lg text-[#263D45] leading-snug">
                      {mission.childTitle}
                    </h3>
                    <p className="text-xs text-[#667D82] leading-relaxed">
                      {isUnlocked
                        ? mission.subtitle
                        : `Откроется после завершения Урока ${idx} и приёмки.`}
                    </p>
                  </div>

                  <div className="pt-3 border-t border-[#EDF3F2] flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#667D82] tabular-nums">
                      {!isUnlocked
                        ? 'Ожидает открытия'
                        : isCompleted
                          ? 'Принят'
                          : `${doneCount} / ${mission.steps.length} шагов`}
                    </span>

                    {isUnlocked ? (
                      <button
                        type="button"
                        onClick={() => {
                          soundFx.playClick();
                          onOpenMission(mission.id);
                        }}
                        className={`btn-game min-h-[40px] px-3.5 py-1.5 text-xs ${
                          isActive ? 'btn-game-primary' : 'btn-game-ghost'
                        }`}
                      >
                        <span>{isCompleted ? 'Открыть' : 'Продолжить'}</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          soundFx.playClick();
                          setLockedModalMission(mission);
                        }}
                        className="btn-game btn-game-ghost min-h-[40px] px-3.5 py-1.5 text-xs"
                      >
                        <Lock className="w-3.5 h-3.5 text-[#667D82]" />
                        <span>Подробнее</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Bottom Strip: 10 Illustrated Achievements + Clear Local vs Portable ZIP */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
        <div className="xl:col-span-7 bg-white rounded-3xl border border-[#DFE9E7] p-5 flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="font-display font-extrabold text-lg text-[#263D45]">
                Твои достижения
              </h2>
              <p className="text-xs text-[#667D82] tabular-nums">
                Собрано: <strong className="text-[#263D45]">{project.achievements.length} из {ACHIEVEMENTS.length}</strong> значков
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                soundFx.playClick();
                onOpenAchievements();
              }}
              className="btn-game btn-game-ghost min-h-[40px] px-3.5 py-1.5 text-xs"
            >
              <span>Стена наград</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
            {ACHIEVEMENTS.map((ach) => {
              const unlocked = unlockedSet.has(ach.id);
              return (
                <div
                  key={ach.id}
                  className={`rounded-2xl p-2.5 border text-center flex flex-col items-center gap-2 transition-opacity ${
                    unlocked
                      ? 'bg-[#FFFDF6] border-[#F3C54A]/65 shadow-sm'
                      : 'bg-[#F7FAF9] border-[#DFE9E7] opacity-70'
                  }`}
                >
                  <AchievementMedalIcon achievement={ach} unlocked={unlocked} size="sm" />
                  <div className="text-[11px] font-bold text-[#263D45] leading-tight">
                    {ach.title}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Save & Transfer Card: Explicit Local Autosave vs Portable ZIP */}
        <div className="xl:col-span-5 bg-white rounded-3xl border border-[#DFE9E7] p-5 flex flex-col justify-between gap-4">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="font-display font-extrabold text-lg text-[#263D45]">
                Сохранение проекта
              </h2>
              <p className="text-xs text-[#667D82] mt-0.5">
                Разделяй автосохранение здесь и переносимый ZIP для другого компьютера.
              </p>
            </div>
            <SpriteImage
              spriteKey="save-chest"
              alt="Сундук сохранения проекта"
              className="w-16 h-16 object-contain shrink-0"
            />
          </div>

          <div className="space-y-2.5">
            {/* Local Autosave */}
            <div className="rounded-2xl bg-[#F4F8F7] border border-[#DFE9E7] p-3 flex items-start gap-3">
              <HardDrive className="w-4 h-4 text-[#168E86] shrink-0 mt-0.5" />
              <div className="text-xs space-y-0.5">
                <div className="font-bold text-[#263D45]">
                  Локальное автосохранение (этот компьютер)
                </div>
                <div className="text-[#667D82]">
                  {saveStatus === 'saving'
                    ? 'Сохраняем изменения прямо сейчас…'
                    : saveStatus === 'error'
                      ? 'Сбой автосохранения — обязательно скачай ZIP!'
                      : `Сохранено в этом браузере · ${new Date(project.updatedAt).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })}`}
                </div>
              </div>
            </div>

            {/* Portable ZIP */}
            <div className="rounded-2xl bg-[#FFFDF6] border border-[#F3C54A]/50 p-3 flex items-start gap-3">
              <Download className="w-4 h-4 text-[#C58A10] shrink-0 mt-0.5" />
              <div className="text-xs space-y-0.5">
                <div className="font-bold text-[#263D45]">
                  Переносимая копия ZIP (для другого компьютера)
                </div>
                <div className="text-[#667D82]">
                  {project.lastZipExportAt
                    ? `Последний ZIP скачан: ${new Date(project.lastZipExportAt).toLocaleString('ru-RU')}`
                    : 'ZIP ещё не скачивался — скачай перед уходом домой!'}
                </div>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={() => {
                soundFx.playClick();
                onExportZip();
              }}
              className="btn-game btn-game-primary flex-1 min-h-[46px] px-4 py-2 text-sm whitespace-nowrap"
            >
              <Download className="w-4 h-4" />
              <span>Скачать ZIP</span>
            </button>
            <button
              type="button"
              onClick={() => {
                soundFx.playClick();
                onOpenZipImport();
              }}
              className="btn-game btn-game-ghost min-h-[46px] px-4 py-2 text-sm whitespace-nowrap"
            >
              <FolderUp className="w-4 h-4 text-[#168E86]" />
              <span>Загрузить ZIP</span>
            </button>
          </div>
        </div>
      </section>

      {/* Subtle Studio Footer with Hidden Mentor Mode Entry */}
      <footer className="pt-2 pb-1 flex items-center justify-between text-[11px] text-[#8DA2A6]">
        <span>RENDERIA GAME STUDIO · Локальная мастерская проектов</span>
        <button
          type="button"
          onClick={() => {
            soundFx.playClick();
            setMentorCodeInput('');
            setMentorCodeError('');
            setMentorModeVerified(false);
            setMentorModalOpen(true);
          }}
          className="text-[#8DA2A6] hover:text-[#263D45] underline decoration-dotted cursor-pointer transition-colors"
        >
          Режим наставника
        </button>
      </footer>

      {/* Modal: Full Employee Badge Preview */}
      {badgeModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-[#182E34]/65 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setBadgeModalOpen(false)}
        >
          <div
            className="bg-white rounded-3xl border border-[#DFE9E7] max-w-md w-full p-6 space-y-5 relative shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setBadgeModalOpen(false)}
              aria-label="Закрыть бейдж"
              className="absolute top-4 right-4 w-9 h-9 rounded-xl bg-[#F4F8F7] hover:bg-[#E7F3F1] flex items-center justify-center text-[#263D45] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
            <div className="text-center">
              <h3 className="font-display font-extrabold text-xl text-[#263D45]">
                Твой пропуск в студию
              </h3>
              <p className="text-xs text-[#667D82] mt-1">
                Персональный бейдж сотрудника RENDERIA GAME STUDIO
              </p>
            </div>
            <StudioBadgeCard
              fullName={project.studentDisplayName}
              badgeId={project.badgeId}
              enrolledAt={project.createdAt}
              gameTitle={project.gameBrief.title}
            />
          </div>
        </div>
      )}

      {/* Modal: Locked Lesson Info (Student-friendly, zero codes or hints) */}
      {lockedModalMission && (
        <div
          className="fixed inset-0 z-50 bg-[#182E34]/65 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setLockedModalMission(null)}
        >
          <div
            className="bg-white rounded-3xl border border-[#DFE9E7] max-w-md w-full p-6 space-y-5 relative shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setLockedModalMission(null)}
              aria-label="Закрыть окно"
              className="absolute top-4 right-4 w-9 h-9 rounded-xl bg-[#F4F8F7] hover:bg-[#E7F3F1] flex items-center justify-center text-[#263D45] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="flex items-start gap-3.5">
              <div className="w-12 h-12 rounded-2xl bg-[#F4F8F7] border border-[#DFE9E7] flex items-center justify-center shrink-0">
                <Lock className="w-6 h-6 text-[#667D82]" />
              </div>
              <div>
                <div className="text-xs font-bold text-[#9679DD] uppercase">
                  {lockedModalMission.numberLabel}
                </div>
                <h3 className="font-display font-extrabold text-xl text-[#263D45]">
                  {lockedModalMission.childTitle}
                </h3>
                <p className="text-sm text-[#667D82] mt-1 leading-relaxed">
                  Этот урок откроется автоматически, когда ты закончишь предыдущий урок и пройдёшь приёмку.
                </p>
              </div>
            </div>

            <div className="rounded-2xl bg-[#EAF8F6] border border-[#20B5A7]/35 p-4 text-xs text-[#168E86] leading-relaxed">
              Заверши все шаги активного урока, проверь игру в предпросмотре и передай её наставнику — следующий урок сразу станет доступен.
            </div>
          </div>
        </div>
      )}

      {/* Hidden Mentor Override Modal */}
      {mentorModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-[#182E34]/65 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setMentorModalOpen(false)}
        >
          <div
            className="bg-white rounded-3xl border border-[#DFE9E7] max-w-md w-full p-6 space-y-4 relative shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setMentorModalOpen(false)}
              aria-label="Закрыть окно наставника"
              className="absolute top-4 right-4 w-9 h-9 rounded-xl bg-[#F4F8F7] hover:bg-[#E7F3F1] flex items-center justify-center text-[#263D45] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="flex items-center gap-2.5 text-[#263D45]">
              <ShieldCheck className="w-5 h-5 text-[#9679DD]" />
              <h3 className="font-display font-extrabold text-lg">
                Доступ наставника
              </h3>
            </div>

            {!mentorModeVerified ? (
              <form onSubmit={handleVerifyMentorCode} className="space-y-3">
                <p className="text-xs text-[#667D82]">
                  Введите локальный код доступа наставника (для этого браузера), чтобы управлять открытием уроков без начисления лишних наград.
                </p>
                <div className="flex gap-2">
                  <input
                    type="password"
                    inputMode="numeric"
                    maxLength={16}
                    value={mentorCodeInput}
                    onChange={(e) => {
                      setMentorCodeInput(e.target.value);
                      if (mentorCodeError) setMentorCodeError('');
                    }}
                    placeholder="Код доступа"
                    autoFocus
                    className="flex-1 min-h-[42px] px-3.5 py-2 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] text-sm font-mono-code"
                  />
                  <button
                    type="submit"
                    className="btn-game btn-game-lavender min-h-[42px] px-4 py-2 text-xs whitespace-nowrap"
                  >
                    <KeyRound className="w-4 h-4" />
                    <span>Войти</span>
                  </button>
                </div>
                {mentorCodeError && (
                  <p className="text-xs font-semibold text-[#C64528]">{mentorCodeError}</p>
                )}
              </form>
            ) : (
              <div className="space-y-3">
                <p className="text-xs text-[#667D82]">
                  Выберите урок, чтобы открыть его досрочно (ReCoins и достижения при этом не начисляются).
                </p>
                <div className="space-y-2">
                  {ALL_MISSIONS.map((m) => {
                    const unlocked = isMissionUnlocked(project, m.id);
                    return (
                      <div
                        key={m.id}
                        className="p-3 rounded-2xl border border-[#DFE9E7] bg-[#F8FBFA] flex items-center justify-between gap-3"
                      >
                        <div>
                          <div className="text-[11px] font-bold text-[#667D82] uppercase">
                            {m.numberLabel}
                          </div>
                          <div className="text-xs font-extrabold text-[#263D45]">
                            {m.childTitle}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            soundFx.playSuccess();
                            setMentorModalOpen(false);
                            if (unlocked) onOpenMission(m.id);
                            else onUnlockMissionEarly(m.id);
                          }}
                          className="btn-game btn-game-primary min-h-[36px] px-3 py-1.5 text-xs whitespace-nowrap"
                        >
                          {unlocked ? 'Перейти' : 'Открыть урок'}
                        </button>
                      </div>
                    );
                  })}
                </div>

                <div className="pt-3 border-t border-[#EDF3F2] space-y-2">
                  <div className="text-[11px] font-bold text-[#667D82]">
                    Сменить локальный PIN-код наставника на этом устройстве:
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="password"
                      maxLength={16}
                      value={newPinDraft}
                      onChange={(e) => {
                        setNewPinDraft(e.target.value);
                        setPinUpdateMsg('');
                      }}
                      placeholder="Новый PIN (от 2 симв.)"
                      className="flex-1 min-h-[36px] px-3 py-1 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] font-mono-code text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const res = setStoredMentorPin(newPinDraft);
                        if (res.ok) {
                          setNewPinDraft('');
                          setPinUpdateMsg('PIN обновлён локально.');
                          soundFx.playSuccess();
                        } else {
                          setPinUpdateMsg(res.error || 'Ошибка');
                        }
                      }}
                      className="min-h-[36px] px-3 py-1 rounded-xl bg-[#F4F8F7] border border-[#DFE9E7] hover:border-[#20B5A7] font-bold text-xs text-[#263D45] cursor-pointer"
                    >
                      Сохранить
                    </button>
                  </div>
                  {pinUpdateMsg && <p className="text-[11px] font-bold text-[#168E86]">{pinUpdateMsg}</p>}
                </div>

                {onOpenMentorBuilder && (
                  <div className="pt-3 border-t border-[#EDF3F2] flex items-center justify-between gap-3">
                    <div>
                      <div className="text-xs font-extrabold text-[#263D45]">
                        Временный режим диагностики (QA / Наставник)
                      </div>
                      <div className="text-[11px] text-[#667D82]">
                        Открывает полный конструктор напрямую. Для учеников режим скрыт.
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        soundFx.playClick();
                        setMentorModalOpen(false);
                        onOpenMentorBuilder();
                      }}
                      className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-[#263D45] hover:bg-[#1A2B31] text-white font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                    >
                      <Gamepad2 className="w-3.5 h-3.5" />
                      <span>Полный конструктор</span>
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {moodboardOpen && (
        <MoodboardModal project={project} onClose={() => setMoodboardOpen(false)} />
      )}
    </div>
  );
}
