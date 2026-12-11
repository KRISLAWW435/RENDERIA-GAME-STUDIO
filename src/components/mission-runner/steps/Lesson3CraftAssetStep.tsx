import { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Eraser,
  FolderOpen,
  Sparkles,
  Upload,
} from 'lucide-react';
import { saveAssetBlob } from '../../../storage/indexeddb';
import { saveCustomAssetToLibrary } from '../../../storage/profileAssetLibrary';
import { appendBuildEvent } from '../../../storage/projectFactory';
import {
  UNASSIGNED_PROFILE_ID,
  type LibraryCategoryId,
  type Project,
} from '../../../types/project';
import { runTechnicalImageCheck } from '../../../utils/imageTechnicalCheck';
import {
  BONUS_DIRECTION_OPTIONS,
  DECOR_DIRECTION_OPTIONS,
  PLATFORM_STYLE_OPTIONS,
  SUPPORTED_BONUS_EFFECTS,
  type SupportedBonusEffectId,
  buildLesson3BonusPrompt,
  buildLesson3DecorPrompt,
  buildLesson3PlatformPrompt,
} from '../../../utils/lesson3Prompts';
import { soundFx } from '../../../utils/soundFx';
import { AssetBlobImage, SpriteImage } from '../../common/SpriteImage';
import { WhiteBgRemoverModal } from '../../common/WhiteBgRemoverModal';
import { UnifiedAssetLibraryModal } from '../../library/UnifiedAssetLibraryModal';

export type Lesson3CraftKind = 'platform' | 'bonus' | 'decor';

interface Lesson3CraftAssetStepProps {
  project: Project;
  craftKind: Lesson3CraftKind;
  onUpdateProject: (updater: (prev: Project) => Project) => void;
}

const CRAFT_CONFIG: Record<
  Lesson3CraftKind,
  {
    stepEyebrow: string;
    heading: string;
    subtitle: string;
    libraryCategory: LibraryCategoryId;
    materialRole: 'block' | 'collectible' | 'decor';
    purpose: 'other' | 'collectible';
    uploadLabel: string;
    libraryBtnLabel: string;
  }
> = {
  platform: {
    stepEyebrow: 'Шаг 3 · Своя платформа',
    heading: 'Создай свою платформу',
    subtitle:
      'Выбери материал, сделай квадратный блок строго сбоку или возьми готовый из Библиотеки студии.',
    libraryCategory: 'platforms',
    materialRole: 'block',
    purpose: 'other',
    uploadLabel: 'Загрузить платформу PNG',
    libraryBtnLabel: 'Выбрать из библиотеки',
  },
  bonus: {
    stepEyebrow: 'Шаг 4 · Свой бонус',
    heading: 'Придумай свой бонус и его действие',
    subtitle:
      'Выбери, что предмет будет делать в игре, и загрузи чистый PNG (или возьми готовый из Библиотеки).',
    libraryCategory: 'bonuses',
    materialRole: 'collectible',
    purpose: 'collectible',
    uploadLabel: 'Загрузить бонус PNG',
    libraryBtnLabel: 'Выбрать из библиотеки',
  },
  decor: {
    stepEyebrow: 'Шаг 5 · Свой декор',
    heading: 'Создай украшение для уровня',
    subtitle:
      'Украшения оживляют мир и не мешают герою бегать или прыгать. Можно сделать своё или выбрать из Библиотеки.',
    libraryCategory: 'decorations',
    materialRole: 'decor',
    purpose: 'other',
    uploadLabel: 'Загрузить декор PNG',
    libraryBtnLabel: 'Выбрать из библиотеки',
  },
};

export function Lesson3CraftAssetStep({
  project,
  craftKind,
  onUpdateProject,
}: Lesson3CraftAssetStepProps) {
  const cfg = CRAFT_CONFIG[craftKind];
  const l3 = project.missions?.['mission-03']?.lesson3;
  const directions =
    craftKind === 'platform'
      ? PLATFORM_STYLE_OPTIONS
      : craftKind === 'bonus'
        ? BONUS_DIRECTION_OPTIONS
        : DECOR_DIRECTION_OPTIONS;

  const existingRef =
    craftKind === 'platform'
      ? l3?.customPlatformRef
      : craftKind === 'bonus'
        ? l3?.customBonusRef
        : l3?.customDecorRef;

  const existingBonusEffect: SupportedBonusEffectId =
    (existingRef &&
      (project.runnerGame.objectSettings?.[existingRef]?.effect as
        | SupportedBonusEffectId
        | undefined)) ||
    l3?.customBonusEffect ||
    'points';

  const [directionId, setDirectionId] = useState<string>(directions[0].id);
  const [customIdea, setCustomIdea] = useState<string>('');
  const [itemTitle, setItemTitle] = useState<string>(directions[0].title);
  const [bonusEffect, setBonusEffect] = useState<SupportedBonusEffectId>(existingBonusEffect);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const [lastFile, setLastFile] = useState<File | null>(null);
  const [bgModalFile, setBgModalFile] = useState<File | null>(null);
  const [libraryOpen, setLibraryOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const promptText = useMemo(() => {
    if (craftKind === 'platform') {
      return buildLesson3PlatformPrompt({
        styleId: directionId,
        customIdea,
        brief: project.gameBrief,
      });
    }
    if (craftKind === 'bonus') {
      return buildLesson3BonusPrompt({
        directionId,
        customIdea,
        brief: project.gameBrief,
      });
    }
    return buildLesson3DecorPrompt({
      directionId,
      customIdea,
      brief: project.gameBrief,
    });
  }, [craftKind, directionId, customIdea, project.gameBrief]);

  const activeBonusMeta = useMemo(
    () =>
      SUPPORTED_BONUS_EFFECTS.find((e) => e.id === bonusEffect) ??
      SUPPORTED_BONUS_EFFECTS[0],
    [bonusEffect],
  );

  const applySelectedBonusEffect = (nextEffect: SupportedBonusEffectId) => {
    soundFx.playClick();
    setBonusEffect(nextEffect);
    const meta =
      SUPPORTED_BONUS_EFFECTS.find((e) => e.id === nextEffect) ??
      SUPPORTED_BONUS_EFFECTS[0];
    if (!customIdea.trim()) {
      setDirectionId(meta.defaultDirectionId);
    }
    onUpdateProject((prev) => {
      const prevM3 = prev.missions['mission-03'] ?? {
        missionId: 'mission-03',
        status: 'in_progress' as const,
        steps: {},
      };
      const curRef = prevM3.lesson3?.customBonusRef;
      return {
        ...prev,
        runnerGame: {
          ...prev.runnerGame,
          ...(curRef
            ? {
                objectSettings: {
                  ...(prev.runnerGame.objectSettings || {}),
                  [curRef]: {
                    ...(prev.runnerGame.objectSettings?.[curRef] || {}),
                    effect: nextEffect,
                    points: meta.defaultPoints,
                    title:
                      prev.runnerGame.objectSettings?.[curRef]?.title ||
                      itemTitle.trim() ||
                      meta.title,
                  },
                },
              }
            : {}),
        },
        missions: {
          ...prev.missions,
          'mission-03': {
            ...prevM3,
            lesson3: {
              ...(prevM3.lesson3 || {}),
              customBonusEffect: nextEffect,
            },
          },
        },
      };
    });
  };

  const handleUploadFile = async (file: File, skipBgCheck = false) => {
    setBusy(true);
    setUploadError('');
    try {
      const check = await runTechnicalImageCheck(file, 'character');
      if (!skipBgCheck && !check.hasAlpha && check.passed !== false) {
        setBgModalFile(file);
        setBusy(false);
        return;
      }

      const id = `l3-${craftKind}-${Date.now()}`;
      const ref = `blob:${id}`;
      const cleanTitle =
        itemTitle.trim() ||
        customIdea.trim() ||
        directions.find((d) => d.id === directionId)?.title ||
        'Мой предмет';

      await saveAssetBlob(project.projectId, id, file, file.name);
      await saveCustomAssetToLibrary({
        ownerProfileId: project.ownerProfileId || UNASSIGNED_PROFILE_ID,
        category: cfg.libraryCategory,
        title: cleanTitle,
        tags: [
          directions.find((d) => d.id === directionId)?.title || '',
          craftKind === 'bonus' ? activeBonusMeta.title : '',
        ].filter(Boolean),
        purpose: cfg.purpose,
        materialRole: cfg.materialRole,
        blob: file,
        fileName: file.name,
        width: check.width,
        height: check.height,
        hasAlpha: check.hasAlpha,
        source: 'lesson3-wizard',
        ...(craftKind === 'platform' ? { platformStyle: directionId } : {}),
        ...(craftKind === 'bonus'
          ? {
              collectibleEffect: bonusEffect,
              collectiblePoints: activeBonusMeta.defaultPoints,
            }
          : {}),
      });

      setLastFile(file);
      const now = new Date().toISOString();

      onUpdateProject((prev) => {
        const prevM3 = prev.missions['mission-03'] ?? {
          missionId: 'mission-03',
          status: 'in_progress' as const,
          steps: {},
        };
        const nextL3 = { ...(prevM3.lesson3 || {}) };
        if (craftKind === 'platform') {
          nextL3.customPlatformAssetId = id;
          nextL3.customPlatformRef = ref;
        } else if (craftKind === 'bonus') {
          nextL3.customBonusAssetId = id;
          nextL3.customBonusRef = ref;
          nextL3.customBonusEffect = bonusEffect;
        } else {
          nextL3.customDecorAssetId = id;
          nextL3.customDecorRef = ref;
        }
        return {
          ...prev,
          runnerGame: {
            ...prev.runnerGame,
            ...(craftKind === 'bonus'
              ? {
                  objectSettings: {
                    ...(prev.runnerGame.objectSettings || {}),
                    [ref]: {
                      ...(prev.runnerGame.objectSettings?.[ref] || {}),
                      title: cleanTitle,
                      effect: bonusEffect,
                      points: activeBonusMeta.defaultPoints,
                    },
                  },
                }
              : {}),
          },
          assets: [
            ...prev.assets.filter((a) => a.assetId !== id),
            {
              assetId: id,
              fileName: file.name,
              mimeType: file.type || 'image/png',
              size: file.size,
              width: check.width,
              height: check.height,
              hasAlpha: check.hasAlpha,
              alphaRatio: check.alphaRatio,
              purpose: cfg.purpose,
              label: cleanTitle,
              userLevelMaterial: true,
              internalWorkshopOnly: false,
              materialRole: cfg.materialRole,
              createdAt: now,
            },
          ],
          buildEvents: appendBuildEvent(
            prev.buildEvents,
            `Создан свой ассет (${cleanTitle})`,
            `${check.width}×${check.height} px`,
          ),
          missions: {
            ...prev.missions,
            'mission-03': {
              ...prevM3,
              lesson3: nextL3,
            },
          },
        };
      });
      soundFx.playSuccess();
    } catch (err) {
      setUploadError(
        err instanceof Error ? err.message : 'Не удалось загрузить PNG',
      );
      soundFx.playError();
    } finally {
      setBusy(false);
    }
  };

  const handleCopyPrompt = async () => {
    try {
      await navigator.clipboard.writeText(promptText);
      setCopied(true);
      soundFx.playClick();
      setTimeout(() => setCopied(false), 2000);
    } catch {
      soundFx.playError();
    }
  };

  const renderAssetPreview = (ref: string, className: string) => {
    if (ref.startsWith('blob:')) {
      return (
        <AssetBlobImage
          projectId={project.projectId}
          assetId={ref.slice(5)}
          alt={itemTitle}
          className={className}
        />
      );
    }
    return (
      <SpriteImage
        spriteKey={ref.replace('preset:', '')}
        alt={itemTitle}
        className={className}
      />
    );
  };

  return (
    <div className="space-y-6" data-testid={`lesson3-craft-${craftKind}`}>
      {/* Header & Style / Direction Selector */}
      <div className="rounded-3xl border border-[#DFE9E7] bg-white p-5 space-y-4">
        <div className="space-y-1">
          <div className="text-xs font-extrabold uppercase tracking-wider text-[#168E86]">
            {cfg.stepEyebrow}
          </div>
          <h3 className="font-display font-extrabold text-lg text-[#263D45]">
            {cfg.heading}
          </h3>
          <p className="text-xs sm:text-sm text-[#667D82]">{cfg.subtitle}</p>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {directions.map((opt) => {
            const active = directionId === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  soundFx.playClick();
                  setDirectionId(opt.id);
                  if (!customIdea.trim()) {
                    setItemTitle(opt.title);
                  }
                }}
                className={`p-3 rounded-2xl border text-left space-y-1 cursor-pointer transition-colors ${
                  active
                    ? 'bg-[#EAF8F6] border-[#20B5A7]'
                    : 'bg-[#F8FBFA] border-[#DFE9E7] hover:border-[#20B5A7]'
                }`}
              >
                <div className="font-display font-extrabold text-xs sm:text-sm text-[#263D45]">
                  {opt.title}
                </div>
                <p className="text-[11px] text-[#667D82] leading-snug">{opt.hint}</p>
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-bold text-[#263D45] mb-1">
              Название в твоей палитре
            </label>
            <input
              type="text"
              value={itemTitle}
              onChange={(e) => setItemTitle(e.target.value)}
              placeholder="Например: Нефритовый мостик"
              className="w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] text-sm text-[#263D45]"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-[#263D45] mb-1">
              Своя деталь для промпта (по желанию)
            </label>
            <input
              type="text"
              value={customIdea}
              onChange={(e) => setCustomIdea(e.target.value)}
              placeholder="Например: со светящимся мхом или золотым ободом"
              className="w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] text-sm text-[#263D45]"
            />
          </div>
        </div>
      </div>

      {/* Bonus Effect Selector (ONLY for bonus craft, ONLY real engine behaviors) */}
      {craftKind === 'bonus' && (
        <div className="rounded-3xl border border-[#F3C54A]/80 bg-[#FFFDF4] p-5 space-y-3">
          <div>
            <div className="text-xs font-extrabold uppercase tracking-wider text-[#8A6108]">
              Что делает этот предмет в игре?
            </div>
            <p className="text-xs text-[#6E5109]">
              Каждое свойство реально работает в движке Урока 3 и в твоей готовой игре.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {SUPPORTED_BONUS_EFFECTS.map((ef) => {
              const selected = bonusEffect === ef.id;
              return (
                <button
                  key={ef.id}
                  type="button"
                  onClick={() => applySelectedBonusEffect(ef.id)}
                  className={`p-3.5 rounded-2xl border-2 text-left space-y-1 cursor-pointer transition-colors ${
                    selected
                      ? 'bg-white border-[#20B5A7] shadow-xs'
                      : 'bg-white/75 border-[#F3C54A]/40 hover:border-[#20B5A7]'
                  }`}
                >
                  <div className="font-display font-extrabold text-sm text-[#263D45]">
                    {ef.title}
                  </div>
                  <p className="text-[11px] text-[#667D82] leading-snug">{ef.description}</p>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Prompt + Upload + Live Engine Alignment Preview */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-7 rounded-3xl border border-[#DFE9E7] bg-white p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="font-display font-extrabold text-base text-[#263D45]">
              Промпт и загрузка PNG
            </div>
            <button
              type="button"
              onClick={() => void handleCopyPrompt()}
              className="min-h-[40px] px-3.5 py-1.5 rounded-xl bg-[#EAF8F6] hover:bg-[#D5F2EE] border border-[#20B5A7]/50 text-xs font-extrabold text-[#168E86] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              <span>{copied ? 'Скопирован!' : 'Скопировать промпт'}</span>
            </button>
          </div>

          <div className="rounded-2xl border border-[#DFE9E7] bg-[#F8FBFA] p-3.5 text-xs text-[#263D45] leading-relaxed select-all">
            {promptText}
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/webp,image/*"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = '';
              if (file) void handleUploadFile(file);
            }}
          />

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              disabled={busy}
              data-testid={`lesson3-upload-${craftKind}-btn`}
              onClick={() => fileInputRef.current?.click()}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-[#20B5A7] hover:bg-[#168E86] text-white font-display font-bold text-xs sm:text-sm inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Upload className="w-4 h-4" />
              <span>{existingRef ? 'Заменить PNG' : cfg.uploadLabel}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                soundFx.playClick();
                setLibraryOpen(true);
              }}
              className="min-h-[44px] px-4 py-2 rounded-xl border border-[#DFE9E7] bg-white hover:border-[#20B5A7] text-xs sm:text-sm font-bold text-[#263D45] inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FolderOpen className="w-4 h-4 text-[#168E86]" />
              <span>{cfg.libraryBtnLabel}</span>
            </button>

            {lastFile && (
              <button
                type="button"
                onClick={() => setBgModalFile(lastFile)}
                className="min-h-[44px] px-3.5 py-2 rounded-xl border border-[#F3C54A] bg-[#FFFDF4] text-xs font-bold text-[#8A6108] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Eraser className="w-4 h-4" />
                <span>Убрать белый фон</span>
              </button>
            )}
          </div>

          {uploadError && (
            <div className="p-3 rounded-xl bg-[#FFF3EF] border border-[#F28C69] text-xs font-bold text-[#B54325] flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{uploadError}</span>
            </div>
          )}
        </div>

        {/* Live Cell / Alignment Preview */}
        <div className="lg:col-span-5 rounded-3xl border border-[#DFE9E7] bg-[#F8FBFA] p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="font-display font-extrabold text-sm text-[#263D45]">
              Как выглядит на сетке уровня
            </span>
            {existingRef && (
              <span className="text-xs font-bold text-[#168E86] inline-flex items-center gap-1">
                <CheckCircle2 className="w-4 h-4" />
                <span>Готово</span>
              </span>
            )}
          </div>

          {!existingRef ? (
            <div className="h-48 rounded-2xl border border-dashed border-[#B7D1CD] bg-white flex flex-col items-center justify-center p-4 text-center gap-2">
              <Sparkles className="w-7 h-7 text-[#20B5A7]" />
              <p className="text-xs text-[#667D82]">
                Загрузи PNG или выбери из Библиотеки — здесь сразу появится живое превью в клетке 45×45 px.
              </p>
            </div>
          ) : craftKind === 'platform' ? (
            <div className="space-y-2.5">
              <div className="h-44 rounded-2xl border border-[#DFE9E7] bg-gradient-to-b from-[#EAF6FB] to-[#FFFFFF] relative flex flex-col items-center justify-center p-4">
                <div className="text-[11px] font-bold text-[#168E86] mb-1">
                  Верхняя линия опоры (ноги героя здесь)
                </div>
                <div className="w-48 border-t-2 border-dashed border-[#20B5A7] pt-0.5 flex justify-center">
                  {[0, 1, 2].map((cellIdx) => (
                    <div
                      key={cellIdx}
                      className="w-14 h-14 border border-[#20B5A7]/35 bg-white/40 flex items-center justify-center overflow-hidden"
                    >
                      {renderAssetPreview(existingRef, 'w-full h-full object-cover')}
                    </div>
                  ))}
                </div>
              </div>
              <p className="text-[11px] text-[#667D82]">
                Три блока в ряд показывают, как ровно они соединяются и как герой будет стоять сверху.
              </p>
            </div>
          ) : craftKind === 'bonus' ? (
            <div className="space-y-2.5">
              <div className="h-44 rounded-2xl border border-[#DFE9E7] bg-gradient-to-b from-[#FFFDF4] to-white flex flex-col items-center justify-center gap-2 p-4">
                <div className="w-20 h-20 rounded-2xl border border-[#F3C54A]/60 bg-white flex items-center justify-center p-2 shadow-xs">
                  {renderAssetPreview(existingRef, 'w-full h-full object-contain')}
                </div>
                <div className="text-xs font-extrabold text-[#263D45]">
                  {activeBonusMeta.title}
                </div>
              </div>
              <p className="text-[11px] text-[#667D82]">{activeBonusMeta.description}</p>
            </div>
          ) : (
            <div className="space-y-2.5">
              <div className="h-44 rounded-2xl border border-[#DFE9E7] bg-gradient-to-b from-[#EEF8F6] to-white flex flex-col items-center justify-end p-4">
                <div className="w-24 h-24 flex items-end justify-center mb-[-2px]">
                  {renderAssetPreview(existingRef, 'max-h-full max-w-full object-contain')}
                </div>
                <div className="w-48 h-4 rounded-md bg-[#4E7E4C] border-t-2 border-[#7CC46B]" />
              </div>
              <p className="text-[11px] text-[#667D82]">
                Слой декора · герой свободно пробегает сквозь этот объект и не задевает его.
              </p>
            </div>
          )}
        </div>
      </div>

      <WhiteBgRemoverModal
        isOpen={Boolean(bgModalFile)}
        sourceFile={bgModalFile}
        title="Очистка белого фона"
        onClose={() => setBgModalFile(null)}
        onApply={async (cleaned) => {
          setBgModalFile(null);
          await handleUploadFile(cleaned, true);
        }}
      />

      <UnifiedAssetLibraryModal
        isOpen={libraryOpen}
        project={project}
        initialCategory={cfg.libraryCategory}
        selectionMode
        selectionButtonLabel="Выбрать для Урока 3"
        onClose={() => setLibraryOpen(false)}
        onSelectEntry={({ ref, assetRecord, entry }) => {
          setLibraryOpen(false);
          const resolvedEffect =
            entry.collectibleEffect ||
            (craftKind === 'bonus' ? bonusEffect : undefined);
          if (resolvedEffect) {
            setBonusEffect(resolvedEffect);
          }
          setItemTitle(entry.title);
          onUpdateProject((prev) => {
            const prevM3 = prev.missions['mission-03'] ?? {
              missionId: 'mission-03',
              status: 'in_progress' as const,
              steps: {},
            };
            const nextL3 = { ...(prevM3.lesson3 || {}) };
            if (craftKind === 'platform') {
              nextL3.customPlatformRef = ref;
              nextL3.customPlatformAssetId = assetRecord?.assetId || entry.id;
            } else if (craftKind === 'bonus') {
              nextL3.customBonusRef = ref;
              nextL3.customBonusAssetId = assetRecord?.assetId || entry.id;
              nextL3.customBonusEffect = resolvedEffect || bonusEffect;
            } else {
              nextL3.customDecorRef = ref;
              nextL3.customDecorAssetId = assetRecord?.assetId || entry.id;
            }
            return {
              ...prev,
              runnerGame: {
                ...prev.runnerGame,
                ...(craftKind === 'bonus'
                  ? {
                      objectSettings: {
                        ...(prev.runnerGame.objectSettings || {}),
                        [ref]: {
                          ...(prev.runnerGame.objectSettings?.[ref] || {}),
                          title: entry.title,
                          effect: resolvedEffect || bonusEffect,
                          points:
                            entry.collectiblePoints || activeBonusMeta.defaultPoints,
                        },
                      },
                    }
                  : {}),
              },
              assets: assetRecord
                ? [
                    ...prev.assets.filter((a) => a.assetId !== assetRecord.assetId),
                    {
                      ...assetRecord,
                      userLevelMaterial: true,
                      internalWorkshopOnly: false,
                      materialRole: cfg.materialRole,
                    },
                  ]
                : prev.assets,
              missions: {
                ...prev.missions,
                'mission-03': {
                  ...prevM3,
                  lesson3: nextL3,
                },
              },
            };
          });
        }}
      />
    </div>
  );
}
