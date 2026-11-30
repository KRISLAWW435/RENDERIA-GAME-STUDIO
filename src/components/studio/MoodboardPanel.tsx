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

type CellStatus = 'empty' | 'draft' | 'ready' | 'error';

interface MoodboardSidebarProps {
  project: Project;
  onOpenFull: () => void;
}

const STATUS_DOT: Record<CellStatus, string> = {
  ready: 'bg-[#20B5A7]',
  draft: 'bg-[#F3C54A]',
  error: 'bg-[#F28C69]',
  empty: 'bg-[#CBD5E1]',
};

const STATUS_TEXT: Record<CellStatus, string> = {
  ready: 'Готово',
  draft: 'Черновик',
  error: 'Проверить',
  empty: 'Не задано',
};

export function MoodboardSidebar({ project, onOpenFull }: MoodboardSidebarProps) {
  const brief = project.gameBrief;
  const sc = project.runnerGame.startScreen;
  const pipeline = project.startScreenPipeline;
  const lvl1 = project.runnerGame.levels[0];

  const bgStatus: CellStatus = pipeline?.backgroundCheck
    ? pipeline.backgroundCheck.passed
      ? 'ready'
      : 'error'
    : sc.backgroundRef
      ? pipeline?.backgroundReady
        ? 'ready'
        : 'draft'
      : 'empty';

  const heroStatus: CellStatus = pipeline?.heroCheck
    ? pipeline.heroCheck.passed && pipeline.heroCheck.hasAlpha
      ? 'ready'
      : 'error'
    : project.runnerGame.character.poses.idle
      ? pipeline?.heroReady
        ? 'ready'
        : 'draft'
      : 'empty';

  const obstacleCount = (lvl1?.obstacleRefs.length ?? 0) + (lvl1?.enemyRefs?.length ?? 0);

  const cells: Array<{
    num: number;
    label: string;
    value: string;
    status: CellStatus;
    thumbRef?: string;
    checker?: boolean;
  }> = [
    {
      num: 1,
      label: 'Идея / сюжет',
      value: brief.goal.trim() || 'Придумай главную задачу героя',
      status: brief.goal.trim().length >= 2 ? 'ready' : 'empty',
    },
    {
      num: 2,
      label: 'Жанр и настроение',
      value: `${brief.genre || 'Раннер'} · ${brief.moodPalette || 'Не выбрано'}`,
      status: brief.genre.trim().length >= 2 ? 'ready' : 'draft',
    },
    {
      num: 3,
      label: 'Игровой мир',
      value: brief.world.trim() || 'Мир ещё не выбран',
      status: brief.world.trim().length >= 2 ? 'ready' : 'empty',
    },
    {
      num: 4,
      label: 'Визуальный стиль',
      value: brief.visualStyle.trim() || 'Выбери художественный стиль',
      status: brief.visualStyle.trim().length >= 2 ? 'ready' : 'empty',
    },
    {
      num: 5,
      label: 'Композиция экрана',
      value: LAYOUT_LABELS[sc.layoutPreset],
      status: pipeline?.compositionChosen ? 'ready' : 'draft',
    },
    {
      num: 6,
      label: 'Фон',
      value: pipeline?.backgroundCheck?.fileName || (sc.backgroundRef ? 'Фон подключён' : 'Пока нет фона'),
      status: bgStatus,
      thumbRef: sc.backgroundRef,
    },
    {
      num: 7,
      label: 'Главный герой',
      value: brief.hero.trim() || project.runnerGame.character.name || 'Герой не задан',
      status: heroStatus,
      thumbRef: project.runnerGame.character.poses.idle,
      checker: true,
    },
    {
      num: 8,
      label: 'Собираемые предметы',
      value: brief.item.trim() || `${lvl1?.collectibleRefs.length ?? 0} предмет(а)`,
      status: (lvl1?.collectibleRefs.length ?? 0) > 0 && brief.item.trim().length >= 2
        ? 'ready'
        : (lvl1?.collectibleRefs.length ?? 0) > 0
          ? 'draft'
          : 'empty',
    },
    {
      num: 9,
      label: 'Препятствия и враги',
      value: brief.obstacle.trim()
        ? `${brief.obstacle.trim()}${lvl1?.enemyRefs?.length ? ` · враги (${lvl1.enemyRefs.length})` : ''}`
        : obstacleCount > 0
          ? `Объектов на уровне: ${obstacleCount}`
          : 'Пока не выбраны',
      status: obstacleCount > 0 && brief.obstacle.trim().length >= 2
        ? 'ready'
        : obstacleCount > 0
          ? 'draft'
          : 'empty',
    },
    {
      num: 10,
      label: 'Название игры',
      value: sc.title.trim() || brief.title.trim() || 'Без названия',
      status: (sc.title.trim() || brief.title.trim()).length >= 2 ? 'ready' : 'empty',
    },
  ];

  const readyCount = cells.filter((c) => c.status === 'ready').length;

  return (
    <aside className="bg-white rounded-3xl border border-[#DFE9E7] p-3.5 space-y-3 shadow-[0_8px_24px_rgba(38,61,69,0.04)]">
      <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[#EDF3F2]">
        <div>
          <div className="text-[11px] font-extrabold uppercase tracking-wide text-[#168E86]">
            Живой мудборд
          </div>
          <div className="font-display font-extrabold text-sm text-[#263D45]">
            {readyCount} из 10 заполнено
          </div>
        </div>
        <button
          type="button"
          onClick={() => {
            soundFx.playClick();
            onOpenFull();
          }}
          className="px-2.5 py-1.5 rounded-xl bg-[#EAF8F6] hover:bg-[#20B5A7] text-[#168E86] hover:text-white text-[11px] font-bold transition-colors cursor-pointer"
        >
          Крупнее
        </button>
      </div>

      <div className="space-y-1.5">
        {cells.map((cell) => (
          <button
            key={cell.num}
            type="button"
            onClick={() => {
              soundFx.playClick();
              onOpenFull();
            }}
            className="w-full p-2 rounded-xl border border-[#E7EFEF] bg-[#F9FCFB] hover:bg-[#EAF8F6]/60 hover:border-[#20B5A7]/50 text-left transition-colors cursor-pointer flex items-center gap-2.5"
          >
            {cell.thumbRef ? (
              <div
                className="w-10 h-8 rounded-lg overflow-hidden border border-[#DFE9E7] shrink-0 flex items-center justify-center bg-[#EAF3F2]"
                style={
                  cell.checker
                    ? {
                        backgroundImage:
                          'linear-gradient(45deg, #eef3f2 25%, transparent 25%), linear-gradient(-45deg, #eef3f2 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #eef3f2 75%), linear-gradient(-45deg, transparent 75%, #eef3f2 75%)',
                        backgroundSize: '10px 10px',
                        backgroundPosition: '0 0, 0 5px, 5px -5px, -5px 0px',
                      }
                    : undefined
                }
              >
                <PreviewFromRef
                  projectId={project.projectId}
                  assetRef={cell.thumbRef}
                  alt={cell.label}
                  className={cell.checker ? 'h-full w-auto object-contain' : 'w-full h-full object-cover'}
                />
              </div>
            ) : (
              <div className="w-6 h-6 rounded-lg bg-white border border-[#DFE9E7] text-[11px] font-extrabold text-[#263D45] flex items-center justify-center shrink-0 tabular-nums">
                {cell.num}
              </div>
            )}

            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-1.5">
                <span className="text-[11px] font-bold text-[#667D82] truncate">
                  {cell.label}
                </span>
                <span className="inline-flex items-center gap-1 text-[10px] font-bold text-[#263D45] shrink-0">
                  <span className={`w-1.5 h-1.5 rounded-full ${STATUS_DOT[cell.status]}`} />
                  <span>{STATUS_TEXT[cell.status]}</span>
                </span>
              </div>
              <div className="text-xs font-bold text-[#263D45] truncate mt-0.5">
                {cell.value}
              </div>
            </div>
          </button>
        ))}
      </div>
    </aside>
  );
}

