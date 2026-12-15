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
  DECOR_PLACEMENT_OPTIONS,
  buildLesson3DecorPrompt,
  getDecorFormatSpec,
  type DecorCategoryId,
  type DecorFormatId,
} from '../../../utils/lesson3Prompts';
import { resolveEffectiveHeroConfig } from '../../../utils/heroConfig';
import { inferThemeIdFromWorld } from '../../../utils/levelEditorLibrary';
import {
  computeSmartDefaultDecorScale,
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
import {
  DecorFormatVisualFrame,
  DecorPlacementSelector,
  DecorPurposeCompareCards,
  DecorTestMiniStage,
} from './Lesson3DecorVisuals';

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

  const initialPlacement: DecorPlacementMode = (() => {
    const fromSettings = existingObjSettings?.decorPlacement;
    if (fromSettings && DECOR_PLACEMENT_OPTIONS.some((p) => p.id === fromSettings)) {
      return fromSettings;
    }
    const fromAsset = existingAssetMeta?.decorPlacement;
    if (fromAsset && DECOR_PLACEMENT_OPTIONS.some((p) => p.id === fromAsset)) {
      return fromAsset;
    }
    const fromL3 = l3?.customDecorPlacement;
    if (fromL3 && DECOR_PLACEMENT_OPTIONS.some((p) => p.id === fromL3)) {
      return fromL3;
    }
    return initialCategoryMeta.recommendedPlacement;
  })();

  const initialTitle =
    l3?.customDecorTitle ||
    existingObjSettings?.title ||
    existingAssetMeta?.label ||
    initialCategoryMeta.title;

  const [categoryId, setCategoryId] = useState<DecorCategoryId>(initialCategoryId);
  const [formatId, setFormatId] = useState<DecorFormatId>(initialFormatId);
  const [decorPlacement, setDecorPlacement] = useState<DecorPlacementMode>(initialPlacement);
  const [itemTitle, setItemTitle] = useState<string>(initialTitle);
  const [customIdea, setCustomIdea] = useState<string>('');
  const [titleTouched, setTitleTouched] = useState<boolean>(
    Boolean(
      (l3?.customDecorTitle || existingObjSettings?.title) &&
        !DECOR_CATEGORY_OPTIONS.some(
          (c) => c.title === (l3?.customDecorTitle || existingObjSettings?.title),
        ),
    ),
  );

  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const [uploadWarning, setUploadWarning] = useState('');
  const [savedNotice, setSavedNotice] = useState('');
  const [lastFile, setLastFile] = useState<File | null>(null);
  const [stagedPreviewUrl, setStagedPreviewUrl] = useState('');
  const [bgModalFile, setBgModalFile] = useState<File | null>(null);
  const [transformOpen, setTransformOpen] = useState(() => Boolean(existingRef));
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
        placement: decorPlacement,
        decorTitle: itemTitle,
        customIdea,
        brief: project.gameBrief,
      }),
    [categoryId, formatId, decorPlacement, itemTitle, customIdea, project.gameBrief],
  );

  const syncDecorMetaToProject = useCallback(
    (patch: {
      categoryId?: DecorCategoryId;
      formatId?: DecorFormatId;
      placement?: DecorPlacementMode;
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
        const nextPlacement = patch.placement ?? decorPlacement;
        const nextTitle = (patch.title !== undefined ? patch.title : itemTitle).trim();
        const curRef = prevL3.customDecorRef;

        return {
          ...prev,
          ...(curRef
            ? {
                assets: prev.assets.map((a) =>
                  `blob:${a.assetId}` === curRef
                    ? {
                        ...a,
                        ...(nextTitle ? { label: nextTitle } : {}),
                        decorPlacement: nextPlacement,
                      }
                    : a,
                ),
                runnerGame: {
                  ...prev.runnerGame,
                  objectSettings: {
                    ...(prev.runnerGame.objectSettings || {}),
                    [curRef]: {
                      ...(prev.runnerGame.objectSettings?.[curRef] || {}),
                      ...(nextTitle ? { title: nextTitle } : {}),
                      decorPlacement: nextPlacement,
                    },
                  },
                  levels: prev.runnerGame.levels.map((lvl) =>
                    lvl.tilemap
                      ? {
                          ...lvl,
                          tilemap: {
                            ...lvl.tilemap,
                            decorCells: (lvl.tilemap.decorCells ?? []).map((dc) =>
                              dc.ref === curRef
                                ? { ...dc, decorPlacement: nextPlacement }
                                : dc,
                            ),
                          },
                        }
                      : lvl,
                  ),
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
                customDecorPlacement: nextPlacement,
                ...(nextTitle ? { customDecorTitle: nextTitle } : {}),
              },
            },
          },
        };
      });
    },
    [onUpdateProject, categoryId, formatId, decorPlacement, itemTitle],
  );

  const handleSelectCategory = (nextCatId: DecorCategoryId) => {
    soundFx.playClick();
    const cat = DECOR_CATEGORY_OPTIONS.find((c) => c.id === nextCatId) ?? DECOR_CATEGORY_OPTIONS[0];
    setCategoryId(nextCatId);
    setFormatId(cat.defaultFormat);
    setDecorPlacement(cat.recommendedPlacement);
    let nextTitle = itemTitle;
    if (!titleTouched || DECOR_CATEGORY_OPTIONS.some((c) => c.title === itemTitle.trim())) {
      nextTitle = cat.title;
      setItemTitle(cat.title);
      setTitleTouched(false);
    }
    syncDecorMetaToProject({
      categoryId: nextCatId,
      formatId: cat.defaultFormat,
      placement: cat.recommendedPlacement,
      title: nextTitle,
    });
  };

  const handleSelectFormat = (nextFmt: DecorFormatId) => {
    soundFx.playClick();
    setFormatId(nextFmt);
    syncDecorMetaToProject({ formatId: nextFmt });
  };

  const handleSelectPlacement = (nextPlacement: DecorPlacementMode) => {
    setDecorPlacement(nextPlacement);
    syncDecorMetaToProject({ placement: nextPlacement });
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

      const normObj = await normalizeObjectSpriteFile(file, 768);
      const storedFile = normObj.file;
      const storedWidth = normObj.normalizedWidth;
      const storedHeight = normObj.normalizedHeight;
      const storedHasAlpha = normObj.hasAlpha || check.hasAlpha;
      const initialVisualScale = computeSmartDefaultDecorScale(
        storedWidth,
        storedHeight,
        formatId,
      );

      const id = `l3-decor-${Date.now()}`;
      const ref = `blob:${id}`;
      const cleanTitle =
        itemTitle.trim() || customIdea.trim() || activeCategoryMeta.title || 'Декор';
      const chosenPlacement: DecorPlacementMode = decorPlacement;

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
          visualScale: initialVisualScale,
          visualOffsetX: 0,
          visualOffsetY: 0,
          surfaceOffsetPx: 0,
          decorPlacement: chosenPlacement,
        });
      }

      setLastFile(file);
      setTransformOpen(true);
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
              visualScale: initialVisualScale,
              visualOffsetX: 0,
              visualOffsetY: 0,
              surfaceOffsetPx: 0,
              decorPlacement: chosenPlacement,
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
                visualScale: initialVisualScale,
                visualOffsetX: 0,
                visualOffsetY: 0,
                surfaceOffsetPx: 0,
                decorPlacement: chosenPlacement,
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
                customDecorPlacement: chosenPlacement,
                customDecorTitle: cleanTitle,
              },
            },
          },
        };
      });

      setSavedNotice(
        `Декор «${cleanTitle}» загружен! Настрой размер на сетке или проверь его в части 4.`,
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
    decorPlacement,
  };

  const handleTransformChange = (next: UnifiedAssetTransformValue) => {
    if (next.decorPlacement && next.decorPlacement !== decorPlacement) {
      setDecorPlacement(next.decorPlacement);
    }
    if (!existingRef) return;
    onUpdateProject((prev) => {
      const prevM3 = prev.missions['mission-03'] ?? {
        missionId: 'mission-03',
        status: 'in_progress' as const,
        steps: {},
      };
      return {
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
        ...(next.decorPlacement
          ? {
              missions: {
                ...prev.missions,
                'mission-03': {
                  ...prevM3,
                  lesson3: {
                    ...(prevM3.lesson3 || {}),
                    customDecorPlacement: next.decorPlacement,
                  },
                },
              },
            }
          : {}),
      };
    });
  };

  const resolvedHeroMetrics = useMemo(() => {
    const heroGp = resolveEffectiveHeroConfig(project, 0);
    const charCfg = project.runnerGame.character;
    return {
      scale: charCfg.scale ?? 1,
      widthCells: heroGp.widthCells,
      heightCells: heroGp.heightCells,
      baselineOffset: charCfg.baselineOffset ?? charCfg.spriteSettings?.offsetY ?? 0,
      stateScale: charCfg.spriteSettings?.perStateMeta?.idle?.scale ?? 1,
    };
  }, [project]);

  const recommendedDecorScale = useMemo(() => {
    if (existingAssetMeta?.width && existingAssetMeta?.height) {
      return computeSmartDefaultDecorScale(
        existingAssetMeta.width,
        existingAssetMeta.height,
        formatId,
      );
    }
    return formatId === 'horizontal' ? 3.2 : formatId === 'vertical' ? 2.4 : 1;
  }, [existingAssetMeta?.width, existingAssetMeta?.height, formatId]);

  const handleResetTransform = () => {
    handleTransformChange({
      visualScale: recommendedDecorScale,
      visualOffsetX: 0,
      visualOffsetY: 0,
      surfaceOffsetPx: 0,
      decorPlacement,
    });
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
          <div className="text-sm font-extrabold uppercase tracking-wider text-[#137972]">
            Урок 3 · Шаг 5
          </div>
          <h2 className="font-display font-extrabold text-[26px] sm:text-[30px] text-[#1E2E35] leading-tight">
            5. Укрась мир своим декором
          </h2>
          <p className="text-base text-[#384E57] leading-relaxed">
            Выбери идею, формат и способ размещения, создай прозрачный PNG и проверь его на сетке
            уровня.
          </p>
        </div>
      )}

      {/* PART 1: Single high-contrast explanation + Interactive Decor vs Obstacle Compare */}
      <DecorPurposeCompareCards heroReferenceUrl={heroReferenceUrl || undefined} />

      {/* PART 2: Visual Inspiration Gallery (7 categories, inspiration only) */}
      <section
        data-testid="lesson3-decor-part2-gallery"
        className="rounded-3xl border border-[#DFE9E7] bg-white p-5 sm:p-6 space-y-4"
      >
        <div className="space-y-1">
          <div className="text-sm font-extrabold text-[#137972]">
            Часть 2 · Галерея примеров для вдохновения
          </div>
          <h3 className="font-display font-extrabold text-xl text-[#1E2E35]">
            Какой элемент декора ты хочешь создать для своего мира?
          </h3>
          <p className="text-[15px] text-[#384E57] leading-snug">
            Выбери категорию — сразу обновятся рекомендуемый формат, способ размещения и готовый
            промпт.
          </p>
        </div>

        <div className="p-3.5 rounded-2xl bg-[#F4F8F7] border border-[#DFE9E7] text-sm text-[#1E2E35] flex items-start gap-2.5">
          <Lightbulb className="w-4 h-4 text-[#137972] shrink-0 mt-0.5" />
          <div className="leading-snug">
            <strong>Только для вдохновения:</strong> эти иллюстрации помогают придумать идею, но не
            подставляются в уровень как готовые объекты — свой декор ты создашь сам.
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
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
                className={`p-3.5 rounded-2xl border-2 text-left flex flex-col justify-between gap-2.5 cursor-pointer transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#20B5A7] ${
                  active
                    ? 'bg-[#EAF8F6] border-[#20B5A7] shadow-xs'
                    : 'bg-[#F8FBFA] border-[#DFE9E7] hover:border-[#20B5A7]'
                }`}
              >
                <div className="space-y-2.5">
                  <div className="w-full h-28 rounded-xl bg-white border border-[#DFE9E7] overflow-hidden flex items-center justify-center p-2">
                    <SpriteImage
                      spriteKey={cat.inspireSpriteKey}
                      alt={`Пример: ${cat.title}`}
                      className="w-full h-full object-contain"
                    />
                  </div>
                  <div className="space-y-0.5">
                    <div className="font-display font-extrabold text-[16px] text-[#1E2E35] leading-snug">
                      {cat.title}
                    </div>
                    <p className="text-xs sm:text-sm text-[#384E57] leading-snug">{cat.hint}</p>
                  </div>
                </div>

                <div className="pt-2 border-t border-[#DFE9E7]/80 space-y-1">
                  <div className="flex flex-wrap items-center justify-between gap-1 text-xs font-extrabold">
                    <span className="text-[#137972]">Формат {catFmt.ratio}</span>
                    {recommendedForWorld && (
                      <span className="text-[#8A6108]">Подходит к миру</span>
                    )}
                  </div>
                  <div className="text-xs font-semibold text-[#384E57]">
                    Размещение: <strong className="text-[#1E2E35]">{cat.recommendedPlacementLabel}</strong>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* PART 3: Adaptive Format, Placement Diagrams, Prompt & PNG Upload */}
      <section
        data-testid="lesson3-decor-part3-create"
        className="rounded-3xl border border-[#DFE9E7] bg-white p-5 sm:p-6 space-y-5"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="text-sm font-extrabold text-[#137972]">
              Часть 3 · Формат, размещение и создание изображения
            </div>
            <h3 className="font-display font-extrabold text-xl text-[#1E2E35]">
              Выбери формат и размещение, сгенерируй декор и загрузи PNG
            </h3>
          </div>
          <div className="px-3.5 py-1.5 rounded-xl bg-[#EAF8F6] border border-[#20B5A7]/45 text-sm font-extrabold text-[#135954]">
            Формат: {activeFormatSpec.title}
          </div>
        </div>

        {/* Adaptive Format Selector with visual silhouettes (1:1, 3:4, 16:9) */}
        <div className="space-y-2.5">
          <div className="text-sm font-bold text-[#1E2E35]">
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
                  className={`p-3.5 rounded-2xl border-2 text-left flex items-center gap-3 cursor-pointer transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#20B5A7] ${
                    selected
                      ? 'bg-[#EAF8F6] border-[#20B5A7] shadow-xs'
                      : 'bg-[#F8FBFA] border-[#DFE9E7] hover:border-[#20B5A7]'
                  }`}
                >
                  <DecorFormatVisualFrame formatId={fmt.id} selected={selected} />
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-display font-extrabold text-[15px] text-[#1E2E35]">
                        {fmt.title}
                      </span>
                      {isCategoryDefault && (
                        <span className="text-[11px] font-extrabold text-[#137972]">
                          Подходит лучше
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-[#384E57] leading-snug">{fmt.hint}</p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Visual Placement Selector with miniature diagrams */}
        <DecorPlacementSelector
          value={decorPlacement}
          recommendedPlacement={activeCategoryMeta.recommendedPlacement}
          onChange={handleSelectPlacement}
        />

        {/* Inputs */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label className="block text-sm font-bold text-[#1E2E35] mb-1.5">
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
              className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] text-[15px] text-[#1E2E35] focus:outline-none focus:border-[#20B5A7]"
            />
          </div>
          <div>
            <label className="block text-sm font-bold text-[#1E2E35] mb-1.5">
              Своё описание деталей (по желанию)
            </label>
            <input
              type="text"
              value={customIdea}
              onChange={(e) => setCustomIdea(e.target.value)}
              placeholder="Например: со светящимся мхом, резным узором и мягким светом"
              className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] text-[15px] text-[#1E2E35] focus:outline-none focus:border-[#20B5A7]"
            />
          </div>
        </div>

        {/* Prompt box */}
        <div className="rounded-2xl border border-[#DFE9E7] bg-[#F8FBFA] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-display font-extrabold text-base text-[#1E2E35]">
              Готовый промпт для генератора изображений
            </span>
            <button
              type="button"
              onClick={() => void handleCopyPrompt()}
              className="min-h-[40px] px-4 py-1.5 rounded-xl bg-[#EAF8F6] hover:bg-[#D5F2EE] border border-[#20B5A7]/50 text-sm font-extrabold text-[#137972] inline-flex items-center gap-1.5 cursor-pointer"
            >
              {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              <span>{copied ? 'Промпт скопирован!' : 'Скопировать промпт'}</span>
            </button>
          </div>
          <div
            data-testid="lesson3-decor-prompt-text"
            className="rounded-xl border border-[#DFE9E7] bg-white p-3.5 text-[15px] text-[#1E2E35] leading-relaxed select-all"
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
            <div className="font-display font-extrabold text-base text-[#1E2E35]">
              Как сделать чистый прозрачный PNG за 4 шага:
            </div>
            <ol className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-sm text-[#1E2E35]">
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

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-sm text-[#384E57]">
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
              <div className="font-display font-extrabold text-[17px] text-[#1E2E35]">
                Загрузи свой прозрачный PNG декора
              </div>
              <p className="text-[15px] text-[#384E57] leading-snug">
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
                  className="min-h-[44px] px-4 py-2 rounded-xl border border-[#DFE9E7] bg-white hover:border-[#20B5A7] text-sm font-bold text-[#1E2E35] cursor-pointer"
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
              <span className="font-display font-extrabold text-[17px] text-[#1E2E35]">
                Твой созданный декор
              </span>
              {existingRef && (
                <span className="text-sm font-bold text-[#137972] inline-flex items-center gap-1">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Готово</span>
                </span>
              )}
            </div>

            {!activePreviewImg ? (
              <div className="h-44 rounded-xl border border-dashed border-[#B7D1CD] bg-white flex flex-col items-center justify-center p-4 text-center gap-2">
                <Sparkles className="w-7 h-7 text-[#20B5A7]" />
                <p className="text-sm text-[#384E57]">
                  Загрузи свой прозрачный PNG — украшение сразу появится здесь.
                </p>
              </div>
            ) : (
              <div className="h-44 rounded-xl border border-[#DFE9E7] bg-gradient-to-b from-[#EEF8F6] to-white flex flex-col items-center justify-end gap-2 p-3">
                <div className="w-full max-w-[260px] h-28 flex items-end justify-center mb-[-4px]">
                  <img
                    src={activePreviewImg}
                    alt={itemTitle || 'Декор'}
                    className="max-h-full max-w-full object-contain"
                  />
                </div>
                <div className="w-56 h-3 rounded bg-[#4E7E4C] border-t-2 border-[#7CC46B]" />
                <div className="text-xs font-extrabold text-[#1E2E35] text-center truncate max-w-full">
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
              className="w-full px-4 py-3 flex items-center justify-between text-left text-sm font-bold text-[#1E2E35] hover:bg-[#F0F7F6] cursor-pointer"
            >
              <span>Размер и положение декора на сетке (сравнение с героем)</span>
              <ChevronDown
                className={`w-4 h-4 text-[#137972] transition-transform ${transformOpen ? 'rotate-180' : ''}`}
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
                  heroReferenceMetrics={resolvedHeroMetrics}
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
        decorPlacement={decorPlacement}
        transformValue={currentTransformValue}
        recommendedScale={recommendedDecorScale}
        onChangeDecorPlacement={handleSelectPlacement}
        onChangeTransform={handleTransformChange}
        onResetTransform={handleResetTransform}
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
