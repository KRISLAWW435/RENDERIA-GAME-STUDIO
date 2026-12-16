import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Eraser,
  FolderOpen,
  HelpCircle,
  Lightbulb,
  Upload,
} from 'lucide-react';
import {
  resolvePresetAssetDataUrl,
  resolvePresetAssetDataUrlAsync,
} from '../../../assets/starterLibrary';
import { getAssetBlob, saveAssetBlob } from '../../../storage/indexeddb';
import {
  restoreOriginalAssetFile,
  saveOriginalAssetBackup,
  upsertAssetRecord,
} from '../../../storage/assetOriginalBackup';
import {
  attachLibraryEntryToProject,
  saveCustomAssetToLibrary,
} from '../../../storage/profileAssetLibrary';
import { appendBuildEvent } from '../../../storage/projectFactory';
import {
  UNASSIGNED_PROFILE_ID,
  type LibraryCategoryId,
  type PlatformMaterialId,
  type PlatformShapeId,
  type PlatformSizeId,
  type Project,
} from '../../../types/project';
import { isJpegImageFile, runTechnicalImageCheck } from '../../../utils/imageTechnicalCheck';
import {
  PLATFORM_MATERIAL_OPTIONS,
  PLATFORM_SHAPE_OPTIONS,
  PLATFORM_SIZE_OPTIONS,
  buildLesson3PlatformPrompt,
  getPlatformSizeSpec,
  getRecommendedPlatformMaterials,
} from '../../../utils/lesson3Prompts';
import { inferThemeIdFromWorld } from '../../../utils/levelEditorLibrary';
import {
  getPlatformMaterialSvgDataUrl,
  getPlatformShapeSvgDataUrl,
  getPlatformSizeSvgDataUrl,
} from '../../../utils/platformVisuals';
import {
  evaluatePlatformAspectMismatch,
  normalizePlatformImageFile,
} from '../../../utils/platformNormalization';
import { soundFx } from '../../../utils/soundFx';
import { AssetBackgroundHelp } from '../../common/AssetBackgroundHelp';
import { PlatformFormatGuideModal } from '../../common/PlatformFormatGuideModal';
import { AssetBlobImage, SpriteImage } from '../../common/SpriteImage';
import {
  UnifiedAssetTransformEditor,
  type UnifiedAssetTransformValue,
} from '../../common/UnifiedAssetTransformEditor';
import { WhiteBgRemoverModal } from '../../common/WhiteBgRemoverModal';
import { PlatformPreviewPanel } from '../../game-builder/PlatformPreviewPanel';
import { UnifiedAssetLibraryModal } from '../../library/UnifiedAssetLibraryModal';
import { Lesson3BonusStep } from './Lesson3BonusStep';
import { Lesson3DecorStep } from './Lesson3DecorStep';
import { Lesson3PromptGuideCard } from './Lesson3PromptGuideCard';
import { Lesson3SequentialStage } from './Lesson3SequentialStage';
import { Lesson3WarmupCard } from './Lesson3WarmupCard';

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
      'Представь, что ты строишь игровую дорогу. По ней должен бегать и прыгать твой герой. Сегодня ты создашь собственную платформу: выберешь её форму, материал и украшения, а затем проверишь, как она выглядит в игре.',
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
      'Выбери, что предмет будет делать в игре, и загрузи чистый прозрачный PNG (или возьми готовый из Библиотеки).',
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

export function Lesson3CraftAssetStep(props: Lesson3CraftAssetStepProps) {
  if (props.craftKind === 'bonus') {
    return (
      <Lesson3BonusStep
        key="bonus"
        project={props.project}
        onUpdateProject={props.onUpdateProject}
      />
    );
  }
  if (props.craftKind === 'decor') {
    return (
      <Lesson3DecorStep
        key="decor"
        project={props.project}
        onUpdateProject={props.onUpdateProject}
      />
    );
  }
  return <Lesson3CraftAssetStepInner {...props} />;
}

function Lesson3CraftAssetStepInner({
  project,
  craftKind,
  onUpdateProject,
}: Lesson3CraftAssetStepProps) {
  const cfg = CRAFT_CONFIG[craftKind];
  const l3 = project.missions?.['mission-03']?.lesson3;
  const activeThemeId =
    project.runnerGame.levels[0]?.themeId ||
    inferThemeIdFromWorld(project.gameBrief.world || '');

  const existingRef = l3?.customPlatformRef;

  const existingAssetMeta = useMemo(
    () => project.assets.find((a) => `blob:${a.assetId}` === existingRef),
    [project.assets, existingRef],
  );

  const [customIdea, setCustomIdea] = useState<string>('');
  const [itemTitle, setItemTitle] = useState<string>(
    existingAssetMeta?.label || 'Деревянный мостик',
  );

  // Platform-specific state
  const [platformSize, setPlatformSize] = useState<PlatformSizeId>(
    l3?.customPlatformSize || existingAssetMeta?.platformSize || '2x1',
  );
  const [platformShape, setPlatformShape] = useState<PlatformShapeId>(
    l3?.customPlatformShape || existingAssetMeta?.platformShape || 'bridge',
  );
  const [customShapeNote, setCustomShapeNote] = useState<string>('');
  const [platformMaterial, setPlatformMaterial] = useState<PlatformMaterialId>(
    l3?.customPlatformMaterial ||
      existingAssetMeta?.platformMaterial ||
      getRecommendedPlatformMaterials(project.gameBrief.world || '', activeThemeId).materialIds[0] ||
      'wood',
  );
  const [sizeConfirmed, setSizeConfirmed] = useState<boolean>(() =>
    Boolean(l3?.customPlatformSize || existingRef),
  );
  const [shapeConfirmed, setShapeConfirmed] = useState<boolean>(() =>
    Boolean(l3?.customPlatformShape || existingRef),
  );
  const [materialConfirmed, setMaterialConfirmed] = useState<boolean>(() =>
    Boolean(l3?.customPlatformMaterial || existingRef),
  );
  const warmupSolved = Boolean(
    l3?.warmupAnswers?.['m3-s2-platform']?.solved || existingRef,
  );
  const sizeDone = Boolean(sizeConfirmed || existingRef);
  const shapeDone = Boolean(shapeConfirmed || existingRef);
  const materialDone = Boolean(materialConfirmed || existingRef);

  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const [uploadWarning, setUploadWarning] = useState('');
  const [savedNotice, setSavedNotice] = useState('');
  const [lastFile, setLastFile] = useState<File | null>(null);
  const [lastDims, setLastDims] = useState<{
    width: number;
    height: number;
    hasAlpha: boolean;
  } | null>(null);
  const [stagedPreviewUrl, setStagedPreviewUrl] = useState<string>('');
  const [bgModalFile, setBgModalFile] = useState<File | null>(null);
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [formatGuideOpen, setFormatGuideOpen] = useState(false);
  const [normalizationNote, setNormalizationNote] = useState('');
  const [aspectWarning, setAspectWarning] = useState('');
  const [resolvedExistingUrl, setResolvedExistingUrl] = useState('');
  const [heroReferenceUrl, setHeroReferenceUrl] = useState('');
  const [revertingOriginal, setRevertingOriginal] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const rawUploadFileRef = useRef<File | null>(null);

  useEffect(() => {
    return () => {
      if (stagedPreviewUrl) URL.revokeObjectURL(stagedPreviewUrl);
    };
  }, [stagedPreviewUrl]);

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
      const [assetUrl, heroUrl] = await Promise.all([
        resolveAny(existingRef),
        resolveAny(project.runnerGame.character.poses.idle),
      ]);
      if (cancelled) {
        objUrls.forEach((u) => URL.revokeObjectURL(u));
        return;
      }
      setResolvedExistingUrl(assetUrl);
      setHeroReferenceUrl(heroUrl);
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
  ]);

  const sizeSpec = useMemo(() => getPlatformSizeSpec(platformSize), [platformSize]);
  const recommendedMaterials = useMemo(
    () => getRecommendedPlatformMaterials(project.gameBrief.world || '', activeThemeId),
    [project.gameBrief.world, activeThemeId],
  );

  const promptText = useMemo(
    () =>
      buildLesson3PlatformPrompt({
        sizeId: platformSize,
        shapeId: platformShape,
        customShapeNote,
        styleId: platformMaterial,
        customIdea,
        brief: project.gameBrief,
        themeId: activeThemeId,
      }),
    [
      platformSize,
      platformShape,
      customShapeNote,
      platformMaterial,
      customIdea,
      project.gameBrief,
      activeThemeId,
    ],
  );

  const resolvePlatformTitle = () => {
    if (itemTitle.trim()) return itemTitle.trim();
    const matTitle =
      PLATFORM_MATERIAL_OPTIONS.find((m) => m.id === platformMaterial)?.title || 'Платформа';
    const shapeTitle =
      PLATFORM_SHAPE_OPTIONS.find((s) => s.id === platformShape)?.title || '';
    return shapeTitle ? `${matTitle} (${shapeTitle.toLowerCase()})` : matTitle;
  };

  const handleUploadFile = async (file: File, skipBgCheck = false) => {
    setBusy(true);
    setUploadError('');
    setUploadWarning('');
    setSavedNotice('');
    try {
      const check = await runTechnicalImageCheck(file, 'platform', {
        expectedPlatformSize: platformSize,
      });

      // Explicitly reject JPEG or corrupt files without touching existing asset
      if (
        !check.passed &&
        (isJpegImageFile(file) ||
          (check.width ?? 0) < 96 ||
          (check.height ?? 0) < 64 ||
          check.nonEmptyPixels === 0)
      ) {
        setUploadError(
          check.warnings[0] ||
            'Нужен прозрачный PNG. Картинки JPG не подходят, потому что сохраняют фон квадратом.',
        );
        soundFx.playError();
        setBusy(false);
        return;
      }

      // If PNG still has no transparent alpha and user hasn't run remover yet
      if (!skipBgCheck && !check.hasAlpha) {
        setBgModalFile(file);
        setBusy(false);
        return;
      }

      if (check.warnings.length > 0) {
        setUploadWarning(check.warnings[0]);
      }

      const norm = await normalizePlatformImageFile(file, platformSize);
      const storedFile = norm.file;
      const storedWidth = norm.normalizedWidth;
      const storedHeight = norm.normalizedHeight;
      const storedHasAlpha = norm.hasAlpha || check.hasAlpha;
      const nextNormalizationNote =
        norm.trimmedMarginPercent > 3
          ? `Лишние прозрачные поля обрезаны (−${norm.trimmedMarginPercent}%), объект пропорционально нормализован до ${norm.normalizedWidth}×${norm.normalizedHeight} px под сетку ${sizeSpec.ratioLabel}.`
          : `Платформа пропорционально нормализована до ${norm.normalizedWidth}×${norm.normalizedHeight} px под сетку ${sizeSpec.ratioLabel}.`;
      const nextAspectWarning = norm.aspectEvaluation.warning || check.qualityWarning || '';
      if (nextAspectWarning) {
        setUploadWarning(nextAspectWarning);
      }

      setNormalizationNote(nextNormalizationNote);
      setAspectWarning(nextAspectWarning);

      const id = `l3-platform-${Date.now()}`;
      const ref = `blob:${id}`;
      const cleanTitle = resolvePlatformTitle();

      const rawOriginalFile = rawUploadFileRef.current || file;
      rawUploadFileRef.current = null;
      await saveAssetBlob(project.projectId, id, storedFile, storedFile.name);
      const { originalAssetId, backupRecord } = await saveOriginalAssetBackup({
        projectId: project.projectId,
        targetAssetId: id,
        originalFile: rawOriginalFile,
        label: cleanTitle,
      });
      await saveCustomAssetToLibrary({
        ownerProfileId: project.ownerProfileId || UNASSIGNED_PROFILE_ID,
        category: cfg.libraryCategory,
        title: cleanTitle,
        tags: [
          sizeSpec.ratioLabel,
          PLATFORM_SHAPE_OPTIONS.find((s) => s.id === platformShape)?.title || '',
          PLATFORM_MATERIAL_OPTIONS.find((m) => m.id === platformMaterial)?.title || '',
        ].filter(Boolean),
        purpose: cfg.purpose,
        materialRole: cfg.materialRole,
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
        platformStyle: platformMaterial,
        platformSize,
        spanCols: sizeSpec.widthCells,
        widthCells: sizeSpec.widthCells,
        heightCells: sizeSpec.heightCells,
        platformShape,
        platformMaterial,
        platformPlacementMode: sizeSpec.placementMode,
      });

      setLastFile(file);
      setLastDims({
        width: storedWidth ?? 0,
        height: storedHeight ?? 0,
        hasAlpha: Boolean(storedHasAlpha),
      });
      const objUrl = URL.createObjectURL(storedFile);
      setStagedPreviewUrl((prevUrl) => {
        if (prevUrl) URL.revokeObjectURL(prevUrl);
        return objUrl;
      });
      const now = new Date().toISOString();

      onUpdateProject((prev) => {
        const prevM3 = prev.missions['mission-03'] ?? {
          missionId: 'mission-03',
          status: 'in_progress' as const,
          steps: {},
        };
        const nextL3 = { ...(prevM3.lesson3 || {}) };
        nextL3.customPlatformAssetId = id;
        nextL3.customPlatformRef = ref;
        nextL3.customPlatformSize = platformSize;
        nextL3.customPlatformShape = platformShape;
        nextL3.customPlatformMaterial = platformMaterial;
        nextL3.customPlatformPlacementMode = sizeSpec.placementMode;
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
              purpose: cfg.purpose,
              label: cleanTitle,
              userLevelMaterial: true,
              internalWorkshopOnly: false,
              materialRole: cfg.materialRole,
              originalAssetId,
              visualScale: 1,
              visualOffsetX: 0,
              visualOffsetY: 0,
              surfaceOffsetPx: 0,
              platformSize,
              spanCols: sizeSpec.widthCells,
              widthCells: sizeSpec.widthCells,
              heightCells: sizeSpec.heightCells,
              platformShape,
              platformMaterial,
              platformPlacementMode: sizeSpec.placementMode,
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
              },
            },
          },
          assets: nextAssets,
          buildEvents: appendBuildEvent(
            prev.buildEvents,
            `Создан свой ассет (${cleanTitle})`,
            `${sizeSpec.ratioLabel} · ${sizeSpec.placementLabel} · ${storedWidth}×${storedHeight} px`,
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
      setSavedNotice(
        `Платформа «${cleanTitle}» (${sizeSpec.ratioLabel} · ${sizeSpec.placementLabel}) добавлена в твою библиотеку и готова к сборке уровня!`,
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

  const syncExistingPlatformMetadata = (patch: {
    size?: PlatformSizeId;
    shape?: PlatformShapeId;
    material?: PlatformMaterialId;
    title?: string;
  }) => {
    if (craftKind !== 'platform' || !existingRef) return;
    setSavedNotice('');
    const nextSize = patch.size ?? platformSize;
    const nextShape = patch.shape ?? platformShape;
    const nextMaterial = patch.material ?? platformMaterial;
    const nextSizeSpec = getPlatformSizeSpec(nextSize);
    const nextTitle =
      (patch.title !== undefined ? patch.title : itemTitle).trim() ||
      PLATFORM_MATERIAL_OPTIONS.find((m) => m.id === nextMaterial)?.title ||
      'Платформа';
    onUpdateProject((prev) => {
      const prevM3 = prev.missions['mission-03'] ?? {
        missionId: 'mission-03',
        status: 'in_progress' as const,
        steps: {},
      };
      const targetId = prevM3.lesson3?.customPlatformAssetId || existingRef.replace(/^blob:/, '');
      return {
        ...prev,
        assets: prev.assets.map((a) =>
          a.assetId === targetId || `blob:${a.assetId}` === existingRef
            ? {
                ...a,
                label: nextTitle,
                platformSize: nextSize,
                spanCols: nextSizeSpec.widthCells,
                widthCells: nextSizeSpec.widthCells,
                heightCells: nextSizeSpec.heightCells,
                platformShape: nextShape,
                platformMaterial: nextMaterial,
                platformPlacementMode: nextSizeSpec.placementMode,
              }
            : a,
        ),
        runnerGame: {
          ...prev.runnerGame,
          objectSettings: {
            ...(prev.runnerGame.objectSettings || {}),
            [existingRef]: {
              ...(prev.runnerGame.objectSettings?.[existingRef] || {}),
              title: nextTitle,
            },
          },
        },
        missions: {
          ...prev.missions,
          'mission-03': {
            ...prevM3,
            lesson3: {
              ...(prevM3.lesson3 || {}),
              customPlatformSize: nextSize,
              customPlatformShape: nextShape,
              customPlatformMaterial: nextMaterial,
              customPlatformPlacementMode: nextSizeSpec.placementMode,
            },
          },
        },
      };
    });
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
              'Платформа',
            visualScale: next.visualScale,
            visualOffsetX: next.visualOffsetX,
            visualOffsetY: next.visualOffsetY,
            surfaceOffsetPx: next.surfaceOffsetPx,
          },
        },
      },
    }));
  };

  const canRevertOriginal = Boolean(existingRef && existingAssetMeta?.originalAssetId);

  const handleRevertOriginal = async () => {
    if (!existingRef || !existingAssetMeta?.originalAssetId) return;
    setRevertingOriginal(true);
    setUploadError('');
    try {
      const targetId = existingRef.startsWith('blob:') ? existingRef.slice(5) : existingAssetMeta.assetId;
      const restored = await restoreOriginalAssetFile({
        projectId: project.projectId,
        originalAssetId: existingAssetMeta.originalAssetId,
        fallbackAssetId: targetId,
      });
      if (!restored) return;
      const check = await runTechnicalImageCheck(
        restored,
        craftKind === 'platform' ? 'platform' : 'object',
        craftKind === 'platform' ? { expectedPlatformSize: platformSize } : undefined,
      );
      await saveAssetBlob(project.projectId, targetId, restored, restored.name);
      const nextUrl = URL.createObjectURL(restored);
      setStagedPreviewUrl((prevUrl) => {
        if (prevUrl) URL.revokeObjectURL(prevUrl);
        return nextUrl;
      });
      setLastFile(restored);
      setLastDims({
        width: check.width ?? existingAssetMeta.width ?? 0,
        height: check.height ?? existingAssetMeta.height ?? 0,
        hasAlpha: Boolean(check.hasAlpha),
      });
      setNormalizationNote('');
      setAspectWarning('');
      setUploadWarning('');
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
        runnerGame: {
          ...prev.runnerGame,
          objectSettings: {
            ...(prev.runnerGame.objectSettings || {}),
            [existingRef]: {
              ...(prev.runnerGame.objectSettings?.[existingRef] || {}),
              visualScale: 1,
              visualOffsetX: 0,
              visualOffsetY: 0,
              surfaceOffsetPx: 0,
            },
          },
        },
      }));
      soundFx.playSuccess();
    } finally {
      setRevertingOriginal(false);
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

  // ============================================================================
  // REDESIGNED STEP 3 PLATFORM CREATOR (Parts 1-9)
  // ============================================================================
  return (
      <div className="space-y-5" data-testid="lesson3-craft-platform">
        <Lesson3WarmupCard
          project={project}
          stepId="m3-s2-platform"
          onUpdateProject={onUpdateProject}
        />

        {/* Intro & Why It Matters */}
        <div className="rounded-3xl border border-[#DFE9E7] bg-white p-5 space-y-3">
          <div className="text-xs font-extrabold uppercase tracking-wider text-[#168E86]">
            {cfg.stepEyebrow}
          </div>
          <div className="space-y-1.5">
            <h3 className="font-display font-extrabold text-lg sm:text-xl text-[#263D45]">
              Создай платформу для своего мира!
            </h3>
            <p className="text-xs sm:text-sm text-[#4C656C] leading-relaxed">
              {cfg.subtitle}
            </p>
          </div>
          <div className="rounded-2xl border border-[#20B5A7]/30 bg-[#F4FBF9] p-3.5 flex items-start gap-2.5">
            <Lightbulb className="w-4 h-4 text-[#168E86] shrink-0 mt-0.5" />
            <div className="text-xs text-[#263D45] leading-relaxed">
              <span className="font-extrabold">Почему это важно? </span>
              Платформы — это поверхность, на которой стоит герой. Из них можно строить мосты, острова, лестницы и целые игровые маршруты.
            </div>
          </div>
        </div>

        {/* Step 1: Size Selection (1x1, 2x1 recommended, 3x1) */}
        <Lesson3SequentialStage
          unlocked={warmupSolved}
          completed={sizeDone}
          lockHint="Сначала ответь на короткий вопрос разминки выше — откроется выбор размера платформы."
        >
        <div className="rounded-3xl border border-[#DFE9E7] bg-white p-5 space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-xs font-extrabold uppercase tracking-wider text-[#168E86]">
                Шаг 1 · Сначала выбери форму и размер
              </div>
              <h4 className="font-display font-extrabold text-base text-[#263D45]">
                Какого размера будет платформа на сетке уровня?
              </h4>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold text-[#667D82]">
                Размер на сетке: {sizeSpec.ratioLabel} ({sizeSpec.placementLabel})
              </span>
              <button
                type="button"
                data-testid="platform-format-guide-btn"
                onClick={() => {
                  soundFx.playClick();
                  setFormatGuideOpen(true);
                }}
                className="min-h-[34px] px-3 py-1.5 rounded-xl border border-[#20B5A7]/50 bg-[#EAF8F6] hover:bg-[#D5F2EE] text-xs font-extrabold text-[#168E86] inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                <HelpCircle className="w-3.5 h-3.5" />
                <span>Как выбрать формат?</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {PLATFORM_SIZE_OPTIONS.map((opt) => {
              const active = platformSize === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  data-testid={`platform-size-${opt.id}`}
                  onClick={() => {
                    soundFx.playClick();
                    setSizeConfirmed(true);
                    setPlatformSize(opt.id);
                    syncExistingPlatformMetadata({ size: opt.id });
                    if (lastFile) {
                      void normalizePlatformImageFile(lastFile, opt.id)
                        .then((norm) => {
                          const objUrl = URL.createObjectURL(norm.file);
                          setStagedPreviewUrl((prevUrl) => {
                            if (prevUrl) URL.revokeObjectURL(prevUrl);
                            return objUrl;
                          });
                          setLastDims({
                            width: norm.normalizedWidth,
                            height: norm.normalizedHeight,
                            hasAlpha: norm.hasAlpha,
                          });
                          setNormalizationNote(
                            norm.trimmedMarginPercent > 3
                              ? `Лишние прозрачные поля обрезаны (−${norm.trimmedMarginPercent}%), объект пропорционально нормализован до ${norm.normalizedWidth}×${norm.normalizedHeight} px под сетку ${opt.ratioLabel}.`
                              : `Платформа пропорционально нормализована до ${norm.normalizedWidth}×${norm.normalizedHeight} px под сетку ${opt.ratioLabel}.`,
                          );
                          const nextWarning = norm.aspectEvaluation.warning || '';
                          setAspectWarning(nextWarning);
                          setUploadWarning(nextWarning);
                        })
                        .catch(() => {});
                    } else {
                      const curW = lastDims?.width ?? existingAssetMeta?.width;
                      const curH = lastDims?.height ?? existingAssetMeta?.height;
                      if (curW && curH) {
                        const nextCheck = evaluatePlatformAspectMismatch({
                          trimmedWidth: curW,
                          trimmedHeight: curH,
                          expectedSize: opt.id,
                        });
                        setAspectWarning(nextCheck.warning || '');
                        setUploadWarning(nextCheck.warning || '');
                      }
                    }
                  }}
                  className={`rounded-2xl border-2 p-3.5 text-left transition-all cursor-pointer flex flex-col gap-2.5 ${
                    active
                      ? 'bg-[#EAF8F6] border-[#20B5A7] shadow-xs'
                      : 'bg-[#F8FBFA] border-[#DFE9E7] hover:border-[#20B5A7]'
                  }`}
                >
                  <div className="w-full h-32 rounded-xl bg-white border border-[#DFE9E7] overflow-hidden flex items-center justify-center p-2.5">
                    <img
                      src={getPlatformSizeSvgDataUrl(opt.id)}
                      alt={opt.title}
                      className="w-full h-full object-contain"
                    />
                  </div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-display font-extrabold text-sm text-[#263D45]">
                        {opt.title} — {opt.ratioLabel}
                      </div>
                      <div className="text-[11px] font-bold text-[#168E86]">
                        {opt.placementLabel}
                      </div>
                    </div>
                    {opt.recommended && (
                      <span className="px-2 py-0.5 rounded-lg bg-[#20B5A7] text-white text-[10px] font-extrabold whitespace-nowrap shrink-0">
                        Рекомендуется
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-[#4C656C] leading-snug">
                    {opt.summary}
                  </p>
                  <div
                    data-testid={`platform-size-format-hint-${opt.id}`}
                    className={`rounded-xl border px-2.5 py-2 text-[11px] leading-snug space-y-1 mt-auto ${
                      active
                        ? 'bg-white border-[#20B5A7]/45 text-[#263D45]'
                        : 'bg-white border-[#DFE9E7] text-[#4C656C]'
                    }`}
                  >
                    <div className="font-extrabold text-[#168E86]">
                      {opt.generationFormatHint}
                    </div>
                    <div className="text-[10px] text-[#4C656C]">
                      {opt.generationFormatExplanation}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
          {!sizeDone && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => {
                  soundFx.playSuccess();
                  setSizeConfirmed(true);
                  syncExistingPlatformMetadata({ size: platformSize });
                }}
                className="min-h-[38px] px-4 py-1.5 rounded-xl bg-[#20B5A7] hover:bg-[#168E86] text-white text-xs font-extrabold cursor-pointer"
              >
                Подтвердить размер ({sizeSpec.ratioLabel}) →
              </button>
            </div>
          )}
        </div>
        </Lesson3SequentialStage>

        {/* Step 2: Silhouette / Shape Selection */}
        <Lesson3SequentialStage
          unlocked={warmupSolved && sizeDone}
          completed={shapeDone}
          lockHint="Сначала выбери или подтверди размер платформы на шаге 1 выше."
        >
        <div className="rounded-3xl border border-[#DFE9E7] bg-white p-5 space-y-3.5">
          <div>
            <div className="text-xs font-extrabold uppercase tracking-wider text-[#168E86]">
              Шаг 2 · Силуэт платформы (строго вид сбоку)
            </div>
            <h4 className="font-display font-extrabold text-base text-[#263D45]">
              Какой силуэт лучше подойдёт для твоей дороги?
            </h4>
            <p className="text-xs text-[#667D82]">
              Верхний край у всех платформ остаётся ровным, чтобы ноги героя стояли точно сверху.
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
            {PLATFORM_SHAPE_OPTIONS.map((shape) => {
              const active = platformShape === shape.id;
              return (
                <button
                  key={shape.id}
                  type="button"
                  data-testid={`platform-shape-${shape.id}`}
                  onClick={() => {
                    soundFx.playClick();
                    setShapeConfirmed(true);
                    setPlatformShape(shape.id);
                    syncExistingPlatformMetadata({ shape: shape.id });
                  }}
                  className={`rounded-2xl border-2 p-2.5 text-left transition-all cursor-pointer flex flex-col gap-2 ${
                    active
                      ? 'bg-[#EAF8F6] border-[#20B5A7]'
                      : 'bg-[#F8FBFA] border-[#DFE9E7] hover:border-[#20B5A7]'
                  }`}
                >
                  <div className="w-full h-24 rounded-xl bg-white border border-[#DFE9E7] flex items-center justify-center p-2 overflow-hidden">
                    <img
                      src={getPlatformShapeSvgDataUrl(shape.id)}
                      alt={shape.title}
                      className="w-full h-full object-contain"
                    />
                  </div>
                  <div className="font-display font-extrabold text-xs text-[#263D45] leading-tight">
                    {shape.title}
                  </div>
                  <p className="text-[11px] text-[#667D82] leading-snug">
                    {shape.hint}
                  </p>
                </button>
              );
            })}
          </div>

          {platformShape === 'custom' && (
            <div>
              <label className="block text-xs font-bold text-[#263D45] mb-1">
                Опиши свою форму платформы (сбоку, с ровным верхом)
              </label>
              <input
                type="text"
                value={customShapeNote}
                onChange={(e) => setCustomShapeNote(e.target.value)}
                placeholder="Например: платформа в виде древней каменной арки с ровной крышей"
                className="w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-[#20B5A7] bg-[#F4FBF9] text-sm text-[#263D45]"
              />
            </div>
          )}
          {!shapeDone && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => {
                  soundFx.playSuccess();
                  setShapeConfirmed(true);
                  syncExistingPlatformMetadata({ shape: platformShape });
                }}
                className="min-h-[38px] px-4 py-1.5 rounded-xl bg-[#20B5A7] hover:bg-[#168E86] text-white text-xs font-extrabold cursor-pointer"
              >
                Подтвердить выбранный силуэт →
              </button>
            </div>
          )}
        </div>
        </Lesson3SequentialStage>

        {/* Step 3: World-Aware Materials + Custom Title & Detail */}
        <Lesson3SequentialStage
          unlocked={warmupSolved && sizeDone && shapeDone}
          completed={materialDone}
          lockHint="Сначала выбери или подтверди силуэт платформы на шаге 2 выше."
        >
        <div className="rounded-3xl border border-[#DFE9E7] bg-white p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-xs font-extrabold uppercase tracking-wider text-[#168E86]">
                Шаг 3 · Материал и стиль мира
              </div>
              <h4 className="font-display font-extrabold text-base text-[#263D45]">
                Из чего сделана платформа?
              </h4>
            </div>
            {project.gameBrief.world && (
              <span className="text-xs font-bold text-[#168E86]">
                Твой мир: {project.gameBrief.world}
              </span>
            )}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
            {PLATFORM_MATERIAL_OPTIONS.map((mat) => {
              const active = platformMaterial === mat.id;
              const isWorldFit = recommendedMaterials.materialIds.includes(mat.id);
              return (
                <button
                  key={mat.id}
                  type="button"
                  data-testid={`platform-material-${mat.id}`}
                  onClick={() => {
                    soundFx.playClick();
                    setMaterialConfirmed(true);
                    setPlatformMaterial(mat.id);
                    const nextAutoTitle = !customIdea.trim() ? mat.title : undefined;
                    if (nextAutoTitle) {
                      setItemTitle(nextAutoTitle);
                    }
                    syncExistingPlatformMetadata({
                      material: mat.id,
                      ...(nextAutoTitle ? { title: nextAutoTitle } : {}),
                    });
                  }}
                  className={`rounded-2xl border-2 p-2.5 text-left transition-all cursor-pointer flex flex-col gap-2 ${
                    active
                      ? 'bg-[#EAF8F6] border-[#20B5A7]'
                      : isWorldFit
                        ? 'bg-[#F8FBFA] border-[#20B5A7]/45 hover:border-[#20B5A7]'
                        : 'bg-[#F8FBFA] border-[#DFE9E7] hover:border-[#20B5A7]'
                  }`}
                >
                  <div className="w-full h-24 rounded-xl bg-white border border-[#DFE9E7] overflow-hidden flex items-center justify-center p-1.5">
                    <img
                      src={getPlatformMaterialSvgDataUrl(mat.id)}
                      alt={mat.title}
                      className="w-full h-full object-contain"
                    />
                  </div>
                  <div className="space-y-0.5">
                    <div className="font-display font-extrabold text-xs text-[#263D45] leading-tight">
                      {mat.title}
                    </div>
                    {isWorldFit && (
                      <div className="text-[10px] font-extrabold text-[#168E86]">
                        Для твоего мира
                      </div>
                    )}
                    <p className="text-[10px] text-[#667D82] leading-snug">
                      {mat.hint}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            <div>
              <label className="block text-xs font-bold text-[#263D45] mb-1">
                Название платформы в твоей библиотеке
              </label>
              <input
                type="text"
                value={itemTitle}
                onChange={(e) => {
                  const val = e.target.value;
                  setItemTitle(val);
                  syncExistingPlatformMetadata({ title: val });
                }}
                placeholder="Например: Небесный мостик"
                className="w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] text-sm text-[#263D45]"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#263D45] mb-1">
                Украшения и детали для промпта (по желанию)
              </label>
              <input
                type="text"
                value={customIdea}
                onChange={(e) => setCustomIdea(e.target.value)}
                placeholder="Например: золотые фонарики, мягкий светящийся мох или цепи"
                className="w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] text-sm text-[#263D45]"
              />
            </div>
          </div>
          {!materialDone && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => {
                  soundFx.playSuccess();
                  setMaterialConfirmed(true);
                  syncExistingPlatformMetadata({ material: platformMaterial });
                }}
                className="min-h-[38px] px-4 py-1.5 rounded-xl bg-[#20B5A7] hover:bg-[#168E86] text-white text-xs font-extrabold cursor-pointer"
              >
                Подтвердить материал и открыть промпт →
              </button>
            </div>
          )}
        </div>
        </Lesson3SequentialStage>

        {/* Step 4: Full-Width Large Layout — Instruction -> 1. Prompt -> Upload Screen Viewer -> In-Game Preview */}
        <Lesson3SequentialStage
          unlocked={warmupSolved && sizeDone && shapeDone && materialDone}
          completed={Boolean(existingRef)}
          lockHint="Сначала выбери или подтверди материал платформы на шаге 3 выше."
        >
        <div className="space-y-5">
          {/* 1. Сначала пишется инструкция (на всю ширину) */}
          <AssetBackgroundHelp
            variant="light"
            objectLabel="твоя платформа"
            onOpenBuiltInRemover={lastFile ? () => setBgModalFile(lastFile) : undefined}
            platformFormatInfo={{
              sizeLabel: sizeSpec.ratioLabel,
              formatRatio: sizeSpec.generationFormatRatio,
              formatName: sizeSpec.generationFormatName,
              explanation: sizeSpec.generationFormatExplanation,
              onOpenFormatGuide: () => {
                soundFx.playClick();
                setFormatGuideOpen(true);
              },
            }}
          />

          {/* 2. Ниже промпт с проверкой прочтения перед копированием */}
          <Lesson3PromptGuideCard
            project={project}
            onUpdateProject={onUpdateProject}
            promptKey="platform"
            title={`1. Сначала прочитай промпт для платформы (${sizeSpec.ratioLabel} · ${sizeSpec.placementLabel})`}
            promptText={promptText}
            promptReadChecklist={[
              `Указан вид строго сбоку и размер ${sizeSpec.ratioLabel}`,
              'Верхний край ровный, чтобы герой мог уверенно стоять сверху',
              'Фон чисто-белый (#FFFFFF), чтобы потом легко вырезать в PNG',
            ]}
            whatToDoBeforeLink={[]}
            aiQualityChecks={[
              'Платформа стоит прямо сбоку (не сверху)',
              'Верхняя грань ровная для ног героя',
              'У предмета ничего не обрезано по краям',
            ]}
            onCopyPrompt={handleCopyPrompt}
            copied={copied}
            hideExternalLinks
          />

          {/* 3. Ниже блок "Экран загрузки платформы" как просмотр */}
          <div className="rounded-3xl border border-[#DFE9E7] bg-white p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="font-display font-extrabold text-base sm:text-lg text-[#263D45]">
                  Экран загрузки платформы
                </h4>
                <p className="text-xs text-[#667D82]">
                  Загрузи готовый прозрачный PNG или выбери платформу из библиотеки — здесь сразу видна прозрачность и качество.
                </p>
              </div>
              {existingRef && (
                <span className="px-3 py-1 rounded-xl bg-[#EAF8F6] border border-[#20B5A7]/40 text-xs font-extrabold text-[#168E86] inline-flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>
                    {(lastDims?.width || existingAssetMeta?.width) &&
                    (lastDims?.height || existingAssetMeta?.height)
                      ? `${lastDims?.width ?? existingAssetMeta?.width}×${lastDims?.height ?? existingAssetMeta?.height} px · `
                      : ''}
                    {(lastDims?.hasAlpha ?? existingAssetMeta?.hasAlpha) === false
                      ? 'Проверь фон'
                      : 'Прозрачный PNG'}
                  </span>
                </span>
              )}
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

            {/* Large Checkerboard Upload & Inspection Viewer */}
            <div
              className="relative min-h-[280px] rounded-2xl border-2 border-dashed border-[#20B5A7]/50 flex flex-col items-center justify-center p-6 overflow-hidden"
              style={{
                backgroundColor: '#E8EFF1',
                backgroundImage:
                  'linear-gradient(45deg, #D5E2E6 25%, transparent 25%), linear-gradient(-45deg, #D5E2E6 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #D5E2E6 75%), linear-gradient(-45deg, transparent 75%, #D5E2E6 75%)',
                backgroundSize: '20px 20px',
                backgroundPosition: '0 0, 0 10px, 10px -10px, -10px 0',
              }}
            >
              {stagedPreviewUrl ? (
                <div className="flex flex-col items-center gap-3 w-full">
                  <img
                    src={stagedPreviewUrl}
                    alt={resolvePlatformTitle()}
                    className="max-h-60 max-w-full object-contain drop-shadow-md"
                  />
                  <div className="rounded-xl bg-white/95 border border-[#DFE9E7] px-3.5 py-1.5 text-xs font-bold text-[#263D45] shadow-xs">
                    {resolvePlatformTitle()} · {sizeSpec.ratioLabel} ({sizeSpec.placementLabel})
                  </div>
                </div>
              ) : existingRef ? (
                <div className="flex flex-col items-center gap-3 w-full">
                  <div className="max-h-60 max-w-full flex items-center justify-center">
                    {renderAssetPreview(existingRef, 'max-h-60 max-w-full object-contain drop-shadow-md')}
                  </div>
                  <div className="rounded-xl bg-white/95 border border-[#DFE9E7] px-3.5 py-1.5 text-xs font-bold text-[#263D45] shadow-xs">
                    {resolvePlatformTitle()} · {sizeSpec.ratioLabel} ({sizeSpec.placementLabel})
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => fileInputRef.current?.click()}
                  className="rounded-2xl bg-white/95 hover:bg-white border border-[#DFE9E7] hover:border-[#20B5A7] px-6 py-5 text-center max-w-md space-y-2 shadow-xs transition-colors cursor-pointer"
                >
                  <Upload className="w-8 h-8 text-[#20B5A7] mx-auto" />
                  <div className="font-display font-extrabold text-sm sm:text-base text-[#263D45]">
                    Нажми сюда, чтобы загрузить платформу PNG
                  </div>
                  <p className="text-xs text-[#667D82] leading-relaxed">
                    Подходит только PNG с прозрачным фоном (в клеточку). Картинки JPG отклоняются, чтобы вокруг платформы не оставался белый квадрат.
                  </p>
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                disabled={busy}
                data-testid="lesson3-upload-platform-btn"
                onClick={() => fileInputRef.current?.click()}
                className="min-h-[46px] px-5 py-2.5 rounded-xl bg-[#20B5A7] hover:bg-[#168E86] text-white font-display font-bold text-sm inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Upload className="w-4 h-4" />
                <span>{existingRef ? 'Загрузить другой PNG' : cfg.uploadLabel}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  soundFx.playClick();
                  setLibraryOpen(true);
                }}
                className="min-h-[46px] px-5 py-2.5 rounded-xl border border-[#DFE9E7] bg-white hover:border-[#20B5A7] text-sm font-bold text-[#263D45] inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <FolderOpen className="w-4 h-4 text-[#168E86]" />
                <span>{cfg.libraryBtnLabel}</span>
              </button>

              {lastFile && (
                <button
                  type="button"
                  onClick={() => setBgModalFile(lastFile)}
                  className="min-h-[46px] px-4 py-2.5 rounded-xl border border-[#F3C54A] bg-[#FFFDF4] text-xs sm:text-sm font-bold text-[#8A6108] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Eraser className="w-4 h-4" />
                  <span>Убрать однотонный фон</span>
                </button>
              )}
            </div>

            {uploadError && (
              <div className="p-3.5 rounded-xl bg-[#FFF3EF] border border-[#F28C69] text-xs sm:text-sm font-bold text-[#B54325] flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{uploadError}</span>
              </div>
            )}

            {uploadWarning && !uploadError && (
              <div className="p-3.5 rounded-xl bg-[#FFFDF4] border border-[#F3C54A] text-xs sm:text-sm font-semibold text-[#8A6108] flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{uploadWarning}</span>
              </div>
            )}

            {(savedNotice || (existingRef && !uploadError)) && (
              <div className="p-3.5 rounded-xl bg-[#EAF8F6] border border-[#20B5A7]/50 text-xs sm:text-sm font-bold text-[#168E86] flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  {savedNotice ||
                    `Платформа «${resolvePlatformTitle()}» (${sizeSpec.ratioLabel} · ${sizeSpec.placementLabel}) добавлена в твою библиотеку и готова к сборке уровня!`}
                </span>
              </div>
            )}
          </div>

          {/* 4. Ниже предпросмотр в игре (крупно на всю ширину) */}
          <Lesson3SequentialStage
            unlocked={Boolean(existingRef || stagedPreviewUrl)}
            completed={Boolean(existingRef)}
            lockHint="Загрузи PNG платформы выше — сразу откроется проверка на сетке и в игре."
          >
          <PlatformPreviewPanel
            project={project}
            platformRef={existingRef}
            previewSrc={stagedPreviewUrl || undefined}
            sizeId={platformSize}
            hasAlpha={lastDims?.hasAlpha ?? existingAssetMeta?.hasAlpha}
            width={lastDims?.width ?? existingAssetMeta?.width}
            height={lastDims?.height ?? existingAssetMeta?.height}
            themeId={activeThemeId}
            variant="light"
            defaultTab="grid"
            title={`Реальное превью на сетке и в игре (${sizeSpec.ratioLabel})`}
            normalizationNote={normalizationNote || undefined}
            aspectWarning={aspectWarning || undefined}
            large
          />

          {(stagedPreviewUrl || resolvedExistingUrl) && (
            <UnifiedAssetTransformEditor
              mode="platform"
              title={`Настройка размера и верхней линии платформы (${sizeSpec.ratioLabel})`}
              imageSrc={stagedPreviewUrl || resolvedExistingUrl}
              imageAlt={resolvePlatformTitle()}
              heroReferenceSrc={heroReferenceUrl || undefined}
              platformSize={platformSize}
              value={currentTransformValue}
              onChange={handleTransformChange}
              canRevertOriginal={canRevertOriginal}
              onRevertOriginal={() => void handleRevertOriginal()}
              revertingOriginal={revertingOriginal}
            />
          )}
          </Lesson3SequentialStage>
        </div>
        </Lesson3SequentialStage>

        <PlatformFormatGuideModal
          isOpen={formatGuideOpen}
          selectedSizeId={platformSize}
          variant="light"
          onClose={() => setFormatGuideOpen(false)}
        />

        <WhiteBgRemoverModal
          isOpen={Boolean(bgModalFile)}
          sourceFile={bgModalFile}
          title="Очистка однотонного белого фона"
          onClose={() => setBgModalFile(null)}
          onApply={async (cleaned) => {
            setBgModalFile(null);
            await handleUploadFile(cleaned, true);
          }}
        />

        <UnifiedAssetLibraryModal
          isOpen={libraryOpen}
          project={project}
          initialCategory="platforms"
          selectionMode
          selectionButtonLabel="Выбрать платформу для Урока 3"
          onClose={() => setLibraryOpen(false)}
          onSelectEntry={async ({ ref, assetRecord, entry }) => {
            setLibraryOpen(false);
            const nextSize: PlatformSizeId =
              entry.platformSize ||
              assetRecord?.platformSize ||
              (entry.spanCols === 3 || assetRecord?.spanCols === 3
                ? '3x1'
                : entry.spanCols === 2 || assetRecord?.spanCols === 2
                  ? '2x1'
                  : '1x1');
            const nextSizeSpec = getPlatformSizeSpec(nextSize);
            setPlatformSize(nextSize);
            if (entry.platformShape || assetRecord?.platformShape) {
              setPlatformShape((entry.platformShape || assetRecord?.platformShape)!);
            }
            if (entry.platformMaterial || assetRecord?.platformMaterial) {
              setPlatformMaterial((entry.platformMaterial || assetRecord?.platformMaterial)!);
            }
            setItemTitle(entry.title);
            setStagedPreviewUrl('');
            const attached = await attachLibraryEntryToProject({ project, entry });
            const resolvedRef = attached.ref || ref;
            const resolvedRecord = attached.assetRecord || assetRecord;
            onUpdateProject((prev) => {
              const prevM3 = prev.missions['mission-03'] ?? {
                missionId: 'mission-03',
                status: 'in_progress' as const,
                steps: {},
              };
              const nextAssets = resolvedRecord
                ? [
                    ...prev.assets.filter((a) => a.assetId !== resolvedRecord.assetId),
                    {
                      ...resolvedRecord,
                      userLevelMaterial: true,
                      internalWorkshopOnly: false,
                      materialRole: 'block' as const,
                      platformSize: nextSize,
                      spanCols: nextSizeSpec.widthCells,
                      widthCells: nextSizeSpec.widthCells,
                      heightCells: nextSizeSpec.heightCells,
                    },
                  ]
                : prev.assets;
              return {
                ...prev,
                assets: nextAssets,
                missions: {
                  ...prev.missions,
                  'mission-03': {
                    ...prevM3,
                    lesson3: {
                      ...(prevM3.lesson3 || {}),
                      customPlatformRef: resolvedRef,
                      customPlatformAssetId: resolvedRecord?.assetId || entry.id,
                      customPlatformSize: nextSize,
                      customPlatformShape: entry.platformShape || resolvedRecord?.platformShape,
                      customPlatformMaterial:
                        entry.platformMaterial || resolvedRecord?.platformMaterial,
                      customPlatformPlacementMode: nextSizeSpec.placementMode,
                    },
                  },
                },
              };
            });
          }}
        />
      </div>
    );
}
