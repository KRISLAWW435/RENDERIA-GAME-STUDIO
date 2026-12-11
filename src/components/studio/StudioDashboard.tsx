import { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BadgeCheck,
  CheckCircle2,
  Clock,
  Download,
  FolderOpen,
  FolderUp,
  Gamepad2,
  HardDrive,
  KeyRound,
  LayoutTemplate,
  Lock,
  Pencil,
  Play,
  Plus,
  ShieldCheck,
  Star,
  Trash2,
  User,
  X,
} from 'lucide-react';
import { ACHIEVEMENTS } from '../../data/achievements';
import { ALL_MISSIONS } from '../../data/missionsCatalog';
import { isMissionUnlocked } from '../../storage/projectFactory';
import { buildProjectZipBlob, triggerBlobDownload } from '../../storage/zipExport';
import type { MissionConfig, PoseKey, Project, SaveStatus } from '../../types/project';
import {
  buildProjectSummaryHighlights,
  dedupeAndSortProjects,
  getProjectDisplayTitle,
  getProjectUpdatedLabel,
  getStudioProjectStatus,
  getStudioProjectStatusLabel,
  hasPlatformerWorkspace,
  isLesson2Completed,
  isMissionCompleted,
  upsertProjectRecordInList,
} from '../../utils/projectStatus';
import { soundFx } from '../../utils/soundFx';
import {
  setStoredMentorPin,
  verifyMentorPinAttempt,
} from '../../utils/mentorAccess';
import { ProjectPreviewThumb, ResolvedRefImage } from '../common/ProjectPreviewThumb';
import { SpriteImage } from '../common/SpriteImage';
import { StudioBadgeCard } from '../common/StudioBadgeCard';
import { AchievementMedalIcon } from '../rewards/AchievementMedalIcon';
import { UnifiedAssetLibraryModal } from '../library/UnifiedAssetLibraryModal';
import { MoodboardModal } from './MoodboardPanel';

const HERO_POSE_SLOTS: Array<{ key: PoseKey; label: string }> = [
  { key: 'idle', label: 'Стойка' },
  { key: 'runA', label: 'Бег 1' },
  { key: 'runB', label: 'Бег 2' },
  { key: 'jump', label: 'Прыжок' },
  { key: 'fall', label: 'Падение' },
];

function getProjectHeroSummary(item: Project) {
  const poses = item.runnerGame?.character?.poses;
  const heroRef = poses?.idle || item.runnerGame?.character?.lesson1HeroRef || '';
  const readyPoseCount = HERO_POSE_SLOTS.filter((slot) =>
    Boolean(poses?.[slot.key]?.trim()),
  ).length;
  return {
    poses,
    heroRef,
    hasHero: Boolean(heroRef.trim()),
    readyPoseCount,
  };
}

interface StudioDashboardProps {
  project: Project;
  projects?: Project[];
  saveStatus: SaveStatus;
  onOpenMission: (missionId: string) => void;
  onUnlockMissionEarly: (missionId: string) => void;
  onOpenMentorBuilder?: () => void;
  onPlayProject?: (projectId: string) => void;
  onEditProject?: (projectId: string) => void;
  onCreateNewProject?: (gameTitle?: string) => void | Promise<void>;
  onDeleteProject?: (projectId: string) => void | Promise<void>;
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
  projects,
  saveStatus,
  onOpenMission,
  onUnlockMissionEarly,
  onOpenMentorBuilder,
  onPlayProject,
  onEditProject,
  onCreateNewProject,
  onDeleteProject,
  onExportZip,
  onOpenZipImport,
  onOpenAchievements,
}: StudioDashboardProps) {
  const [badgeModalOpen, setBadgeModalOpen] = useState(false);
  const [moodboardOpen, setMoodboardOpen] = useState(false);
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [lockedModalMission, setLockedModalMission] = useState<MissionConfig | null>(null);
  const [newProjectModalOpen, setNewProjectModalOpen] = useState(false);
  const [newProjectTitle, setNewProjectTitle] = useState('');
  const [creatingProject, setCreatingProject] = useState(false);
  const [deleteTargetProject, setDeleteTargetProject] = useState<Project | null>(null);
  const [deletingProject, setDeletingProject] = useState(false);
  const [deleteProjectError, setDeleteProjectError] = useState('');
  const [downloadingDeleteBackup, setDownloadingDeleteBackup] = useState(false);
  const [mentorModalOpen, setMentorModalOpen] = useState(false);
  const [mentorCodeInput, setMentorCodeInput] = useState('');
  const [mentorCodeError, setMentorCodeError] = useState('');
  const [mentorModeVerified, setMentorModeVerified] = useState(false);
  const [newPinDraft, setNewPinDraft] = useState('');
  const [pinUpdateMsg, setPinUpdateMsg] = useState('');

  const rawOwnedProjects = (projects ?? []).filter((item) =>
    project.ownerProfileId ? item.ownerProfileId === project.ownerProfileId : true,
  );
  const allStudioProjects = dedupeAndSortProjects(
    upsertProjectRecordInList(rawOwnedProjects, project),
  );

  const activeMission =
    ALL_MISSIONS.find((m) => m.id === project.activeMissionId) ?? ALL_MISSIONS[0];
  const activeMissionProgress = project.missions[activeMission.id];
  const activeMissionCompleted =
    (activeMission.id === 'mission-02' && isLesson2Completed(project)) ||
    isMissionCompleted(project, activeMission.id);
  const totalSteps = activeMission.steps.length;
  const completedSteps = activeMission.steps.filter((s) => {
    const st = activeMissionProgress?.steps?.[s.id]?.status;
    return st === 'approved' || st === 'self_checked';
  }).length;
  const progressPercent = activeMissionCompleted
    ? 100
    : totalSteps > 0
      ? Math.round((completedSteps / totalSteps) * 100)
      : 0;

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

  const handleConfirmDeleteProject = async () => {
    if (!onDeleteProject || !deleteTargetProject || deletingProject) return;
    setDeletingProject(true);
    setDeleteProjectError('');
    try {
      await onDeleteProject(deleteTargetProject.projectId);
      setDeleteTargetProject(null);
    } catch (err) {
      soundFx.playError();
      setDeleteProjectError(
        err instanceof Error ? err.message : 'Не удалось удалить проект. Попробуй ещё раз.',
      );
    } finally {
      setDeletingProject(false);
    }
  };

  const handleDownloadBackupBeforeDelete = async (target: Project) => {
    if (downloadingDeleteBackup) return;
    setDownloadingDeleteBackup(true);
    try {
      const { blob, fileName } = await buildProjectZipBlob(target);
      triggerBlobDownload(blob, fileName);
      soundFx.playSuccess();
    } catch {
      soundFx.playError();
      setDeleteProjectError('Не удалось скачать резервную копию ZIP.');
    } finally {
      setDownloadingDeleteBackup(false);
    }
  };

  const handleConfirmNewProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onCreateNewProject || creatingProject) return;
    setCreatingProject(true);
    try {
      soundFx.playSuccess();
      await onCreateNewProject(newProjectTitle.trim() || undefined);
      setNewProjectTitle('');
      setNewProjectModalOpen(false);
    } finally {
      setCreatingProject(false);
    }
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
            data-testid="studio-open-library-btn"
            onClick={() => {
              soundFx.playClick();
              setLibraryOpen(true);
            }}
            className="min-h-[42px] px-3.5 py-2 rounded-2xl bg-[#EAF8F6] hover:bg-[#D8F2EE] border border-[#20B5A7]/40 text-[#116E67] font-bold text-xs inline-flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <FolderOpen className="w-4 h-4" />
            <span>Библиотека</span>
          </button>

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

      {/* Stage 3B: My Projects Hub («Мои проекты») + Created Characters & Readiness */}
      <section className="space-y-3" data-testid="studio-my-projects-section">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <h2 className="font-display font-extrabold text-xl text-[#263D45]">
              Мои проекты
            </h2>
            <span className="px-2.5 py-0.5 rounded-lg bg-[#EAF8F6] border border-[#20B5A7]/30 text-xs font-extrabold text-[#168E86] tabular-nums">
              {allStudioProjects.length}
            </span>
          </div>
          {onCreateNewProject && (
            <button
              type="button"
              data-testid="studio-new-project-btn"
              onClick={() => {
                soundFx.playClick();
                setNewProjectTitle('');
                setNewProjectModalOpen(true);
              }}
              className="btn-game btn-game-primary min-h-[42px] px-4 py-2 text-xs whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>+ Новый проект</span>
            </button>
          )}
        </div>

        {allStudioProjects.length === 1 ? (() => {
          const onlyProject = allStudioProjects[0];
          const studioStatus = getStudioProjectStatus(onlyProject);
          const statusLabel = getStudioProjectStatusLabel(onlyProject);
          const highlights = buildProjectSummaryHighlights(onlyProject);
          const displayTitle = getProjectDisplayTitle(onlyProject);
          const updatedLabel = getProjectUpdatedLabel(onlyProject.updatedAt);
          const heroSummary = getProjectHeroSummary(onlyProject);
          const hasWorldBrief = Boolean(onlyProject.gameBrief?.world?.trim());
          const hasLevelBuilt =
            hasPlatformerWorkspace(onlyProject) &&
            (highlights.platformsCount > 0 || highlights.collectiblesCount > 0);
          const hasPoster = Boolean(onlyProject.runnerGame?.poster?.savedAssetId);

          const readinessItems = [
            {
              label: 'Идея и игровой мир',
              done: hasWorldBrief,
              detail: hasWorldBrief ? highlights.worldName : 'Пока не выбран',
            },
            {
              label: 'Герой и 5 поз',
              done: heroSummary.hasHero && heroSummary.readyPoseCount > 0,
              detail: `${heroSummary.readyPoseCount} из 5 поз`,
            },
            {
              label: 'Уровень и предметы',
              done: hasLevelBuilt,
              detail: `${highlights.platformsCount} платф. · ${highlights.collectiblesCount} предм.`,
            },
            {
              label: 'Финальная проверка игры',
              done: studioStatus === 'ready',
              detail: studioStatus === 'ready' ? 'Готова к игре' : 'В работе',
            },
            ...(hasPoster
              ? [{ label: 'Афиша игры', done: true, detail: 'Сохранена' }]
              : []),
          ];

          return (
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-stretch">
              {/* Featured Single Project Card */}
              <div
                data-testid={`studio-project-card-${onlyProject.projectId}`}
                className="xl:col-span-7 rounded-3xl border border-[#20B5A7] bg-white overflow-hidden flex flex-col justify-between shadow-[0_10px_28px_rgba(32,181,167,0.12)]"
              >
                <div className="relative">
                  <ProjectPreviewThumb
                    project={onlyProject}
                    className="aspect-video w-full border-b border-[#EDF3F2]"
                  />
                  <div className="absolute top-3 left-3 flex flex-wrap items-center gap-1.5">
                    <span
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold border shadow-sm ${
                        studioStatus === 'ready'
                          ? 'bg-[#EAF8F6] text-[#168E86] border-[#20B5A7]/50'
                          : 'bg-[#FFF9E8] text-[#7A590C] border-[#F3C54A]/65'
                      }`}
                    >
                      {statusLabel}
                    </span>
                    <span className="px-2 py-1 rounded-lg text-[10px] font-extrabold bg-[#263D45]/85 text-white">
                      Текущий
                    </span>
                  </div>
                </div>

                <div className="p-4 sm:p-5 flex-1 flex flex-col justify-between gap-4">
                  <div className="space-y-3 min-w-0">
                    <div>
                      <h3 className="font-display font-extrabold text-xl text-[#263D45] leading-snug truncate">
                        {displayTitle}
                      </h3>
                      <div className="text-xs text-[#667D82] mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 tabular-nums">
                        <span>{highlights.worldName}</span>
                        <span>·</span>
                        <span>Уровней: {highlights.levelCount}</span>
                        <span>·</span>
                        <span>Изменён: {updatedLabel}</span>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      <div className="rounded-xl bg-[#F8FBFA] border border-[#EDF3F2] px-3 py-2">
                        <div className="text-[10px] font-bold uppercase tracking-wide text-[#667D82]">
                          Платформы
                        </div>
                        <div className="font-display font-extrabold text-base text-[#263D45] tabular-nums">
                          {highlights.platformsCount}
                        </div>
                      </div>
                      <div className="rounded-xl bg-[#F8FBFA] border border-[#EDF3F2] px-3 py-2">
                        <div className="text-[10px] font-bold uppercase tracking-wide text-[#667D82]">
                          Предметы
                        </div>
                        <div className="font-display font-extrabold text-base text-[#263D45] tabular-nums">
                          {highlights.collectiblesCount}
                        </div>
                      </div>
                      <div className="rounded-xl bg-[#F8FBFA] border border-[#EDF3F2] px-3 py-2">
                        <div className="text-[10px] font-bold uppercase tracking-wide text-[#667D82]">
                          Ловушки
                        </div>
                        <div className="font-display font-extrabold text-base text-[#263D45] tabular-nums">
                          {highlights.hazardsCount}
                        </div>
                      </div>
                      <div className="rounded-xl bg-[#F8FBFA] border border-[#EDF3F2] px-3 py-2">
                        <div className="text-[10px] font-bold uppercase tracking-wide text-[#667D82]">
                          Враги
                        </div>
                        <div className="font-display font-extrabold text-base text-[#263D45] tabular-nums">
                          {highlights.enemiesCount}
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2.5 pt-2 border-t border-[#EDF3F2]">
                    {onPlayProject && (
                      <button
                        type="button"
                        data-testid={`studio-play-btn-${onlyProject.projectId}`}
                        onClick={() => {
                          soundFx.playClick();
                          onPlayProject(onlyProject.projectId);
                        }}
                        className="btn-game btn-game-primary flex-1 min-h-[44px] px-4 py-2 text-xs whitespace-nowrap"
                      >
                        <Play className="w-3.5 h-3.5 fill-current" />
                        <span>Играть</span>
                      </button>
                    )}
                    {onEditProject && (
                      <button
                        type="button"
                        data-testid={`studio-edit-btn-${onlyProject.projectId}`}
                        onClick={() => {
                          soundFx.playClick();
                          onEditProject(onlyProject.projectId);
                        }}
                        className="btn-game btn-game-ghost flex-1 min-h-[44px] px-4 py-2 text-xs whitespace-nowrap"
                      >
                        <Pencil className="w-3.5 h-3.5 text-[#168E86]" />
                        <span>Редактировать</span>
                      </button>
                    )}
                    {onDeleteProject && (
                      <button
                        type="button"
                        data-testid={`studio-delete-btn-${onlyProject.projectId}`}
                        title="Удалить проект из студии"
                        aria-label={`Удалить проект ${displayTitle}`}
                        onClick={() => {
                          soundFx.playClick();
                          setDeleteProjectError('');
                          setDeleteTargetProject(onlyProject);
                        }}
                        className="min-h-[44px] w-[44px] rounded-xl border border-[#DFE9E7] bg-white hover:border-[#F28C69] hover:bg-[#FFF3EF] text-[#B54325] inline-flex items-center justify-center shrink-0 cursor-pointer transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Companion Card: Created Character & Studio Readiness */}
              <div className="xl:col-span-5 rounded-3xl border border-[#DFE9E7] bg-white p-4 sm:p-5 flex flex-col justify-between gap-4">
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-display font-extrabold text-base text-[#263D45]">
                      Персонаж и готовность
                    </h3>
                    <span className="text-xs font-extrabold text-[#168E86] tabular-nums">
                      {heroSummary.readyPoseCount} / 5 поз
                    </span>
                  </div>

                  {/* Created Hero Identity */}
                  <div className="flex items-center gap-3.5 p-3 rounded-2xl bg-[#F8FBFA] border border-[#EDF3F2]">
                    <div className="w-16 h-16 rounded-2xl bg-white border border-[#DFE9E7] flex items-center justify-center overflow-hidden shrink-0">
                      {heroSummary.hasHero ? (
                        <ResolvedRefImage
                          projectId={onlyProject.projectId}
                          assetRef={heroSummary.heroRef}
                          alt={highlights.heroName}
                          className="w-full h-full object-contain p-1"
                        />
                      ) : (
                        <User className="w-7 h-7 text-[#8DA2A6]" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="text-[10px] font-bold uppercase tracking-wide text-[#667D82]">
                        Созданный герой
                      </div>
                      <div className="font-display font-extrabold text-base text-[#263D45] truncate">
                        {highlights.heroName}
                      </div>
                      <div className="text-xs text-[#667D82] truncate">
                        Мир: {highlights.worldName}
                      </div>
                    </div>
                  </div>

                  {/* 5-Pose Thumbnail Strip */}
                  <div className="grid grid-cols-5 gap-1.5">
                    {HERO_POSE_SLOTS.map((slot) => {
                      const poseRef = heroSummary.poses?.[slot.key];
                      const hasPose = Boolean(poseRef?.trim());
                      return (
                        <div
                          key={slot.key}
                          className={`rounded-xl border p-1.5 flex flex-col items-center gap-1 text-center ${
                            hasPose
                              ? 'bg-[#EAF8F6]/60 border-[#20B5A7]/40'
                              : 'bg-[#F8FBFA] border-[#EDF3F2]'
                          }`}
                        >
                          <div className="w-9 h-9 rounded-lg bg-white border border-[#EDF3F2] flex items-center justify-center overflow-hidden">
                            {hasPose ? (
                              <ResolvedRefImage
                                projectId={onlyProject.projectId}
                                assetRef={poseRef}
                                alt={slot.label}
                                className="w-full h-full object-contain p-0.5"
                              />
                            ) : (
                              <span className="text-[10px] font-bold text-[#B6C5C7]">—</span>
                            )}
                          </div>
                          <span className="text-[10px] font-bold text-[#263D45] leading-tight">
                            {slot.label}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* What's Ready Checklist */}
                <div className="rounded-2xl bg-[#F8FBFA] border border-[#EDF3F2] p-3.5 space-y-2">
                  <div className="text-[11px] font-extrabold uppercase tracking-wide text-[#667D82]">
                    Что уже готово
                  </div>
                  <div className="space-y-1.5">
                    {readinessItems.map((row) => (
                      <div
                        key={row.label}
                        className="flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          {row.done ? (
                            <CheckCircle2 className="w-4 h-4 text-[#168E86] shrink-0" />
                          ) : (
                            <Clock className="w-4 h-4 text-[#C58A10] shrink-0" />
                          )}
                          <span className="font-semibold text-[#263D45] truncate">
                            {row.label}
                          </span>
                        </div>
                        <span className="text-[11px] text-[#667D82] tabular-nums shrink-0">
                          {row.detail}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          );
        })() : (
          <div className="space-y-4">
            <div
              className={`grid grid-cols-1 gap-4 ${
                allStudioProjects.length === 2
                  ? 'md:grid-cols-2'
                  : 'md:grid-cols-2 xl:grid-cols-3'
              }`}
            >
              {allStudioProjects.map((item) => {
                const isCurrent = item.projectId === project.projectId;
                const studioStatus = getStudioProjectStatus(item);
                const statusLabel = getStudioProjectStatusLabel(item);
                const highlights = buildProjectSummaryHighlights(item);
                const displayTitle = getProjectDisplayTitle(item);
                const updatedLabel = getProjectUpdatedLabel(item.updatedAt);
                const heroSummary = getProjectHeroSummary(item);

                return (
                  <div
                    key={item.projectId}
                    data-testid={`studio-project-card-${item.projectId}`}
                    className={`rounded-3xl border bg-white overflow-hidden flex flex-col justify-between transition-all ${
                      isCurrent
                        ? 'border-[#20B5A7] shadow-[0_10px_28px_rgba(32,181,167,0.12)]'
                        : 'border-[#DFE9E7] shadow-sm hover:border-[#20B5A7]/60'
                    }`}
                  >
                    <div className="relative">
                      <ProjectPreviewThumb
                        project={item}
                        className="aspect-video w-full border-b border-[#EDF3F2]"
                      />
                      <div className="absolute top-3 left-3 flex flex-wrap items-center gap-1.5">
                        <span
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold border shadow-sm ${
                            studioStatus === 'ready'
                              ? 'bg-[#EAF8F6] text-[#168E86] border-[#20B5A7]/50'
                              : 'bg-[#FFF9E8] text-[#7A590C] border-[#F3C54A]/65'
                          }`}
                        >
                          {statusLabel}
                        </span>
                        {isCurrent && (
                          <span className="px-2 py-1 rounded-lg text-[10px] font-extrabold bg-[#263D45]/85 text-white">
                            Текущий
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="p-4 flex-1 flex flex-col justify-between gap-4">
                      <div className="space-y-2.5 min-w-0">
                        <div className="flex items-center gap-2.5">
                          <div className="w-10 h-10 rounded-xl bg-[#F8FBFA] border border-[#DFE9E7] flex items-center justify-center overflow-hidden shrink-0">
                            {heroSummary.hasHero ? (
                              <ResolvedRefImage
                                projectId={item.projectId}
                                assetRef={heroSummary.heroRef}
                                alt={highlights.heroName}
                                className="w-full h-full object-contain p-0.5"
                              />
                            ) : (
                              <User className="w-4 h-4 text-[#8DA2A6]" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <h3 className="font-display font-extrabold text-base text-[#263D45] leading-snug truncate">
                              {displayTitle}
                            </h3>
                            <div className="text-[11px] text-[#667D82] truncate">
                              Герой: {highlights.heroName}
                            </div>
                          </div>
                        </div>

                        <div className="text-xs text-[#667D82] flex flex-wrap items-center gap-x-2 gap-y-0.5 tabular-nums">
                          <span>{highlights.worldName}</span>
                          <span>·</span>
                          <span>Уровней: {highlights.levelCount}</span>
                          <span>·</span>
                          <span>Поз: {heroSummary.readyPoseCount}/5</span>
                        </div>
                        <div className="text-[11px] text-[#8DA2A6] tabular-nums">
                          Предметы: {highlights.collectiblesCount} · Изменён: {updatedLabel}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 pt-2 border-t border-[#EDF3F2]">
                        {onPlayProject && (
                          <button
                            type="button"
                            data-testid={`studio-play-btn-${item.projectId}`}
                            onClick={() => {
                              soundFx.playClick();
                              onPlayProject(item.projectId);
                            }}
                            className="btn-game btn-game-primary flex-1 min-h-[42px] px-3.5 py-2 text-xs whitespace-nowrap"
                          >
                            <Play className="w-3.5 h-3.5 fill-current" />
                            <span>Играть</span>
                          </button>
                        )}
                        {onEditProject && (
                          <button
                            type="button"
                            data-testid={`studio-edit-btn-${item.projectId}`}
                            onClick={() => {
                              soundFx.playClick();
                              onEditProject(item.projectId);
                            }}
                            className="btn-game btn-game-ghost flex-1 min-h-[42px] px-3 py-2 text-xs whitespace-nowrap"
                          >
                            <Pencil className="w-3.5 h-3.5 text-[#168E86]" />
                            <span>Редактировать</span>
                          </button>
                        )}
                        {onDeleteProject && (
                          <button
                            type="button"
                            data-testid={`studio-delete-btn-${item.projectId}`}
                            title="Удалить проект из студии"
                            aria-label={`Удалить проект ${displayTitle}`}
                            onClick={() => {
                              soundFx.playClick();
                              setDeleteProjectError('');
                              setDeleteTargetProject(item);
                            }}
                            className="min-h-[42px] w-[42px] rounded-xl border border-[#DFE9E7] bg-white hover:border-[#F28C69] hover:bg-[#FFF3EF] text-[#B54325] inline-flex items-center justify-center shrink-0 cursor-pointer transition-colors"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Created Heroes Gallery Strip across multi-project studio */}
            <div className="rounded-3xl border border-[#DFE9E7] bg-white p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-display font-extrabold text-sm text-[#263D45]">
                  Созданные персонажи в твоих играх
                </h3>
                <span className="text-xs text-[#667D82] tabular-nums">
                  {allStudioProjects.length} проектов в студии
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {allStudioProjects.map((item) => {
                  const highlights = buildProjectSummaryHighlights(item);
                  const heroSummary = getProjectHeroSummary(item);
                  return (
                    <div
                      key={`hero-${item.projectId}`}
                      className="rounded-2xl bg-[#F8FBFA] border border-[#EDF3F2] p-2.5 flex items-center gap-3"
                    >
                      <div className="w-11 h-11 rounded-xl bg-white border border-[#DFE9E7] flex items-center justify-center overflow-hidden shrink-0">
                        {heroSummary.hasHero ? (
                          <ResolvedRefImage
                            projectId={item.projectId}
                            assetRef={heroSummary.heroRef}
                            alt={highlights.heroName}
                            className="w-full h-full object-contain p-0.5"
                          />
                        ) : (
                          <User className="w-5 h-5 text-[#8DA2A6]" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-extrabold text-[#263D45] truncate">
                          {highlights.heroName}
                        </div>
                        <div className="text-[11px] text-[#667D82] truncate">
                          {getProjectDisplayTitle(item)}
                        </div>
                        <div className="text-[10px] font-bold text-[#168E86] tabular-nums mt-0.5">
                          Позы: {heroSummary.readyPoseCount} / 5
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Balanced Middle Row: "Текущий заказ" (7 cols) + "Сохранение проекта" (5 cols) */}
      {(() => {
        const mentorStep = activeMission.steps.find((s) => s.requiresMentorApproval);
        const mentorStepStatus = mentorStep
          ? activeMissionProgress?.steps?.[mentorStep.id]?.status
          : undefined;
        const waitingMentor =
          !activeMissionCompleted &&
          (mentorStepStatus === 'awaiting_mentor' ||
            mentorStepStatus === 'ready_for_check' ||
            (mentorStep && project.activeStepId === mentorStep.id && mentorStepStatus !== 'approved'));

        const ctaLabel =
          activeMissionCompleted
            ? 'Урок завершён · Открыть'
            : waitingMentor
              ? 'Показать работу наставнику'
              : completedSteps === 0
                ? 'Начать'
                : 'Продолжить';

        return (
          <section className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
            <div className="xl:col-span-7 rounded-3xl border border-[#20B5A7]/45 bg-white shadow-[0_8px_24px_rgba(38,61,69,0.05)] p-5 flex flex-col justify-between gap-4">
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-extrabold uppercase tracking-wider px-2.5 py-1 rounded-xl bg-[#EAF8F6] text-[#168E86] border border-[#20B5A7]/30">
                      Текущий заказ · {activeMission.numberLabel}
                    </span>
                    {activeMissionCompleted && (
                      <span
                        title="Урок завершён"
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-xl bg-[#FFF3CC] border border-[#F3C54A] text-[11px] font-extrabold text-[#9A5B00]"
                      >
                        <Star className="w-3.5 h-3.5 fill-[#F3C54A] text-[#D97706] shrink-0" />
                        <span>Звезда получена</span>
                      </span>
                    )}
                  </div>
                  <span className="text-xs font-bold text-[#667D82] tabular-nums">
                    {activeMissionCompleted
                      ? activeMission.id === 'mission-02'
                        ? 'Урок завершён · Свободное строительство (100%)'
                        : 'Урок завершён (100%)'
                      : `${completedSteps} из ${totalSteps} шагов (${progressPercent}%)`}
                  </span>
                </div>

                <div>
                  <h1 className="font-display font-extrabold text-xl text-[#263D45] leading-tight">
                    {activeMission.childTitle}
                  </h1>
                  <p className="text-xs sm:text-sm text-[#667D82] mt-1 leading-relaxed">
                    {activeMission.subtitle}
                  </p>
                </div>

                <div className="w-full h-2.5 rounded-full bg-[#EDF3F2] overflow-hidden">
                  <div
                    className="h-full bg-[#20B5A7] transition-all duration-300 rounded-full"
                    style={{ width: `${progressPercent}%` }}
                  />
                </div>

                {/* Compact Active Mission Step Roadmap */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                  {activeMission.steps.map((step, sIdx) => {
                    const st = activeMissionProgress?.steps?.[step.id]?.status;
                    const done =
                      st === 'approved' ||
                      st === 'self_checked' ||
                      (activeMissionCompleted &&
                        (activeMission.id !== 'mission-02' || !step.requiresMentorApproval));
                    const isCurrentStep = project.activeStepId === step.id && !done;
                    return (
                      <div
                        key={step.id}
                        className={`rounded-xl px-3 py-2 border flex items-center gap-2 text-xs ${
                          done
                            ? 'bg-[#EAF8F6]/65 border-[#20B5A7]/35 text-[#168E86]'
                            : isCurrentStep
                              ? 'bg-[#FFFDF4] border-[#F3C54A]/70 text-[#263D45]'
                              : 'bg-[#F8FBFA] border-[#EDF3F2] text-[#667D82]'
                        }`}
                      >
                        {done ? (
                          <CheckCircle2 className="w-3.5 h-3.5 text-[#168E86] shrink-0" />
                        ) : (
                          <span className="w-4 h-4 rounded-full bg-white border border-[#DFE9E7] text-[10px] font-extrabold text-[#263D45] flex items-center justify-center shrink-0 tabular-nums">
                            {sIdx + 1}
                          </span>
                        )}
                        <span className="font-bold truncate">{step.title}</span>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="pt-2 border-t border-[#EDF3F2] flex items-center justify-between gap-3">
                <span className="text-xs text-[#667D82] hidden sm:inline">
                  {activeMissionCompleted
                    ? activeMission.id === 'mission-02'
                      ? 'Все обязательные задания пройдены · доступно свободное строительство'
                      : 'Все обязательные шаги пройдены'
                    : waitingMentor
                      ? 'Работа ждёт приёмки наставника'
                      : 'Продолжи с последнего шага'}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    soundFx.playClick();
                    onOpenMission(activeMission.id);
                  }}
                  className={`btn-game w-full sm:w-auto min-h-[48px] px-6 py-2.5 text-sm whitespace-nowrap ${
                    waitingMentor
                      ? 'btn-game-lavender'
                      : activeMissionCompleted
                        ? 'btn-game-ghost'
                        : 'btn-game-primary'
                  }`}
                >
                  <Play className="w-4 h-4 fill-current" />
                  <span>{ctaLabel}</span>
                </button>
              </div>
            </div>

            {/* Save & Transfer Card paired side-by-side */}
            <div className="xl:col-span-5 bg-white rounded-3xl border border-[#DFE9E7] p-5 flex flex-col justify-between gap-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="font-display font-extrabold text-lg text-[#263D45]">
                    Сохранение проекта
                  </h2>
                  <p className="text-xs text-[#667D82] mt-0.5">
                    Автосохранение здесь и переносимый ZIP для другого компьютера.
                  </p>
                </div>
                <SpriteImage
                  spriteKey="save-chest"
                  alt="Сундук сохранения проекта"
                  className="w-14 h-14 object-contain shrink-0"
                />
              </div>

              <div className="space-y-2.5">
                <div className="rounded-2xl bg-[#F4F8F7] border border-[#DFE9E7] p-3 flex items-start gap-3">
                  <HardDrive className="w-4 h-4 text-[#168E86] shrink-0 mt-0.5" />
                  <div className="text-xs space-y-0.5">
                    <div className="font-bold text-[#263D45]">
                      Локальное автосохранение
                    </div>
                    <div className="text-[#667D82] tabular-nums">
                      {saveStatus === 'saving'
                        ? 'Сохраняем изменения прямо сейчас…'
                        : saveStatus === 'error'
                          ? 'Сбой автосохранения — обязательно скачай ZIP!'
                          : `Сохранено в браузере · ${new Date(project.updatedAt).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })}`}
                    </div>
                  </div>
                </div>

                <div className="rounded-2xl bg-[#FFFDF6] border border-[#F3C54A]/50 p-3 flex items-start gap-3">
                  <Download className="w-4 h-4 text-[#C58A10] shrink-0 mt-0.5" />
                  <div className="text-xs space-y-0.5">
                    <div className="font-bold text-[#263D45]">
                      Переносимая копия ZIP
                    </div>
                    <div className="text-[#667D82]">
                      {project.lastZipExportAt
                        ? `Последний ZIP: ${new Date(project.lastZipExportAt).toLocaleString('ru-RU')}`
                        : 'ZIP ещё не скачивался — скачай перед уходом домой!'}
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    soundFx.playClick();
                    onExportZip();
                  }}
                  className="btn-game btn-game-primary flex-1 min-h-[46px] px-4 py-2 text-xs whitespace-nowrap"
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
                  className="btn-game btn-game-ghost min-h-[46px] px-4 py-2 text-xs whitespace-nowrap"
                >
                  <FolderUp className="w-4 h-4 text-[#168E86]" />
                  <span>Загрузить ZIP</span>
                </button>
              </div>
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
            Новые уроки открываются по очереди после завершения предыдущего урока
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
          {ALL_MISSIONS.map((mission, idx) => {
            const progress = project.missions[mission.id];
            const isUnlocked = isMissionUnlocked(project, mission.id);
            const isCompleted = isMissionCompleted(project, mission.id);
            const isActive = project.activeMissionId === mission.id && isUnlocked;

            const doneCount = mission.steps.filter((s) => {
              const st = progress?.steps?.[s.id]?.status;
              return st === 'approved' || st === 'self_checked';
            }).length;

            const thumbKey = LESSON_THUMBNAIL_SPRITE[mission.id] || 'world-forest';

            return (
              <div
                key={mission.id}
                data-testid={`lesson-card-${mission.id}`}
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
                  {isCompleted && (
                    <div
                      data-testid={`lesson-star-${mission.id}`}
                      title="Урок завершён"
                      aria-label="Урок завершён — звезда"
                      className="absolute top-2.5 right-2.5 w-8 h-8 rounded-full bg-[#FFF3CC] border-2 border-[#F3C54A] shadow-md flex items-center justify-center text-[#D97706]"
                    >
                      <Star className="w-4 h-4 fill-[#F3C54A] text-[#D97706]" />
                    </div>
                  )}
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
                        : `Откроется после завершения Урока ${idx}.`}
                    </p>
                  </div>

                  <div className="pt-3 border-t border-[#EDF3F2] flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#667D82] tabular-nums inline-flex items-center gap-1">
                      {!isUnlocked ? (
                        'Ожидает открытия'
                      ) : isCompleted ? (
                        <>
                          <Star className="w-3.5 h-3.5 fill-[#F3C54A] text-[#D97706] shrink-0" />
                          <span className="text-[#9A5B00] font-bold">Урок завершён</span>
                        </>
                      ) : (
                        `${doneCount} / ${mission.steps.length} шагов`
                      )}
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
                        <span>
                          {isCompleted
                            ? 'Открыть'
                            : doneCount === 0 && progress?.status !== 'in_progress'
                              ? 'Начать'
                              : 'Продолжить'}
                        </span>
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

      {/* Full-Width 10 Illustrated Achievements (Exact 5x2 Grid, Zero Empty Void) */}
      <section className="bg-white rounded-3xl border border-[#DFE9E7] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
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

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          {ACHIEVEMENTS.map((ach) => {
            const unlocked = unlockedSet.has(ach.id);
            return (
              <div
                key={ach.id}
                className={`rounded-2xl p-3 border text-center flex flex-col items-center gap-2 transition-opacity ${
                  unlocked
                    ? 'bg-[#FFFDF6] border-[#F3C54A]/65 shadow-sm'
                    : 'bg-[#F7FAF9] border-[#DFE9E7] opacity-75'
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
                  Этот урок откроется автоматически, когда ты закончишь предыдущий урок.
                </p>
              </div>
            </div>

            <div className="rounded-2xl bg-[#EAF8F6] border border-[#20B5A7]/35 p-4 text-xs text-[#168E86] leading-relaxed">
              Заверши все шаги активного урока и проверь игру в предпросмотре — следующий урок сразу станет доступен.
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
                    const completed = isMissionCompleted(project, m.id);
                    return (
                      <div
                        key={m.id}
                        className="p-3 rounded-2xl border border-[#DFE9E7] bg-[#F8FBFA] flex items-center justify-between gap-3"
                      >
                        <div>
                          <div className="text-[11px] font-bold text-[#667D82] uppercase flex items-center gap-1.5">
                            <span>{m.numberLabel}</span>
                            {completed && (
                              <Star className="w-3.5 h-3.5 fill-[#F3C54A] text-[#D97706]" />
                            )}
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

      <UnifiedAssetLibraryModal
        isOpen={libraryOpen}
        project={project}
        initialCategory="platforms"
        selectionMode={false}
        onClose={() => setLibraryOpen(false)}
      />

      {/* Modal: Create New Project (preserves all previous saved projects) */}
      {newProjectModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-[#182E34]/65 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setNewProjectModalOpen(false)}
        >
          <form
            onSubmit={handleConfirmNewProject}
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-3xl border border-[#DFE9E7] max-w-md w-full p-6 space-y-4 relative shadow-2xl"
          >
            <button
              type="button"
              onClick={() => setNewProjectModalOpen(false)}
              aria-label="Закрыть окно создания проекта"
              className="absolute top-4 right-4 w-9 h-9 rounded-xl bg-[#F4F8F7] hover:bg-[#E7F3F1] flex items-center justify-center text-[#263D45] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            <div>
              <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#168E86]">
                Новый игровой проект
              </div>
              <h3 className="font-display font-extrabold text-xl text-[#263D45] mt-0.5">
                Создать ещё одну игру
              </h3>
              <p className="text-xs text-[#667D82] mt-1 leading-relaxed">
                Все твои прошлые игры останутся в «Моей студии» и «Портфолио». Новый проект не перезапишет старые.
              </p>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="studio-new-project-title"
                className="block text-xs font-bold text-[#263D45]"
              >
                Название новой игры (можно поменять потом)
              </label>
              <input
                id="studio-new-project-title"
                type="text"
                value={newProjectTitle}
                onChange={(e) => setNewProjectTitle(e.target.value)}
                placeholder="Например: Космический рывок"
                autoFocus
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] text-sm"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setNewProjectModalOpen(false)}
                className="btn-game btn-game-ghost min-h-[42px] px-4 py-2 text-xs"
              >
                Отмена
              </button>
              <button
                type="submit"
                disabled={creatingProject}
                data-testid="confirm-new-project-btn"
                className="btn-game btn-game-primary min-h-[42px] px-5 py-2 text-xs"
              >
                <Plus className="w-4 h-4" />
                <span>{creatingProject ? 'Создаём…' : 'Создать проект'}</span>
              </button>
            </div>
          </form>
        </div>
      )}
      {/* Modal: Confirm Delete Project from Studio */}
      {deleteTargetProject && (
        <div
          className="fixed inset-0 z-50 bg-[#182E34]/65 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => !deletingProject && setDeleteTargetProject(null)}
          role="dialog"
          aria-modal="true"
          aria-label="Удаление проекта из студии"
          data-testid="delete-studio-project-modal"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-3xl border border-[#F28C69]/70 max-w-md w-full p-6 space-y-4 relative shadow-2xl"
          >
            <button
              type="button"
              disabled={deletingProject}
              onClick={() => setDeleteTargetProject(null)}
              aria-label="Закрыть окно удаления проекта"
              className="absolute top-4 right-4 w-9 h-9 rounded-xl bg-[#F4F8F7] hover:bg-[#E7F3F1] flex items-center justify-center text-[#263D45] cursor-pointer disabled:opacity-50"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="flex items-start gap-3 pr-8">
              <div className="w-10 h-10 rounded-xl bg-[#FFF3EF] border border-[#F28C69]/60 text-[#C64528] flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#C64528]">
                  Удаление проекта
                </div>
                <h3 className="font-display font-extrabold text-lg text-[#263D45] leading-snug mt-0.5">
                  Удалить «{getProjectDisplayTitle(deleteTargetProject)}»?
                </h3>
              </div>
            </div>

            <p className="text-xs text-[#4C656C] leading-relaxed">
              {allStudioProjects.length <= 1
                ? 'Это единственный проект в твоём профиле: он и все его материалы будут удалены без возможности восстановления, а вместо него откроется новый чистый проект.'
                : 'Этот лишний проект и все его уровни, персонажи и загруженные картинки будут удалены без возможности восстановления. Остальные твои проекты сохранятся.'}
            </p>

            <div className="rounded-2xl bg-[#F8FBFA] border border-[#DFE9E7] p-3 flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] text-[#667D82]">
                На всякий случай можно сохранить копию:
              </span>
              <button
                type="button"
                disabled={downloadingDeleteBackup || deletingProject}
                onClick={() => void handleDownloadBackupBeforeDelete(deleteTargetProject)}
                className="min-h-[34px] px-3 py-1 rounded-xl border border-[#20B5A7]/50 bg-[#EAF8F6] hover:bg-[#D5F3EE] text-[#168E86] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                <Download className="w-3.5 h-3.5" />
                <span>
                  {downloadingDeleteBackup ? 'Собираем ZIP…' : 'Скачать ZIP'}
                </span>
              </button>
            </div>

            {deleteProjectError && (
              <p className="text-xs font-bold text-[#C64528]">{deleteProjectError}</p>
            )}

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={deletingProject}
                onClick={() => setDeleteTargetProject(null)}
                className="btn-game btn-game-ghost min-h-[42px] px-4 py-2 text-xs"
              >
                Отмена
              </button>
              <button
                type="button"
                disabled={deletingProject}
                data-testid="confirm-delete-studio-project-btn"
                onClick={() => void handleConfirmDeleteProject()}
                className="min-h-[42px] px-5 py-2 rounded-xl bg-[#C64528] hover:bg-[#A6351C] text-white font-extrabold text-xs inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                <Trash2 className="w-4 h-4" />
                <span>{deletingProject ? 'Удаляем…' : 'Удалить проект'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
