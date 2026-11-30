import { CheckCircle2, Image as ImageIcon, LayoutTemplate, Palette, Sparkles, X } from 'lucide-react';
import { resolvePresetAssetDataUrl, THEME_PACKS } from '../../assets/starterLibrary';
import type { LayoutPresetId, Project } from '../../types/project';
import { soundFx } from '../../utils/soundFx';
import { AssetBlobImage, SpriteImage } from '../common/SpriteImage';

const LAYOUT_LABELS: Record<LayoutPresetId, string> = {
  'hero-right': 'Герой справа · Текст слева',
  'hero-left': 'Герой слева · Текст справа',
  'hero-center': 'Герой в центре · Текст сверху',
  'hero-bottom': 'Герой внизу по центру',
};

function PreviewFromRef({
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
  if (!assetRef) {
    return (
      <div className={`bg-[#EAF3F2] flex items-center justify-center text-[11px] text-[#667D82] ${className}`}>
        Пока не выбрано
      </div>
    );
  }
  if (assetRef.startsWith('blob:')) {
    return <AssetBlobImage projectId={projectId} assetId={assetRef.slice(5)} alt={alt} className={className} />;
  }
  if (assetRef.startsWith('preset:')) {
    return (
      <img
        src={resolvePresetAssetDataUrl(assetRef)}
        alt={alt}
        referrerPolicy="no-referrer"
        className={className}
      />
    );
  }
  return <img src={assetRef} alt={alt} referrerPolicy="no-referrer" className={className} />;
}

interface MoodboardContentProps {
  project: Project;
  compact?: boolean;
}

export function MoodboardContent({ project, compact = false }: MoodboardContentProps) {
  const brief = project.gameBrief;
  const pipeline = project.startScreenPipeline;
  const theme = THEME_PACKS.find((t) => t.id === project.runnerGame.themeId);

  const briefReady =
    brief.title.trim().length >= 2 &&
    brief.hero.trim().length >= 2 &&
    brief.world.trim().length >= 2 &&
    brief.goal.trim().length >= 2;

  return (
    <div className="space-y-4">
      {/* Header strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 p-3.5 rounded-2xl bg-[#F4F8F7] border border-[#DFE9E7]">
        <div>
          <div className="text-[11px] font-bold uppercase tracking-wide text-[#168E86]">
            Живой мудборд проекта · {project.studentDisplayName}
          </div>
          <div className="font-display font-extrabold text-lg text-[#263D45] leading-tight">
            {brief.title || 'Без названия'}
          </div>
        </div>
        <span
          className={`px-3 py-1 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 ${
            briefReady
              ? 'bg-[#E6F8F5] text-[#168E86] border border-[#20B5A7]/40'
              : 'bg-[#FFF7E1] text-[#8A6108] border border-[#F3C54A]/60'
          }`}
        >
          <CheckCircle2 className="w-3.5 h-3.5" />
          <span>{briefReady ? 'Идея готова' : 'Черновик'}</span>
        </span>
      </div>

      {/* Main grid */}
      <div className={`grid gap-3.5 ${compact ? 'grid-cols-1 md:grid-cols-2' : 'grid-cols-1 md:grid-cols-3'}`}>
        {/* World Card */}
        <div className="rounded-2xl border border-[#DFE9E7] bg-white overflow-hidden flex flex-col">
          <div className="aspect-video bg-[#EAF3F2] relative overflow-hidden">
            {brief.isCustomWorld ? (
              <div className="w-full h-full flex flex-col items-center justify-center p-4 text-center bg-gradient-to-br from-[#EAF8F6] to-[#F5F2FC]">
                <Sparkles className="w-6 h-6 text-[#9679DD] mb-1.5" />
                <div className="font-display font-extrabold text-sm text-[#263D45]">
                  Свой мир
                </div>
                <div className="text-xs text-[#667D82] mt-1 line-clamp-2">{brief.world}</div>
              </div>
            ) : theme ? (
              <SpriteImage
                spriteKey={theme.worldSpriteKey}
                alt={theme.title}
                className="w-full h-full object-cover"
              />
            ) : null}
          </div>
          <div className="p-3 space-y-1">
            <div className="text-[11px] font-bold text-[#667D82]">Мир игры</div>
            <div className="font-display font-bold text-sm text-[#263D45]">
              {brief.world || 'Пока не выбран'}
            </div>
            <div className="text-[11px] text-[#667D82]">
              {brief.genre} · {brief.visualStyle} · {brief.moodPalette}
            </div>
          </div>
        </div>

        {/* Hero & Story Elements */}
        <div className="rounded-2xl border border-[#DFE9E7] bg-white p-3.5 space-y-2.5">
          <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#263D45]">
            <Palette className="w-4 h-4 text-[#20B5A7]" />
            <span>Герой, цель и объекты</span>
          </div>
          <div className="space-y-1.5 text-xs">
            <div className="p-2 rounded-xl bg-[#F8FBFA] border border-[#DFE9E7]">
              <span className="text-[#667D82] font-semibold">Герой:</span>{' '}
              <strong className="text-[#263D45]">{brief.hero || '—'}</strong>
            </div>
            <div className="p-2 rounded-xl bg-[#F8FBFA] border border-[#DFE9E7]">
              <span className="text-[#667D82] font-semibold">Цель:</span>{' '}
              <strong className="text-[#263D45]">{brief.goal || '—'}</strong>
            </div>
            <div className="p-2 rounded-xl bg-[#F8FBFA] border border-[#DFE9E7]">
              <span className="text-[#667D82] font-semibold">Собирает:</span>{' '}
              <strong className="text-[#263D45]">{brief.item || '—'}</strong>
            </div>
            <div className="p-2 rounded-xl bg-[#F8FBFA] border border-[#DFE9E7]">
              <span className="text-[#667D82] font-semibold">Преграды:</span>{' '}
              <strong className="text-[#263D45]">{brief.obstacle || '—'}</strong>
            </div>
            <div className="p-2 rounded-xl bg-[#F8FBFA] border border-[#DFE9E7]">
              <span className="text-[#667D82] font-semibold">Финал:</span>{' '}
              <strong className="text-[#263D45]">{brief.finale || '—'}</strong>
            </div>
          </div>
        </div>

        {/* Start Screen Visuals & Checks */}
        <div className={`rounded-2xl border border-[#DFE9E7] bg-white p-3.5 space-y-2.5 ${compact ? 'md:col-span-2' : ''}`}>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#263D45]">
              <LayoutTemplate className="w-4 h-4 text-[#9679DD]" />
              <span>Стартовый экран и графика</span>
            </div>
            <span className="text-[11px] font-semibold text-[#6E52B8] bg-[#F5F2FC] px-2 py-0.5 rounded-lg">
              {LAYOUT_LABELS[project.runnerGame.startScreen.layoutPreset]}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div className="rounded-xl border border-[#DFE9E7] overflow-hidden bg-[#F8FBFA]">
              <div className="aspect-video overflow-hidden">
                <PreviewFromRef
                  projectId={project.projectId}
                  assetRef={project.runnerGame.startScreen.backgroundRef}
                  alt="Фон стартового экрана"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="p-2 text-[11px]">
                <div className="font-bold text-[#263D45]">Фон старта</div>
                <div className="text-[#667D82]">
                  {pipeline?.backgroundCheck
                    ? pipeline.backgroundCheck.passed
                      ? `Проверен (${pipeline.backgroundCheck.width}×${pipeline.backgroundCheck.height})`
                      : 'Есть предупреждение'
                    : 'Готовый фон или свой файл'}
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-[#DFE9E7] overflow-hidden bg-[#F8FBFA]">
              <div
                className="aspect-video overflow-hidden flex items-center justify-center p-1.5"
                style={{
                  backgroundImage:
                    'linear-gradient(45deg, #eef3f2 25%, transparent 25%), linear-gradient(-45deg, #eef3f2 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #eef3f2 75%), linear-gradient(-45deg, transparent 75%, #eef3f2 75%)',
                  backgroundSize: '14px 14px',
                  backgroundPosition: '0 0, 0 7px, 7px -7px, -7px 0px',
                }}
              >
                <PreviewFromRef
                  projectId={project.projectId}
                  assetRef={project.runnerGame.character.poses.idle}
                  alt="Главный герой"
                  className="h-full w-auto object-contain"
                />
              </div>
              <div className="p-2 text-[11px]">
                <div className="font-bold text-[#263D45]">Герой</div>
                <div className="text-[#667D82]">
                  {pipeline?.heroCheck
                    ? pipeline.heroCheck.hasAlpha
                      ? `Прозрачный PNG (${pipeline.heroCheck.width}×${pipeline.heroCheck.height})`
                      : 'Нужен прозрачный фон'
                    : 'Готовый спрайт или свой PNG'}
                </div>
              </div>
            </div>
          </div>

          {project.prompts.length > 0 && (
            <div className="pt-1 border-t border-[#DFE9E7]">
              <div className="text-[11px] font-bold text-[#667D82] mb-1 flex items-center gap-1">
                <ImageIcon className="w-3.5 h-3.5 text-[#20B5A7]" />
                <span>Сохранённые промпты ({project.prompts.length})</span>
              </div>
              <div className="space-y-1 max-h-24 overflow-y-auto">
                {project.prompts.slice(0, 3).map((pr) => (
                  <div
                    key={pr.id}
                    className="text-[11px] text-[#263D45] bg-[#F8FBFA] border border-[#DFE9E7] rounded-lg px-2.5 py-1.5 truncate"
                  >
                    <strong>{pr.targetType === 'background' ? 'Фон' : 'Герой'}:</strong> {pr.finalText}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

interface MoodboardModalProps {
  project: Project;
  onClose: () => void;
}

export function MoodboardModal({ project, onClose }: MoodboardModalProps) {
  return (
    <div
      className="fixed inset-0 z-50 bg-[#263D45]/55 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Мой мудборд"
    >
      <div className="bg-white rounded-3xl border border-[#DFE9E7] shadow-2xl max-w-4xl w-full max-h-[90vh] flex flex-col overflow-hidden">
        <div className="px-6 py-4 border-b border-[#DFE9E7] flex items-center justify-between gap-3">
          <div>
            <h2 className="font-display font-extrabold text-xl text-[#263D45]">
              Мой мудборд игры
            </h2>
            <p className="text-xs text-[#667D82]">
              Вся идея, стиль, промпты и стартовые картинки в одном листе проекта
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              soundFx.playClick();
              onClose();
            }}
            className="min-h-[40px] min-w-[40px] rounded-xl border border-[#DFE9E7] bg-[#F4F8F7] hover:bg-[#EAF3F2] flex items-center justify-center text-[#263D45] cursor-pointer"
            aria-label="Закрыть мудборд"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 sm:p-6 overflow-y-auto">
          <MoodboardContent project={project} />
        </div>
      </div>
    </div>
  );
}
