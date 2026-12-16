import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  Coins,
  Eraser,
  Heart,
  Info,
  KeyRound,
  Lightbulb,
  Sparkles,
  Upload,
  Zap,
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
  type Project,
} from '../../../types/project';
import { isJpegImageFile, runTechnicalImageCheck } from '../../../utils/imageTechnicalCheck';
import {
  BONUS_APPEARANCE_OPTIONS,
  BONUS_INSPIRATION_EXAMPLES,
  LESSON3_STEP4_BONUS_EFFECTS,
  SUPPORTED_BONUS_EFFECTS,
  buildLesson3BonusPrompt,
  getBonusEffectSummarySentence,
  getRecommendedBonusAppearances,
  type BonusAppearanceId,
  type SupportedBonusEffectId,
} from '../../../utils/lesson3Prompts';
import { inferThemeIdFromWorld } from '../../../utils/levelEditorLibrary';
import { normalizeObjectSpriteFile } from '../../../utils/platformNormalization';
import { soundFx } from '../../../utils/soundFx';
import {
  UnifiedAssetTransformEditor,
  type UnifiedAssetTransformValue,
} from '../../common/UnifiedAssetTransformEditor';
import { WhiteBgRemoverModal } from '../../common/WhiteBgRemoverModal';
import {
  BonusActionDemoPreview,
  BonusBgRemovalComparison,
  BonusConceptCompareCards,
  BonusTestMiniStage,
} from './Lesson3BonusVisuals';
import { Lesson3PromptGuideCard } from './Lesson3PromptGuideCard';
import { Lesson3SequentialStage } from './Lesson3SequentialStage';
import { Lesson3WarmupCard } from './Lesson3WarmupCard';

interface Lesson3BonusStepProps {
  project: Project;
  onUpdateProject: (updater: (prev: Project) => Project) => void;
  showStepHeader?: boolean;
}

type Step4SelectableEffectId = 'points' | 'life' | 'energy' | 'unlock_door';

function normalizeStep4Effect(val: unknown): Step4SelectableEffectId {
  if (val === 'life' || val === 'energy' || val === 'unlock_door') return val;
  return 'points';
}

function normalizeBonusPointsValue(val: unknown): 1 | 5 | 10 {
  if (val === 1 || val === 5 || val === 10) return val;
  return 5;
}

export function Lesson3BonusStep({
  project,
  onUpdateProject,
  showStepHeader = false,
}: Lesson3BonusStepProps) {
  const l3 = project.missions?.['mission-03']?.lesson3;
  const activeThemeId =
    project.runnerGame.levels[0]?.themeId ||
    inferThemeIdFromWorld(project.gameBrief.world || '');
  const ownerProfileId = project.ownerProfileId || UNASSIGNED_PROFILE_ID;
  const hasProfile = ownerProfileId !== UNASSIGNED_PROFILE_ID;

  const existingRef = l3?.customBonusRef;
  const existingAssetMeta = useMemo(
    () => project.assets.find((a) => `blob:${a.assetId}` === existingRef),
    [project.assets, existingRef],
  );
  const existingObjSettings = existingRef
    ? project.runnerGame.objectSettings?.[existingRef]
    : undefined;

  const rawSavedEffect: SupportedBonusEffectId =
    (existingObjSettings?.effect as SupportedBonusEffectId | undefined) ||
    l3?.customBonusEffect ||
    'points';
  const initialEffect = normalizeStep4Effect(rawSavedEffect);

  const initialPoints: 1 | 5 | 10 = normalizeBonusPointsValue(
    l3?.customBonusPoints ?? existingObjSettings?.points ?? 5,
  );

  const initialShapeId: BonusAppearanceId = (() => {
    const saved = l3?.customBonusShapeId;
    if (saved && BONUS_APPEARANCE_OPTIONS.some((a) => a.id === saved)) {
      return saved as BonusAppearanceId;
    }
    const ef = LESSON3_STEP4_BONUS_EFFECTS.find((e) => e.id === initialEffect);
    return ef?.defaultDirectionId || 'star';
  })();

  const [bonusEffect, setBonusEffect] = useState<Step4SelectableEffectId>(initialEffect);
  const [bonusPoints, setBonusPoints] = useState<1 | 5 | 10>(initialPoints);
  const [shapeId, setShapeId] = useState<BonusAppearanceId>(initialShapeId);
  const [itemTitle, setItemTitle] = useState<string>(
    l3?.customBonusTitle ||
      existingObjSettings?.title ||
      existingAssetMeta?.label ||
      BONUS_APPEARANCE_OPTIONS.find((a) => a.id === initialShapeId)?.title ||
      'Мой бонус',
  );
  const [customIdea, setCustomIdea] = useState<string>('');
  const [titleTouched, setTitleTouched] = useState<boolean>(
    Boolean(l3?.customBonusTitle || existingObjSettings?.title),
  );
  const [actionConfirmed, setActionConfirmed] = useState<boolean>(() =>
    Boolean(l3?.customBonusEffect || existingRef),
  );
  const [shapeConfirmed, setShapeConfirmed] = useState<boolean>(() =>
    Boolean(l3?.customBonusShapeId || existingRef),
  );
  const warmupSolved = Boolean(
    l3?.warmupAnswers?.['m3-s3-bonus']?.solved || existingRef,
  );
  const actionDone = Boolean(actionConfirmed || l3?.customBonusEffect || existingRef);
  const shapeDone = Boolean(shapeConfirmed || l3?.customBonusShapeId || existingRef);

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
  const [appearanceSpriteUrls, setAppearanceSpriteUrls] = useState<Record<string, string>>({});

  const fileInputRef = useRef<HTMLInputElement>(null);
  const rawUploadFileRef = useRef<File | null>(null);

  useEffect(() => {
    return () => {
      if (stagedPreviewUrl) URL.revokeObjectURL(stagedPreviewUrl);
    };
  }, [stagedPreviewUrl]);

  // Resolve inspiration example thumbnails once (strictly for visual inspiration)
  useEffect(() => {
    let active = true;
    const init: Record<string, string> = {};
    for (const opt of BONUS_INSPIRATION_EXAMPLES) {
      init[opt.id] = resolvePresetAssetDataUrl(opt.samplePresetRef);
    }
    setAppearanceSpriteUrls(init);
    Promise.all(
      BONUS_INSPIRATION_EXAMPLES.map(
        async (opt) =>
          [
            opt.id,
            (await resolvePresetAssetDataUrlAsync(opt.samplePresetRef)) ||
              resolvePresetAssetDataUrl(opt.samplePresetRef),
          ] as const,
      ),
    )
      .then((pairs) => {
        if (!active) return;
        const next: Record<string, string> = {};
        for (const [id, u] of pairs) {
          if (u) next[id] = u;
        }
        setAppearanceSpriteUrls((prev) => ({ ...prev, ...next }));
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const firstSolidPlatformRef =
    project.runnerGame.levels[0]?.tilemap?.cells.find((c) => c.kind === 'solid')?.ref || '';
  const surfaceRef =
    project.runnerGame.levels[0]?.groundRef || firstSolidPlatformRef || 'preset:tile:forest-ground';

  // Resolve uploaded bonus, hero, and ground previews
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

  const worldRecommendation = useMemo(
    () => getRecommendedBonusAppearances(project.gameBrief.world, activeThemeId),
    [project.gameBrief.world, activeThemeId],
  );

  const activeBonusMeta = useMemo(
    () =>
      LESSON3_STEP4_BONUS_EFFECTS.find((e) => e.id === bonusEffect) ??
      LESSON3_STEP4_BONUS_EFFECTS[0],
    [bonusEffect],
  );

  const effectiveBonusPoints: 1 | 5 | 10 =
    bonusEffect === 'points' ? bonusPoints : activeBonusMeta.defaultPoints;

  const promptText = useMemo(
    () =>
      buildLesson3BonusPrompt({
        directionId: shapeId,
        effectId: bonusEffect,
        bonusTitle: itemTitle,
        customIdea,
        brief: project.gameBrief,
        themeId: activeThemeId,
      }),
    [shapeId, bonusEffect, itemTitle, customIdea, project.gameBrief, activeThemeId],
  );

  // Sync effect / points / shape / title into project state without coupling shape <-> effect
  const syncBonusConfigToProject = useCallback(
    (patch: {
      effect?: Step4SelectableEffectId;
      points?: 1 | 5 | 10;
      shapeId?: BonusAppearanceId;
      title?: string;
    }) => {
      onUpdateProject((prev) => {
        const prevM3 = prev.missions['mission-03'] ?? {
          missionId: 'mission-03',
          status: 'in_progress' as const,
          steps: {},
        };
        const prevL3 = prevM3.lesson3 || {};
        const nextEffect = patch.effect ?? bonusEffect;
        const nextMeta =
          SUPPORTED_BONUS_EFFECTS.find((e) => e.id === nextEffect) ??
          LESSON3_STEP4_BONUS_EFFECTS[0];
        const nextPoints =
          nextEffect === 'points'
            ? patch.points ?? bonusPoints
            : nextMeta.defaultPoints;
        const nextShape = patch.shapeId ?? shapeId;
        const nextTitle = (patch.title !== undefined ? patch.title : itemTitle).trim();
        const curRef = prevL3.customBonusRef;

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
                      points: nextPoints,
                      ...(nextEffect === 'energy' ? { energyDurationSec: 6 } : {}),
                      title:
                        nextTitle ||
                        prev.runnerGame.objectSettings?.[curRef]?.title ||
                        nextMeta.title,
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
                ...prevL3,
                customBonusEffect: nextEffect,
                customBonusPoints: nextPoints,
                customBonusShapeId: nextShape,
                ...(nextTitle ? { customBonusTitle: nextTitle } : {}),
              },
            },
          },
        };
      });
    },
    [onUpdateProject, bonusEffect, bonusPoints, shapeId, itemTitle],
  );

  const handleSelectEffect = (nextEffect: Step4SelectableEffectId) => {
    soundFx.playClick();
    setActionConfirmed(true);
    setBonusEffect(nextEffect);
    const meta =
      LESSON3_STEP4_BONUS_EFFECTS.find((e) => e.id === nextEffect) ??
      LESSON3_STEP4_BONUS_EFFECTS[0];
    const nextPts = nextEffect === 'points' ? bonusPoints : meta.defaultPoints;
    // Independence: changing action never overwrites chosen visual shapeId or custom title
    syncBonusConfigToProject({ effect: nextEffect, points: nextPts });
  };

  const handleSelectPoints = (pts: 1 | 5 | 10) => {
    soundFx.playClick();
    setActionConfirmed(true);
    setBonusPoints(pts);
    syncBonusConfigToProject({ effect: 'points', points: pts });
  };

  const handleSelectShape = (nextShape: BonusAppearanceId) => {
    soundFx.playClick();
    setShapeConfirmed(true);
    setShapeId(nextShape);
    const shapeOpt = BONUS_APPEARANCE_OPTIONS.find((a) => a.id === nextShape);
    let nextTitle = itemTitle;
    if (!titleTouched && shapeOpt && nextShape !== 'custom') {
      nextTitle = shapeOpt.title;
      setItemTitle(shapeOpt.title);
    }
    // Independence: inspiration selection never inserts a preset asset or changes bonusEffect
    syncBonusConfigToProject({ shapeId: nextShape, title: nextTitle });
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

      const id = `l3-bonus-${Date.now()}`;
      const ref = `blob:${id}`;
      const shapeTitle =
        BONUS_APPEARANCE_OPTIONS.find((a) => a.id === shapeId)?.title || 'Бонус';
      const cleanTitle =
        itemTitle.trim() || customIdea.trim() || shapeTitle;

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
          category: 'bonuses',
          title: cleanTitle,
          tags: [shapeTitle, activeBonusMeta.title, activeThemeId].filter(Boolean),
          purpose: 'collectible',
          materialRole: 'collectible',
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
          collectibleEffect: bonusEffect,
          collectiblePoints: effectiveBonusPoints,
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
              purpose: 'collectible',
              label: cleanTitle,
              userLevelMaterial: true,
              internalWorkshopOnly: false,
              materialRole: 'collectible',
              originalAssetId,
              visualScale: 1,
              visualOffsetX: 0,
              visualOffsetY: 0,
              surfaceOffsetPx: 0,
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
                effect: bonusEffect,
                points: effectiveBonusPoints,
                ...(bonusEffect === 'energy' ? { energyDurationSec: 6 } : {}),
              },
            },
          },
          assets: nextAssets,
          buildEvents: appendBuildEvent(
            prev.buildEvents,
            `Создан свой бонус (${cleanTitle})`,
            `${activeBonusMeta.title} · ${storedWidth}×${storedHeight} px`,
          ),
          missions: {
            ...prev.missions,
            'mission-03': {
              ...prevM3,
              lesson3: {
                ...(prevM3.lesson3 || {}),
                customBonusAssetId: id,
                customBonusRef: ref,
                customBonusEffect: bonusEffect,
                customBonusPoints: effectiveBonusPoints,
                customBonusShapeId: shapeId,
                customBonusTitle: cleanTitle,
              },
            },
          },
        };
      });

      setSavedNotice(
        `Бонус «${cleanTitle}» загружен! Теперь проверь его в мини-сцене внизу.`,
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
              'Бонус',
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

  const levelGoalIsKey = Boolean(
    project.runnerGame.levels[1]?.primaryGoal?.collectKey ||
      project.runnerGame.levels[0]?.primaryGoal?.collectKey ||
      project.runnerGame.gameRules?.primaryGoal?.collectKey,
  );

  const effectIcon = (id: Step4SelectableEffectId) => {
    switch (id) {
      case 'points':
        return <Coins className="w-5 h-5 text-[#D98B14]" />;
      case 'life':
        return <Heart className="w-5 h-5 text-[#E1583E] fill-[#E1583E]" />;
      case 'energy':
        return <Zap className="w-5 h-5 text-[#0284C7]" />;
      case 'unlock_door':
        return <KeyRound className="w-5 h-5 text-[#168E86]" />;
    }
  };

  return (
    <div className="space-y-6" data-testid="lesson3-craft-bonus">
      {showStepHeader && (
        <div className="rounded-3xl border border-[#DFE9E7] bg-white p-5 sm:p-6 space-y-2">
          <div className="text-sm font-extrabold uppercase tracking-wider text-[#168E86]">
            Урок 3 · Шаг 4
          </div>
          <h2 className="font-display font-extrabold text-[26px] sm:text-[30px] text-[#263D45] leading-tight">
            4. Создай свой игровой бонус!
          </h2>
          <p className="text-base text-[#4C656C] leading-relaxed">
            Придумай награду, которую игрок сможет найти и подобрать во время игры. Выбери, что она
            даёт, создай её внешний вид и проверь результат.
          </p>
        </div>
      )}

      <Lesson3WarmupCard
        project={project}
        stepId="m3-s3-bonus"
        onUpdateProject={onUpdateProject}
      />

      {/* PART 1 & PART 2: Concept + Choose Bonus Action */}
      <Lesson3SequentialStage
        unlocked={warmupSolved}
        completed={actionDone}
        lockHint="Сначала ответь на короткий вопрос разминки выше — откроется выбор действия бонуса."
      >
      <div className="space-y-6">
      <BonusConceptCompareCards />

      {/* PART 2: Choose Bonus Action (strictly 4 distinct mechanics with live demonstrations) */}
      <section
        data-testid="lesson3-bonus-part2-action"
        className="rounded-3xl border border-[#DFE9E7] bg-white p-5 sm:p-6 space-y-4"
      >
        <div className="space-y-1">
          <div className="text-sm font-extrabold text-[#168E86]">
            Часть 2 · Выбери действие бонуса
          </div>
          <h3 className="font-display font-extrabold text-xl text-[#263D45]">
            Что получит игрок, когда подберёт твой предмет?
          </h3>
          <p className="text-[15px] text-[#4C656C] leading-snug">
            Каждое из 4 действий работает в реальном движке игры — выбери нужное и посмотри на мини-пример.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {LESSON3_STEP4_BONUS_EFFECTS.map((ef) => {
            const efId = ef.id as Step4SelectableEffectId;
            const selected = bonusEffect === efId;
            return (
              <div
                key={ef.id}
                role="button"
                tabIndex={0}
                data-testid={`lesson3-bonus-effect-${ef.id}`}
                onClick={() => handleSelectEffect(efId)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    handleSelectEffect(efId);
                  }
                }}
                className={`p-4 rounded-2xl border-2 text-left flex flex-col justify-between gap-3 cursor-pointer transition-all ${
                  selected
                    ? 'bg-[#EAF8F6] border-[#20B5A7] shadow-xs'
                    : 'bg-[#F8FBFA] border-[#DFE9E7] hover:border-[#20B5A7]'
                }`}
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <div className="w-10 h-10 rounded-xl bg-white border border-[#DFE9E7] flex items-center justify-center shrink-0">
                        {effectIcon(efId)}
                      </div>
                      <div className="font-display font-extrabold text-[18px] text-[#263D45] leading-snug">
                        {ef.title}
                      </div>
                    </div>
                    {selected && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-[#20B5A7] text-white text-xs font-extrabold shrink-0">
                        <Check className="w-3.5 h-3.5" />
                        <span>Выбрано</span>
                      </span>
                    )}
                  </div>

                  <p className="text-[15px] text-[#4C656C] leading-snug">{ef.description}</p>
                </div>

                <div className="space-y-2.5">
                  <BonusActionDemoPreview
                    effectId={efId}
                    points={efId === 'points' ? bonusPoints : ef.defaultPoints}
                    active={selected}
                  />

                  {ef.id === 'points' && selected && (
                    <div
                      className="pt-2 border-t border-[#20B5A7]/25 flex flex-wrap items-center justify-between gap-2"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <span className="text-sm font-bold text-[#135954]">
                        Сколько очков даёт:
                      </span>
                      <div className="flex items-center gap-2">
                        {([1, 5, 10] as const).map((pts) => (
                          <button
                            key={pts}
                            type="button"
                            onClick={() => handleSelectPoints(pts)}
                            className={`min-h-[36px] px-3.5 py-1 rounded-xl border text-sm font-extrabold cursor-pointer transition-colors ${
                              bonusPoints === pts
                                ? 'bg-[#20B5A7] border-[#20B5A7] text-white'
                                : 'bg-white border-[#DFE9E7] text-[#263D45] hover:border-[#20B5A7]'
                            }`}
                          >
                            +{pts}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {bonusEffect === 'unlock_door' && !levelGoalIsKey && (
          <div className="p-3.5 rounded-2xl bg-[#FFFDF4] border border-[#F3C54A] text-sm text-[#5C4408] flex items-start gap-2.5">
            <Info className="w-4 h-4 text-[#D98B14] shrink-0 mt-0.5" />
            <span>
              На уровне сейчас настроена другая главная цель, но это не помешает: как только ты
              поставишь такой ключ на уровень, финишный портал автоматически закроется на замок и
              откроется сразу после подбора ключа.
            </span>
          </div>
        )}

        <div
          data-testid="lesson3-bonus-effect-summary"
          className="p-4 rounded-2xl bg-[#F0FBF9] border border-[#20B5A7]/45 text-[15px] sm:text-base font-bold text-[#135954] flex items-center gap-2.5"
        >
          <CheckCircle2 className="w-5 h-5 text-[#168E86] shrink-0" />
          <span>{getBonusEffectSummarySentence(bonusEffect, effectiveBonusPoints)}</span>
        </div>
        {!actionDone && (
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => {
                soundFx.playSuccess();
                setActionConfirmed(true);
                syncBonusConfigToProject({ effect: bonusEffect, points: effectiveBonusPoints });
              }}
              className="min-h-[40px] px-4 py-2 rounded-xl bg-[#20B5A7] hover:bg-[#168E86] text-white text-xs font-extrabold cursor-pointer"
            >
              Подтвердить выбранное действие →
            </button>
          </div>
        )}
      </section>
      </div>
      </Lesson3SequentialStage>

      {/* PART 3: Inspiration Gallery (Strictly visual inspiration, never inserts presets or locks mechanic) */}
      <Lesson3SequentialStage
        unlocked={warmupSolved && actionDone}
        completed={shapeDone}
        lockHint="Сначала выбери или подтверди действие бонуса на этапе выше."
      >
      <section
        data-testid="lesson3-bonus-part3-appearance"
        className="rounded-3xl border border-[#DFE9E7] bg-white p-5 sm:p-6 space-y-4"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="text-sm font-extrabold text-[#168E86]">
              Часть 3 · Придумай внешний вид
            </div>
            <h3 className="font-display font-extrabold text-xl text-[#263D45]">
              Примеры форм для вдохновения
            </h3>
            <p className="text-[15px] text-[#4C656C] leading-snug">
              Посмотри примеры предметов и выбери идею образа для своего промпта или придумай
              полностью свой вариант.
            </p>
          </div>
        </div>

        <div className="p-3.5 rounded-2xl bg-[#F4F8F7] border border-[#DFE9E7] text-sm text-[#263D45] flex items-start gap-2.5">
          <Lightbulb className="w-4 h-4 text-[#168E86] shrink-0 mt-0.5" />
          <div className="space-y-0.5 leading-snug">
            <div>
              <strong>Только для вдохновения:</strong> эти картинки показывают идеи формы и не
              подставляются в игру как готовые PNG — свой бонус ты создаёшь сам в части 4.
            </div>
            <div className="text-[#4C656C]">
              Внешний вид не определяет механику: например, <strong>звезда</strong> может
              восстанавливать жизнь, а <strong>сердце</strong> — давать очки.
            </div>
          </div>
        </div>

        <div className="p-3.5 rounded-2xl bg-[#FFFDF4] border border-[#F3C54A]/80 text-sm text-[#5C4408] flex flex-wrap items-center gap-2">
          <Sparkles className="w-4 h-4 text-[#D98B14] shrink-0" />
          <span>
            <strong>Идея для мира «{worldRecommendation.worldGroupLabel}»:</strong>{' '}
            {worldRecommendation.suggestionText}
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {BONUS_INSPIRATION_EXAMPLES.map((opt) => {
            const active = shapeId === opt.id;
            const recommended = worldRecommendation.appearanceIds.includes(opt.id);
            const imgUrl = appearanceSpriteUrls[opt.id];
            return (
              <button
                key={opt.id}
                type="button"
                data-testid={`bonus-inspiration-${opt.id}`}
                onClick={() => handleSelectShape(opt.id)}
                className={`p-3.5 rounded-2xl border-2 text-left flex flex-col gap-2.5 cursor-pointer transition-all ${
                  active
                    ? 'bg-[#EAF8F6] border-[#20B5A7] shadow-xs'
                    : 'bg-[#F8FBFA] border-[#DFE9E7] hover:border-[#20B5A7]'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="w-16 h-16 rounded-2xl bg-white border border-[#DFE9E7] flex items-center justify-center p-2 shrink-0">
                    {imgUrl ? (
                      <img
                        src={imgUrl}
                        alt={`Пример формы: ${opt.title}`}
                        className="w-full h-full object-contain"
                      />
                    ) : (
                      <Sparkles className="w-6 h-6 text-[#20B5A7]" />
                    )}
                  </div>
                  {recommended && (
                    <span className="px-2 py-0.5 rounded-md bg-[#FFFDF4] border border-[#F3C54A]/80 text-xs font-bold text-[#8A6108]">
                      Идея к миру
                    </span>
                  )}
                </div>
                <div className="space-y-0.5">
                  <div className="font-display font-extrabold text-[17px] text-[#263D45] leading-snug">
                    {opt.title}
                  </div>
                  <p className="text-sm text-[#667D82] leading-snug">{opt.hint}</p>
                </div>
              </button>
            );
          })}

          <button
            type="button"
            data-testid="bonus-inspiration-custom"
            onClick={() => handleSelectShape('custom')}
            className={`p-3.5 rounded-2xl border-2 text-left flex flex-col justify-between gap-2.5 cursor-pointer transition-all ${
              shapeId === 'custom'
                ? 'bg-[#EAF8F6] border-[#20B5A7] shadow-xs'
                : 'bg-[#F8FBFA] border-[#DFE9E7] hover:border-[#20B5A7]'
            }`}
          >
            <div className="w-16 h-16 rounded-2xl bg-white border border-dashed border-[#B7D1CD] flex items-center justify-center shrink-0">
              <Sparkles className="w-6 h-6 text-[#168E86]" />
            </div>
            <div className="space-y-0.5">
              <div className="font-display font-extrabold text-[17px] text-[#263D45] leading-snug">
                Своя идея
              </div>
              <p className="text-sm text-[#667D82] leading-snug">
                Придумай полностью свой необычный предмет
              </p>
            </div>
          </button>
        </div>
        {!shapeDone && (
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => {
                soundFx.playSuccess();
                setShapeConfirmed(true);
                syncBonusConfigToProject({ shapeId });
              }}
              className="min-h-[40px] px-4 py-2 rounded-xl bg-[#20B5A7] hover:bg-[#168E86] text-white text-xs font-extrabold cursor-pointer"
            >
              Подтвердить внешний вид →
            </button>
          </div>
        )}
      </section>
      </Lesson3SequentialStage>

      {/* PART 4: Create Custom 1:1 Image & Upload Transparent PNG */}
      <Lesson3SequentialStage
        unlocked={warmupSolved && actionDone && shapeDone}
        completed={Boolean(existingRef)}
        lockHint="Сначала выбери или подтверди внешний вид бонуса на этапе 3 выше."
      >
      <section
        data-testid="lesson3-bonus-part4-create"
        className="rounded-3xl border border-[#DFE9E7] bg-white p-5 sm:p-6 space-y-5"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="text-sm font-extrabold text-[#168E86]">
              Часть 4 · Создай изображение
            </div>
            <h3 className="font-display font-extrabold text-xl text-[#263D45]">
              Сгенерируй свой уникальный бонус и загрузи прозрачный PNG
            </h3>
          </div>
          <div className="px-3.5 py-1.5 rounded-xl bg-[#EAF8F6] border border-[#20B5A7]/45 text-sm font-extrabold text-[#135954]">
            Формат: 1:1 квадрат · 1 предмет в центре
          </div>
        </div>

        {/* Inputs */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label className="block text-sm font-bold text-[#263D45] mb-1.5">
              Название твоего бонуса
            </label>
            <input
              type="text"
              value={itemTitle}
              onChange={(e) => {
                setTitleTouched(true);
                setItemTitle(e.target.value);
              }}
              onBlur={() => syncBonusConfigToProject({ title: itemTitle })}
              placeholder="Например: Звёздный кристалл"
              className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] text-[15px] text-[#263D45]"
            />
          </div>
          <div>
            <label className="block text-sm font-bold text-[#263D45] mb-1.5">
              Своё описание внешнего вида (по желанию)
            </label>
            <input
              type="text"
              value={customIdea}
              onChange={(e) => setCustomIdea(e.target.value)}
              placeholder="Например: светящиеся крылья, золотая кайма и искры"
              className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] text-[15px] text-[#263D45]"
            />
          </div>
        </div>

        <Lesson3PromptGuideCard
          project={project}
          onUpdateProject={onUpdateProject}
          promptKey="bonus"
          promptTextTestId="lesson3-bonus-prompt-text"
          title="Создай внешний вид бонуса: сначала прочитай промпт"
          promptText={promptText}
          promptReadChecklist={[
            'Указан квадратный формат 1:1 и предмет целиком в центре',
            'Есть контрастный силуэт и яркий цвет, чтобы бонус выделялся на фоне',
            'Фон чисто-белый (#FFFFFF), без лишнего текста и мелких обрезков',
          ]}
          whatToDoBeforeLink={[
            'Скопируй проверенный промпт, открой Google Flow и выбери формат 1:1.',
            'Проверь готовую картинку: предмет целый, яркий и хорошо заметен.',
            'Открой PhotoRoom, удали белый фон до серой клеточки, скачай PNG и загрузи ниже.',
          ]}
          guideSteps={[
            'Нажми «Скопировать промпт» и открой Google Flow по большой кнопке.',
            'Выставь соотношение сторон 1:1, вставь промпт и выбери лучший яркий значок.',
            'Скачай картинку и открой PhotoRoom, чтобы убрать белый фон до серой клеточки.',
            'Скачай прозрачный PNG и загрузи его кнопкой «Загрузить бонус PNG» ниже.',
          ]}
          aiQualityChecks={[
            'Бонус целиком в кадре',
            'Ярко выделяется на фоне игры',
            'Нет белого квадрата вокруг',
          ]}
          onCopyPrompt={handleCopyPrompt}
          copied={copied}
          flowButtonLabel="Нажми, чтобы открыть Google Flow"
          photoroomButtonLabel="Открыть PhotoRoom и убрать фон"
          instructionButtonLabel="Открыть инструкцию"
          onOpenBuiltInRemover={lastFile ? () => setBgModalFile(lastFile) : undefined}
          extraBottomSlot={
            <BonusBgRemovalComparison previewSrc={activePreviewImg} objectLabel="бонус" />
          }
        />

        {/* Upload + Current Bonus Preview */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          <div className="lg:col-span-7 rounded-2xl border border-[#DFE9E7] bg-[#F8FBFA] p-4 sm:p-5 flex flex-col justify-between gap-4">
            <div className="space-y-1.5">
              <div className="font-display font-extrabold text-[17px] text-[#263D45]">
                Загрузи свой прозрачный PNG
              </div>
              <p className="text-[15px] text-[#4C656C] leading-snug">
                После загрузки мы проверим прозрачность и аккуратно подгоним картинку под размер
                игровой клетки 1:1.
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
                data-testid="lesson3-upload-bonus-btn"
                onClick={() => fileInputRef.current?.click()}
                className="min-h-[46px] px-5 py-2.5 rounded-xl bg-[#20B5A7] hover:bg-[#168E86] text-white font-display font-extrabold text-[15px] inline-flex items-center gap-2 cursor-pointer"
              >
                <Upload className="w-4 h-4" />
                <span>{existingRef ? 'Заменить PNG' : 'Загрузить бонус PNG'}</span>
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
                Твой созданный бонус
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
                  Загрузи свой прозрачный PNG — предмет сразу появится здесь.
                </p>
              </div>
            ) : (
              <div className="h-44 rounded-xl border border-[#DFE9E7] bg-white flex flex-col items-center justify-center gap-2 p-3">
                <div className="w-24 h-24 rounded-2xl border border-[#F3C54A]/60 bg-[#FFFDF4] flex items-center justify-center p-2">
                  <img
                    src={activePreviewImg}
                    alt={itemTitle || 'Бонус'}
                    className="w-full h-full object-contain"
                  />
                </div>
                <div className="text-sm font-extrabold text-[#263D45] text-center truncate max-w-full">
                  {itemTitle || activeBonusMeta.title}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Collapsible Size & Position Transform Editor */}
        {activePreviewImg && (
          <div className="rounded-2xl border border-[#DFE9E7] bg-[#F8FBFA] overflow-hidden">
            <button
              type="button"
              onClick={() => setTransformOpen((v) => !v)}
              className="w-full px-4 py-3 flex items-center justify-between text-left text-sm font-bold text-[#263D45] hover:bg-[#F0F7F6] cursor-pointer"
            >
              <span>Тонкая настройка размера и положения на сетке (по желанию)</span>
              <ChevronDown
                className={`w-4 h-4 text-[#168E86] transition-transform ${transformOpen ? 'rotate-180' : ''}`}
              />
            </button>
            {transformOpen && (
              <div className="p-4 pt-1 border-t border-[#DFE9E7]">
                <UnifiedAssetTransformEditor
                  mode="collectible"
                  title="Размер и позиция бонуса на клетке"
                  imageSrc={activePreviewImg}
                  imageAlt={itemTitle || 'Бонус'}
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
      </Lesson3SequentialStage>

      {/* PART 5: Playable Mini-Scene */}
      <Lesson3SequentialStage
        unlocked={Boolean(existingRef)}
        completed={Boolean(l3?.customBonusTestedInSandbox)}
        lockHint="Загрузи прозрачный PNG бонуса на этапе 4 выше — после этого откроется мини-игра для проверки."
      >
      <BonusTestMiniStage
        project={project}
        bonusRef={existingRef}
        bonusTitle={itemTitle || activeBonusMeta.title}
        bonusEffect={bonusEffect}
        bonusPoints={effectiveBonusPoints}
        onTestedPickup={() => {
          onUpdateProject((prev) => {
            const prevM3 = prev.missions['mission-03'] ?? {
              missionId: 'mission-03',
              status: 'in_progress' as const,
              steps: {},
            };
            if (prevM3.lesson3?.customBonusTestedInSandbox) return prev;
            return {
              ...prev,
              missions: {
                ...prev.missions,
                'mission-03': {
                  ...prevM3,
                  lesson3: {
                    ...(prevM3.lesson3 || {}),
                    customBonusTestedInSandbox: true,
                  },
                },
              },
            };
          });
        }}
      />
      </Lesson3SequentialStage>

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
