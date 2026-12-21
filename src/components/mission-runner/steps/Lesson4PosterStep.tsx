import { useEffect, useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Image as ImageIcon,
  Play,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  LESSON4_POSTER_COMPOSITIONS,
  LESSON4_POSTER_POSES,
  LESSON4_POSTER_STYLES,
  LESSON4_POSTER_TITLE_STYLES,
  buildPosterPrompt,
  getLesson4State,
  withLesson4State,
} from '../../../data/lesson4Config';
import { getAssetBlob, saveAssetBlob } from '../../../storage/indexeddb';
import type { AssetRecord, Project } from '../../../types/project';
import { getProjectDisplayTitle } from '../../../utils/projectStatus';
import { soundFx } from '../../../utils/soundFx';
import { GOOGLE_FLOW_URL } from '../../common/AssetBackgroundHelp';
import { Lesson3SequentialStage } from './Lesson3SequentialStage';

const QWEN_URL = 'https://chat.qwen.ai/';

interface Lesson4PosterStepProps {
  project: Project;
  onUpdateProject: (updater: (prev: Project) => Project) => void;
}

export function Lesson4PosterStep({
  project,
  onUpdateProject,
}: Lesson4PosterStepProps) {
  const poster = project.runnerGame.poster;
  const l4 = getLesson4State(project);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const defaultGameTitle = poster?.title || getProjectDisplayTitle(project);
  const defaultSlogan = poster?.slogan || '';

  const [compositionId, setCompositionId] = useState<string>(
    poster?.composition || LESSON4_POSTER_COMPOSITIONS[0].id,
  );
  const [poseId, setPoseId] = useState<string>(
    poster?.heroPose || LESSON4_POSTER_POSES[0].id,
  );
  const [styleId, setStyleId] = useState<string>(
    poster?.visualStyle || LESSON4_POSTER_STYLES[0].id,
  );
  const [titleStyleId, setTitleStyleId] = useState<string>(
    poster?.titleStyle || LESSON4_POSTER_TITLE_STYLES[0].id,
  );
  const [gameTitle, setGameTitle] = useState<string>(defaultGameTitle);
  const [slogan, setSlogan] = useState<string>(defaultSlogan);
  const [worldDetails, setWorldDetails] = useState<string>(poster?.worldDetails || '');
  const [customNote, setCustomNote] = useState<string>(poster?.customPromptNote || '');
  const [manualPrompt, setManualPrompt] = useState<string | null>(
    poster?.assembledPrompt || null,
  );
  const [copied, setCopied] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [posterPreviewUrl, setPosterPreviewUrl] = useState<string | null>(null);
  const [configInteracted, setConfigInteracted] = useState(false);
  const [promptActionDone, setPromptActionDone] = useState(false);

  const assembledAutoPrompt = buildPosterPrompt({
    gameTitle,
    slogan,
    heroName: project.runnerGame.character.name || project.gameBrief.hero || 'главный герой',
    worldName: project.gameBrief.world || 'игровой мир',
    compositionId,
    poseId,
    styleId,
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
          slogan,
          composition: compositionId,
          heroPose: poseId,
          visualStyle: styleId,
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
    field: 'composition' | 'heroPose' | 'visualStyle' | 'titleStyle',
    value: string,
  ) => {
    soundFx.playClick();
    setConfigInteracted(true);
    setter(value);
    setManualPrompt(null);
    const nextInput = {
      gameTitle,
      slogan,
      heroName: project.runnerGame.character.name || project.gameBrief.hero || 'главный герой',
      worldName: project.gameBrief.world || 'игровой мир',
      compositionId: field === 'composition' ? value : compositionId,
      poseId: field === 'heroPose' ? value : poseId,
      styleId: field === 'visualStyle' ? value : styleId,
      titleStyleId: field === 'titleStyle' ? value : titleStyleId,
      worldDetails,
      customPromptNote: customNote,
    };
    const nextPrompt = buildPosterPrompt(nextInput);
    persistPosterConfig({ [field]: value, assembledPrompt: nextPrompt });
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
              slogan,
              composition: compositionId,
              heroPose: poseId,
              visualStyle: styleId,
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
              slogan,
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
  const uploadUnlocked = Boolean(promptActionDone || copied || hasPoster);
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
              ? 'Отлично! Афиша твоей игры загружена и готова для галереи школы!'
              : 'Собери свой промпт, сгенерируй обложку в Google Flow или Qwen и загрузи её сюда.'}
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* Left: Interactive Prompt Constructor */}
        <div className="xl:col-span-7 space-y-4">
          <section className="rounded-3xl bg-white border border-[#DFE9E7] p-5 space-y-4">
            <h3 className="font-display font-extrabold text-base text-[#263D45]">
              1. Придумай афишу своей игры
            </h3>

            {/* Title & Slogan */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block space-y-1">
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
              <label className="block space-y-1">
                <span className="text-xs font-extrabold text-[#355059]">Короткий слоган</span>
                <input
                  type="text"
                  value={slogan}
                  onChange={(e) => {
                    setConfigInteracted(true);
                    setSlogan(e.target.value);
                    setManualPrompt(null);
                  }}
                  onBlur={() => persistPosterConfig({ slogan })}
                  placeholder="Например: Прыгай выше облаков!"
                  className="w-full min-h-[42px] px-3 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] text-sm text-[#263D45]"
                />
              </label>
            </div>

            {/* Composition */}
            <div className="space-y-1.5">
              <span className="text-xs font-extrabold text-[#355059]">Композиция кадра</span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {LESSON4_POSTER_COMPOSITIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => handleSelectOption(setCompositionId, 'composition', opt.id)}
                    className={`min-h-[40px] px-3 py-2 rounded-xl border text-left text-xs font-bold cursor-pointer transition-colors ${
                      compositionId === opt.id
                        ? 'bg-[#EAF8F6] border-[#20B5A7] text-[#116E67]'
                        : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#263D45] hover:border-[#20B5A7]/50'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Hero Pose & Emotion */}
            <div className="space-y-1.5">
              <span className="text-xs font-extrabold text-[#355059]">Поза и эмоция героя</span>
              <div className="grid grid-cols-2 gap-2">
                {LESSON4_POSTER_POSES.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => handleSelectOption(setPoseId, 'heroPose', opt.id)}
                    className={`min-h-[40px] px-3 py-2 rounded-xl border text-left text-xs font-bold cursor-pointer transition-colors ${
                      poseId === opt.id
                        ? 'bg-[#EAF8F6] border-[#20B5A7] text-[#116E67]'
                        : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#263D45] hover:border-[#20B5A7]/50'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Illustration Style */}
            <div className="space-y-1.5">
              <span className="text-xs font-extrabold text-[#355059]">Стиль графики</span>
              <div className="grid grid-cols-2 gap-2">
                {LESSON4_POSTER_STYLES.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => handleSelectOption(setStyleId, 'visualStyle', opt.id)}
                    className={`min-h-[40px] px-3 py-2 rounded-xl border text-left text-xs font-bold cursor-pointer transition-colors ${
                      styleId === opt.id
                        ? 'bg-[#EAF8F6] border-[#20B5A7] text-[#116E67]'
                        : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#263D45] hover:border-[#20B5A7]/50'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* 3D Title Style */}
            <div className="space-y-1.5">
              <span className="text-xs font-extrabold text-[#355059]">Стиль заголовка на постере</span>
              <div className="grid grid-cols-2 gap-2">
                {LESSON4_POSTER_TITLE_STYLES.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => handleSelectOption(setTitleStyleId, 'titleStyle', opt.id)}
                    className={`min-h-[40px] px-3 py-2 rounded-xl border text-left text-xs font-bold cursor-pointer transition-colors ${
                      titleStyleId === opt.id
                        ? 'bg-[#EAF8F6] border-[#20B5A7] text-[#116E67]'
                        : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#263D45] hover:border-[#20B5A7]/50'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* World Details & Custom Idea */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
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
                  className="w-full min-h-[42px] px-3 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] text-xs text-[#263D45]"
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
                  className="w-full min-h-[42px] px-3 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] text-xs text-[#263D45]"
                />
              </label>
            </div>
          </section>

          {/* Ready Editable Prompt & External Links */}
          <Lesson3SequentialStage
            subtleLocked
            testId="lesson4-poster-stage-prompt"
            unlocked={promptUnlocked}
            completed={uploadUnlocked}
            lockHint="Сначала выбери композицию, позу или стиль афиши выше — тогда откроется готовый промпт!"
          >
          <section className="rounded-3xl bg-white border border-[#DFE9E7] p-5 space-y-3">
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
              rows={6}
              className="w-full rounded-2xl border border-[#DFE9E7] bg-[#F8FBFA] p-3 text-xs leading-relaxed text-[#263D45] focus:outline-none focus:border-[#20B5A7]"
            />

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                data-testid="lesson4-copy-poster-prompt-btn"
                onClick={handleCopyPrompt}
                className="btn-game btn-game-primary min-h-[42px] px-4 py-2 text-xs inline-flex items-center gap-1.5"
              >
                {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                <span>{copied ? 'Промпт скопирован!' : 'Скопировать промпт'}</span>
              </button>
              <a
                href={GOOGLE_FLOW_URL}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setPromptActionDone(true)}
                className="min-h-[42px] px-4 py-2 rounded-xl border border-[#20B5A7]/45 bg-[#EAF8F6] hover:bg-[#D8F2EE] text-xs font-extrabold text-[#116E67] inline-flex items-center gap-1.5"
              >
                <span>Открыть Google Flow</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
              <a
                href={QWEN_URL}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setPromptActionDone(true)}
                className="min-h-[42px] px-4 py-2 rounded-xl border border-[#9679DD]/45 bg-[#FAF9FE] hover:bg-[#EFEAFB] text-xs font-extrabold text-[#4B3687] inline-flex items-center gap-1.5"
              >
                <span>Открыть Qwen</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          </section>
          </Lesson3SequentialStage>
        </div>

        {/* Right: Upload PNG & Live School Gallery Card Preview */}
        <div className="xl:col-span-5 space-y-4">
          <Lesson3SequentialStage
            subtleLocked
            testId="lesson4-poster-stage-upload"
            unlocked={uploadUnlocked}
            completed={hasPoster}
            lockHint="Сначала скопируй промпт или открой Google Flow / Qwen — тогда откроется загрузка афиши!"
          >
          <section className="rounded-3xl bg-white border border-[#DFE9E7] p-5 space-y-4">
            <h3 className="font-display font-extrabold text-base text-[#263D45]">
              3. Загрузи готовую афишу
            </h3>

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
                className="btn-game btn-game-primary min-h-[44px] px-5 py-2 text-xs inline-flex items-center gap-2 disabled:opacity-50"
              >
                <Upload className="w-4 h-4" />
                <span>{uploading ? 'Сохраняю...' : hasPoster ? 'Заменить афишу (PNG/JPG)' : 'Загрузить афишу (PNG/JPG)'}</span>
              </button>
              {hasPoster && (
                <button
                  type="button"
                  onClick={handleRemovePoster}
                  className="min-h-[44px] px-3.5 py-2 rounded-xl border border-[#F28C69]/50 bg-[#FFF2EC] text-xs font-bold text-[#9B3B1E] inline-flex items-center gap-1.5 cursor-pointer"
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

            {/* Live School Gallery Card Preview */}
            <div className="pt-2 space-y-2">
              <div className="text-xs font-extrabold text-[#5B737B]">
                Так твоя игра будет выглядеть в галерее школы:
              </div>
              <div className="rounded-3xl border border-[#DFE9E7] bg-[#F8FBFA] overflow-hidden shadow-sm">
                <div className="aspect-[4/3] bg-[#16272E] flex items-center justify-center relative overflow-hidden">
                  {posterPreviewUrl ? (
                    <img
                      src={posterPreviewUrl}
                      alt={`Афиша: ${gameTitle}`}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="flex flex-col items-center gap-2 text-white/60 p-4 text-center">
                      <ImageIcon className="w-10 h-10" />
                      <span className="text-xs font-bold">
                        Здесь появится твоя афиша
                      </span>
                    </div>
                  )}
                </div>
                <div className="p-4 space-y-2 bg-white">
                  <div className="font-display font-extrabold text-base text-[#263D45] truncate">
                    {gameTitle || 'Название твоей игры'}
                  </div>
                  {slogan && (
                    <div className="text-xs text-[#4C656C] line-clamp-2">{slogan}</div>
                  )}
                  <div className="flex items-center justify-between pt-1">
                    <span className="text-[11px] font-bold text-[#667D82]">
                      Автор: {firstNameOnly}
                    </span>
                    <span className="inline-flex items-center gap-1 px-3 py-1 rounded-xl bg-[#20B5A7] text-white text-xs font-extrabold">
                      <Play className="w-3 h-3 fill-current" />
                      <span>Поиграть</span>
                    </span>
                  </div>
                </div>
              </div>
              <p className="text-[11px] text-[#667D82]">
                В публичную галерею попадает только имя (без фамилии!). Возраст и слоган ты укажешь на финальном шаге сборки.
              </p>
            </div>
          </section>
          </Lesson3SequentialStage>
        </div>
      </div>
    </div>
  );
}
