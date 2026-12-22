import { useEffect, useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  Image as ImageIcon,
  Lock,
  Play,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  GOOGLE_FLOW_DOWNLOAD_POSTER_SCREENSHOT,
  GOOGLE_FLOW_FORMAT_SCREENSHOT,
  GOOGLE_FLOW_PROMPT_BAR_SCREENSHOT,
  GOOGLE_FLOW_REF_IMAGE_SCREENSHOT,
  LESSON4_POSTER_COMPOSITIONS,
  LESSON4_POSTER_POSES,
  LESSON4_POSTER_TITLE_STYLES,
  buildPosterPrompt,
  getLesson4State,
  resolveLesson1PosterStyle,
  resolveRecommendedTitleStyleId,
  withLesson4State,
} from '../../../data/lesson4Config';
import { THEME_PACKS, resolvePresetAssetDataUrlAsync } from '../../../assets/starterLibrary';
import { getAssetBlob, saveAssetBlob } from '../../../storage/indexeddb';
import type { AssetRecord, Project } from '../../../types/project';
import { getProjectDisplayTitle } from '../../../utils/projectStatus';
import { soundFx } from '../../../utils/soundFx';
import { GOOGLE_FLOW_URL } from '../../common/AssetBackgroundHelp';
import { AssetBlobImage, SpriteImage } from '../../common/SpriteImage';
import { Lesson3SequentialStage } from './Lesson3SequentialStage';

const QWEN_URL = 'https://chat.qwen.ai/';

interface Lesson4PosterStepProps {
  project: Project;
  onUpdateProject: (updater: (prev: Project) => Project) => void;
}

interface VisualOptionCardItem {
  id: string;
  label: string;
  imagePath: string;
  badge?: string;
}

function PosterOptionCard({
  option,
  selected,
  onSelect,
  testId,
  aspectClass = 'aspect-square',
  compact = false,
}: {
  option: VisualOptionCardItem;
  selected: boolean;
  onSelect: () => void;
  testId: string;
  aspectClass?: string;
  compact?: boolean;
}) {
  const imgSrc = `${import.meta.env.BASE_URL}${option.imagePath}`;
  return (
    <button
      type="button"
      data-testid={testId}
      onClick={onSelect}
      className={`group rounded-2xl border-2 overflow-hidden text-left cursor-pointer transition-all flex flex-col ${
        selected
          ? 'border-[#20B5A7] bg-[#EAF8F6] shadow-[0_6px_18px_rgba(32,181,167,0.18)]'
          : 'border-[#DFE9E7] bg-[#F8FBFA] hover:border-[#20B5A7]/55 hover:bg-white'
      }`}
    >
      <div className={`relative w-full ${aspectClass} overflow-hidden bg-[#16272E]`}>
        <img
          src={imgSrc}
          alt={option.label}
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-105"
        />
        {option.badge && (
          <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded-md bg-[#20B5A7] text-white text-[9.5px] font-extrabold shadow-sm border border-white/60">
            {option.badge}
          </span>
        )}
        {selected && (
          <div className="absolute top-1.5 right-1.5 w-5.5 h-5.5 rounded-full bg-[#20B5A7] text-white flex items-center justify-center shadow-md border border-white/80">
            <Check className="w-3 h-3 stroke-[3]" />
          </div>
        )}
      </div>
      <div
        className={`${compact ? 'px-2 py-1.5 text-[10.5px] leading-tight' : 'px-2.5 py-2 text-[11px] sm:text-xs leading-snug'} font-extrabold ${
          selected ? 'text-[#116E67]' : 'text-[#263D45]'
        }`}
      >
        {option.label}
      </div>
    </button>
  );
}

function HeroThumbnail({
  projectId,
  heroRef,
  alt,
}: {
  projectId: string;
  heroRef: string;
  alt: string;
}) {
  if (heroRef.startsWith('blob:')) {
    return (
      <AssetBlobImage
        projectId={projectId}
        assetId={heroRef}
        alt={alt}
        className="w-full h-full object-contain"
      />
    );
  }
  return (
    <SpriteImage
      spriteKey={heroRef.replace(/^preset:/, '')}
      alt={alt}
      className="w-full h-full object-contain"
    />
  );
}

function triggerFileDownload(blobOrUrl: Blob | string, fileName: string) {
  const isBlob = typeof blobOrUrl !== 'string';
  const url = isBlob ? URL.createObjectURL(blobOrUrl) : blobOrUrl;
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  if (isBlob) {
    window.setTimeout(() => URL.revokeObjectURL(url), 1200);
  }
}

export function Lesson4PosterStep({
  project,
  onUpdateProject,
}: Lesson4PosterStepProps) {
  const poster = project.runnerGame.poster;
  const l4 = getLesson4State(project);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const themePack =
    THEME_PACKS.find((t) => t.id === project.runnerGame.themeId) || THEME_PACKS[0];
  const lockedStyle = resolveLesson1PosterStyle(project.gameBrief.visualStyle);
  const recommendedTitleStyleId = resolveRecommendedTitleStyleId(
    themePack.id,
    project.gameBrief.visualStyle,
  );
  const heroSpriteRef =
    project.runnerGame.character.poses?.idle ||
    project.runnerGame.character.lesson1HeroRef ||
    project.runnerGame.character.idleFrames?.[0] ||
    'preset:char:explorer:idle';

  const defaultGameTitle = poster?.title || getProjectDisplayTitle(project);

  const [compositionId, setCompositionId] = useState<string>(
    poster?.composition || LESSON4_POSTER_COMPOSITIONS[0].id,
  );
  const [poseId, setPoseId] = useState<string>(
    poster?.heroPose || LESSON4_POSTER_POSES[0].id,
  );
  const [titleStyleId, setTitleStyleId] = useState<string>(
    poster?.titleStyle && LESSON4_POSTER_TITLE_STYLES.some((t) => t.id === poster.titleStyle)
      ? poster.titleStyle
      : recommendedTitleStyleId,
  );
  const [gameTitle, setGameTitle] = useState<string>(defaultGameTitle);
  const [worldDetails, setWorldDetails] = useState<string>(poster?.worldDetails || '');
  const [customNote, setCustomNote] = useState<string>(poster?.customPromptNote || '');
  const [manualPrompt, setManualPrompt] = useState<string | null>(
    poster?.assembledPrompt || null,
  );
  const [copied, setCopied] = useState(false);
  const [heroDownloading, setHeroDownloading] = useState(false);
  const [heroDownloaded, setHeroDownloaded] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [posterPreviewUrl, setPosterPreviewUrl] = useState<string | null>(null);
  const [configInteracted, setConfigInteracted] = useState(false);
  const [promptActionDone, setPromptActionDone] = useState(false);

  const flowRefImg = `${import.meta.env.BASE_URL}${GOOGLE_FLOW_REF_IMAGE_SCREENSHOT}`;
  const flowPromptBarImg = `${import.meta.env.BASE_URL}${GOOGLE_FLOW_PROMPT_BAR_SCREENSHOT}`;
  const flowFormatImg = `${import.meta.env.BASE_URL}${GOOGLE_FLOW_FORMAT_SCREENSHOT}`;
  const flowDownloadImg = `${import.meta.env.BASE_URL}${GOOGLE_FLOW_DOWNLOAD_POSTER_SCREENSHOT}`;

  const assembledAutoPrompt = buildPosterPrompt({
    gameTitle,
    heroName: project.runnerGame.character.name || project.gameBrief.hero || 'главный герой',
    worldName: project.gameBrief.world || themePack.title || 'игровой мир',
    compositionId,
    poseId,
    styleId: lockedStyle.id,
    lockedVisualStyleLabel: lockedStyle.label,
    lockedVisualStylePrompt: lockedStyle.prompt,
    titleStyleId,
    worldDetails,
    customPromptNote: customNote,
  });

  const activePrompt = manualPrompt !== null ? manualPrompt : assembledAutoPrompt;

  // Load existing poster preview from IndexedDB
  useEffect(() => {
    const assetId = poster?.savedAssetId;
    if (!assetId) {
      setPosterPreviewUrl(null);
      return;
    }
    let alive = true;
    let objUrl: string | null = null;
    void (async () => {
      try {
        const rec = await getAssetBlob(project.projectId, assetId);
        if (!alive || !rec?.blob) return;
        objUrl = URL.createObjectURL(rec.blob);
        setPosterPreviewUrl(objUrl);
      } catch {
        // Ignore missing blob preview errors
      }
    })();
    return () => {
      alive = false;
      if (objUrl) URL.revokeObjectURL(objUrl);
    };
  }, [project.projectId, poster?.savedAssetId]);

  const persistPosterConfig = (patch: Partial<NonNullable<Project['runnerGame']['poster']>>) => {
    const now = new Date().toISOString();
    onUpdateProject((prev) => ({
      ...prev,
      runnerGame: {
        ...prev.runnerGame,
        poster: {
          ...(prev.runnerGame.poster || {
            templateId: 'hero' as const,
            accentColor: '#20B5A7',
          }),
          title: gameTitle,
          slogan: '',
          composition: compositionId,
          heroPose: poseId,
          visualStyle: lockedStyle.label,
          titleStyle: titleStyleId,
          worldDetails,
          customPromptNote: customNote,
          assembledPrompt: activePrompt,
          updatedAt: now,
          ...patch,
        },
      },
    }));
  };

  const handleSelectOption = (
    setter: (v: string) => void,
    field: 'composition' | 'heroPose' | 'titleStyle',
    value: string,
  ) => {
    soundFx.playClick();
    setConfigInteracted(true);
    setter(value);
    setManualPrompt(null);
    const nextInput = {
      gameTitle,
      heroName: project.runnerGame.character.name || project.gameBrief.hero || 'главный герой',
      worldName: project.gameBrief.world || themePack.title || 'игровой мир',
      compositionId: field === 'composition' ? value : compositionId,
      poseId: field === 'heroPose' ? value : poseId,
      styleId: lockedStyle.id,
      lockedVisualStyleLabel: lockedStyle.label,
      lockedVisualStylePrompt: lockedStyle.prompt,
      titleStyleId: field === 'titleStyle' ? value : titleStyleId,
      worldDetails,
      customPromptNote: customNote,
    };
    const nextPrompt = buildPosterPrompt(nextInput);
    persistPosterConfig({ [field]: value, visualStyle: lockedStyle.label, assembledPrompt: nextPrompt });
  };

  const handleDownloadHero = async () => {
    setUploadError(null);
    setHeroDownloading(true);
    try {
      const safeHeroName = (project.runnerGame.character.name || 'my-hero')
        .toLowerCase()
        .replace(/[^a-z0-9а-яё]+/gi, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 28) || 'my-hero';

      if (heroSpriteRef.startsWith('blob:')) {
        const rawId = heroSpriteRef.slice(5);
        const rec =
          (await getAssetBlob(project.projectId, rawId)) ||
          (await getAssetBlob(project.projectId, heroSpriteRef));
        if (rec?.blob) {
          const mime = (rec.mimeType || rec.blob.type || 'image/png').toLowerCase();
          const ext = mime.includes('jpeg') || mime.includes('jpg')
            ? 'jpg'
            : mime.includes('webp')
              ? 'webp'
              : 'png';
          triggerFileDownload(rec.blob, `hero-${safeHeroName}.${ext}`);
          setHeroDownloaded(true);
          setPromptActionDone(true);
          soundFx.playSuccess();
          return;
        }
      }

      const dataUrl = await resolvePresetAssetDataUrlAsync(heroSpriteRef);
      if (!dataUrl) {
        setUploadError('Не удалось скачать картинку героя — попробуй сохранить её из редактора героя.');
        return;
      }
      triggerFileDownload(dataUrl, `hero-${safeHeroName}.png`);
      setHeroDownloaded(true);
      setPromptActionDone(true);
      soundFx.playSuccess();
    } catch {
      setUploadError('Не удалось скачать героя. Попробуй ещё раз.');
    } finally {
      setHeroDownloading(false);
    }
  };

  const handleCopyPrompt = async () => {
    try {
      await navigator.clipboard.writeText(activePrompt);
      soundFx.playSuccess();
      setCopied(true);
      setPromptActionDone(true);
      persistPosterConfig({ assembledPrompt: activePrompt });
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      soundFx.playClick();
      setUploadError('Не удалось скопировать автоматически — выдели текст промпта и нажми Ctrl+C.');
    }
  };

  const handleFileSelected = async (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setUploadError('Пожалуйста, выбери изображение PNG, JPG или WebP.');
      return;
    }
    if (file.size > 12 * 1024 * 1024) {
      setUploadError('Файл слишком большой (максимум 12 МБ). Попробуй сжать или сохранить в PNG/JPG.');
      return;
    }
    setUploadError(null);
    setUploading(true);
    try {
      const assetId = `poster-${Date.now()}`;
      const ext = file.name.split('.').pop()?.toLowerCase() || 'png';
      const safeName = `game-poster-${project.projectId.slice(0, 6)}.${ext}`;
      await saveAssetBlob(project.projectId, assetId, file, safeName);
      const now = new Date().toISOString();
      const assetRecord: AssetRecord = {
        assetId,
        fileName: safeName,
        mimeType: file.type || 'image/png',
        size: file.size,
        purpose: 'poster',
        label: `Афиша игры «${gameTitle || 'Моя игра'}»`,
        createdAt: now,
      };
      onUpdateProject((prev) => {
        const nextWithPoster = withLesson4State(prev, { posterCompletedAt: now });
        return {
          ...nextWithPoster,
          assets: [
            assetRecord,
            ...nextWithPoster.assets.filter((a) => a.purpose !== 'poster'),
          ],
          runnerGame: {
            ...nextWithPoster.runnerGame,
            poster: {
              ...(nextWithPoster.runnerGame.poster || {
                templateId: 'hero' as const,
                accentColor: '#20B5A7',
              }),
              title: gameTitle,
              slogan: '',
              composition: compositionId,
              heroPose: poseId,
              visualStyle: lockedStyle.label,
              titleStyle: titleStyleId,
              worldDetails,
              customPromptNote: customNote,
              assembledPrompt: activePrompt,
              savedAssetId: assetId,
              updatedAt: now,
            },
          },
        };
      });
      soundFx.playSuccess();
    } catch {
      setUploadError('Не удалось сохранить афишу. Попробуй ещё раз.');
    } finally {
      setUploading(false);
    }
  };

  const handleRemovePoster = () => {
    soundFx.playClick();
    onUpdateProject((prev) => {
      const next = withLesson4State(prev, { posterCompletedAt: undefined });
      return {
        ...next,
        runnerGame: {
          ...next.runnerGame,
          poster: {
            ...(next.runnerGame.poster || {
              templateId: 'hero',
              title: gameTitle,
              slogan: '',
              accentColor: '#20B5A7',
            }),
            savedAssetId: undefined,
          },
        },
      };
    });
  };

  const hasPoster = Boolean(poster?.savedAssetId || l4.posterCompletedAt);
  const promptUnlocked = Boolean(
    configInteracted ||
      poster?.assembledPrompt ||
      poster?.updatedAt ||
      hasPoster,
  );
  const uploadUnlocked = Boolean(promptActionDone || copied || heroDownloaded || hasPoster);
  const firstNameOnly = (project.studentFirstName || 'Автор').trim() || 'Автор';

  return (
    <div className="space-y-5" data-testid="lesson4-poster-step">
      {/* Status Banner */}
      <div
        className={`rounded-2xl border p-4 flex flex-wrap items-center justify-between gap-3 ${
          hasPoster
            ? 'bg-[#EAF8F6] border-[#20B5A7]/50 text-[#116E67]'
            : 'bg-[#FFFDF4] border-[#F3C54A]/65 text-[#6E5109]'
        }`}
      >
        <div className="flex items-center gap-2.5">
          {hasPoster ? (
            <CheckCircle2 className="w-5 h-5 text-[#20B5A7] shrink-0" />
          ) : (
            <Sparkles className="w-5 h-5 text-[#D97706] shrink-0" />
          )}
          <span className="text-xs sm:text-sm font-extrabold">
            {hasPoster
              ? 'Отлично! Афиша твоей игры загружена и попадёт в архив для галереи школы!'
              : 'Выбери картинки ниже, скачай своего героя, создай обложку 4:3 в Google Flow или Qwen и загрузи её сюда.'}
          </span>
        </div>
      </div>

      {/* Row 1 (6 / 6): Left = Title, Locked Style, Composition & Pose | Right = 12 World Title Styles + Extra Details */}
      <section
        data-testid="lesson4-poster-row-builder"
        className="rounded-3xl bg-white border border-[#DFE9E7] p-5 space-y-4"
      >
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div className="space-y-0.5">
            <h3 className="font-display font-extrabold text-base sm:text-lg text-[#263D45]">
              1. Придумай афишу своей игры
            </h3>
            <p className="text-xs text-[#5B737B]">
              Нажимай на картинки слева и справа — стиль самой игры из Урока 1 уже закреплён!
            </p>
          </div>
          <span className="text-[11px] font-bold text-[#168E86]">
            Заголовок будет крупным и чётким
          </span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left column: Title, Locked Style, Composition, Pose */}
          <div className="lg:col-span-6 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-stretch">
              <label className="sm:col-span-6 flex flex-col justify-center space-y-1">
                <span className="text-xs font-extrabold text-[#355059]">Название игры на афише</span>
                <input
                  type="text"
                  value={gameTitle}
                  onChange={(e) => {
                    setConfigInteracted(true);
                    setGameTitle(e.target.value);
                    setManualPrompt(null);
                  }}
                  onBlur={() => persistPosterConfig({ title: gameTitle })}
                  placeholder="Например: Звёздный Лис"
                  className="w-full min-h-[42px] px-3 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] text-sm text-[#263D45]"
                />
              </label>

              {/* Locked Graphic Style from Lesson 1 (NOT editable!) */}
              <div
                data-testid="lesson4-poster-locked-style"
                className="sm:col-span-6 rounded-2xl border-2 border-[#20B5A7]/40 bg-[#F4FBF9] p-2.5 flex items-center gap-2.5"
              >
                {lockedStyle.imagePath ? (
                  <div className="w-12 h-12 rounded-xl overflow-hidden border border-white shadow-sm shrink-0 bg-[#16272E]">
                    <img
                      src={`${import.meta.env.BASE_URL}${lockedStyle.imagePath}`}
                      alt={lockedStyle.label}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </div>
                ) : (
                  <div className="w-12 h-12 rounded-xl bg-[#EAF8F6] border border-[#20B5A7]/40 flex items-center justify-center shrink-0">
                    <Sparkles className="w-5 h-5 text-[#168E86]" />
                  </div>
                )}
                <div className="min-w-0 space-y-0.5">
                  <div className="inline-flex items-center gap-1 text-[10px] font-extrabold text-[#116E67]">
                    <Lock className="w-3 h-3 shrink-0" />
                    <span>Стиль из Урока 1</span>
                  </div>
                  <div className="font-display font-extrabold text-xs text-[#263D45] truncate">
                    {lockedStyle.label}
                  </div>
                  <p className="text-[10px] text-[#4C656C] leading-tight">
                    Не меняется — под него подстроится постер.
                  </p>
                </div>
              </div>
            </div>

            {/* Composition */}
            <div className="space-y-2">
              <span className="text-xs font-extrabold text-[#355059]">Композиция кадра</span>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {LESSON4_POSTER_COMPOSITIONS.map((opt) => (
                  <PosterOptionCard
                    key={opt.id}
                    testId={`poster-comp-${opt.id}`}
                    option={opt}
                    compact
                    selected={compositionId === opt.id}
                    onSelect={() => handleSelectOption(setCompositionId, 'composition', opt.id)}
                  />
                ))}
              </div>
            </div>

            {/* Hero Pose & Emotion */}
            <div className="space-y-2">
              <span className="text-xs font-extrabold text-[#355059]">Поза и эмоция героя</span>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {LESSON4_POSTER_POSES.map((opt) => (
                  <PosterOptionCard
                    key={opt.id}
                    testId={`poster-pose-${opt.id}`}
                    option={opt}
                    compact
                    selected={poseId === opt.id}
                    onSelect={() => handleSelectOption(setPoseId, 'heroPose', opt.id)}
                  />
                ))}
              </div>
            </div>
          </div>

          {/* Right column: World-Matched Title Styles (12 options) + Details & Custom Idea */}
          <div className="lg:col-span-6 space-y-4">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-extrabold text-[#355059]">
                  Стиль заголовка на постере (мир: {themePack.title})
                </span>
              </div>
              <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                {LESSON4_POSTER_TITLE_STYLES.map((opt) => (
                  <PosterOptionCard
                    key={opt.id}
                    testId={`poster-title-style-${opt.id}`}
                    compact
                    option={{
                      ...opt,
                      badge: opt.id === recommendedTitleStyleId ? 'Твой мир' : undefined,
                    }}
                    selected={titleStyleId === opt.id}
                    onSelect={() => handleSelectOption(setTitleStyleId, 'titleStyle', opt.id)}
                  />
                ))}
              </div>
            </div>

            {/* World Details & Custom Idea */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <label className="block space-y-1">
                <span className="text-xs font-extrabold text-[#355059]">Детали мира на фоне</span>
                <input
                  type="text"
                  value={worldDetails}
                  onChange={(e) => {
                    setWorldDetails(e.target.value);
                    setManualPrompt(null);
                  }}
                  onBlur={() => persistPosterConfig({ worldDetails })}
                  placeholder="Водопады, кристаллы, звёздный портал..."
                  className="w-full min-h-[40px] px-3 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] text-xs text-[#263D45]"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-extrabold text-[#355059]">Своя особая идея</span>
                <input
                  type="text"
                  value={customNote}
                  onChange={(e) => {
                    setCustomNote(e.target.value);
                    setManualPrompt(null);
                  }}
                  onBlur={() => persistPosterConfig({ customPromptNote: customNote })}
                  placeholder="Добавь дракона, молнии или радугу..."
                  className="w-full min-h-[40px] px-3 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] text-xs text-[#263D45]"
                />
              </label>
            </div>
          </div>
        </div>
      </section>

      {/* Row 2 (5 / 7 staggered): Left = Editable Prompt + Step A Hero Download | Right = Compact 2x2 Google Flow Guide (Steps Б-Д) */}
      <Lesson3SequentialStage
        subtleLocked
        testId="lesson4-poster-stage-prompt"
        unlocked={promptUnlocked}
        completed={uploadUnlocked}
        lockHint="Сначала выбери картинку выше (композицию, позу или стиль заголовка) — тогда откроется готовый промпт!"
      >
        <section
          data-testid="lesson4-poster-row-prompt"
          className="rounded-3xl bg-white border border-[#DFE9E7] p-5"
        >
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
            {/* Left (5 cols): Prompt + Action Buttons + Step A Hero Download */}
            <div className="lg:col-span-5 flex flex-col gap-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-display font-extrabold text-base text-[#263D45]">
                  2. Твой промпт — можно подправить вручную
                </h3>
                {manualPrompt !== null && (
                  <button
                    type="button"
                    onClick={() => setManualPrompt(null)}
                    className="text-xs font-bold text-[#168E86] hover:underline cursor-pointer"
                  >
                    Собрать заново
                  </button>
                )}
              </div>

              <textarea
                data-testid="lesson4-poster-prompt-textarea"
                value={activePrompt}
                onChange={(e) => setManualPrompt(e.target.value)}
                onBlur={() => persistPosterConfig({ assembledPrompt: activePrompt })}
                rows={8}
                className="w-full flex-1 min-h-[180px] rounded-2xl border border-[#DFE9E7] bg-[#F8FBFA] p-3 text-xs leading-relaxed text-[#263D45] focus:outline-none focus:border-[#20B5A7]"
              />

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  data-testid="lesson4-copy-poster-prompt-btn"
                  onClick={handleCopyPrompt}
                  className="btn-game btn-game-primary min-h-[40px] px-4 py-2 text-xs inline-flex items-center gap-1.5"
                >
                  {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                  <span>{copied ? 'Промпт скопирован!' : 'Скопировать промпт'}</span>
                </button>
                <a
                  href={GOOGLE_FLOW_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => setPromptActionDone(true)}
                  className="min-h-[40px] px-3.5 py-2 rounded-xl border border-[#20B5A7]/45 bg-[#EAF8F6] hover:bg-[#D8F2EE] text-xs font-extrabold text-[#116E67] inline-flex items-center gap-1.5"
                >
                  <span>Открыть Google Flow</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
                <a
                  href={QWEN_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => setPromptActionDone(true)}
                  className="min-h-[40px] px-3.5 py-2 rounded-xl border border-[#9679DD]/45 bg-[#FAF9FE] hover:bg-[#EFEAFB] text-xs font-extrabold text-[#4B3687] inline-flex items-center gap-1.5"
                >
                  <span>Открыть Qwen</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>

              {/* Step A: Download child's own hero */}
              <div className="rounded-2xl bg-[#F4FBF9] border border-[#20B5A7]/35 p-3.5 flex items-center gap-3">
                <div className="w-14 h-14 rounded-xl bg-white border border-[#DFE9E7] p-1 shrink-0 flex items-center justify-center overflow-hidden">
                  <HeroThumbnail
                    projectId={project.projectId}
                    heroRef={heroSpriteRef}
                    alt={project.runnerGame.character.name || 'Твой герой'}
                  />
                </div>
                <div className="space-y-1.5 min-w-0 flex-1">
                  <div className="text-xs font-extrabold text-[#263D45]">
                    Шаг А. Скачай своего героя на компьютер
                  </div>
                  <p className="text-[11px] text-[#4C656C] leading-snug">
                    Картинка сохранится в папку <strong>«Загрузки»</strong> — её нужно добавить в Google Flow.
                  </p>
                  <button
                    type="button"
                    data-testid="lesson4-download-hero-btn"
                    disabled={heroDownloading}
                    onClick={() => void handleDownloadHero()}
                    className={`min-h-[36px] px-3.5 py-1.5 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer transition-colors disabled:opacity-50 ${
                      heroDownloaded
                        ? 'bg-[#EAF8F6] border border-[#20B5A7] text-[#116E67]'
                        : 'bg-[#263D45] hover:bg-[#192B31] text-white'
                    }`}
                  >
                    {heroDownloaded ? (
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#20B5A7]" />
                    ) : (
                      <Download className="w-3.5 h-3.5 text-[#7AE4D9]" />
                    )}
                    <span>
                      {heroDownloading
                        ? 'Сохраняю...'
                        : heroDownloaded
                          ? 'Герой скачан ✓'
                          : 'Скачать моего героя (PNG)'}
                    </span>
                  </button>
                </div>
              </div>
            </div>

            {/* Right (7 cols): Compact 2x2 Visual Google Flow Guide (Steps Б-Д) */}
            <div
              data-testid="lesson4-google-flow-poster-guide"
              className="lg:col-span-7 rounded-2xl bg-[#F4FBF9] border border-[#20B5A7]/35 p-4 flex flex-col gap-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="font-display font-extrabold text-sm text-[#116E67]">
                  Как сделать постер в Google Flow (шаги Б–Д):
                </div>
                <span className="px-2.5 py-0.5 rounded-lg bg-white border border-[#20B5A7]/45 text-[#116E67] text-[11px] font-extrabold">
                  Формат: 4:3
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 flex-1">
                {/* Step B: Attach Hero Reference Image */}
                <div className="rounded-xl bg-white border border-[#DFE9E7] p-2.5 flex flex-col gap-2">
                  <div className="text-[11.5px] font-extrabold text-[#263D45] leading-snug">
                    Шаг Б. Добавь героя в запрос
                  </div>
                  <p className="text-[11px] text-[#4C656C] leading-snug">
                    Нажми <strong>«+ Добавить референсное изображение»</strong> или просто <strong>перетащи картинку героя</strong> из <strong>«Загрузок»</strong>.
                  </p>
                  <div className="mt-auto rounded-lg overflow-hidden border border-[#DFE9E7] bg-[#141414]">
                    <img
                      src={flowRefImg}
                      alt="Кнопка Добавить референсное изображение в Google Flow"
                      referrerPolicy="no-referrer"
                      className="w-full h-24 sm:h-28 object-contain block"
                    />
                  </div>
                </div>

                {/* Step C: Paste Prompt */}
                <div className="rounded-xl bg-white border border-[#DFE9E7] p-2.5 flex flex-col gap-2">
                  <div className="text-[11.5px] font-extrabold text-[#263D45] leading-snug">
                    Шаг В. Вставь готовый промпт
                  </div>
                  <p className="text-[11px] text-[#4C656C] leading-snug">
                    Вставь скопированный текст в строку <strong>«Что вы хотите создать?»</strong>:
                  </p>
                  <div className="mt-auto rounded-lg overflow-hidden border border-[#DFE9E7] bg-[#141414]">
                    <img
                      src={flowPromptBarImg}
                      alt="Поле ввода промпта в Google Flow"
                      referrerPolicy="no-referrer"
                      className="w-full h-24 sm:h-28 object-contain block"
                    />
                  </div>
                </div>

                {/* Step D: Select 4:3 Format */}
                <div className="rounded-xl bg-white border border-[#DFE9E7] p-2.5 flex flex-col gap-2">
                  <div className="text-[11.5px] font-extrabold text-[#263D45] leading-snug">
                    Шаг Г. Выбери «Изображение» и 4:3
                  </div>
                  <p className="text-[11px] text-[#4C656C] leading-snug">
                    Открой вкладку <strong>«Изображение»</strong> и поставь <strong>4:3</strong> (на скриншоте для примера <strong>4:5</strong>).
                  </p>
                  <div className="mt-auto rounded-lg overflow-hidden border border-[#DFE9E7] bg-[#141414]">
                    <img
                      src={flowFormatImg}
                      alt="Выбор формата 4:3 в настройках Google Flow"
                      referrerPolicy="no-referrer"
                      className="w-full h-28 sm:h-32 object-contain block"
                    />
                  </div>
                </div>

                {/* Step E: Download generated poster */}
                <div className="rounded-xl bg-white border border-[#DFE9E7] p-2.5 flex flex-col gap-2">
                  <div className="text-[11.5px] font-extrabold text-[#263D45] leading-snug">
                    Шаг Д. Скачай 1K или 2K
                  </div>
                  <p className="text-[11px] text-[#4C656C] leading-snug">
                    Проверь, что <strong>заголовок читается чётко</strong>, нажми <strong>«Скачать» → «1K» или «2K»</strong> и загрузи в блок 3.
                  </p>
                  <div className="mt-auto rounded-lg overflow-hidden border border-[#DFE9E7] bg-[#141414]">
                    <img
                      src={flowDownloadImg}
                      alt="Меню Скачать 1K и 2K в Google Flow"
                      referrerPolicy="no-referrer"
                      className="w-full h-28 sm:h-32 object-contain block"
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>
      </Lesson3SequentialStage>

      {/* Row 3 (7 / 5 staggered opposite): Left = School Gallery Preview | Right = Upload PNG */}
      <Lesson3SequentialStage
        subtleLocked
        testId="lesson4-poster-stage-upload"
        unlocked={uploadUnlocked}
        completed={hasPoster}
        lockHint="Сначала скачай героя, скопируй промпт или открой Google Flow / Qwen — тогда откроется загрузка афиши!"
      >
        <section
          data-testid="lesson4-poster-row-upload"
          className="rounded-3xl bg-white border border-[#DFE9E7] p-5"
        >
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
            {/* Left (7 cols): Live School Gallery Card Preview */}
            <div className="lg:col-span-7 space-y-2">
              <div className="text-xs font-extrabold text-[#5B737B]">
                Так твоя игра будет выглядеть в галерее школы:
              </div>
              <div className="rounded-3xl border border-[#DFE9E7] bg-[#F8FBFA] overflow-hidden shadow-sm max-w-[520px]">
                <div className="aspect-[4/3] bg-[#16272E] flex items-center justify-center relative overflow-hidden">
                  {posterPreviewUrl ? (
                    <img
                      src={posterPreviewUrl}
                      alt={`Афиша: ${gameTitle}`}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="flex flex-col items-center gap-2 text-white/60 p-4 text-center">
                      <ImageIcon className="w-10 h-10" />
                      <span className="text-xs font-bold">
                        Здесь появится твоя афиша 4:3
                      </span>
                    </div>
                  )}
                </div>
                <div className="p-4 flex items-center justify-between gap-3 bg-white">
                  <div className="min-w-0">
                    <div className="font-display font-extrabold text-base text-[#263D45] truncate">
                      {gameTitle || 'Название твоей игры'}
                    </div>
                    <span className="text-[11px] font-bold text-[#667D82]">
                      Автор: {firstNameOnly}
                    </span>
                  </div>
                  <span className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-xl bg-[#20B5A7] text-white text-xs font-extrabold shrink-0">
                    <Play className="w-3 h-3 fill-current" />
                    <span>Поиграть</span>
                  </span>
                </div>
              </div>
            </div>

            {/* Right (5 cols): Upload PNG & Privacy Note */}
            <div className="lg:col-span-5 space-y-4">
              <div className="space-y-1">
                <h3 className="font-display font-extrabold text-lg text-[#263D45]">
                  3. Загрузи готовую афишу
                </h3>
                <p className="text-xs text-[#5B737B] leading-relaxed">
                  Выбери скачанный постер (PNG, JPG или WebP), чтобы он сразу появился на карточке твоей игры слева.
                </p>
              </div>

              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                onChange={(e) => {
                  void handleFileSelected(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  data-testid="lesson4-upload-poster-btn"
                  disabled={uploading}
                  onClick={() => fileInputRef.current?.click()}
                  className="btn-game btn-game-primary min-h-[46px] px-5 py-2.5 text-xs sm:text-sm inline-flex items-center gap-2 disabled:opacity-50"
                >
                  <Upload className="w-4 h-4" />
                  <span>{uploading ? 'Сохраняю...' : hasPoster ? 'Заменить афишу (PNG/JPG)' : 'Загрузить афишу (PNG/JPG)'}</span>
                </button>
                {hasPoster && (
                  <button
                    type="button"
                    onClick={handleRemovePoster}
                    className="min-h-[46px] px-3.5 py-2 rounded-xl border border-[#F28C69]/50 bg-[#FFF2EC] text-xs font-bold text-[#9B3B1E] inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Убрать</span>
                  </button>
                )}
              </div>

              {uploadError && (
                <p className="text-xs font-bold text-[#B3391E] bg-[#FFF2EC] border border-[#F28C69]/50 rounded-xl px-3 py-2">
                  {uploadError}
                </p>
              )}

              <div className="rounded-2xl bg-[#F4FBF9] border border-[#20B5A7]/30 p-3.5 text-[11px] text-[#4C656C] leading-relaxed">
                В публичную галерею попадает только имя (без фамилии!). На финальном шаге выпуска ты сможешь скачать и саму HTML-игру для запуска на компьютере, и готовый архив со всеми данными для сайта цифровой галереи.
              </div>
            </div>
          </div>
        </section>
      </Lesson3SequentialStage>
    </div>
  );
}
