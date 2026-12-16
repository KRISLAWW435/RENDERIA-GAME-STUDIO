import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Check,
  CheckCircle2,
  CheckSquare,
  ChevronDown,
  Copy,
  Crop,
  ExternalLink,
  FolderOpen,
  Info,
  RotateCcw,
  Sparkles,
  Square,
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
import {
  appendBuildEvent,
  ensureLesson3Level2FromLevel1,
} from '../../../storage/projectFactory';
import { UNASSIGNED_PROFILE_ID, type Project } from '../../../types/project';
import {
  PANORAMA_ASPECT_PRESETS,
  PANORAMA_FLOW_URL,
  PANORAMA_THEME_IDEAS,
  type PanoramaAspectPreset,
  type PanoramaThemeId,
  buildLesson3PanoramaPrompt,
  calculatePanoramaSizing,
  evaluatePanoramaDimensions,
} from '../../../utils/lesson3Prompts';
import { resolveLevelBackgroundContrastVeil } from '../../../utils/platformNormalization';
import { soundFx } from '../../../utils/soundFx';
import { UnifiedAssetLibraryModal } from '../../library/UnifiedAssetLibraryModal';
import {
  PanoramaCameraChecker,
  PanoramaCustomThemeArtwork,
  PanoramaFormatExampleArt,
  PanoramaPrincipleComparison,
} from './Lesson3PanoramaVisuals';
import { Lesson3SequentialStage } from './Lesson3SequentialStage';
import { Lesson3WarmupCard } from './Lesson3WarmupCard';

interface Lesson3PanoramaStepProps {
  project: Project;
  onUpdateProject: (updater: (prev: Project) => Project) => void;
}

async function readImageFileMetadata(
  file: File,
): Promise<{ width: number; height: number; img: HTMLImageElement }> {
  const url = URL.createObjectURL(file);
  try {
    return await new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () =>
        resolve({
          width: img.naturalWidth || 1280,
          height: img.naturalHeight || 540,
          img,
        });
      img.onerror = () => reject(new Error('Файл не распознан как изображение'));
      img.src = url;
    });
  } finally {
    URL.revokeObjectURL(url);
  }
}

interface FramingCropBox {
  sx: number;
  sy: number;
  sw: number;
  sh: number;
  outW: number;
  outH: number;
}

/**
 * Computes a strictly proportional source crop rectangle inside (srcW × srcH)
 * targeting `targetRatio` with uniform `zoom >= 1` and normalized `offsetX`, `offsetY` in [0, 100].
 * Never stretches X and Y differently.
 */
function computeProportionalCropBox(
  srcW: number,
  srcH: number,
  targetRatio: number,
  zoom: number,
  offsetX: number,
  offsetY: number,
): FramingCropBox {
  const safeSrcW = Math.max(1, srcW);
  const safeSrcH = Math.max(1, srcH);
  const srcRatio = safeSrcW / safeSrcH;

  let baseSw: number;
  let baseSh: number;
  if (srcRatio >= targetRatio) {
    baseSh = safeSrcH;
    baseSw = Math.min(safeSrcW, Math.round(baseSh * targetRatio));
  } else {
    baseSw = safeSrcW;
    baseSh = Math.min(safeSrcH, Math.round(baseSw / Math.max(0.1, targetRatio)));
  }

  const safeZoom = Math.max(1, Math.min(2, zoom));
  const sw = Math.max(32, Math.round(baseSw / safeZoom));
  const sh = Math.max(32, Math.round(baseSh / safeZoom));

  const maxOffsetX = Math.max(0, safeSrcW - sw);
  const maxOffsetY = Math.max(0, safeSrcH - sh);
  const sx = Math.round((Math.max(0, Math.min(100, offsetX)) / 100) * maxOffsetX);
  const sy = Math.round((Math.max(0, Math.min(100, offsetY)) / 100) * maxOffsetY);

  // Output preserves exact cropped proportions (scaled cleanly to target height >= 540 when large)
  const outH = Math.max(540, Math.min(1080, sh));
  const outW = Math.max(64, Math.round(outH * (sw / sh)));
  return { sx, sy, sw, sh, outW, outH };
}

async function renderProportionallyFramedBlob(
  sourceFile: File,
  cropBox: FramingCropBox,
): Promise<File> {
  const url = URL.createObjectURL(sourceFile);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Не удалось прочитать исходник для кадрирования'));
      el.src = url;
    });
    const canvas = document.createElement('canvas');
    canvas.width = cropBox.outW;
    canvas.height = cropBox.outH;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D недоступен');
    ctx.imageSmoothingEnabled = true;
    if ('imageSmoothingQuality' in ctx) ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(
      img,
      cropBox.sx,
      cropBox.sy,
      cropBox.sw,
      cropBox.sh,
      0,
      0,
      cropBox.outW,
      cropBox.outH,
    );
    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error('Не удалось сохранить кадрированную панораму'))),
        'image/png',
      );
    });
    const baseName = sourceFile.name.replace(/\.[^.]+$/, '') || 'panorama';
    return new File([blob], `${baseName}_framed.png`, { type: 'image/png' });
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function Lesson3PanoramaStep({
  project,
  onUpdateProject,
}: Lesson3PanoramaStepProps) {
  const l3 = project.missions?.['mission-03']?.lesson3;
  const level2 = project.runnerGame.levels[1];
  const referenceLevel = level2 || project.runnerGame.levels[0];

  const initialSizing = useMemo(
    () => calculatePanoramaSizing(referenceLevel),
    [referenceLevel],
  );

  const [presetId, setPresetId] = useState<PanoramaAspectPreset>(
    l3?.customPanoramaAspect ||
      level2?.panoramicAspectPreset ||
      initialSizing.recommendedPresetId,
  );
  const [selectedThemeId, setSelectedThemeId] = useState<PanoramaThemeId>(
    (l3?.customPanoramaThemeId as PanoramaThemeId) || 'floating_islands',
  );
  const [customScene, setCustomScene] = useState<string>(
    l3?.customPanoramaCustomScene || '',
  );
  const [techHelpOpen, setTechHelpOpen] = useState(false);
  const [framingOpen, setFramingOpen] = useState(false);
  const [framingZoom, setFramingZoom] = useState<number>(
    l3?.customPanoramaFraming?.zoom ?? 1,
  );
  const [framingOffsetX, setFramingOffsetX] = useState<number>(
    l3?.customPanoramaFraming?.offsetX ?? 50,
  );
  const [framingOffsetY, setFramingOffsetY] = useState<number>(
    l3?.customPanoramaFraming?.offsetY ?? 50,
  );
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const [framingNotice, setFramingNotice] = useState('');
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [previewSrc, setPreviewSrc] = useState('');
  const [previewDims, setPreviewDims] = useState<{ width: number; height: number } | null>(
    null,
  );
  const [originalSrc, setOriginalSrc] = useState('');
  const [originalDims, setOriginalDims] = useState<{ width: number; height: number } | null>(
    null,
  );
  const [heroUrl, setHeroUrl] = useState('');
  const [aspectConfirmedLocal, setAspectConfirmedLocal] = useState(false);
  const [themeConfirmedLocal, setThemeConfirmedLocal] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const framingSectionRef = useRef<HTMLDivElement>(null);

  const activePanoramaRef = l3?.customPanoramaRef || level2?.backgroundRef || '';
  const warmupSolved = Boolean(
    l3?.warmupAnswers?.['m3-s5-panorama']?.solved || activePanoramaRef,
  );
  const aspectDone = Boolean(
    aspectConfirmedLocal || l3?.customPanoramaAspect || activePanoramaRef,
  );
  const themeDone = Boolean(
    themeConfirmedLocal || l3?.customPanoramaThemeId || activePanoramaRef,
  );
  const activeAssetId =
    l3?.customPanoramaAssetId ||
    (activePanoramaRef.startsWith('blob:') ? activePanoramaRef.slice(5) : '');
  const activeAssetRecord = useMemo(
    () => project.assets.find((a) => a.assetId === activeAssetId),
    [project.assets, activeAssetId],
  );
  const originalBackupId =
    l3?.customPanoramaOriginalAssetId || activeAssetRecord?.originalAssetId || '';

  const sizing = useMemo(
    () => calculatePanoramaSizing(referenceLevel, presetId),
    [referenceLevel, presetId],
  );
  const promptText = useMemo(
    () =>
      buildLesson3PanoramaPrompt({
        presetId,
        customScene,
        brief: project.gameBrief,
        themeId: selectedThemeId,
        sizing,
      }),
    [presetId, customScene, project.gameBrief, selectedThemeId, sizing],
  );
  const dimsFeedback = useMemo(
    () =>
      evaluatePanoramaDimensions(
        previewDims?.width,
        previewDims?.height,
        presetId,
        referenceLevel,
      ),
    [previewDims, presetId, referenceLevel],
  );

  // Resolve hero idle sprite for visual examples & live camera preview
  useEffect(() => {
    let cancelled = false;
    let objUrl = '';
    const heroRef =
      project.runnerGame.character.poses.idle ||
      project.runnerGame.character.lesson1HeroRef ||
      '';
    async function loadHero() {
      if (!heroRef) {
        setHeroUrl('');
        return;
      }
      if (heroRef.startsWith('blob:')) {
        const rec = await getAssetBlob(project.projectId, heroRef.slice(5));
        if (cancelled) return;
        if (rec?.blob) {
          objUrl = URL.createObjectURL(rec.blob);
          setHeroUrl(objUrl);
          return;
        }
      }
      if (heroRef.startsWith('preset:')) {
        const resolved =
          (await resolvePresetAssetDataUrlAsync(heroRef)) ||
          resolvePresetAssetDataUrl(heroRef);
        if (!cancelled) setHeroUrl(resolved || '');
        return;
      }
      if (!cancelled) setHeroUrl(heroRef);
    }
    void loadHero();
    return () => {
      cancelled = true;
      if (objUrl) URL.revokeObjectURL(objUrl);
    };
  }, [
    project.projectId,
    project.runnerGame.character.poses.idle,
    project.runnerGame.character.lesson1HeroRef,
  ]);

  // Resolve active panorama preview URL & dimensions
  useEffect(() => {
    let cancelled = false;
    let objectUrl = '';

    async function loadPreview() {
      if (!activePanoramaRef) {
        setPreviewSrc('');
        setPreviewDims(null);
        return;
      }
      if (activePanoramaRef.startsWith('blob:')) {
        const assetId = activePanoramaRef.slice(5);
        const assetMeta = project.assets.find((a) => a.assetId === assetId);
        const blob = await getAssetBlob(project.projectId, assetId);
        if (cancelled) return;
        if (blob) {
          objectUrl = URL.createObjectURL(blob.blob);
          setPreviewSrc(objectUrl);
          if (assetMeta?.width && assetMeta?.height) {
            setPreviewDims({ width: assetMeta.width, height: assetMeta.height });
          } else {
            const img = new Image();
            img.onload = () => {
              if (!cancelled) {
                setPreviewDims({ width: img.naturalWidth, height: img.naturalHeight });
              }
            };
            img.src = objectUrl;
          }
          return;
        }
      }
      const presetUrl = activePanoramaRef.startsWith('preset:')
        ? (await resolvePresetAssetDataUrlAsync(activePanoramaRef)) ||
          resolvePresetAssetDataUrl(activePanoramaRef)
        : activePanoramaRef;
      if (cancelled) return;
      setPreviewSrc(presetUrl || '');
      if (presetUrl) {
        const img = new Image();
        img.onload = () => {
          if (!cancelled) {
            setPreviewDims({ width: img.naturalWidth, height: img.naturalHeight });
          }
        };
        img.src = presetUrl;
      }
    }

    void loadPreview();
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [activePanoramaRef, project.projectId, project.assets]);

  // Resolve untouched original backup URL & dimensions for non-destructive framing
  useEffect(() => {
    let cancelled = false;
    let origUrl = '';
    async function loadOriginal() {
      if (!originalBackupId) {
        setOriginalSrc('');
        setOriginalDims(null);
        return;
      }
      const rec = await getAssetBlob(project.projectId, originalBackupId);
      if (cancelled || !rec?.blob) {
        if (!cancelled) {
          setOriginalSrc('');
          setOriginalDims(null);
        }
        return;
      }
      origUrl = URL.createObjectURL(rec.blob);
      setOriginalSrc(origUrl);
      const img = new Image();
      img.onload = () => {
        if (!cancelled) {
          setOriginalDims({ width: img.naturalWidth, height: img.naturalHeight });
        }
      };
      img.src = origUrl;
    }
    void loadOriginal();
    return () => {
      cancelled = true;
      if (origUrl) URL.revokeObjectURL(origUrl);
    };
  }, [originalBackupId, project.projectId]);

  const syncPanoramaMeta = useCallback(
    (patch: {
      aspect?: PanoramaAspectPreset;
      themeId?: PanoramaThemeId;
      customScene?: string;
      cameraChecked?: boolean;
    }) => {
      onUpdateProject((prev) => {
        const prevM3 = prev.missions['mission-03'] ?? {
          missionId: 'mission-03',
          status: 'in_progress' as const,
          steps: {},
        };
        const nextLevels =
          patch.aspect && prev.runnerGame.levels[1]
            ? prev.runnerGame.levels.map((lvl, idx) =>
                idx === 1 ? { ...lvl, panoramicAspectPreset: patch.aspect } : lvl,
              )
            : prev.runnerGame.levels;
        return {
          ...prev,
          runnerGame: {
            ...prev.runnerGame,
            levels: nextLevels,
          },
          missions: {
            ...prev.missions,
            'mission-03': {
              ...prevM3,
              lesson3: {
                ...(prevM3.lesson3 || {}),
                ...(patch.aspect ? { customPanoramaAspect: patch.aspect } : {}),
                ...(patch.themeId ? { customPanoramaThemeId: patch.themeId } : {}),
                ...(patch.customScene !== undefined
                  ? { customPanoramaCustomScene: patch.customScene }
                  : {}),
                ...(patch.cameraChecked ? { customPanoramaCameraChecked: true } : {}),
              },
            },
          },
        };
      });
    },
    [onUpdateProject],
  );

  const applyPanoramaToProject = (
    ref: string,
    assetId: string,
    nextPreset: PanoramaAspectPreset,
    newAssetRecords?: Project['assets'],
    extraLesson3?: {
      originalAssetId?: string;
      framing?: { zoom: number; offsetX: number; offsetY: number };
    },
  ) => {
    onUpdateProject((prev) => {
      const prevM3 = prev.missions['mission-03'] ?? {
        missionId: 'mission-03',
        status: 'in_progress' as const,
        steps: {},
      };
      const ensuredLevels = ensureLesson3Level2FromLevel1(prev.runnerGame, {
        panoramaRef: ref,
        panoramaAspect: nextPreset,
      });
      let nextAssets = prev.assets;
      for (const rec of newAssetRecords || []) {
        nextAssets = upsertAssetRecord(nextAssets, rec);
      }
      return {
        ...prev,
        runnerGame: {
          ...prev.runnerGame,
          levels: ensuredLevels,
        },
        assets: nextAssets,
        missions: {
          ...prev.missions,
          'mission-03': {
            ...prevM3,
            lesson3: {
              ...(prevM3.lesson3 || {}),
              customPanoramaAssetId: assetId,
              customPanoramaRef: ref,
              customPanoramaAspect: nextPreset,
              customPanoramaThemeId: selectedThemeId,
              customPanoramaCustomScene: customScene,
              ...(extraLesson3?.originalAssetId !== undefined
                ? { customPanoramaOriginalAssetId: extraLesson3.originalAssetId }
                : {}),
              ...(extraLesson3?.framing
                ? { customPanoramaFraming: extraLesson3.framing }
                : {}),
              level2Created: true,
            },
          },
        },
      };
    });
  };

  const handleUploadPanorama = async (file: File) => {
    setBusy(true);
    setUploadError('');
    setFramingNotice('');
    try {
      const dims = await readImageFileMetadata(file);
      const id = `l3-panorama-${Date.now()}`;
      const ref = `blob:${id}`;

      const { originalAssetId, backupRecord } = await saveOriginalAssetBackup({
        projectId: project.projectId,
        targetAssetId: id,
        originalFile: file,
        label: customScene.trim() || `Панорама Уровня 2 (${presetId})`,
      });

      await saveAssetBlob(project.projectId, id, file, file.name);
      await saveCustomAssetToLibrary({
        ownerProfileId: project.ownerProfileId || UNASSIGNED_PROFILE_ID,
        category: 'backgrounds',
        title: customScene.trim() || `Панорама Уровня 2 (${presetId})`,
        tags: [presetId, 'Панорама'],
        purpose: 'background',
        materialRole: 'background',
        blob: file,
        fileName: file.name,
        width: dims.width,
        height: dims.height,
        hasAlpha: false,
        source: 'lesson3-wizard',
        aspectPreset: presetId,
      });

      const now = new Date().toISOString();
      setPreviewDims({ width: dims.width, height: dims.height });
      setFramingZoom(1);
      setFramingOffsetX(50);
      setFramingOffsetY(50);

      applyPanoramaToProject(
        ref,
        id,
        presetId,
        [
          {
            assetId: id,
            fileName: file.name,
            mimeType: file.type || 'image/png',
            size: file.size,
            width: dims.width,
            height: dims.height,
            hasAlpha: false,
            purpose: 'background',
            label: customScene.trim() || `Панорама Уровня 2 (${presetId})`,
            originalAssetId,
            createdAt: now,
          },
          backupRecord,
        ],
        {
          originalAssetId,
          framing: { zoom: 1, offsetX: 50, offsetY: 50 },
        },
      );

      onUpdateProject((prev) => ({
        ...prev,
        buildEvents: appendBuildEvent(
          prev.buildEvents,
          'Добавлена панорама Уровня 2',
          `${dims.width}×${dims.height} px · ${presetId}`,
        ),
      }));

      // Automatically open framing helper when uploaded aspect differs markedly from chosen target
      const check = evaluatePanoramaDimensions(dims.width, dims.height, presetId, referenceLevel);
      if (check.isTooWideWarning || check.isNarrowWarning) {
        setFramingOpen(true);
      }
      soundFx.playSuccess();
    } catch (err) {
      setUploadError(
        err instanceof Error ? err.message : 'Не удалось загрузить панораму',
      );
      soundFx.playError();
    } finally {
      setBusy(false);
    }
  };

  const framingSourceDims = originalDims || previewDims;
  const framingSourceUrl = originalSrc || previewSrc;
  const cropPreviewBox = useMemo(() => {
    if (!framingSourceDims) return null;
    return computeProportionalCropBox(
      framingSourceDims.width,
      framingSourceDims.height,
      sizing.targetAspectRatio,
      framingZoom,
      framingOffsetX,
      framingOffsetY,
    );
  }, [framingSourceDims, sizing.targetAspectRatio, framingZoom, framingOffsetX, framingOffsetY]);

  const handleApplyProportionalFraming = async () => {
    if (!cropPreviewBox || !activeAssetId) return;
    setBusy(true);
    setUploadError('');
    setFramingNotice('');
    try {
      let sourceFile = await restoreOriginalAssetFile({
        projectId: project.projectId,
        originalAssetId: originalBackupId || activeAssetId,
        fallbackAssetId: activeAssetId,
      });
      if (!sourceFile && previewSrc) {
        const res = await fetch(previewSrc);
        const blob = await res.blob();
        sourceFile = new File([blob], 'panorama.png', { type: blob.type || 'image/png' });
      }
      if (!sourceFile) {
        throw new Error('Исходный файл панорамы не найден');
      }

      // Ensure backup exists before replacing active blob
      let ensuredOriginalId = originalBackupId;
      let backupRecord: Project['assets'][number] | undefined;
      if (!ensuredOriginalId) {
        const saved = await saveOriginalAssetBackup({
          projectId: project.projectId,
          targetAssetId: activeAssetId,
          originalFile: sourceFile,
          label: activeAssetRecord?.label || `Панорама Уровня 2 (${presetId})`,
        });
        ensuredOriginalId = saved.originalAssetId;
        backupRecord = saved.backupRecord;
      }

      const framedFile = await renderProportionallyFramedBlob(sourceFile, cropPreviewBox);
      await saveAssetBlob(project.projectId, activeAssetId, framedFile, framedFile.name);
      await saveCustomAssetToLibrary({
        ownerProfileId: project.ownerProfileId || UNASSIGNED_PROFILE_ID,
        category: 'backgrounds',
        title: `${customScene.trim() || 'Панорама Уровня 2'} (${presetId})`,
        tags: [presetId, 'Панорама'],
        purpose: 'background',
        materialRole: 'background',
        blob: framedFile,
        fileName: framedFile.name,
        width: cropPreviewBox.outW,
        height: cropPreviewBox.outH,
        hasAlpha: false,
        source: 'lesson3-wizard',
        aspectPreset: presetId,
      });

      const updatedRecord: Project['assets'][number] = {
        ...(activeAssetRecord || {
          assetId: activeAssetId,
          purpose: 'background' as const,
          label: `Панорама Уровня 2 (${presetId})`,
          createdAt: new Date().toISOString(),
        }),
        fileName: framedFile.name,
        mimeType: 'image/png',
        size: framedFile.size,
        width: cropPreviewBox.outW,
        height: cropPreviewBox.outH,
        originalAssetId: ensuredOriginalId,
      };
      setPreviewDims({ width: cropPreviewBox.outW, height: cropPreviewBox.outH });
      applyPanoramaToProject(
        `blob:${activeAssetId}`,
        activeAssetId,
        presetId,
        backupRecord ? [updatedRecord, backupRecord] : [updatedRecord],
        {
          originalAssetId: ensuredOriginalId,
          framing: {
            zoom: framingZoom,
            offsetX: framingOffsetX,
            offsetY: framingOffsetY,
          },
        },
      );
      setFramingNotice(
        `Применено пропорциональное кадрирование: ${cropPreviewBox.outW}×${cropPreviewBox.outH} px (без искажения).`,
      );
      soundFx.playSuccess();
    } catch (err) {
      setUploadError(
        err instanceof Error ? err.message : 'Не удалось применить кадрирование',
      );
      soundFx.playError();
    } finally {
      setBusy(false);
    }
  };

  const handleRestoreOriginal = async () => {
    if (!originalBackupId || !activeAssetId) return;
    setBusy(true);
    setUploadError('');
    setFramingNotice('');
    try {
      const origFile = await restoreOriginalAssetFile({
        projectId: project.projectId,
        originalAssetId: originalBackupId,
      });
      if (!origFile) {
        throw new Error('Резервный оригинал панорамы не найден');
      }
      const dims = await readImageFileMetadata(origFile);
      await saveAssetBlob(project.projectId, activeAssetId, origFile, origFile.name);
      const restoredRecord: Project['assets'][number] = {
        ...(activeAssetRecord || {
          assetId: activeAssetId,
          purpose: 'background' as const,
          label: `Панорама Уровня 2 (${presetId})`,
          createdAt: new Date().toISOString(),
        }),
        fileName: origFile.name,
        mimeType: origFile.type || 'image/png',
        size: origFile.size,
        width: dims.width,
        height: dims.height,
        originalAssetId: originalBackupId,
      };
      setPreviewDims({ width: dims.width, height: dims.height });
      setFramingZoom(1);
      setFramingOffsetX(50);
      setFramingOffsetY(50);
      applyPanoramaToProject(`blob:${activeAssetId}`, activeAssetId, presetId, [restoredRecord], {
        originalAssetId: originalBackupId,
        framing: { zoom: 1, offsetX: 50, offsetY: 50 },
      });
      setFramingNotice(`Восстановлен исходник ${dims.width}×${dims.height} px.`);
      soundFx.playClick();
    } catch (err) {
      setUploadError(
        err instanceof Error ? err.message : 'Не удалось восстановить оригинал',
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

  const activeContrast = level2?.backgroundContrast || 'softer';
  const contrastVeil = resolveLevelBackgroundContrastVeil(activeContrast);

  const updatePanoramaContrast = (nextContrast: 'natural' | 'softer' | 'lighter') => {
    soundFx.playClick();
    onUpdateProject((prev) => {
      const ensuredLevels = ensureLesson3Level2FromLevel1(prev.runnerGame, {
        panoramaRef: activePanoramaRef || undefined,
        panoramaAspect: presetId,
      }).map((lvl, idx) =>
        idx === 1 ? { ...lvl, backgroundContrast: nextContrast } : lvl,
      );
      return {
        ...prev,
        runnerGame: {
          ...prev.runnerGame,
          levels: ensuredLevels,
        },
      };
    });
  };

  const activePresetSpec =
    PANORAMA_ASPECT_PRESETS.find((p) => p.id === presetId) ?? PANORAMA_ASPECT_PRESETS[1];
  const recommendedMetrics =
    sizing.presetsWithMetrics.find((m) => m.preset.id === sizing.recommendedPresetId) ??
    sizing.presetsWithMetrics[1];
  const isNonRecommendedFormat = presetId !== sizing.recommendedPresetId;

  const [panoPromptChecks, setPanoPromptChecks] = useState<number[]>(() =>
    project.missions?.['mission-03']?.lesson3?.promptChecklistConfirmed?.panorama
      ? [0, 1, 2]
      : [],
  );
  const [panoAiChecks, setPanoAiChecks] = useState<number[]>(() =>
    project.missions?.['mission-03']?.lesson3?.aiSelfCheckConfirmed?.panorama
      ? [0, 1, 2]
      : [],
  );
  const [panoGuideOpen, setPanoGuideOpen] = useState(false);

  const togglePanoPromptCheck = (idx: number) => {
    soundFx.playClick();
    const next = panoPromptChecks.includes(idx)
      ? panoPromptChecks.filter((i) => i !== idx)
      : [...panoPromptChecks, idx];
    setPanoPromptChecks(next);
    if (next.length >= 3) {
      onUpdateProject((prev) => {
        const m3 = prev.missions['mission-03'] ?? {
          missionId: 'mission-03',
          status: 'in_progress' as const,
          steps: {},
        };
        return {
          ...prev,
          missions: {
            ...prev.missions,
            'mission-03': {
              ...m3,
              lesson3: {
                ...(m3.lesson3 || {}),
                promptChecklistConfirmed: {
                  ...(m3.lesson3?.promptChecklistConfirmed || {}),
                  panorama: true,
                },
              },
            },
          },
        };
      });
    }
  };

  const togglePanoAiCheck = (idx: number) => {
    soundFx.playClick();
    const next = panoAiChecks.includes(idx)
      ? panoAiChecks.filter((i) => i !== idx)
      : [...panoAiChecks, idx];
    setPanoAiChecks(next);
    if (next.length >= 3) {
      onUpdateProject((prev) => {
        const m3 = prev.missions['mission-03'] ?? {
          missionId: 'mission-03',
          status: 'in_progress' as const,
          steps: {},
        };
        return {
          ...prev,
          missions: {
            ...prev.missions,
            'mission-03': {
              ...m3,
              lesson3: {
                ...(m3.lesson3 || {}),
                aiSelfCheckConfirmed: {
                  ...(m3.lesson3?.aiSelfCheckConfirmed || {}),
                  panorama: true,
                },
              },
            },
          },
        };
      });
    }
  };

  return (
    <div className="space-y-6" data-testid="lesson3-panorama-step">
      <Lesson3WarmupCard
        project={project}
        stepId="m3-s5-panorama"
        onUpdateProject={onUpdateProject}
      />

      <Lesson3SequentialStage
        unlocked={warmupSolved}
        completed={aspectDone}
        testId="lesson3-panorama-aspect-stage"
        lockHint="Сначала ответь на вопрос разминки вверху про широкий фон — и откроется выбор пропорции панорамы."
      >
        <div className="space-y-6">
          {/* PART 1: Principle Comparison (two visually distinct landscapes) */}
          <PanoramaPrincipleComparison heroImageSrc={heroUrl} />

          {/* PART 2: Smart Recommendation + Format Selector */}
          <section
            data-testid="lesson3-panorama-format-section"
            className="rounded-3xl border border-[#DFE9E7] bg-white p-5 sm:p-6 space-y-4"
          >
        <div className="space-y-1.5">
          <div className="text-xs font-extrabold uppercase tracking-wider text-[#6E52B8]">
            Часть 2 · Формат панорамы
          </div>
          <h3 className="font-display font-extrabold text-xl text-[#1E2E35]">
            Выбери пропорцию широкого фона для Уровня 2
          </h3>
          <p className="text-sm text-[#384E57] leading-relaxed">
            <strong>Соотношение сторон</strong> — это то, во сколько раз ширина картинки больше её
            высоты. Чем длиннее твой уровень, тем шире нужна панорама, чтобы пейзаж не
            заканчивался раньше времени.
          </p>
        </div>

        {/* Smart Recommendation Banner */}
        <div
          data-testid="panorama-smart-recommendation"
          className="rounded-2xl border border-[#20B5A7]/40 bg-[#EAF8F6] p-4 space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm sm:text-base font-extrabold text-[#135954]">
              <Sparkles className="w-4 h-4 text-[#168E86] shrink-0" />
              <span>
                Твой Уровень 2 сейчас занимает {sizing.levelCols} клеток. Мы рекомендуем формат{' '}
                {sizing.recommendedPresetId}
              </span>
            </div>
            {presetId !== sizing.recommendedPresetId && (
              <button
                type="button"
                onClick={() => {
                  soundFx.playClick();
                  setPresetId(sizing.recommendedPresetId);
                  setAspectConfirmedLocal(true);
                  syncPanoramaMeta({ aspect: sizing.recommendedPresetId });
                }}
                className="min-h-[34px] px-3 py-1 rounded-xl bg-white border border-[#20B5A7] text-xs font-extrabold text-[#137972] hover:bg-[#D7F4EF] cursor-pointer"
              >
                Выбрать {sizing.recommendedPresetId}
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div className="rounded-xl bg-white/90 border border-[#BFE7E2] px-3.5 py-2.5">
              <div className="text-[11px] font-bold text-[#667D82]">Длина твоего Уровня 2</div>
              <div className="font-display font-extrabold text-sm text-[#1E2E35] tabular-nums">
                {sizing.levelCols} клеток
              </div>
            </div>
            <div className="rounded-xl bg-white/90 border border-[#BFE7E2] px-3.5 py-2.5">
              <div className="text-[11px] font-bold text-[#667D82]">Рекомендуемый размер</div>
              <div className="font-display font-extrabold text-sm text-[#137972] tabular-nums">
                {sizing.recommendedPresetId} · {sizing.recommendedWidthPx}×{sizing.viewportHeight} px
              </div>
            </div>
            <div className="rounded-xl bg-white/90 border border-[#BFE7E2] px-3.5 py-2.5">
              <div className="text-[11px] font-bold text-[#667D82]">Ожидаемое покрытие маршрута</div>
              <div className="font-display font-extrabold text-sm text-[#1E2E35] tabular-nums">
                ~{recommendedMetrics.coveragePercent}% пути (1:1 без обрыва)
              </div>
            </div>
          </div>
        </div>

        {/* 3 Real Proportional Visual Format Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
          {sizing.presetsWithMetrics.map((m) => {
            const p = m.preset;
            const active = presetId === p.id;
            const isRecommended = sizing.recommendedPresetId === p.id;
            return (
              <button
                key={p.id}
                type="button"
                data-testid={`panorama-preset-card-${p.id}`}
                onClick={() => {
                  soundFx.playClick();
                  setPresetId(p.id);
                  setAspectConfirmedLocal(true);
                  syncPanoramaMeta({ aspect: p.id });
                }}
                className={`p-3.5 rounded-2xl border-2 text-left flex flex-col gap-2.5 cursor-pointer transition-colors ${
                  active
                    ? 'bg-[#F5F2FC] border-[#9679DD]'
                    : 'bg-[#F8FBFA] border-[#DFE9E7] hover:border-[#9679DD]'
                }`}
              >
                <PanoramaFormatExampleArt presetId={p.id} selected={active} />

                <div className="space-y-1">
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <span className="font-display font-extrabold text-sm text-[#1E2E35]">
                      {p.label}
                    </span>
                    {isRecommended && (
                      <span className="text-[11px] font-extrabold text-[#137972] bg-[#EAF8F6] px-2 py-0.5 rounded-lg border border-[#20B5A7]/30">
                        Рекомендуем
                      </span>
                    )}
                  </div>
                  <div className="text-xs font-bold text-[#6E52B8] tabular-nums">
                    Около {m.equivalentCols} клеток · {m.renderWidthPx}×{m.renderHeightPx} px
                  </div>
                  <p className="text-xs text-[#384E57] leading-snug">{p.hint}</p>
                </div>
              </button>
            );
          })}
        </div>

        {/* Consequence warning if child picks a different format */}
        {isNonRecommendedFormat && (
          <div className="rounded-2xl border border-[#F3C54A] bg-[#FFFDF4] p-3.5 space-y-2">
            <div className="flex items-start gap-2.5 text-xs sm:text-sm text-[#5C4408]">
              <AlertTriangle className="w-4 h-4 text-[#D99B16] shrink-0 mt-0.5" />
              <div className="space-y-1">
                <div className="font-extrabold text-[#4C3A0D]">
                  {sizing.isShorterThanLevel
                    ? `Формат ${presetId} короче твоего уровня (~${sizing.coveragePercent}% маршрута)`
                    : sizing.isWiderThanLevel
                      ? `Формат ${presetId} намного шире твоего уровня (${sizing.coveragePercent}% маршрута)`
                      : `Выбран формат ${presetId} вместо рекомендованного ${sizing.recommendedPresetId}`}
                </div>
                <p className="text-xs leading-relaxed">
                  {sizing.isShorterThanLevel
                    ? 'Камера пойдёт по уровню медленнее, и пейзаж раскроется не так широко. Изображение при этом НЕ растягивается.'
                    : sizing.isWiderThanLevel
                      ? 'В игре будет видна только часть сверхширокого пейзажа или камера пролистает его быстрее. После загрузки ты сможешь выбрать нужную область без искажения.'
                      : 'Ты можешь свободно использовать этот формат — мы сохраним правильные пропорции и покажем покрытие на проверке камеры.'}
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Secondary Collapsible Technical Reference */}
        <div className="pt-1 flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => {
              soundFx.playClick();
              setTechHelpOpen((v) => !v);
            }}
            className="text-xs font-bold text-[#667D82] hover:text-[#168E86] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Info className="w-3.5 h-3.5" />
            <span>Дополнительная справка (точные размеры в пикселях)</span>
            <ChevronDown
              className={`w-3.5 h-3.5 transition-transform ${techHelpOpen ? 'rotate-180' : ''}`}
            />
          </button>

          {!aspectDone && (
            <button
              type="button"
              data-testid="panorama-confirm-aspect-btn"
              onClick={() => {
                soundFx.playSuccess();
                setAspectConfirmedLocal(true);
                syncPanoramaMeta({ aspect: presetId });
              }}
              className="min-h-[42px] px-4 py-2 rounded-xl bg-[#20B5A7] hover:bg-[#168E86] text-white text-xs sm:text-sm font-extrabold inline-flex items-center gap-2 cursor-pointer shadow-xs"
            >
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>Подтвердить формат ({presetId}) и перейти дальше</span>
            </button>
          )}
        </div>

          {techHelpOpen && (
            <div className="mt-2.5 rounded-2xl bg-[#F8FBFA] border border-[#DFE9E7] p-4 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div>
                <div className="font-bold text-[#667D82]">Окно камеры игры</div>
                <div className="font-display font-extrabold text-sm text-[#263D45] tabular-nums">
                  {sizing.viewportWidth}×{sizing.viewportHeight} px
                </div>
              </div>
              <div>
                <div className="font-bold text-[#667D82]">
                  Длина Уровня 2 ({sizing.levelCols} × {sizing.tileSize} px)
                </div>
                <div className="font-display font-extrabold text-sm text-[#263D45] tabular-nums">
                  {sizing.levelLengthPx} px (пропорция {sizing.levelTargetAspectRatio}:1)
                </div>
              </div>
              <div>
                <div className="font-bold text-[#168E86]">Расчёт для {presetId}</div>
                <div className="font-display font-extrabold text-sm text-[#168E86] tabular-nums">
                  {sizing.idealRenderWidthPx}×{sizing.idealRenderHeightPx} px
                </div>
              </div>
            </div>
          )}
          </section>
        </div>
      </Lesson3SequentialStage>

      {/* PART 3: 7-Card Illustrated Themes Gallery */}
      <Lesson3SequentialStage
        unlocked={warmupSolved && aspectDone}
        completed={themeDone}
        testId="lesson3-panorama-theme-stage"
        lockHint="Сначала выбери формат панорамы или подтверди рекомендованный размер выше — тогда откроется выбор тематики пейзажа."
      >
      <section
        data-testid="lesson3-panorama-themes"
        className="rounded-3xl border border-[#DFE9E7] bg-white p-5 sm:p-6 space-y-4"
      >
        <div className="space-y-1">
          <div className="text-xs font-extrabold uppercase tracking-wider text-[#137972]">
            Часть 3 · Идеи для пейзажа
          </div>
          <h3 className="font-display font-extrabold text-xl text-[#1E2E35]">
            Выбери тематику панорамы или опиши свой мир
          </h3>
          <p className="text-xs sm:text-sm text-[#384E57] leading-relaxed">
            Это <strong>примеры для вдохновения</strong> — не готовые фоны для вставки, а сюжеты,
            которые автоматически обновят промпт под твой мир и палитру.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {PANORAMA_THEME_IDEAS.map((idea) => {
            const active = selectedThemeId === idea.id;
            return (
              <button
                key={idea.id}
                type="button"
                data-testid={`panorama-theme-card-${idea.id}`}
                onClick={() => {
                  soundFx.playClick();
                  setSelectedThemeId(idea.id);
                  setThemeConfirmedLocal(true);
                  syncPanoramaMeta({ themeId: idea.id });
                }}
                className={`p-3 rounded-2xl border-2 text-left flex flex-col gap-2.5 cursor-pointer transition-colors ${
                  active
                    ? 'bg-[#EAF8F6] border-[#20B5A7]'
                    : 'bg-[#F8FBFA] border-[#DFE9E7] hover:border-[#20B5A7]'
                }`}
              >
                {idea.imageSrc ? (
                  <div className="w-full aspect-video rounded-xl overflow-hidden border border-[#DFE9E7] bg-[#162B31]">
                    <img
                      src={idea.imageSrc}
                      alt={idea.title}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </div>
                ) : (
                  <PanoramaCustomThemeArtwork />
                )}

                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="font-display font-extrabold text-sm text-[#1E2E35]">
                      {idea.title}
                    </span>
                    {active && <CheckCircle2 className="w-4 h-4 text-[#168E86] shrink-0" />}
                  </div>
                  <p className="text-xs text-[#384E57] leading-snug">{idea.description}</p>
                </div>
              </button>
            );
          })}
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="panorama-custom-scene-input"
            className="block text-xs font-extrabold text-[#263D45]"
          >
            Свои детали пейзажа (необязательно):
          </label>
          <input
            id="panorama-custom-scene-input"
            type="text"
            value={customScene}
            onChange={(e) => {
              const val = e.target.value;
              setCustomScene(val);
              syncPanoramaMeta({ customScene: val });
            }}
            placeholder="Например: от тихой берёзовой опушки через старый акведук к светящемуся кристаллу на горизонте"
            className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] text-sm text-[#263D45] focus:outline-none focus:border-[#20B5A7]"
          />
        </div>
        {!themeDone && (
          <div className="flex justify-end pt-1">
            <button
              type="button"
              data-testid="panorama-confirm-theme-btn"
              onClick={() => {
                soundFx.playSuccess();
                setThemeConfirmedLocal(true);
                syncPanoramaMeta({ themeId: selectedThemeId });
              }}
              className="min-h-[42px] px-4 py-2 rounded-xl bg-[#20B5A7] hover:bg-[#168E86] text-white text-xs sm:text-sm font-extrabold inline-flex items-center gap-2 cursor-pointer shadow-xs"
            >
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>Подтвердить тематику и открыть генерацию</span>
            </button>
          </div>
        )}
      </section>
      </Lesson3SequentialStage>

      {/* PART 4: Prompt Builder & Google Flow (read-first + large buttons) */}
      <Lesson3SequentialStage
        unlocked={warmupSolved && aspectDone && themeDone}
        completed={Boolean(activePanoramaRef)}
        testId="lesson3-panorama-prompt-stage"
        lockHint="Сначала выбери тематику пейзажа или подтверди выбор выше — тогда откроется промпт и загрузка панорамы."
      >
      <div className="space-y-6">
      <section
        data-testid="lesson3-panorama-prompt-section"
        className="rounded-3xl border border-[#DFE9E7] bg-white p-5 sm:p-6 space-y-4"
      >
        <div className="space-y-1">
          <div className="text-xs font-extrabold uppercase tracking-wider text-[#137972]">
            Часть 4 · Генерация панорамы
          </div>
          <h3 className="font-display font-extrabold text-xl text-[#1E2E35]">
            Сначала прочитай промпт для панорамы, потом открой Google Flow
          </h3>
          <p className="text-xs sm:text-sm text-[#4C656C]">
            Убедись, что промпт описывает широкий дальний пейзаж без платформ и героя, и только после этого копируй.
          </p>
        </div>

        <div
          data-testid="panorama-prompt-box"
          className="rounded-2xl border border-[#DFE9E7] bg-[#F8FBFA] p-4 text-xs sm:text-sm text-[#263D45] leading-relaxed select-all"
        >
          {promptText}
        </div>

        {/* Soft read-first micro-checklist */}
        <div className="rounded-2xl border border-[#9679DD]/35 bg-[#F8F5FE] p-3.5 space-y-2">
          <div className="text-xs sm:text-sm font-extrabold text-[#4B3687]">
            Проверь промпт перед копированием:
          </div>
          <div className="space-y-1.5">
            {[
              `Выбран широкий формат ${presetId} без текста и рамок`,
              'В промпте описан только дальний фон — БЕЗ платформ, героя и врагов',
              'Цвета спокойнее, чтобы герой и бонусы потом не потерялись на фоне',
            ].map((item, idx) => {
              const checked =
                Boolean(project.missions?.['mission-03']?.lesson3?.promptChecklistConfirmed?.panorama) ||
                panoPromptChecks.includes(idx);
              return (
                <button
                  key={item}
                  type="button"
                  onClick={() => togglePanoPromptCheck(idx)}
                  className={`w-full min-h-[40px] px-3 py-2 rounded-xl border text-left text-xs sm:text-sm font-bold flex items-center gap-2.5 cursor-pointer transition-colors ${
                    checked
                      ? 'bg-[#EAF8F6] border-[#20B5A7] text-[#116E67]'
                      : 'bg-white border-[#DFE9E7] text-[#263D45] hover:border-[#9679DD]'
                  }`}
                >
                  {checked ? (
                    <CheckSquare className="w-4 h-4 text-[#168E86] shrink-0" />
                  ) : (
                    <Square className="w-4 h-4 text-[#8DA2A6] shrink-0" />
                  )}
                  <span>{item}</span>
                </button>
              );
            })}
          </div>
        </div>

        <button
          type="button"
          data-testid="copy-panorama-prompt-btn"
          onClick={() => void handleCopyPrompt()}
          className="min-h-[48px] px-5 py-2.5 rounded-xl bg-[#20B5A7] hover:bg-[#168E86] text-white text-sm font-extrabold inline-flex items-center gap-2 whitespace-nowrap cursor-pointer shadow-xs"
        >
          {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
          <span>{copied ? 'Промпт скопирован!' : 'Скопировать промпт'}</span>
        </button>

        {/* Pre-link clear steps + LARGE buttons */}
        <div className="rounded-2xl border-2 border-[#20B5A7]/35 bg-[#F4FBF9] p-4 space-y-3.5">
          <div className="space-y-1.5">
            <div className="text-sm sm:text-base font-extrabold text-[#116E67]">
              Что нужно сделать дальше — прочитай перед нажатием кнопок:
            </div>
            <ol className="space-y-1.5 text-xs sm:text-sm text-[#263D45] font-semibold">
              {[
                'Нажми большую фиолетовую кнопку «Нажми, чтобы открыть Google Flow».',
                activePresetSpec.flowTip,
                'Скачай панораму (удалять фон НЕ нужно — это сплошной пейзаж) и загрузи ниже.',
              ].map((line, idx) => (
                <li key={line} className="flex items-start gap-2">
                  <span className="w-5 h-5 rounded-md bg-[#20B5A7] text-white text-xs font-extrabold inline-flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
                    {idx + 1}
                  </span>
                  <span className="leading-snug">{line}</span>
                </li>
              ))}
            </ol>
          </div>

          <div className="flex flex-wrap items-stretch gap-3">
            <button
              type="button"
              onClick={() => {
                soundFx.playClick();
                setPanoGuideOpen((prev) => !prev);
              }}
              className="min-h-[50px] px-5 py-3 rounded-xl border-2 border-[#6E52B8] bg-white hover:bg-[#F5F2FC] text-sm font-extrabold text-[#4B3687] inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <BookOpen className="w-4 h-4 text-[#6E52B8]" />
              <span>{panoGuideOpen ? 'Скрыть инструкцию' : 'Открыть инструкцию'}</span>
            </button>

            <a
              href={PANORAMA_FLOW_URL}
              target="_blank"
              rel="noopener noreferrer"
              data-testid="open-google-flow-panorama-btn"
              onClick={() => soundFx.playClick()}
              className="min-h-[50px] px-5 py-3 rounded-xl bg-[#6E52B8] hover:bg-[#5B41A1] text-white text-sm font-display font-extrabold inline-flex items-center justify-center gap-2 shadow-xs"
            >
              <Sparkles className="w-4 h-4 shrink-0" />
              <span>Нажми, чтобы открыть Google Flow</span>
              <ExternalLink className="w-4 h-4 shrink-0" />
            </a>
          </div>

          {panoGuideOpen && (
            <div className="rounded-xl border border-[#9679DD]/35 bg-white p-3.5 space-y-1.5 text-xs sm:text-sm text-[#263D45]">
              <div className="font-extrabold text-[#4B3687]">Как создать панораму без ошибок:</div>
              <ol className="list-decimal pl-5 space-y-1 leading-snug">
                <li>Нажми «Скопировать промпт» и перейди в Google Flow.</li>
                <li>{activePresetSpec.flowTip}</li>
                <li>Проверь, чтобы на картинке был только дальний пейзаж без платформ, героя, врагов и текста.</li>
                <li>Сохрани картинку на компьютер и загрузи её в Части 5 ниже.</li>
              </ol>
            </div>
          )}
        </div>

        {/* AI Quality Self-Check */}
        <div className="rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] p-3.5 space-y-2">
          <div className="text-xs sm:text-sm font-extrabold text-[#263D45]">
            Нейросеть предлагает картинку, а проверяешь её ты! Отметь после генерации:
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {[
              'На фоне нет лишних платформ и героя',
              'Цвета спокойные и не спорят с бонусами',
              'Широкая сцена без надписей и обрезов',
            ].map((label, idx) => {
              const checked =
                Boolean(project.missions?.['mission-03']?.lesson3?.aiSelfCheckConfirmed?.panorama) ||
                panoAiChecks.includes(idx);
              return (
                <button
                  key={label}
                  type="button"
                  onClick={() => togglePanoAiCheck(idx)}
                  className={`min-h-[40px] px-3 py-2 rounded-xl border text-left text-xs font-bold flex items-center gap-2 cursor-pointer transition-colors ${
                    checked
                      ? 'bg-[#EAF8F6] border-[#20B5A7] text-[#116E67]'
                      : 'bg-white border-[#DFE9E7] text-[#4C656C] hover:border-[#20B5A7]'
                  }`}
                >
                  {checked ? (
                    <CheckSquare className="w-4 h-4 text-[#168E86] shrink-0" />
                  ) : (
                    <Square className="w-4 h-4 text-[#8DA2A6] shrink-0" />
                  )}
                  <span className="leading-snug">{label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* PART 5: Upload, Dimension Check & Proportional Framing */}
      <section
        ref={framingSectionRef}
        data-testid="lesson3-panorama-upload-section"
        className="rounded-3xl border border-[#DFE9E7] bg-white p-5 sm:p-6 space-y-4"
      >
        <div className="space-y-1">
          <div className="text-xs font-extrabold uppercase tracking-wider text-[#137972]">
            Часть 5 · Загрузка и подготовка панорамы
          </div>
          <h3 className="font-display font-extrabold text-xl text-[#1E2E35]">
            Загрузи готовую панораму или выбери из библиотеки
          </h3>
          <p className="text-xs sm:text-sm text-[#384E57]">
            Студия проверит реальные размеры изображения, сохранит резервный оригинал и никогда не
            растянет картинку непропорционально.
          </p>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/*"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (file) void handleUploadPanorama(file);
          }}
        />

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={busy}
            data-testid="lesson3-upload-panorama-btn"
            onClick={() => fileInputRef.current?.click()}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-[#20B5A7] hover:bg-[#168E86] text-white font-display font-bold text-xs sm:text-sm inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Upload className="w-4 h-4" />
            <span>{activePanoramaRef ? 'Заменить панораму' : 'Загрузить панораму'}</span>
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
            <span>Выбрать из библиотеки</span>
          </button>

          {previewSrc && activeAssetId && (
            <button
              type="button"
              onClick={() => {
                soundFx.playClick();
                setFramingOpen((v) => !v);
              }}
              className={`min-h-[44px] px-4 py-2 rounded-xl border text-xs sm:text-sm font-bold inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer ${
                framingOpen
                  ? 'bg-[#F5F2FC] border-[#9679DD] text-[#5B40A4]'
                  : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#263D45] hover:border-[#9679DD]'
              }`}
            >
              <Crop className="w-4 h-4" />
              <span>{framingOpen ? 'Скрыть подгонку области' : 'Подогнать область без искажения'}</span>
            </button>
          )}
        </div>

        {uploadError && (
          <div className="p-3 rounded-xl bg-[#FFF3EF] border border-[#F28C69] text-xs font-bold text-[#B54325] flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{uploadError}</span>
          </div>
        )}

        {framingNotice && (
          <div className="p-3 rounded-xl bg-[#EAF8F6] border border-[#20B5A7]/50 text-xs font-bold text-[#135954] flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-[#168E86]" />
            <span>{framingNotice}</span>
          </div>
        )}

        {previewSrc && previewDims && (
          <div className="space-y-3">
            <div
              className={`p-3.5 rounded-2xl border text-xs sm:text-sm font-semibold flex items-start gap-2.5 ${
                dimsFeedback.isNarrowWarning
                  ? 'bg-[#FFF9E8] border-[#F3C54A] text-[#6E5109]'
                  : dimsFeedback.isTooWideWarning
                    ? 'bg-[#F5F2FC] border-[#9679DD]/50 text-[#43346D]'
                    : 'bg-[#EAF8F6] border-[#20B5A7]/50 text-[#135954]'
              }`}
            >
              {dimsFeedback.isNarrowWarning || dimsFeedback.isTooWideWarning ? (
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-[#D99B16]" />
              ) : (
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-[#168E86]" />
              )}
              <div className="space-y-1">
                <div>{dimsFeedback.message}</div>
                <div className="text-[11px] font-bold opacity-85 tabular-nums">
                  Загружено: {previewDims.width}×{previewDims.height} px ({dimsFeedback.aspectRatio}:1) ·
                  На экране 540 px: ширина {dimsFeedback.renderedWidthAt540} px (уровень{' '}
                  {sizing.levelLengthPx} px)
                </div>
              </div>
            </div>

            {/* Proportional Framing / Cropping Preview (visible on demand) */}
            {framingOpen && framingSourceUrl && framingSourceDims && cropPreviewBox && (
              <div
                data-testid="panorama-proportional-framing"
                className="rounded-2xl border border-[#9679DD]/40 bg-[#FAF8FE] p-4 space-y-3.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-display font-extrabold text-sm text-[#263D45]">
                      Подгонка области под формат {presetId} (пропорции сохраняются)
                    </div>
                    <p className="text-xs text-[#667D82]">
                      Зелёная рамка — область, которая останется в игре. Затемнённые края не
                      обрежутся без твоего подтверждения.
                    </p>
                  </div>
                  {originalBackupId && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleRestoreOriginal()}
                      className="min-h-[36px] px-3 py-1 rounded-xl border border-[#DFE9E7] bg-white hover:border-[#20B5A7] text-xs font-bold text-[#263D45] inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Восстановить оригинал</span>
                    </button>
                  )}
                </div>

                {/* Visual crop rectangle overlay on source image */}
                <div className="relative w-full max-w-2xl mx-auto rounded-xl overflow-hidden border border-[#DFE9E7] bg-[#162B31]">
                  <img
                    src={framingSourceUrl}
                    alt="Исходная панорама для кадрирования"
                    referrerPolicy="no-referrer"
                    className="w-full h-auto block select-none"
                  />
                  {/* Dim overlay outside crop box using box-shadow trick */}
                  <div
                    className="absolute border-2 border-[#20B5A7] pointer-events-none"
                    style={{
                      left: `${(cropPreviewBox.sx / framingSourceDims.width) * 100}%`,
                      top: `${(cropPreviewBox.sy / framingSourceDims.height) * 100}%`,
                      width: `${(cropPreviewBox.sw / framingSourceDims.width) * 100}%`,
                      height: `${(cropPreviewBox.sh / framingSourceDims.height) * 100}%`,
                      boxShadow: '0 0 0 9999px rgba(22, 43, 49, 0.58)',
                    }}
                  >
                    <span className="absolute top-1 left-1 px-1.5 py-0.5 rounded bg-[#20B5A7] text-white text-[10px] font-extrabold">
                      Активная область {cropPreviewBox.outW}×{cropPreviewBox.outH}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  <label className="space-y-1 block">
                    <span className="font-bold text-[#263D45] flex justify-between">
                      <span>Масштаб (без растяжения)</span>
                      <span className="tabular-nums">{framingZoom.toFixed(2)}×</span>
                    </span>
                    <input
                      type="range"
                      min={1}
                      max={1.8}
                      step={0.05}
                      value={framingZoom}
                      onChange={(e) => setFramingZoom(Number(e.target.value))}
                      className="w-full accent-[#9679DD]"
                    />
                  </label>
                  <label className="space-y-1 block">
                    <span className="font-bold text-[#263D45] flex justify-between">
                      <span>Сдвиг по горизонтали</span>
                      <span className="tabular-nums">{framingOffsetX}%</span>
                    </span>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={framingOffsetX}
                      onChange={(e) => setFramingOffsetX(Number(e.target.value))}
                      className="w-full accent-[#9679DD]"
                    />
                  </label>
                  <label className="space-y-1 block">
                    <span className="font-bold text-[#263D45] flex justify-between">
                      <span>Высота горизонта</span>
                      <span className="tabular-nums">{framingOffsetY}%</span>
                    </span>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={framingOffsetY}
                      onChange={(e) => setFramingOffsetY(Number(e.target.value))}
                      className="w-full accent-[#9679DD]"
                    />
                  </label>
                </div>

                <div className="flex flex-wrap items-center justify-end gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleApplyProportionalFraming()}
                    className="min-h-[40px] px-4 py-2 rounded-xl bg-[#9679DD] hover:bg-[#7E5FD0] text-white font-display font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Crop className="w-4 h-4" />
                    <span>Применить область без искажения</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </section>
      </div>
      </Lesson3SequentialStage>

      {/* PART 6: Live Camera Movement Check & Contrast Modes */}
      <Lesson3SequentialStage
        unlocked={Boolean(activePanoramaRef)}
        completed={Boolean(l3?.customPanoramaCameraChecked)}
        testId="lesson3-panorama-camera-stage"
        lockHint="Сначала загрузи панораму или выбери фон из библиотеки выше — тогда откроется проверка движения камеры."
      >
      <PanoramaCameraChecker
        previewSrc={previewSrc}
        previewDims={previewDims}
        sizing={sizing}
        dimsFeedback={dimsFeedback}
        contrastVeil={contrastVeil}
        activeContrast={activeContrast}
        onChangeContrast={updatePanoramaContrast}
        heroImageSrc={heroUrl}
        onScrollVerified={() => syncPanoramaMeta({ cameraChecked: true })}
        onRequestFramingFocus={() => {
          setFramingOpen(true);
          framingSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }}
      />
      </Lesson3SequentialStage>

      <UnifiedAssetLibraryModal
        isOpen={libraryOpen}
        project={project}
        initialCategory="backgrounds"
        selectionMode
        selectionButtonLabel="Выбрать фоном Уровня 2"
        onClose={() => setLibraryOpen(false)}
        onSelectEntry={({ ref, assetRecord, entry }) => {
          setLibraryOpen(false);
          const nextPreset = entry.aspectPreset || presetId;
          setPresetId(nextPreset);
          setFramingZoom(1);
          setFramingOffsetX(50);
          setFramingOffsetY(50);
          applyPanoramaToProject(
            ref,
            assetRecord?.assetId || entry.id,
            nextPreset,
            assetRecord ? [assetRecord] : undefined,
          );
        }}
      />
    </div>
  );
}
