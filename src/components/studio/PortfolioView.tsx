import { useState } from 'react';
import {
  CheckCircle2,
  Compass,
  Download,
  FileCode2,
  FolderUp,
  Image as ImageIcon,
  LayoutTemplate,
  MessageSquare,
  Plus,
} from 'lucide-react';
import { unlockAchievementOnce } from '../../storage/projectFactory';
import type { Project, SaveStatus } from '../../types/project';
import { soundFx } from '../../utils/soundFx';
import { AssetBlobImage, SpriteImage } from '../common/SpriteImage';
import { HtmlExportModal } from '../game-builder/HtmlExportModal';
import { PosterBuilderModal } from '../game-builder/PosterBuilderModal';
import { MoodboardModal } from './MoodboardPanel';

interface PortfolioViewProps {
  project: Project;
  saveStatus: SaveStatus;
  onUpdateProject: (updater: (prev: Project) => Project) => void;
  onReturnToLessons: () => void;
  onExportZip: () => void;
  onOpenZipImport: () => void;
  onStartNewProject: () => void;
}

export function PortfolioView({
  project,
  saveStatus,
  onUpdateProject,
  onReturnToLessons,
  onExportZip,
  onOpenZipImport,
  onStartNewProject,
}: PortfolioViewProps) {
  const [likedMost, setLikedMost] = useState('');
  const [hardestPart, setHardestPart] = useState('');
  const [playtesterNote, setPlaytesterNote] = useState('');
  const [reflectionSaved, setReflectionSaved] = useState(false);

  const [htmlOpen, setHtmlOpen] = useState(false);
  const [posterOpen, setPosterOpen] = useState(false);
  const [moodboardOpen, setMoodboardOpen] = useState(false);
  const [confirmNewOpen, setConfirmNewOpen] = useState(false);

  const brief = project.gameBrief;
  const cfg = project.runnerGame;

  const handleSaveReflection = (e: React.FormEvent) => {
    e.preventDefault();
    if (!likedMost.trim() && !hardestPart.trim() && !playtesterNote.trim()) return;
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
    <div className="space-y-6">
      {/* Top Release & Export Card */}
      <div className="bg-white rounded-3xl border border-[#DFE9E7] p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
        <div className="lg:col-span-8 space-y-3">
          <div className="text-xs font-bold text-[#168E86]">
            Портфолио игры · {project.studentDisplayName} ({project.badgeId})
          </div>
          <h1 className="font-display font-extrabold text-2xl sm:text-3xl text-[#263D45]">
            {cfg.startScreen.title || brief.title || 'Моя игра'}
          </h1>
          <p className="text-sm text-[#667D82] leading-relaxed">
            2D Auto-Runner · Тема: {cfg.themeId} · Уровней: {cfg.levels.length} ·{' '}
            {saveStatus === 'saving' ? 'Сохраняем…' : 'Сохранено локально'}
          </p>

          <div className="pt-2 flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={() => {
                soundFx.playClick();
                setHtmlOpen(true);
              }}
              className="min-h-[46px] px-5 py-2.5 rounded-xl bg-[#20B5A7] hover:bg-[#168E86] text-white font-display font-bold text-sm inline-flex items-center gap-2 cursor-pointer shadow-sm"
            >
              <FileCode2 className="w-4 h-4" />
              <span>Скачать HTML-игру</span>
            </button>

            <button
              type="button"
              onClick={onExportZip}
              className="min-h-[46px] px-4 py-2.5 rounded-xl border border-[#20B5A7] bg-[#EAF8F6] hover:bg-[#DCF3EF] text-[#168E86] font-bold text-sm inline-flex items-center gap-2 cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>Скачать ZIP-проект</span>
            </button>

            <button
              type="button"
              onClick={onOpenZipImport}
              className="min-h-[46px] px-4 py-2.5 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] hover:border-[#20B5A7] text-[#263D45] font-semibold text-sm inline-flex items-center gap-2 cursor-pointer"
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
              className="min-h-[46px] px-4 py-2.5 rounded-xl bg-[#F3C54A] hover:bg-[#F7D166] text-[#263D45] font-bold text-sm inline-flex items-center gap-2 cursor-pointer"
            >
              <Compass className="w-4 h-4" />
              <span>Вернуться к урокам</span>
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
          </div>
        </div>

        {/* Poster Preview Slot */}
        <div className="lg:col-span-4 flex flex-col items-center gap-3">
          {cfg.poster.savedAssetId ? (
            <AssetBlobImage
              projectId={project.projectId}
              assetId={cfg.poster.savedAssetId}
              alt="Афиша игры"
              className="w-44 h-auto rounded-2xl border border-[#DFE9E7] shadow-md"
            />
          ) : (
            <div className="w-44 aspect-[3/4] rounded-2xl border-2 border-dashed border-[#CFE0DD] bg-[#F8FBFA] flex flex-col items-center justify-center p-4 text-center gap-2">
              <SpriteImage spriteKey="save-chest" alt="Афиша" className="w-16 h-16 object-contain" />
              <span className="text-xs text-[#667D82]">Афиша ещё не сохранена</span>
            </div>
          )}
          <button
            type="button"
            onClick={() => setPosterOpen(true)}
            className="min-h-[40px] px-4 py-1.5 rounded-xl border border-[#DFE9E7] bg-white hover:border-[#20B5A7] text-xs font-bold text-[#263D45] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <ImageIcon className="w-4 h-4 text-[#168E86]" />
            <span>{cfg.poster.savedAssetId ? 'Обновить афишу' : 'Создать афишу PNG'}</span>
          </button>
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
            {project.checkpoints.map((cp) => (
              <div
                key={cp.checkpointId}
                className="px-3 py-1.5 rounded-xl bg-[#EAF8F6] border border-[#20B5A7]/40 text-xs font-bold text-[#168E86]"
              >
                {cp.checkpointId} · {cp.label}
              </div>
            ))}
          </div>

          <div className="space-y-2 max-h-52 overflow-y-auto pr-1">
            {project.mentorFeedback.map((fb) => (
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

      {/* Student Reflection */}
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

        {project.reflections.length > 0 && (
          <div className="pt-2 space-y-2">
            {project.reflections.map((r) => (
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

      {/* Start New Project safely */}
      <div className="bg-white rounded-3xl border border-[#DFE9E7] p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="font-display font-extrabold text-sm text-[#263D45]">
            Начать новый проект
          </div>
          <div className="text-xs text-[#667D82]">
            Перед созданием новой игры обязательно скачай ZIP-копию текущей.
          </div>
        </div>
        {!confirmNewOpen ? (
          <button
            type="button"
            onClick={() => setConfirmNewOpen(true)}
            className="min-h-[42px] px-4 py-2 rounded-xl border border-[#DFE9E7] hover:border-[#F28C69] text-xs font-bold text-[#263D45] inline-flex items-center gap-1.5 cursor-pointer"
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
                onStartNewProject();
              }}
              className="min-h-[40px] px-4 py-1.5 rounded-xl bg-[#F28C69] text-white text-xs font-bold cursor-pointer"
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

      <HtmlExportModal
        isOpen={htmlOpen}
        project={project}
        onClose={() => setHtmlOpen(false)}
        onUpdateProject={onUpdateProject}
      />
      <PosterBuilderModal
        isOpen={posterOpen}
        project={project}
        onClose={() => setPosterOpen(false)}
        onUpdateProject={onUpdateProject}
      />
      {moodboardOpen && (
        <MoodboardModal project={project} onClose={() => setMoodboardOpen(false)} />
      )}
    </div>
  );
}
