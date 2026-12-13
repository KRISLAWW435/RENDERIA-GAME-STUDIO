import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Compass,
  Download,
  Eye,
  FileCode2,
  FolderUp,
  Gamepad2,
  Image as ImageIcon,
  LayoutTemplate,
  MessageSquare,
  Pencil,
  Play,
  Plus,
} from 'lucide-react';
import { getProjectRecord, saveProjectRecord } from '../../storage/indexeddb';
import { normalizeLoadedProject, unlockAchievementOnce } from '../../storage/projectFactory';
import type { Project, SaveStatus } from '../../types/project';
import {
  buildProjectSummaryHighlights,
  dedupeAndSortProjects,
  getPortfolioWorkStatus,
  getPortfolioWorkStatusLabel,
  getProjectCreationDateLabel,
  getProjectDisplayTitle,
  getProjectUpdatedLabel,
  upsertProjectRecordInList,
} from '../../utils/projectStatus';
import { LESSON3_DESIGNER_PROMPTS } from '../../utils/markReflections';
import { soundFx } from '../../utils/soundFx';
import { ProjectPreviewThumb } from '../common/ProjectPreviewThumb';
import { AssetBlobImage } from '../common/SpriteImage';
import { HtmlExportModal } from '../game-builder/HtmlExportModal';
import { PosterBuilderModal } from '../game-builder/PosterBuilderModal';
import { MoodboardModal } from './MoodboardPanel';

interface PortfolioViewProps {
  project: Project;
  projects?: Project[];
  saveStatus: SaveStatus;
  selectedWorkId?: string | null;
  onSelectWorkId?: (projectId: string | null) => void;
  onPlayProject?: (projectId: string) => void;
  onEditProject?: (projectId: string) => void;
  onUpdateProject: (updater: (prev: Project) => Project) => void;
  onReturnToLessons: () => void;
  onExportZip: () => void;
  onOpenZipImport: () => void;
  onStartNewProject: () => void;
}

export function PortfolioView({
  project,
  projects,
  saveStatus,
  selectedWorkId: controlledWorkId,
  onSelectWorkId,
  onPlayProject,
  onEditProject,
  onUpdateProject,
  onReturnToLessons,
  onExportZip,
  onOpenZipImport,
  onStartNewProject,
}: PortfolioViewProps) {
  const [internalWorkId, setInternalWorkId] = useState<string | null>(null);
  const selectedWorkId =
    controlledWorkId !== undefined ? controlledWorkId : internalWorkId;
  const setSelectedWorkId = (nextId: string | null) => {
    if (onSelectWorkId) onSelectWorkId(nextId);
    else setInternalWorkId(nextId);
  };

  const [loadedDetailProject, setLoadedDetailProject] = useState<Project | null>(null);
  const [likedMost, setLikedMost] = useState('');
  const [hardestPart, setHardestPart] = useState('');
  const [playtesterNote, setPlaytesterNote] = useState('');
  const [reflectionSaved, setReflectionSaved] = useState(false);

  const [htmlOpen, setHtmlOpen] = useState(false);
  const [posterOpen, setPosterOpen] = useState(false);
  const [moodboardOpen, setMoodboardOpen] = useState(false);
  const [confirmNewOpen, setConfirmNewOpen] = useState(false);

  const ownedWorks = (projects ?? []).filter((item) =>
    project.ownerProfileId ? item.ownerProfileId === project.ownerProfileId : true,
  );
  const galleryWorks = dedupeAndSortProjects(
    upsertProjectRecordInList(ownedWorks, project),
  );

  useEffect(() => {
    if (!selectedWorkId || selectedWorkId === project.projectId) {
      setLoadedDetailProject(null);
      return;
    }
    let active = true;
    getProjectRecord(selectedWorkId)
      .then((rec) => {
        if (!active || !rec) return;
        if (project.ownerProfileId && rec.ownerProfileId !== project.ownerProfileId) {
          return;
        }
        setLoadedDetailProject(normalizeLoadedProject(rec));
      })
      .catch(() => {
        // fallback cleanly to list record
      });
    return () => {
      active = false;
    };
  }, [selectedWorkId, project.projectId, project.ownerProfileId]);

  const fallbackDetail =
    selectedWorkId === project.projectId
      ? project
      : galleryWorks.find((w) => w.projectId === selectedWorkId) ?? null;

  const detailProject =
    selectedWorkId === project.projectId
      ? project
      : loadedDetailProject?.projectId === selectedWorkId
        ? loadedDetailProject
        : fallbackDetail;

  // Stage 3C: Gallery Mode (shows all created & saved games automatically)
  if (!selectedWorkId || !detailProject) {
    return (
      <div className="space-y-6" data-testid="portfolio-gallery-view">
        <section className="bg-white rounded-3xl border border-[#DFE9E7] p-6 flex flex-wrap items-center justify-between gap-4 shadow-[0_8px_24px_rgba(38,61,69,0.04)]">
          <div className="space-y-1.5">
            <div className="text-xs font-extrabold uppercase tracking-wider text-[#168E86]">
              Личная коллекция · {project.studentDisplayName} ({project.badgeId})
            </div>
            <h1 className="font-display font-extrabold text-2xl sm:text-3xl text-[#263D45]">
              Портфолио ребёнка
            </h1>
            <p className="text-sm text-[#667D82] leading-relaxed">
              Все созданные тобой игры попадают сюда автоматически. Открой любую работу, чтобы сыграть, скачать или продолжить улучшать.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => {
                soundFx.playClick();
                onOpenZipImport();
              }}
              className="btn-game btn-game-ghost min-h-[44px] px-4 py-2 text-xs whitespace-nowrap"
            >
              <FolderUp className="w-4 h-4 text-[#168E86]" />
              <span>Загрузить ZIP</span>
            </button>
            <button
              type="button"
              onClick={() => {
                soundFx.playClick();
                onReturnToLessons();
              }}
              className="btn-game btn-game-primary min-h-[44px] px-4 py-2 text-xs whitespace-nowrap"
            >
              <Compass className="w-4 h-4" />
              <span>К урокам</span>
            </button>
          </div>
        </section>

        <section className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {galleryWorks.map((work) => {
            const workStatus = getPortfolioWorkStatus(work);
            const statusLabel = getPortfolioWorkStatusLabel(work);
            const displayTitle = getProjectDisplayTitle(work);
            const createdLabel = getProjectCreationDateLabel(work.createdAt);
            const updatedLabel = getProjectUpdatedLabel(work.updatedAt);
            const highlights = buildProjectSummaryHighlights(work);

            return (
              <article
                key={work.projectId}
                data-testid={`portfolio-work-card-${work.projectId}`}
                onClick={() => {
                  soundFx.playClick();
                  setSelectedWorkId(work.projectId);
                }}
                className="group rounded-3xl border border-[#DFE9E7] bg-white overflow-hidden flex flex-col justify-between shadow-sm hover:border-[#20B5A7] hover:shadow-[0_12px_28px_rgba(32,181,167,0.12)] transition-all cursor-pointer"
              >
                <div className="relative">
                  <ProjectPreviewThumb
                    project={work}
                    preferPoster
                    className="aspect-video w-full border-b border-[#EDF3F2] group-hover:scale-[1.01] transition-transform"
                  />
                  <div className="absolute top-3 left-3 flex flex-wrap items-center gap-1.5">
                    <span className="px-2.5 py-1 rounded-lg text-[11px] font-extrabold bg-[#263D45]/85 text-white">
                      2D-игра
                    </span>
                    <span
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold border shadow-sm ${
                        workStatus === 'completed'
                          ? 'bg-[#EAF8F6] text-[#168E86] border-[#20B5A7]/50'
                          : 'bg-[#FFF9E8] text-[#7A590C] border-[#F3C54A]/65'
                      }`}
                    >
                      {statusLabel}
                    </span>
                  </div>
                </div>

                <div className="p-4 flex-1 flex flex-col justify-between gap-4">
                  <div className="space-y-1.5 min-w-0">
                    <h2 className="font-display font-extrabold text-lg text-[#263D45] leading-snug truncate">
                      {displayTitle}
                    </h2>
                    <div className="text-xs text-[#667D82] flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <span>{highlights.worldName}</span>
                      <span>·</span>
                      <span>Уровней: {highlights.levelCount}</span>
                    </div>
                    <div className="text-[11px] text-[#8DA2A6] flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="w-3.5 h-3.5" />
                        <span>Создана: {createdLabel}</span>
                      </span>
                      <span>·</span>
                      <span>Обновлена: {updatedLabel}</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 pt-2 border-t border-[#EDF3F2]">
                    {onPlayProject && (
                      <button
                        type="button"
                        data-testid={`portfolio-card-play-${work.projectId}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          soundFx.playClick();
                          onPlayProject(work.projectId);
                        }}
                        className="btn-game btn-game-primary flex-1 min-h-[40px] px-3 py-1.5 text-xs whitespace-nowrap"
                      >
                        <Play className="w-3.5 h-3.5 fill-current" />
                        <span>Играть</span>
                      </button>
                    )}
                    <button
                      type="button"
                      data-testid={`portfolio-card-open-${work.projectId}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        soundFx.playClick();
                        setSelectedWorkId(work.projectId);
                      }}
                      className="btn-game btn-game-ghost flex-1 min-h-[40px] px-3 py-1.5 text-xs whitespace-nowrap"
                    >
                      <Eye className="w-3.5 h-3.5 text-[#168E86]" />
                      <span>Подробнее</span>
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </section>
      </div>
    );
  }

  // Stage 3C: Work Detail Mode
  const isActiveProject = detailProject.projectId === project.projectId;
  const cfg = detailProject.runnerGame;
  const highlights = buildProjectSummaryHighlights(detailProject);
  const workStatus = getPortfolioWorkStatus(detailProject);
  const statusLabel = getPortfolioWorkStatusLabel(detailProject);
  const createdLabel = getProjectCreationDateLabel(detailProject.createdAt);
  const updatedLabel = getProjectUpdatedLabel(detailProject.updatedAt);

  const handleDetailHtmlUpdate = (updater: (prev: Project) => Project) => {
    if (isActiveProject) {
      onUpdateProject(updater);
      return;
    }
    const next = {
      ...updater(detailProject),
      updatedAt: new Date().toISOString(),
    };
    setLoadedDetailProject(next);
    void saveProjectRecord(next).catch(() => {});
  };

  const handleSaveReflection = (e: React.FormEvent) => {
    e.preventDefault();
    if (!likedMost.trim() && !hardestPart.trim() && !playtesterNote.trim()) return;
    if (!isActiveProject) return;
    onUpdateProject((prev) => ({
      ...prev,
      reflections: [
        {
          id: `refl-${Date.now()}`,
          missionId: prev.activeMissionId,
          likedMost: likedMost.trim(),
          hardestPart: hardestPart.trim(),
          playtesterNote: playtesterNote.trim() || undefined,
          createdAt: new Date().toISOString(),
        },
        ...prev.reflections,
      ],
      achievements: playtesterNote.trim()
        ? unlockAchievementOnce(prev.achievements, 'tester', 'mission-04')
        : prev.achievements,
    }));
    setLikedMost('');
    setHardestPart('');
    setPlaytesterNote('');
    setReflectionSaved(true);
    soundFx.playSuccess();
    setTimeout(() => setReflectionSaved(false), 2500);
  };

  return (
    <div className="space-y-6" data-testid="portfolio-detail-view">
      {/* Back to gallery bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          data-testid="portfolio-back-to-gallery-btn"
          onClick={() => {
            soundFx.playClick();
            setSelectedWorkId(null);
          }}
          className="btn-game btn-game-ghost min-h-[42px] px-4 py-2 text-xs whitespace-nowrap"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>← Вернуться в портфолио</span>
        </button>

        <div className="flex flex-wrap items-center gap-2 text-xs text-[#667D82]">
          <span>Создана: {createdLabel}</span>
          <span>·</span>
          <span>Обновлена: {updatedLabel}</span>
        </div>
      </div>

      {/* Main Work Detail Card */}
      <div className="bg-white rounded-3xl border border-[#DFE9E7] p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center shadow-[0_8px_24px_rgba(38,61,69,0.04)]">
        <div className="lg:col-span-7 space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="px-2.5 py-1 rounded-lg text-[11px] font-extrabold bg-[#263D45] text-white inline-flex items-center gap-1.5">
              <Gamepad2 className="w-3.5 h-3.5" />
              <span>2D-игра</span>
            </span>
            <span
              className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold border ${
                workStatus === 'completed'
                  ? 'bg-[#EAF8F6] text-[#168E86] border-[#20B5A7]/40'
                  : 'bg-[#FFF9E8] text-[#7A590C] border-[#F3C54A]/65'
              }`}
            >
              {statusLabel}
            </span>
            <span className="text-xs font-bold text-[#667D82]">
              Автор: {detailProject.studentDisplayName} ({detailProject.badgeId})
            </span>
          </div>

          <h1 className="font-display font-extrabold text-2xl sm:text-3xl text-[#263D45]">
            {highlights.gameTitle}
          </h1>

          <p className="text-sm text-[#667D82] leading-relaxed">
            Мир: <strong className="text-[#263D45]">{highlights.worldName}</strong> · Герой:{' '}
            <strong className="text-[#263D45]">{highlights.heroName}</strong> · Уровней:{' '}
            <strong className="text-[#263D45]">{highlights.levelCount}</strong>
            {isActiveProject && (
              <>
                {' · '}
                {saveStatus === 'saving' ? 'Сохраняем…' : 'Сохранено локально'}
              </>
            )}
          </p>

          <div className="pt-1 flex flex-wrap gap-2.5">
            {onPlayProject && (
              <button
                type="button"
                data-testid="portfolio-detail-play-btn"
                onClick={() => {
                  soundFx.playClick();
                  onPlayProject(detailProject.projectId);
                }}
                className="btn-game btn-game-primary min-h-[46px] px-5 py-2.5 text-sm whitespace-nowrap"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>Играть</span>
              </button>
            )}

            {onEditProject && (
              <button
                type="button"
                data-testid="portfolio-detail-edit-btn"
                onClick={() => {
                  soundFx.playClick();
                  onEditProject(detailProject.projectId);
                }}
                className="btn-game btn-game-ghost min-h-[46px] px-4 py-2.5 text-sm whitespace-nowrap"
              >
                <Pencil className="w-4 h-4 text-[#168E86]" />
                <span>Редактировать</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                soundFx.playClick();
                setHtmlOpen(true);
              }}
              className="min-h-[46px] px-4 py-2.5 rounded-xl border border-[#20B5A7] bg-[#EAF8F6] hover:bg-[#DCF3EF] text-[#168E86] font-bold text-sm inline-flex items-center gap-2 cursor-pointer"
            >
              <FileCode2 className="w-4 h-4" />
              <span>Скачать HTML-игру</span>
            </button>

            {isActiveProject && (
              <>
                <button
                  type="button"
                  onClick={onExportZip}
                  className="min-h-[46px] px-4 py-2.5 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] hover:border-[#20B5A7] text-[#263D45] font-bold text-sm inline-flex items-center gap-2 cursor-pointer"
                >
                  <Download className="w-4 h-4 text-[#168E86]" />
                  <span>Скачать ZIP-проект</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    soundFx.playClick();
                    setMoodboardOpen(true);
                  }}
                  className="min-h-[46px] px-4 py-2.5 rounded-xl border border-[#9679DD]/40 bg-[#F5F2FC] hover:bg-[#EAE3FA] text-[#6E52B8] font-bold text-sm inline-flex items-center gap-2 cursor-pointer"
                >
                  <LayoutTemplate className="w-4 h-4" />
                  <span>Мой мудборд</span>
                </button>
              </>
            )}
          </div>
        </div>

        {/* Visual Showcase + Poster Slot */}
        <div className="lg:col-span-5 flex flex-col items-center gap-3">
          {cfg.poster.savedAssetId ? (
            <>
              <AssetBlobImage
                projectId={detailProject.projectId}
                assetId={cfg.poster.savedAssetId}
                alt="Афиша игры"
                className="w-52 h-auto rounded-2xl border border-[#DFE9E7] shadow-md"
              />

              {isActiveProject && (
                <button
                  type="button"
                  onClick={() => setPosterOpen(true)}
                  className="min-h-[40px] px-4 py-1.5 rounded-xl border border-[#DFE9E7] bg-white hover:border-[#20B5A7] text-xs font-bold text-[#263D45] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <ImageIcon className="w-4 h-4 text-[#168E86]" />
                  <span>Обновить афишу</span>
                </button>
              )}
            </>
          ) : (
            <ProjectPreviewThumb
              project={detailProject}
              className="aspect-video w-full rounded-2xl border border-[#DFE9E7] shadow-sm"
            />
          )}
        </div>
      </div>

      {/* Levels & Brief Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-3xl border border-[#DFE9E7] p-6 space-y-3">
          <h2 className="font-display font-extrabold text-lg text-[#263D45]">
            Уровни игры ({cfg.levels.length})
          </h2>
          <div className="space-y-2">
            {cfg.levels.map((lvl, idx) => (
              <div
                key={lvl.id}
                className="p-3 rounded-2xl bg-[#F8FBFA] border border-[#DFE9E7] flex items-center justify-between gap-2 text-xs"
              >
                <div>
                  <div className="font-bold text-[#263D45]">
                    {idx + 1}. {lvl.name}
                  </div>
                  <div className="text-[#667D82] mt-0.5">
                    Скорость: {lvl.speedPreset} · Прыжок: {lvl.jumpPreset} · +{lvl.collectiblePoints} очк.
                  </div>
                </div>
                <span className="font-mono-code text-[#168E86] font-bold">
                  {lvl.durationSeconds}с
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Mentor Feedback & Checkpoints */}
        <div className="bg-white rounded-3xl border border-[#DFE9E7] p-6 space-y-4">
          <h2 className="font-display font-extrabold text-lg text-[#263D45] flex items-center gap-2">
            <MessageSquare className="w-5 h-5 text-[#9679DD]" />
            <span>Контрольные точки и комментарии</span>
          </h2>

          <div className="flex flex-wrap gap-2">
            {detailProject.checkpoints.map((cp) => (
              <div
                key={cp.checkpointId}
                className="px-3 py-1.5 rounded-xl bg-[#EAF8F6] border border-[#20B5A7]/40 text-xs font-bold text-[#168E86]"
              >
                {cp.checkpointId} · {cp.label}
              </div>
            ))}
          </div>

          <div className="space-y-2 max-h-52 overflow-y-auto pr-1">
            {detailProject.mentorFeedback.map((fb) => (
              <div
                key={fb.id}
                className="p-3 rounded-2xl bg-[#F8FBFA] border border-[#DFE9E7] text-xs space-y-1"
              >
                <div className="font-bold text-[#263D45]">
                  {fb.author === 'mark' ? 'Директор студии Марк' : 'Наставник'} ·{' '}
                  <span className="font-normal text-[#667D82]">
                    {new Date(fb.createdAt).toLocaleString('ru-RU')}
                  </span>
                </div>
                <p className="text-[#263D45]">{fb.text}</p>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Designer Reflections: «Мои решения как геймдизайнера» */}
      <div
        data-testid="portfolio-designer-reflections"
        className="bg-white rounded-3xl border border-[#DFE9E7] p-6 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display font-extrabold text-lg text-[#263D45] flex items-center gap-2">
            <MessageSquare className="w-5 h-5 text-[#168E86]" />
            <span>Мои решения как геймдизайнера</span>
          </h2>
          <span className="text-xs font-bold text-[#667D82]">
            {detailProject.designerReflections?.length
              ? `Записей: ${detailProject.designerReflections.length}`
              : 'Урок 3'}
          </span>
        </div>

        {detailProject.designerReflections && detailProject.designerReflections.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {detailProject.designerReflections.map((entry) => {
              const badge = LESSON3_DESIGNER_PROMPTS[entry.trigger]?.badge || 'Решение автора';
              return (
                <div
                  key={entry.id}
                  className="p-4 rounded-2xl bg-[#F8FBFA] border border-[#DFE9E7] space-y-2 text-xs"
                >
                  <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#6E52B8]">
                    {badge}
                  </div>
                  <div className="font-extrabold text-[#263D45] leading-snug">
                    {entry.question}
                  </div>
                  <div className="p-2.5 rounded-xl bg-white border border-[#DFE9E7] space-y-1">
                    {entry.selectedOptionLabel && (
                      <div className="font-bold text-[#168E86]">
                        Ответ: {entry.selectedOptionLabel}
                      </div>
                    )}
                    {entry.answerText && (
                      <div className="text-[#4C656C]">«{entry.answerText}»</div>
                    )}
                  </div>
                  {entry.markFeedback && (
                    <div className="p-2.5 rounded-xl bg-[#EAF8F6] border border-[#20B5A7]/35 text-[#116E67] font-semibold leading-relaxed">
                      Марк: {entry.markFeedback}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          <p className="text-xs text-[#667D82]">
            Отвечай на вопросы Марка во время настройки миссии и проверки Уровня 2 — все твои дизайнерские решения появятся здесь.
          </p>
        )}
      </div>

      {/* Student Reflection (interactive for active project, read-only history otherwise) */}
      {isActiveProject ? (
        <form
          onSubmit={handleSaveReflection}
          className="bg-white rounded-3xl border border-[#DFE9E7] p-6 space-y-4"
        >
          <h2 className="font-display font-extrabold text-lg text-[#263D45]">
            Дневник автора и отзывы тестировщиков
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-bold text-[#263D45] mb-1">
                Что получилось круче всего?
              </label>
              <input
                type="text"
                value={likedMost}
                onChange={(e) => setLikedMost(e.target.value)}
                placeholder="Например: анимация прыжка и 3-й уровень"
                className="w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#263D45] mb-1">
                Что было самым сложным?
              </label>
              <input
                type="text"
                value={hardestPart}
                onChange={(e) => setHardestPart(e.target.value)}
                placeholder="Например: нарезка поз 2×2"
                className="w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#263D45] mb-1">
                Отзыв друга (playtest)
              </label>
              <input
                type="text"
                value={playtesterNote}
                onChange={(e) => setPlaytesterNote(e.target.value)}
                placeholder="Например: Очень бодрая музыка!"
                className="w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] text-sm"
              />
            </div>
          </div>
          <div className="flex items-center gap-3">
            <button
              type="submit"
              className="min-h-[42px] px-5 py-2 rounded-xl bg-[#20B5A7] hover:bg-[#168E86] text-white font-bold text-sm cursor-pointer"
            >
              Сохранить запись
            </button>
            {reflectionSaved && (
              <span className="text-xs font-bold text-[#168E86] inline-flex items-center gap-1">
                <CheckCircle2 className="w-4 h-4" />
                <span>Сохранено!</span>
              </span>
            )}
          </div>

          {detailProject.reflections.length > 0 && (
            <div className="pt-2 space-y-2">
              {detailProject.reflections.map((r) => (
                <div
                  key={r.id}
                  className="p-3 rounded-xl bg-[#F4F8F7] border border-[#DFE9E7] text-xs space-y-0.5"
                >
                  {r.likedMost && (
                    <div>
                      <strong>Понравилось:</strong> {r.likedMost}
                    </div>
                  )}
                  {r.hardestPart && (
                    <div>
                      <strong>Сложно:</strong> {r.hardestPart}
                    </div>
                  )}
                  {r.playtesterNote && (
                    <div>
                      <strong>Отзыв тестировщика:</strong> {r.playtesterNote}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </form>
      ) : (
        detailProject.reflections.length > 0 && (
          <div className="bg-white rounded-3xl border border-[#DFE9E7] p-6 space-y-3">
            <h2 className="font-display font-extrabold text-lg text-[#263D45]">
              Дневник автора и отзывы тестировщиков
            </h2>
            <div className="space-y-2">
              {detailProject.reflections.map((r) => (
                <div
                  key={r.id}
                  className="p-3 rounded-xl bg-[#F4F8F7] border border-[#DFE9E7] text-xs space-y-0.5"
                >
                  {r.likedMost && (
                    <div>
                      <strong>Понравилось:</strong> {r.likedMost}
                    </div>
                  )}
                  {r.hardestPart && (
                    <div>
                      <strong>Сложно:</strong> {r.hardestPart}
                    </div>
                  )}
                  {r.playtesterNote && (
                    <div>
                      <strong>Отзыв тестировщика:</strong> {r.playtesterNote}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )
      )}

      {/* Start New Project safely */}
      {isActiveProject && (
        <div className="bg-white rounded-3xl border border-[#DFE9E7] p-5 flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="font-display font-extrabold text-sm text-[#263D45]">
              Начать новый проект
            </div>
            <div className="text-xs text-[#667D82]">
              Старая игра сохранится в портфолио. При желании скачай ZIP-копию перед созданием новой.
            </div>
          </div>
          {!confirmNewOpen ? (
            <button
              type="button"
              onClick={() => setConfirmNewOpen(true)}
              className="min-h-[42px] px-4 py-2 rounded-xl border border-[#DFE9E7] hover:border-[#20B5A7] text-xs font-bold text-[#263D45] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Новый проект</span>
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setConfirmNewOpen(false);
                  setSelectedWorkId(null);
                  onStartNewProject();
                }}
                className="min-h-[40px] px-4 py-1.5 rounded-xl bg-[#20B5A7] text-white text-xs font-bold cursor-pointer"
              >
                Да, создать новый проект
              </button>
              <button
                type="button"
                onClick={() => setConfirmNewOpen(false)}
                className="min-h-[40px] px-3 py-1.5 rounded-xl border border-[#DFE9E7] text-xs font-bold cursor-pointer"
              >
                Отмена
              </button>
            </div>
          )}
        </div>
      )}

      <HtmlExportModal
        isOpen={htmlOpen}
        project={detailProject}
        onClose={() => setHtmlOpen(false)}
        onUpdateProject={handleDetailHtmlUpdate}
      />
      {isActiveProject && (
        <>
          <PosterBuilderModal
            isOpen={posterOpen}
            project={project}
            onClose={() => setPosterOpen(false)}
            onUpdateProject={onUpdateProject}
          />
          {moodboardOpen && (
            <MoodboardModal project={project} onClose={() => setMoodboardOpen(false)} />
          )}
        </>
      )}
    </div>
  );
}
