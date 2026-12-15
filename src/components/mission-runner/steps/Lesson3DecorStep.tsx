import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  Copy,
  Eraser,
  ExternalLink,
  Lightbulb,
  Sparkles,
  Upload,
} from 'lucide-react';
import {
  resolvePresetAssetDataUrl,
  resolvePresetAssetDataUrlAsync,
} from '../../../assets/starterLibrary';
import {
  restoreOriginalAssetFile,
  saveOriginalAssetBackup,
  upsertAssetRecord,
} from '../../../storage/assetOriginalBackup';
import { getAssetBlob, saveAssetBlob } from '../../../storage/indexeddb';
import { saveCustomAssetToLibrary } from '../../../storage/profileAssetLibrary';
import { appendBuildEvent } from '../../../storage/projectFactory';
import {
  UNASSIGNED_PROFILE_ID,
  type DecorPlacementMode,
  type Project,
} from '../../../types/project';
import { isJpegImageFile, runTechnicalImageCheck } from '../../../utils/imageTechnicalCheck';
import {
  DECOR_CATEGORY_OPTIONS,
  DECOR_FORMAT_OPTIONS,
  buildLesson3DecorPrompt,
  getDecorFormatSpec,
  type DecorCategoryId,
  type DecorFormatId,
} from '../../../utils/lesson3Prompts';
import { inferThemeIdFromWorld } from '../../../utils/levelEditorLibrary';
import {
  inferDefaultDecorPlacement,
  normalizeObjectSpriteFile,
} from '../../../utils/platformNormalization';
import { soundFx } from '../../../utils/soundFx';
import {
  GOOGLE_FLOW_HELP_URL,
  GOOGLE_FLOW_URL,
  PHOTOROOM_REMOVER_URL,
} from '../../common/AssetBackgroundHelp';
import { SpriteImage } from '../../common/SpriteImage';
import {
  UnifiedAssetTransformEditor,
  type UnifiedAssetTransformValue,
} from '../../common/UnifiedAssetTransformEditor';
import { WhiteBgRemoverModal } from '../../common/WhiteBgRemoverModal';
import { BonusBgRemovalComparison } from './Lesson3BonusVisuals';
import { DecorPurposeCompareCards, DecorTestMiniStage } from './Lesson3DecorVisuals';

interface Lesson3DecorStepProps {
  project: Project;
  onUpdateProject: (updater: (prev: Project) => Project) => void;
  showStepHeader?: boolean;
}

export function Lesson3DecorStep({
  project,
  onUpdateProject,
  showStepHeader = false,
}: Lesson3DecorStepProps) {
  const l3 = project.missions?.['mission-03']?.lesson3;
  const activeThemeId =
    project.runnerGame.levels[0]?.themeId ||
    inferThemeIdFromWorld(project.gameBrief.world || '');
  const ownerProfileId = project.ownerProfileId || UNASSIGNED_PROFILE_ID;
  const hasProfile = ownerProfileId !== UNASSIGNED_PROFILE_ID;

  const existingRef = l3?.customDecorRef;
  const existingAssetMeta = useMemo(
    () => project.assets.find((a) => `blob:${a.assetId}` === existingRef),
    [project.assets, existingRef],
  );
  const existingObjSettings = existingRef
    ? project.runnerGame.objectSettings?.[existingRef]
    : undefined;

  const initialCategoryId: DecorCategoryId = (() => {
    const saved = l3?.customDecorCategoryId;
    if (saved && DECOR_CATEGORY_OPTIONS.some((c) => c.id === saved)) {
      return saved as DecorCategoryId;
    }
    return DECOR_CATEGORY_OPTIONS[0].id;
  })();

  const initialCategoryMeta =
    DECOR_CATEGORY_OPTIONS.find((c) => c.id === initialCategoryId) ?? DECOR_CATEGORY_OPTIONS[0];

  const initialFormatId: DecorFormatId = (() => {
    const savedFmt = l3?.customDecorFormat;
    if (savedFmt && DECOR_FORMAT_OPTIONS.some((f) => f.id === savedFmt)) {
      return savedFmt;
    }
    return initialCategoryMeta.defaultFormat;
  })();

  const [categoryId, setCategoryId] = useState<DecorCategoryId>(initialCategoryId);
  const [formatId, setFormatId] = useState<DecorFormatId>(initialFormatId);
  const [itemTitle, setItemTitle] = useState<string>(
    l3?.customDecorTitle ||
      existingObjSettings?.title ||
      existingAssetMeta?.label ||
      initialCategoryMeta.title,
  );
  const [customIdea, setCustomIdea] = useState<string>('');
  const [titleTouched, setTitleTouched] = useState<boolean>(
    Boolean(l3?.customDecorTitle || existingObjSettings?.title),
  );

  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const [uploadWarning, setUploadWarning] = useState('');
  const [savedNotice, setSavedNotice] = useState('');
  const [lastFile, setLastFile] = useState<File | null>(null);
  const [stagedPreviewUrl, setStagedPreviewUrl] = useState('');
  const [bgModalFile, setBgModalFile] = useState<File | null>(null);
  const [transformOpen, setTransformOpen] = useState(false);
  const [revertingOriginal, setRevertingOriginal] = useState(false);

  const [resolvedExistingUrl, setResolvedExistingUrl] = useState('');
  const [heroReferenceUrl, setHeroReferenceUrl] = useState('');
  const [platformSurfaceUrl, setPlatformSurfaceUrl] = useState('');

  const fileInputRef = useRef<HTMLInputElement>(null);
  const rawUploadFileRef = useRef<File | null>(null);

  useEffect(() => {
    return () => {
      if (stagedPreviewUrl) URL.revokeObjectURL(stagedPreviewUrl);
    };
  }, [stagedPreviewUrl]);

  const firstSolidPlatformRef =
    project.runnerGame.levels[0]?.tilemap?.cells.find((c) => c.kind === 'solid')?.ref || '';
  const surfaceRef =
    project.runnerGame.levels[0]?.groundRef || firstSolidPlatformRef || 'preset:tile:forest-ground';

  useEffect(() => {
    let cancelled = false;
    const objUrls: string[] = [];
    const resolveAny = async (ref?: string): Promise<string> => {
      if (!ref) return '';
      if (ref.startsWith('blob:')) {
        const rec = await getAssetBlob(project.projectId, ref.slice(5));
        if (!rec?.blob) return '';
        const u = URL.createObjectURL(rec.blob);
        objUrls.push(u);
        return u;
      }
      if (ref.startsWith('preset:')) {
        return (await resolvePresetAssetDataUrlAsync(ref)) || resolvePresetAssetDataUrl(ref) || '';
      }
      return ref;
    };

    void (async () => {
      const [assetUrl, heroUrl, surfUrl] = await Promise.all([
        resolveAny(existingRef),
        resolveAny(project.runnerGame.character.poses.idle),
        resolveAny(surfaceRef),
      ]);
      if (cancelled) {
        objUrls.forEach((u) => URL.revokeObjectURL(u));
        return;
      }
      setResolvedExistingUrl(assetUrl);
      setHeroReferenceUrl(heroUrl);
      setPlatformSurfaceUrl(surfUrl);
    })();

    return () => {
      cancelled = true;
      objUrls.forEach((u) => URL.revokeObjectURL(u));
    };
  }, [
    project.projectId,
    project.assets.length,
    existingRef,
    project.runnerGame.character.poses.idle,
    surfaceRef,
  ]);

  const activeCategoryMeta = useMemo(
    () =>
      DECOR_CATEGORY_OPTIONS.find((c) => c.id === categoryId) ?? DECOR_CATEGORY_OPTIONS[0],
    [categoryId],
  );
  const activeFormatSpec = useMemo(() => getDecorFormatSpec(formatId), [formatId]);

  const promptText = useMemo(
    () =>
      buildLesson3DecorPrompt({
        directionId: categoryId,
        formatId,
        decorTitle: itemTitle,
        customIdea,
        brief: project.gameBrief,
      }),
    [categoryId, formatId, itemTitle, customIdea, project.gameBrief],
  );

  const syncDecorMetaToProject = useCallback(
    (patch: {
      categoryId?: DecorCategoryId;
      formatId?: DecorFormatId;
      title?: string;
    }) => {
      onUpdateProject((prev) => {
        const prevM3 = prev.missions['mission-03'] ?? {
          missionId: 'mission-03',
          status: 'in_progress' as const,
          steps: {},
        };
        const prevL3 = prevM3.lesson3 || {};
        const nextCat = patch.categoryId ?? categoryId;
        const nextFmt = patch.formatId ?? formatId;
        const nextTitle = (patch.title !== undefined ? patch.title : itemTitle).trim();
        const curRef = prevL3.customDecorRef;

        return {
          ...prev,
          ...(curRef && nextTitle
            ? {
                runnerGame: {
                  ...prev.runnerGame,
                  objectSettings: {
                    ...(prev.runnerGame.objectSettings || {}),
                    [curRef]: {
                      ...(prev.runnerGame.objectSettings?.[curRef] || {}),
                      title: nextTitle,
                    },
                  },
                },
              }
            : {}),
          missions: {
            ...prev.missions,
            'mission-03': {
              ...prevM3,
              lesson3: {
                ...prevL3,
                customDecorCategoryId: nextCat,
                customDecorFormat: nextFmt,
                ...(nextTitle ? { customDecorTitle: nextTitle } : {}),
              },
            },
          },
        };
      });
    },
    [onUpdateProject, categoryId, formatId, itemTitle],
  );

  const handleSelectCategory = (nextCatId: DecorCategoryId) => {
    soundFx.playClick();
    const cat = DECOR_CATEGORY_OPTIONS.find((c) => c.id === nextCatId) ?? DECOR_CATEGORY_OPTIONS[0];
    setCategoryId(nextCatId);
    setFormatId(cat.defaultFormat);
    let nextTitle = itemTitle;
    if (!titleTouched) {
      nextTitle = cat.title;
      setItemTitle(cat.title);
    }
    syncDecorMetaToProject({
      categoryId: nextCatId,
      formatId: cat.defaultFormat,
      title: nextTitle,
    });
  };

  const handleSelectFormat = (nextFmt: DecorFormatId) => {
    soundFx.playClick();
    setFormatId(nextFmt);
    syncDecorMetaToProject({ formatId: nextFmt });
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

  const handleUploadFile = async (file: File, skipBgCheck = false) => {
    setBusy(true);
    setUploadError('');
    setUploadWarning('');
    setSavedNotice('');
    try {
      const check = await runTechnicalImageCheck(file, 'object');
      if (
        !check.passed &&
        (isJpegImageFile(file) ||
          (check.width ?? 0) < 96 ||
          (check.height ?? 0) < 64 ||
          check.nonEmptyPixels === 0)
      ) {
        setUploadError(
          check.warnings[0] ||
            'Нужен прозрачный PNG. Картинки JPG не подходят, потому что сохраняют белый фон квадратом.',
        );
        soundFx.playError();
        setBusy(false);
        return;
      }

      if (!skipBgCheck && !check.hasAlpha) {
        setBgModalFile(file);
        setBusy(false);
        return;
      }

      if (check.warnings.length > 0) {
        setUploadWarning(check.warnings[0]);
      }

      const normObj = await normalizeObjectSpriteFile(file);
      const storedFile = normObj.file;
      const storedWidth = normObj.normalizedWidth;
      const storedHeight = normObj.normalizedHeight;
      const storedHasAlpha = normObj.hasAlpha || check.hasAlpha;

      const id = `l3-decor-${Date.now()}`;
      const ref = `blob:${id}`;
      const cleanTitle =
        itemTitle.trim() || customIdea.trim() || activeCategoryMeta.title || 'Декор';
      const defaultDecorPlacement: DecorPlacementMode = inferDefaultDecorPlacement(
        `${cleanTitle} ${activeCategoryMeta.id}`,
      );

      const rawOriginalFile = rawUploadFileRef.current || file;
      rawUploadFileRef.current = null;
      await saveAssetBlob(project.projectId, id, storedFile, storedFile.name);
      const { originalAssetId, backupRecord } = await saveOriginalAssetBackup({
        projectId: project.projectId,
        targetAssetId: id,
        originalFile: rawOriginalFile,
        label: cleanTitle,
      });

      if (hasProfile) {
        await saveCustomAssetToLibrary({
          ownerProfileId,
          category: 'decorations',
          title: cleanTitle,
          tags: [activeCategoryMeta.title, activeFormatSpec.ratio, activeThemeId].filter(Boolean),
          purpose: 'other',
          materialRole: 'decor',
          blob: storedFile,
          fileName: storedFile.name,
          width: storedWidth,
          height: storedHeight,
          hasAlpha: storedHasAlpha,
          source: 'lesson3-wizard',
          originalAssetId,
          visualScale: 1,
          visualOffsetX: 0,
          visualOffsetY: 0,
          surfaceOffsetPx: 0,
          decorPlacement: defaultDecorPlacement,
        });
      }

      setLastFile(file);
      const objUrl = URL.createObjectURL(storedFile);
      setStagedPreviewUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return objUrl;
      });
      const now = new Date().toISOString();

      onUpdateProject((prev) => {
        const prevM3 = prev.missions['mission-03'] ?? {
          missionId: 'mission-03',
          status: 'in_progress' as const,
          steps: {},
        };
        const nextAssets = upsertAssetRecord(
          [
            ...prev.assets.filter((a) => a.assetId !== id),
            {
              assetId: id,
              fileName: storedFile.name,
              mimeType: storedFile.type || 'image/png',
              size: storedFile.size,
              width: storedWidth,
              height: storedHeight,
              hasAlpha: storedHasAlpha,
              alphaRatio: check.alphaRatio,
              purpose: 'other',
              label: cleanTitle,
              userLevelMaterial: true,
              internalWorkshopOnly: false,
              materialRole: 'decor',
              originalAssetId,
              visualScale: 1,
              visualOffsetX: 0,
              visualOffsetY: 0,
              surfaceOffsetPx: 0,
              decorPlacement: defaultDecorPlacement,
              createdAt: now,
            },
          ],
          backupRecord,
        );

        return {
          ...prev,
          runnerGame: {
            ...prev.runnerGame,
            objectSettings: {
              ...(prev.runnerGame.objectSettings || {}),
              [ref]: {
                ...(prev.runnerGame.objectSettings?.[ref] || {}),
                title: cleanTitle,
                visualScale: 1,
                visualOffsetX: 0,
                visualOffsetY: 0,
                surfaceOffsetPx: 0,
                decorPlacement: defaultDecorPlacement,
              },
            },
          },
          assets: nextAssets,
          buildEvents: appendBuildEvent(
            prev.buildEvents,
            `Создан свой декор (${cleanTitle})`,
            `${activeFormatSpec.ratio} · ${storedWidth}×${storedHeight} px`,
          ),
          missions: {
            ...prev.missions,
            'mission-03': {
              ...prevM3,
              lesson3: {
                ...(prevM3.lesson3 || {}),
                customDecorAssetId: id,
                customDecorRef: ref,
                customDecorCategoryId: categoryId,
                customDecorFormat: formatId,
                customDecorTitle: cleanTitle,
              },
            },
          },
        };
      });

      setSavedNotice(
        `Декор «${cleanTitle}» загружен! Теперь проверь его на сетке уровня в части 4.`,
      );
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

  const activeDecorPlacement: DecorPlacementMode =
    (existingRef ? project.runnerGame.objectSettings?.[existingRef]?.decorPlacement : undefined) ??
    existingAssetMeta?.decorPlacement ??
    inferDefaultDecorPlacement(`${itemTitle} ${categoryId}`);

  const currentTransformValue: UnifiedAssetTransformValue = {
    visualScale:
      (existingRef ? project.runnerGame.objectSettings?.[existingRef]?.visualScale : undefined) ??
      existingAssetMeta?.visualScale ??
      1,
    visualOffsetX:
      (existingRef ? project.runnerGame.objectSettings?.[existingRef]?.visualOffsetX : undefined) ??
      existingAssetMeta?.visualOffsetX ??
      0,
    visualOffsetY:
      (existingRef ? project.runnerGame.objectSettings?.[existingRef]?.visualOffsetY : undefined) ??
      existingAssetMeta?.visualOffsetY ??
      0,
    surfaceOffsetPx:
      (existingRef ? project.runnerGame.objectSettings?.[existingRef]?.surfaceOffsetPx : undefined) ??
      existingAssetMeta?.surfaceOffsetPx ??
      0,
    decorPlacement: activeDecorPlacement,
  };

  const handleTransformChange = (next: UnifiedAssetTransformValue) => {
    if (!existingRef) return;
    onUpdateProject((prev) => ({
      ...prev,
      assets: prev.assets.map((a) =>
        `blob:${a.assetId}` === existingRef
          ? {
              ...a,
              visualScale: next.visualScale,
              visualOffsetX: next.visualOffsetX,
              visualOffsetY: next.visualOffsetY,
              surfaceOffsetPx: next.surfaceOffsetPx,
              ...(next.decorPlacement ? { decorPlacement: next.decorPlacement } : {}),
            }
          : a,
      ),
      runnerGame: {
        ...prev.runnerGame,
        objectSettings: {
          ...(prev.runnerGame.objectSettings || {}),
          [existingRef]: {
            ...(prev.runnerGame.objectSettings?.[existingRef] || {}),
            title:
              prev.runnerGame.objectSettings?.[existingRef]?.title ||
              itemTitle.trim() ||
              existingAssetMeta?.label ||
              'Декор',
            visualScale: next.visualScale,
            visualOffsetX: next.visualOffsetX,
            visualOffsetY: next.visualOffsetY,
            surfaceOffsetPx: next.surfaceOffsetPx,
            ...(next.decorPlacement ? { decorPlacement: next.decorPlacement } : {}),
          },
        },
        ...(next.decorPlacement
          ? {
              levels: prev.runnerGame.levels.map((lvl) =>
                lvl.tilemap
                  ? {
                      ...lvl,
                      tilemap: {
                        ...lvl.tilemap,
                        decorCells: (lvl.tilemap.decorCells ?? []).map((dc) =>
                          dc.ref === existingRef
                            ? { ...dc, decorPlacement: next.decorPlacement }
                            : dc,
                        ),
                      },
                    }
                  : lvl,
              ),
            }
          : {}),
      },
    }));
  };

  const canRevertOriginal = Boolean(existingRef && existingAssetMeta?.originalAssetId);

  const handleRevertOriginal = async () => {
    if (!existingRef || !existingAssetMeta?.originalAssetId) return;
    setRevertingOriginal(true);
    setUploadError('');
    try {
      const targetId = existingRef.startsWith('blob:')
        ? existingRef.slice(5)
        : existingAssetMeta.assetId;
      const restored = await restoreOriginalAssetFile({
        projectId: project.projectId,
        originalAssetId: existingAssetMeta.originalAssetId,
        fallbackAssetId: targetId,
      });
      if (!restored) return;
      const check = await runTechnicalImageCheck(restored, 'object');
      await saveAssetBlob(project.projectId, targetId, restored, restored.name);
      const nextUrl = URL.createObjectURL(restored);
      setStagedPreviewUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return nextUrl;
      });
      setLastFile(restored);
      onUpdateProject((prev) => ({
        ...prev,
        assets: prev.assets.map((a) =>
          a.assetId === targetId
            ? {
                ...a,
                fileName: restored.name,
                size: restored.size,
                width: check.width ?? a.width,
                height: check.height ?? a.height,
                hasAlpha: check.hasAlpha,
                visualScale: 1,
                visualOffsetX: 0,
                visualOffsetY: 0,
                surfaceOffsetPx: 0,
              }
            : a,
        ),
      }));
      soundFx.playSuccess();
    } finally {
      setRevertingOriginal(false);
    }
  };

  const activePreviewImg = stagedPreviewUrl || resolvedExistingUrl;

  return (
    <div className="space-y-6" data-testid="lesson3-craft-decor">
      {showStepHeader && (
        <div className="rounded-3xl border border-[#DFE9E7] bg-white p-5 sm:p-6 space-y-2">
          <div className="text-sm font-extrabold uppercase tracking-wider text-[#168E86]">
            Урок 3 · Шаг 5
          </div>
          <h2 className="font-display font-extrabold text-[26px] sm:text-[30px] text-[#263D45] leading-tight">
            5. Укрась мир своим декором
          </h2>
          <p className="text-base text-[#4C656C] leading-relaxed">
            Придумай красивую деталь окружения для своего мира, сгенерируй прозрачный PNG в нужном
            формате и проверь его прямо на сетке уровня.
          </p>
        </div>
      )}

      {/* PART 1: Purpose of Decor + Visual Comparison */}
      <DecorPurposeCompareCards />

      {/* PART 2: Visual Inspiration Gallery (7 categories, inspiration only) */}
      <section
        data-testid="lesson3-decor-part2-gallery"
        className="rounded-3xl border border-[#DFE9E7] bg-white p-5 sm:p-6 space-y-4"
      >
        <div className="space-y-1">
          <div className="text-sm font-extrabold text-[#168E86]">
            Часть 2 · Галерея примеров для вдохновения
          </div>
          <h3 className="font-display font-extrabold text-xl text-[#263D45]">
            Какой элемент декора ты хочешь создать для своего мира?
          </h3>
          <p className="text-[15px] text-[#4C656C] leading-snug">
            Посмотри идеи разных украшений — нажми на любую категорию, чтобы настроить промпт и
            подходящий формат изображения.
          </p>
        </div>

        <div className="p-3.5 rounded-2xl bg-[#F4F8F7] border border-[#DFE9E7] text-sm text-[#263D45] flex items-start gap-2.5">
          <Lightbulb className="w-4 h-4 text-[#168E86] shrink-0 mt-0.5" />
          <div className="leading-snug">
            <strong>Только примеры для вдохновения:</strong> эти картинки не подставляются в уровень
            как готовые объекты — они помогают придумать собственный дизайн, который ты создашь в
            следующем блоке.
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
          {DECOR_CATEGORY_OPTIONS.map((cat) => {
            const active = categoryId === cat.id;
            const catFmt = getDecorFormatSpec(cat.defaultFormat);
            const recommendedForWorld = cat.recommendedThemes.includes(activeThemeId);
            return (
              <button
                key={cat.id}
                type="button"
                data-testid={`decor-inspiration-${cat.id}`}
                onClick={() => handleSelectCategory(cat.id)}
                className={`p-3.5 rounded-2xl border-2 text-left flex flex-col justify-between gap-2.5 cursor-pointer transition-all ${
                  active
                    ? 'bg-[#EAF8F6] border-[#20B5A7] shadow-xs'
                    : 'bg-[#F8FBFA] border-[#DFE9E7] hover:border-[#20B5A7]'
                }`}
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="w-full h-28 rounded-xl bg-white border border-[#DFE9E7] overflow-hidden flex items-center justify-center p-1.5">
                      <SpriteImage
                        spriteKey={cat.inspireSpriteKey}
                        alt={`Пример: ${cat.title}`}
                        className="w-full h-full object-contain"
                      />
                    </div>
                  </div>
                  <div className="space-y-0.5">
                    <div className="font-display font-extrabold text-[16px] text-[#263D45] leading-snug">
                      {cat.title}
                    </div>
                    <p className="text-xs sm:text-sm text-[#667D82] leading-snug">{cat.hint}</p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-1.5 pt-1 border-t border-[#DFE9E7]/80">
                  <span className="text-xs font-bold text-[#168E86]">
                    Формат {catFmt.ratio}
                  </span>
                  {recommendedForWorld && (
                    <span className="px-2 py-0.5 rounded-md bg-[#FFFDF4] border border-[#F3C54A]/80 text-[11px] font-bold text-[#8A6108]">
                      К миру
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* PART 3: Adaptive Format, Prompt & PNG Upload */}
      <section
        data-testid="lesson3-decor-part3-create"
        className="rounded-3xl border border-[#DFE9E7] bg-white p-5 sm:p-6 space-y-5"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="text-sm font-extrabold text-[#168E86]">
              Часть 3 · Создание изображения
            </div>
            <h3 className="font-display font-extrabold text-xl text-[#263D45]">
              Выбери формат, сгенерируй декор и загрузи прозрачный PNG
            </h3>
          </div>
          <div className="px-3.5 py-1.5 rounded-xl bg-[#EAF8F6] border border-[#20B5A7]/45 text-sm font-extrabold text-[#135954]">
            Формат: {activeFormatSpec.title}
          </div>
        </div>

        {/* Adaptive Format Selector (1:1 small, 3:4 tall, 16:9 wide) */}
        <div className="space-y-2">
          <div className="text-sm font-bold text-[#263D45]">
            Формат зависит от формы твоего предмета:
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {DECOR_FORMAT_OPTIONS.map((fmt) => {
              const selected = formatId === fmt.id;
              const isCategoryDefault = activeCategoryMeta.defaultFormat === fmt.id;
              return (
                <button
                  key={fmt.id}
                  type="button"
                  data-testid={`decor-format-${fmt.id}`}
                  onClick={() => handleSelectFormat(fmt.id)}
                  className={`p-3.5 rounded-2xl border-2 text-left flex items-center gap-3 cursor-pointer transition-all ${
                    selected
                      ? 'bg-[#EAF8F6] border-[#20B5A7] shadow-xs'
                      : 'bg-[#F8FBFA] border-[#DFE9E7] hover:border-[#20B5A7]'
                  }`}
                >
                  <div className="w-12 h-12 rounded-xl bg-white border border-[#DFE9E7] flex items-center justify-center shrink-0 p-1.5">
                    <div
                      className={`border-2 rounded-md ${
                        selected
                          ? 'border-[#20B5A7] bg-[#EAF8F6]'
                          : 'border-[#94A3B8] bg-[#F1F5F9]'
                      } ${
                        fmt.id === 'square'
                          ? 'w-7 h-7'
                          : fmt.id === 'vertical'
                            ? 'w-5 h-8'
                            : 'w-9 h-5'
                      }`}
                    />
                  </div>
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-display font-extrabold text-[15px] text-[#263D45]">
                        {fmt.title}
                      </span>
                      {isCategoryDefault && (
                        <span className="px-1.5 py-0.5 rounded bg-[#EAF8F6] text-[11px] font-bold text-[#168E86]">
                          Подходит лучше
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-[#667D82] leading-snug">{fmt.hint}</p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Inputs */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label className="block text-sm font-bold text-[#263D45] mb-1.5">
              Название декора
            </label>
            <input
              type="text"
              value={itemTitle}
              onChange={(e) => {
                setTitleTouched(true);
                setItemTitle(e.target.value);
              }}
              onBlur={() => syncDecorMetaToProject({ title: itemTitle })}
              placeholder="Например: Светящийся фонарь"
              className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] text-[15px] text-[#263D45]"
            />
          </div>
          <div>
            <label className="block text-sm font-bold text-[#263D45] mb-1.5">
              Своё описание деталей (по желанию)
            </label>
            <input
              type="text"
              value={customIdea}
              onChange={(e) => setCustomIdea(e.target.value)}
              placeholder="Например: со светящимся мхом, резным узором и мягким светом"
              className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] text-[15px] text-[#263D45]"
            />
          </div>
        </div>

        {/* Prompt box */}
        <div className="rounded-2xl border border-[#DFE9E7] bg-[#F8FBFA] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-display font-extrabold text-base text-[#263D45]">
              Готовый промпт для генератора изображений
            </span>
            <button
              type="button"
              onClick={() => void handleCopyPrompt()}
              className="min-h-[40px] px-4 py-1.5 rounded-xl bg-[#EAF8F6] hover:bg-[#D5F2EE] border border-[#20B5A7]/50 text-sm font-extrabold text-[#168E86] inline-flex items-center gap-1.5 cursor-pointer"
            >
              {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              <span>{copied ? 'Промпт скопирован!' : 'Скопировать промпт'}</span>
            </button>
          </div>
          <div
            data-testid="lesson3-decor-prompt-text"
            className="rounded-xl border border-[#DFE9E7] bg-white p-3.5 text-[15px] text-[#263D45] leading-relaxed select-all"
          >
            {promptText}
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <a
              href={GOOGLE_FLOW_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[42px] px-4 py-2 rounded-xl bg-[#9679DD] hover:bg-[#7E5FD1] text-white text-sm font-extrabold inline-flex items-center gap-2"
            >
              <span>Создать изображение в Google Flow</span>
              <ExternalLink className="w-4 h-4" />
            </a>
            <a
              href={PHOTOROOM_REMOVER_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[42px] px-4 py-2 rounded-xl bg-[#20B5A7] hover:bg-[#168E86] text-white text-sm font-extrabold inline-flex items-center gap-2"
            >
              <span>Удалить фон в PhotoRoom</span>
              <ExternalLink className="w-4 h-4" />
            </a>
          </div>
        </div>

        {/* 4-step workflow + Before/After white-bg removal comparison */}
        <div className="rounded-2xl border border-[#9679DD]/35 bg-[#F7F4FD] p-4 sm:p-5 space-y-4">
          <div className="space-y-2">
            <div className="font-display font-extrabold text-base text-[#263D45]">
              Как сделать чистый прозрачный PNG за 4 шага:
            </div>
            <ol className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-sm text-[#263D45]">
              {[
                `1. Скопируй промпт и выбери формат ${activeFormatSpec.ratio} в Google Flow.`,
                '2. Проверь, что весь объект поместился целиком без обрезанных краёв.',
                '3. Удали белый фон в PhotoRoom (появится клеточка).',
                '4. Скачай прозрачный PNG и загрузи его кнопкой ниже.',
              ].map((stepText, idx) => (
                <li
                  key={idx}
                  className="rounded-xl bg-white border border-[#DFE9E7] p-3 leading-snug font-medium"
                >
                  {stepText}
                </li>
              ))}
            </ol>
          </div>

          <BonusBgRemovalComparison previewSrc={activePreviewImg} objectLabel="декор" />

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-sm text-[#4C656C]">
            <span>
              <strong>Возрастные ограничения:</strong> сервисы Google Flow могут иметь ограничения
              по возрасту — попроси учителя или родителей помочь с входом, если нужно.
            </span>
            <a
              href={GOOGLE_FLOW_HELP_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="font-bold text-[#6E52B8] hover:underline inline-flex items-center gap-1"
            >
              <span>Справка Google Flow</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        </div>

        {/* Upload + Current Decor Preview */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          <div className="lg:col-span-7 rounded-2xl border border-[#DFE9E7] bg-[#F8FBFA] p-4 sm:p-5 flex flex-col justify-between gap-4">
            <div className="space-y-1.5">
              <div className="font-display font-extrabold text-[17px] text-[#263D45]">
                Загрузи свой прозрачный PNG декора
              </div>
              <p className="text-[15px] text-[#4C656C] leading-snug">
                Мы автоматически проверим прозрачность, обрежем лишние пустые поля и поставим объект
                на слой декора без столкновений.
              </p>
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/webp,image/*"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (file) {
                  rawUploadFileRef.current = file;
                  void handleUploadFile(file);
                }
              }}
            />

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                disabled={busy}
                data-testid="lesson3-upload-decor-btn"
                onClick={() => fileInputRef.current?.click()}
                className="min-h-[46px] px-5 py-2.5 rounded-xl bg-[#20B5A7] hover:bg-[#168E86] text-white font-display font-extrabold text-[15px] inline-flex items-center gap-2 cursor-pointer"
              >
                <Upload className="w-4 h-4" />
                <span>{existingRef ? 'Заменить PNG' : 'Загрузить декор PNG'}</span>
              </button>

              {lastFile && (
                <button
                  type="button"
                  onClick={() => setBgModalFile(lastFile)}
                  className="min-h-[44px] px-4 py-2 rounded-xl border border-[#F3C54A] bg-[#FFFDF4] text-sm font-bold text-[#8A6108] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Eraser className="w-4 h-4" />
                  <span>Убрать белый фон</span>
                </button>
              )}

              {canRevertOriginal && (
                <button
                  type="button"
                  disabled={revertingOriginal}
                  onClick={() => void handleRevertOriginal()}
                  className="min-h-[44px] px-4 py-2 rounded-xl border border-[#DFE9E7] bg-white hover:border-[#20B5A7] text-sm font-bold text-[#263D45] cursor-pointer"
                >
                  {revertingOriginal ? 'Возвращаем...' : 'Вернуть исходник'}
                </button>
              )}
            </div>

            {uploadError && (
              <div className="p-3 rounded-xl bg-[#FFF3EF] border border-[#F28C69] text-sm font-bold text-[#B54325] flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{uploadError}</span>
              </div>
            )}

            {uploadWarning && !uploadError && (
              <div className="p-3 rounded-xl bg-[#FFFDF4] border border-[#F3C54A] text-sm font-semibold text-[#8A6108] flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{uploadWarning}</span>
              </div>
            )}

            {savedNotice && !uploadError && (
              <div className="p-3 rounded-xl bg-[#EAF8F6] border border-[#20B5A7]/50 text-sm font-bold text-[#135954] flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{savedNotice}</span>
              </div>
            )}
          </div>

          <div className="lg:col-span-5 rounded-2xl border border-[#DFE9E7] bg-[#F8FBFA] p-4 sm:p-5 flex flex-col justify-between gap-3">
            <div className="flex items-center justify-between gap-2">
              <span className="font-display font-extrabold text-[17px] text-[#263D45]">
                Твой созданный декор
              </span>
              {existingRef && (
                <span className="text-sm font-bold text-[#168E86] inline-flex items-center gap-1">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Готово</span>
                </span>
              )}
            </div>

            {!activePreviewImg ? (
              <div className="h-44 rounded-xl border border-dashed border-[#B7D1CD] bg-white flex flex-col items-center justify-center p-4 text-center gap-2">
                <Sparkles className="w-7 h-7 text-[#20B5A7]" />
                <p className="text-sm text-[#667D82]">
                  Загрузи свой прозрачный PNG — украшение сразу появится здесь.
                </p>
              </div>
            ) : (
              <div className="h-44 rounded-xl border border-[#DFE9E7] bg-gradient-to-b from-[#EEF8F6] to-white flex flex-col items-center justify-end gap-2 p-3">
                <div className="w-28 h-24 flex items-end justify-center mb-[-4px]">
                  <img
                    src={activePreviewImg}
                    alt={itemTitle || 'Декор'}
                    className="max-h-full max-w-full object-contain"
                  />
                </div>
                <div className="w-48 h-3 rounded bg-[#4E7E4C] border-t-2 border-[#7CC46B]" />
                <div className="text-xs font-extrabold text-[#263D45] text-center truncate max-w-full">
                  {itemTitle || activeCategoryMeta.title} · Слой декора
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Collapsible Size & Alignment Transform Editor */}
        {activePreviewImg && (
          <div className="rounded-2xl border border-[#DFE9E7] bg-[#F8FBFA] overflow-hidden">
            <button
              type="button"
              onClick={() => setTransformOpen((v) => !v)}
              className="w-full px-4 py-3 flex items-center justify-between text-left text-sm font-bold text-[#263D45] hover:bg-[#F0F7F6] cursor-pointer"
            >
              <span>Тонкая настройка размера и точки привязки декора (по желанию)</span>
              <ChevronDown
                className={`w-4 h-4 text-[#168E86] transition-transform ${transformOpen ? 'rotate-180' : ''}`}
              />
            </button>
            {transformOpen && (
              <div className="p-4 pt-1 border-t border-[#DFE9E7]">
                <UnifiedAssetTransformEditor
                  mode="decor"
                  title="Размер и положение декора на сетке"
                  imageSrc={activePreviewImg}
                  imageAlt={itemTitle || 'Декор'}
                  heroReferenceSrc={heroReferenceUrl || undefined}
                  platformSurfaceSrc={platformSurfaceUrl || undefined}
                  value={currentTransformValue}
                  onChange={handleTransformChange}
                  canRevertOriginal={canRevertOriginal}
                  onRevertOriginal={() => void handleRevertOriginal()}
                  revertingOriginal={revertingOriginal}
                />
              </div>
            )}
          </div>
        )}
      </section>

      {/* PART 4: Real Level Grid Check */}
      <DecorTestMiniStage
        project={project}
        decorRef={existingRef}
        decorTitle={itemTitle || activeCategoryMeta.title}
        decorPlacement={activeDecorPlacement}
        onChangeDecorPlacement={(placement) => {
          handleTransformChange({
            ...currentTransformValue,
            decorPlacement: placement,
          });
        }}
        onTestedOnGrid={() => {
          onUpdateProject((prev) => {
            const prevM3 = prev.missions['mission-03'] ?? {
              missionId: 'mission-03',
              status: 'in_progress' as const,
              steps: {},
            };
            if (prevM3.lesson3?.customDecorTestedInGrid) return prev;
            return {
              ...prev,
              missions: {
                ...prev.missions,
                'mission-03': {
                  ...prevM3,
                  lesson3: {
                    ...(prevM3.lesson3 || {}),
                    customDecorTestedInGrid: true,
                  },
                },
              },
            };
          });
        }}
      />

      {/* White Background Remover Modal */}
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
    </div>
  );
}
