import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  Coins,
  Copy,
  Eraser,
  ExternalLink,
  FolderOpen,
  Heart,
  Info,
  KeyRound,
  Search,
  Sparkles,
  Trash2,
  Trophy,
  Upload,
  Zap,
} from 'lucide-react';
import {
  OBJECT_PRESETS,
  THEME_PACKS,
  resolvePresetAssetDataUrl,
  resolvePresetAssetDataUrlAsync,
} from '../../../assets/starterLibrary';
import {
  restoreOriginalAssetFile,
  saveOriginalAssetBackup,
  upsertAssetRecord,
} from '../../../storage/assetOriginalBackup';
import { getAssetBlob, saveAssetBlob } from '../../../storage/indexeddb';
import {
  attachLibraryEntryToProject,
  deleteCustomLibraryAsset,
  listProjectFallbackLibraryEntries,
  listUnifiedLibraryEntries,
  resolveLibraryEntryPreviewUrl,
  saveCustomAssetToLibrary,
  syncProjectAssetsToProfileLibrary,
  type UnifiedLibraryEntry,
} from '../../../storage/profileAssetLibrary';
import { appendBuildEvent } from '../../../storage/projectFactory';
import {
  UNASSIGNED_PROFILE_ID,
  type ThemeId,
  type Project,
} from '../../../types/project';
import { isJpegImageFile, runTechnicalImageCheck } from '../../../utils/imageTechnicalCheck';
import {
  BONUS_APPEARANCE_OPTIONS,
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
  GOOGLE_FLOW_HELP_URL,
  GOOGLE_FLOW_URL,
  PHOTOROOM_REMOVER_URL,
} from '../../common/AssetBackgroundHelp';
import {
  UnifiedAssetTransformEditor,
  type UnifiedAssetTransformValue,
} from '../../common/UnifiedAssetTransformEditor';
import { WhiteBgRemoverModal } from '../../common/WhiteBgRemoverModal';
import { UnifiedAssetLibraryModal } from '../../library/UnifiedAssetLibraryModal';
import {
  BonusBgRemovalComparison,
  BonusConceptCompareCards,
  BonusTestMiniStage,
} from './Lesson3BonusVisuals';

interface Lesson3BonusStepProps {
  project: Project;
  onUpdateProject: (updater: (prev: Project) => Project) => void;
  showStepHeader?: boolean;
}

type BonusLibraryItem = UnifiedLibraryEntry & {
  themeId?: ThemeId;
  worldTitle?: string;
};

export function findBonusUsageAcrossProject(
  project: Project,
  entry: UnifiedLibraryEntry,
): string[] {
  const candidateRefs = new Set<string>([entry.ref]);
  if (entry.sourceKind === 'custom') {
    candidateRefs.add(`blob:proj_${entry.id}`);
    if (entry.profileAsset?.sourceAssetId) {
      candidateRefs.add(`blob:${entry.profileAsset.sourceAssetId}`);
    }
  }
  const usedIn: string[] = [];
  const l3Ref = project.missions?.['mission-03']?.lesson3?.customBonusRef;
  if (l3Ref && candidateRefs.has(l3Ref)) {
    usedIn.push('Урок 3 · активный бонус');
  }
  for (const lvl of project.runnerGame.levels || []) {
    const inRefs = (lvl.collectibleRefs || []).some((r) => candidateRefs.has(r));
    const inCells = (lvl.tilemap?.cells || []).some((c) => candidateRefs.has(c.ref));
    if (inRefs || inCells) {
      usedIn.push(lvl.name || 'Уровень');
    }
  }
  return usedIn;
}

const EFFECT_BADGE_MAP: Record<
  SupportedBonusEffectId,
  { label: string; badgeClass: string }
> = {
  points: { label: 'Очки', badgeClass: 'bg-[#FFFDF4] text-[#8A6108] border-[#F3C54A]/70' },
  life: { label: '+1 жизнь', badgeClass: 'bg-[#FFF2F4] text-[#BE123C] border-[#FDA4AF]/70' },
  energy: { label: 'Ускорение 6с', badgeClass: 'bg-[#F0F9FF] text-[#0369A1] border-[#7DD3FC]/70' },
  unlock_door: { label: 'Ключ портала', badgeClass: 'bg-[#EAF8F6] text-[#168E86] border-[#20B5A7]/50' },
  bonus: { label: 'Редкая ×2', badgeClass: 'bg-[#F5F3FF] text-[#6D28D9] border-[#C4B5FD]/70' },
};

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

  const initialEffect: SupportedBonusEffectId =
    (existingObjSettings?.effect as SupportedBonusEffectId | undefined) ||
    l3?.customBonusEffect ||
    'points';

  const initialPoints: 1 | 5 | 10 = normalizeBonusPointsValue(
    l3?.customBonusPoints ?? existingObjSettings?.points ?? 5,
  );

  const initialShapeId: BonusAppearanceId = (() => {
    const saved = l3?.customBonusShapeId;
    if (saved && BONUS_APPEARANCE_OPTIONS.some((a) => a.id === saved)) {
      return saved as BonusAppearanceId;
    }
    const ef = SUPPORTED_BONUS_EFFECTS.find((e) => e.id === initialEffect);
    return ef?.defaultDirectionId || 'coin';
  })();

  const [bonusEffect, setBonusEffect] = useState<SupportedBonusEffectId>(initialEffect);
  const [bonusPoints, setBonusPoints] = useState<1 | 5 | 10>(initialPoints);
  const [shapeId, setShapeId] = useState<BonusAppearanceId>(initialShapeId);
  const [itemTitle, setItemTitle] = useState<string>(
    l3?.customBonusTitle ||
      existingObjSettings?.title ||
      existingAssetMeta?.label ||
      BONUS_APPEARANCE_OPTIONS.find((a) => a.id === initialShapeId)?.title ||
      'Монета',
  );
  const [customIdea, setCustomIdea] = useState<string>('');
  const [titleTouched, setTitleTouched] = useState<boolean>(
    Boolean(l3?.customBonusTitle || existingObjSettings?.title),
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
  const [appearanceSpriteUrls, setAppearanceSpriteUrls] = useState<Record<string, string>>({});

  // Inline Bonus Library state
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [customLibEntries, setCustomLibEntries] = useState<BonusLibraryItem[]>([]);
  const [libPreviewUrls, setLibPreviewUrls] = useState<Record<string, string>>({});
  const [libSearch, setLibSearch] = useState('');
  const [libEffectFilter, setLibEffectFilter] = useState<'all' | SupportedBonusEffectId>('all');
  const [libWorldFilter, setLibWorldFilter] = useState<'all' | ThemeId>('all');
  const [libLoading, setLibLoading] = useState(false);
  const [attachingLibId, setAttachingLibId] = useState<string | null>(null);
  const [deleteCandidate, setDeleteCandidate] = useState<{
    entry: BonusLibraryItem;
    usedIn: string[];
  } | null>(null);
  const [deletingLib, setDeletingLib] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const rawUploadFileRef = useRef<File | null>(null);
  const createSectionRef = useRef<HTMLElement>(null);
  const librarySectionRef = useRef<HTMLElement>(null);

  useEffect(() => {
    return () => {
      if (stagedPreviewUrl) URL.revokeObjectURL(stagedPreviewUrl);
    };
  }, [stagedPreviewUrl]);

  // Resolve appearance card illustrations once
  useEffect(() => {
    let active = true;
    const init: Record<string, string> = {};
    for (const opt of BONUS_APPEARANCE_OPTIONS) {
      init[opt.id] = resolvePresetAssetDataUrl(opt.samplePresetRef);
    }
    setAppearanceSpriteUrls(init);
    Promise.all(
      BONUS_APPEARANCE_OPTIONS.map(async (opt) => [
        opt.id,
        (await resolvePresetAssetDataUrlAsync(opt.samplePresetRef)) ||
          resolvePresetAssetDataUrl(opt.samplePresetRef),
      ] as const),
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

  // Resolve active bonus, hero, and ground previews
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

  // Standard collectible items assembled directly for Step 4 inline library
  const standardBonusEntries = useMemo<BonusLibraryItem[]>(() => {
    return OBJECT_PRESETS.filter((o) => o.kind === 'collectible').map((o) => {
      const worldTitle = THEME_PACKS.find((t) => t.id === o.themeId)?.title || o.themeId;
      const inferredEffect: SupportedBonusEffectId =
        o.ref.includes('gold-key')
          ? 'unlock_door'
          : o.ref.includes('orb')
            ? 'energy'
            : (o.effect as SupportedBonusEffectId) || 'points';
      const defaultPts =
        inferredEffect === 'points'
          ? 1
          : inferredEffect === 'unlock_door'
            ? 10
            : 5;
      return {
        id: `std:${o.ref}`,
        category: 'bonuses',
        title: o.title,
        tags: ['бонус', o.themeId, worldTitle.toLowerCase()],
        sourceKind: 'standard',
        ref: o.ref,
        purpose: 'collectible',
        materialRole: 'collectible',
        createdAt: '2026-01-01T00:00:00.000Z',
        statusLabel: 'Стандартный',
        canDelete: false,
        collectibleEffect: inferredEffect,
        collectiblePoints: defaultPts,
        themeId: o.themeId,
        worldTitle,
      };
    });
  }, []);

  const loadBonusLibrary = useCallback(async () => {
    setLibLoading(true);
    try {
      let custom: BonusLibraryItem[] = [];
      if (hasProfile) {
        await syncProjectAssetsToProfileLibrary(project).catch(() => {});
        const unified = await listUnifiedLibraryEntries(ownerProfileId);
        custom = unified
          .filter((e) => e.category === 'bonuses' && e.sourceKind === 'custom')
          .map((e) => ({
            ...e,
            statusLabel: 'Мой',
          }));
      }
      if (custom.length === 0) {
        const fallback = await listProjectFallbackLibraryEntries(project);
        custom = fallback
          .filter((e) => e.category === 'bonuses')
          .map((e) => ({
            ...e,
            statusLabel: 'Мой',
          }));
      }
      setCustomLibEntries(custom);
    } finally {
      setLibLoading(false);
    }
  }, [hasProfile, ownerProfileId, project]);

  useEffect(() => {
    void loadBonusLibrary();
  }, [loadBonusLibrary, project.assets.length]);

  const allLibraryItems = useMemo<BonusLibraryItem[]>(
    () => [...customLibEntries, ...standardBonusEntries],
    [customLibEntries, standardBonusEntries],
  );

  // Resolve preview thumbnails for library items
  useEffect(() => {
    let active = true;
    const createdUrls: string[] = [];
    void (async () => {
      const pairs = await Promise.all(
        allLibraryItems.map(async (item) => {
          if (item.sourceKind === 'standard') {
            const url =
              (await resolvePresetAssetDataUrlAsync(item.ref)) ||
              resolvePresetAssetDataUrl(item.ref);
            return [item.id, url] as const;
          }
          const url = await resolveLibraryEntryPreviewUrl(
            item,
            ownerProfileId,
            project.projectId,
          );
          if (url && url.startsWith('blob:')) createdUrls.push(url);
          return [item.id, url || ''] as const;
        }),
      );
      if (!active) {
        createdUrls.forEach((u) => URL.revokeObjectURL(u));
        return;
      }
      const next: Record<string, string> = {};
      for (const [id, u] of pairs) {
        if (u) next[id] = u;
      }
      setLibPreviewUrls(next);
    })();
    return () => {
      active = false;
      createdUrls.forEach((u) => URL.revokeObjectURL(u));
    };
  }, [allLibraryItems, ownerProfileId, project.projectId]);

  const filteredLibraryItems = useMemo(() => {
    const q = libSearch.trim().toLowerCase();
    return allLibraryItems.filter((item) => {
      if (libEffectFilter !== 'all') {
        const itemEff = item.collectibleEffect || 'points';
        if (itemEff !== libEffectFilter) return false;
      }
      if (libWorldFilter !== 'all') {
        if (item.sourceKind === 'standard' && item.themeId !== libWorldFilter) {
          return false;
        }
        if (item.sourceKind === 'custom') {
          const wTitle =
            THEME_PACKS.find((t) => t.id === libWorldFilter)?.title.toLowerCase() || '';
          const matchesWorld =
            item.tags.some((t) => t.toLowerCase().includes(libWorldFilter)) ||
            (wTitle && item.tags.some((t) => t.toLowerCase().includes(wTitle)));
          if (!matchesWorld && item.themeId !== libWorldFilter) return false;
        }
      }
      if (q) {
        const hay = `${item.title} ${item.tags.join(' ')} ${item.worldTitle || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [allLibraryItems, libEffectFilter, libWorldFilter, libSearch]);

  const worldRecommendation = useMemo(
    () => getRecommendedBonusAppearances(project.gameBrief.world, activeThemeId),
    [project.gameBrief.world, activeThemeId],
  );

  const activeBonusMeta = useMemo(
    () =>
      SUPPORTED_BONUS_EFFECTS.find((e) => e.id === bonusEffect) ??
      SUPPORTED_BONUS_EFFECTS[0],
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

  // Sync effect / points / shape / title into project state cleanly
  const syncBonusConfigToProject = useCallback(
    (patch: {
      effect?: SupportedBonusEffectId;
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
          SUPPORTED_BONUS_EFFECTS[0];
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

  const handleSelectEffect = (nextEffect: SupportedBonusEffectId) => {
    soundFx.playClick();
    setBonusEffect(nextEffect);
    const meta =
      SUPPORTED_BONUS_EFFECTS.find((e) => e.id === nextEffect) ??
      SUPPORTED_BONUS_EFFECTS[0];
    const nextPts = nextEffect === 'points' ? bonusPoints : meta.defaultPoints;
    syncBonusConfigToProject({ effect: nextEffect, points: nextPts });
  };

  const handleSelectPoints = (pts: 1 | 5 | 10) => {
    soundFx.playClick();
    setBonusPoints(pts);
    syncBonusConfigToProject({ effect: 'points', points: pts });
  };

  const handleSelectShape = (nextShape: BonusAppearanceId) => {
    soundFx.playClick();
    setShapeId(nextShape);
    const shapeOpt = BONUS_APPEARANCE_OPTIONS.find((a) => a.id === nextShape);
    let nextTitle = itemTitle;
    if (!titleTouched && shapeOpt && nextShape !== 'custom') {
      nextTitle = shapeOpt.title;
      setItemTitle(shapeOpt.title);
    }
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
      void loadBonusLibrary();
    } catch (err) {
      setUploadError(
        err instanceof Error ? err.message : 'Не удалось загрузить PNG',
      );
      soundFx.playError();
    } finally {
      setBusy(false);
    }
  };

  const applyLibraryEntryAsBonus = async (entry: BonusLibraryItem) => {
    setAttachingLibId(entry.id);
    setUploadError('');
    setSavedNotice('');
    try {
      const attached = await attachLibraryEntryToProject({ project, entry });
      const ref = attached.ref;
      const assetRecord = attached.assetRecord;
      const nextTitle = entry.title;
      setItemTitle(nextTitle);
      setTitleTouched(true);

      // Apply the library card's advertised effect when present, syncing the UI selector
      const appliedEffect =
        (entry.collectibleEffect as SupportedBonusEffectId) || bonusEffect || 'points';
      const appliedEffectMeta =
        SUPPORTED_BONUS_EFFECTS.find((e) => e.id === appliedEffect) || activeBonusMeta;
      const appliedPoints: 1 | 5 | 10 =
        appliedEffect === 'points'
          ? normalizeBonusPointsValue(entry.collectiblePoints ?? bonusPoints)
          : appliedEffectMeta.defaultPoints;
      setBonusEffect(appliedEffect);
      if (appliedEffect === 'points') {
        setBonusPoints(appliedPoints);
      }
      if (appliedEffectMeta.defaultDirectionId) {
        setShapeId(appliedEffectMeta.defaultDirectionId);
      }

      onUpdateProject((prev) => {
        const prevM3 = prev.missions['mission-03'] ?? {
          missionId: 'mission-03',
          status: 'in_progress' as const,
          steps: {},
        };
        return {
          ...prev,
          runnerGame: {
            ...prev.runnerGame,
            objectSettings: {
              ...(prev.runnerGame.objectSettings || {}),
              [ref]: {
                ...(prev.runnerGame.objectSettings?.[ref] || {}),
                title: nextTitle,
                visualScale: entry.visualScale ?? 1,
                visualOffsetX: entry.visualOffsetX ?? 0,
                visualOffsetY: entry.visualOffsetY ?? 0,
                surfaceOffsetPx: entry.surfaceOffsetPx ?? 0,
                effect: appliedEffect,
                points: appliedPoints,
                ...(appliedEffect === 'energy' ? { energyDurationSec: 6 } : {}),
              },
            },
          },
          assets: assetRecord
            ? [
                ...prev.assets.filter((a) => a.assetId !== assetRecord.assetId),
                {
                  ...assetRecord,
                  userLevelMaterial: true,
                  internalWorkshopOnly: false,
                  materialRole: 'collectible',
                },
              ]
            : prev.assets,
          missions: {
            ...prev.missions,
            'mission-03': {
              ...prevM3,
              lesson3: {
                ...(prevM3.lesson3 || {}),
                customBonusRef: ref,
                customBonusAssetId: assetRecord?.assetId || entry.id,
                customBonusEffect: appliedEffect,
                customBonusPoints: appliedPoints,
                customBonusShapeId: shapeId,
                customBonusTitle: nextTitle,
              },
            },
          },
        };
      });

      setSavedNotice(
        `Выбран бонус «${nextTitle}» (${getBonusEffectSummarySentence(appliedEffect, appliedPoints)})`,
      );
      soundFx.playSuccess();
    } finally {
      setAttachingLibId(null);
    }
  };

  const handleConfirmDeleteLibItem = async () => {
    if (!deleteCandidate || !hasProfile) return;
    setDeletingLib(true);
    try {
      await deleteCustomLibraryAsset(ownerProfileId, deleteCandidate.entry.id);
      setDeleteCandidate(null);
      soundFx.playClick();
      await loadBonusLibrary();
    } finally {
      setDeletingLib(false);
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

  const effectIcon = (id: SupportedBonusEffectId) => {
    switch (id) {
      case 'points':
        return <Coins className="w-5 h-5 text-[#D98B14]" />;
      case 'life':
        return <Heart className="w-5 h-5 text-[#E1583E] fill-[#E1583E]" />;
      case 'energy':
        return <Zap className="w-5 h-5 text-[#0284C7]" />;
      case 'unlock_door':
        return <KeyRound className="w-5 h-5 text-[#168E86]" />;
      case 'bonus':
        return <Trophy className="w-5 h-5 text-[#7C3AED]" />;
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

      {/* What is a bonus? (3 distinct cards + pedagogical check) */}
      <BonusConceptCompareCards />

      {/* PART 1: Choose Bonus Action */}
      <section
        data-testid="lesson3-bonus-part1-action"
        className="rounded-3xl border border-[#DFE9E7] bg-white p-5 sm:p-6 space-y-4"
      >
        <div className="space-y-1">
          <div className="text-sm font-extrabold text-[#168E86]">
            Часть 1 · Сначала механика
          </div>
          <h3 className="font-display font-extrabold text-xl text-[#263D45]">
            Что получит игрок, когда подберёт твой предмет?
          </h3>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {SUPPORTED_BONUS_EFFECTS.map((ef) => {
            const selected = bonusEffect === ef.id;
            return (
              <div
                key={ef.id}
                role="button"
                tabIndex={0}
                onClick={() => handleSelectEffect(ef.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    handleSelectEffect(ef.id);
                  }
                }}
                className={`p-4 rounded-2xl border-2 text-left space-y-2.5 cursor-pointer transition-all ${
                  selected
                    ? 'bg-[#EAF8F6] border-[#20B5A7] shadow-xs'
                    : 'bg-[#F8FBFA] border-[#DFE9E7] hover:border-[#20B5A7]'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="w-10 h-10 rounded-xl bg-white border border-[#DFE9E7] flex items-center justify-center shrink-0">
                    {effectIcon(ef.id)}
                  </div>
                  {selected && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-[#20B5A7] text-white text-xs font-extrabold">
                      <Check className="w-3.5 h-3.5" />
                      <span>Выбрано</span>
                    </span>
                  )}
                </div>

                <div className="space-y-1">
                  <div className="font-display font-extrabold text-[17px] sm:text-[18px] text-[#263D45] leading-snug">
                    {ef.title}
                  </div>
                  <p className="text-[15px] text-[#4C656C] leading-snug">{ef.description}</p>
                </div>

                <div className="text-sm text-[#667D82]">
                  <span className="font-bold text-[#263D45]">Идеи вида:</span> {ef.variantsHint}
                </div>

                {ef.id === 'points' && selected && (
                  <div
                    className="pt-2 border-t border-[#20B5A7]/25 space-y-1.5"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="text-sm font-bold text-[#135954]">
                      Сколько очков даёт предмет:
                    </div>
                    <div className="flex items-center gap-2">
                      {([1, 5, 10] as const).map((pts) => (
                        <button
                          key={pts}
                          type="button"
                          onClick={() => handleSelectPoints(pts)}
                          className={`min-h-[38px] px-3.5 py-1.5 rounded-xl border text-sm font-extrabold cursor-pointer transition-colors ${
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

        {/* Dynamic summary phrase */}
        <div
          data-testid="lesson3-bonus-effect-summary"
          className="p-4 rounded-2xl bg-[#F0FBF9] border border-[#20B5A7]/45 text-[15px] sm:text-base font-bold text-[#135954] flex items-center gap-2.5"
        >
          <CheckCircle2 className="w-5 h-5 text-[#168E86] shrink-0" />
          <span>{getBonusEffectSummarySentence(bonusEffect, effectiveBonusPoints)}</span>
        </div>
      </section>

      {/* PART 2: Choose Visual Appearance */}
      <section
        data-testid="lesson3-bonus-part2-appearance"
        className="rounded-3xl border border-[#DFE9E7] bg-white p-5 sm:p-6 space-y-4"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="text-sm font-extrabold text-[#168E86]">
              Часть 2 · Внешний вид
            </div>
            <h3 className="font-display font-extrabold text-xl text-[#263D45]">
              Как будет выглядеть твоя награда?
            </h3>
            <p className="text-[15px] text-[#4C656C]">
              Внешний вид можно выбрать любым — главное, чтобы он подходил к миру игры и радовал игрока.
            </p>
          </div>
        </div>

        {/* World recommendation banner */}
        <div className="p-3.5 rounded-2xl bg-[#FFFDF4] border border-[#F3C54A]/80 text-sm text-[#5C4408] flex flex-wrap items-center gap-2">
          <Sparkles className="w-4 h-4 text-[#D98B14] shrink-0" />
          <span>
            <strong>Совет для мира «{worldRecommendation.worldGroupLabel}»:</strong>{' '}
            {worldRecommendation.suggestionText}
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {BONUS_APPEARANCE_OPTIONS.map((opt) => {
            const active = shapeId === opt.id;
            const recommended = worldRecommendation.appearanceIds.includes(opt.id);
            const imgUrl = appearanceSpriteUrls[opt.id];
            return (
              <button
                key={opt.id}
                type="button"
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
                        alt={opt.title}
                        className="w-full h-full object-contain"
                      />
                    ) : (
                      <Sparkles className="w-6 h-6 text-[#20B5A7]" />
                    )}
                  </div>
                  {recommended && (
                    <span className="px-2 py-0.5 rounded-md bg-[#FFFDF4] border border-[#F3C54A]/80 text-xs font-bold text-[#8A6108]">
                      К миру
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
        </div>

        <div className="flex flex-wrap items-center gap-2.5 pt-1">
          <button
            type="button"
            onClick={() =>
              createSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
            }
            className="min-h-[42px] px-4 py-2 rounded-xl bg-[#20B5A7] hover:bg-[#168E86] text-white text-sm font-extrabold inline-flex items-center gap-2 cursor-pointer"
          >
            <Sparkles className="w-4 h-4" />
            <span>Создать своё изображение</span>
          </button>
          <button
            type="button"
            onClick={() =>
              librarySectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
            }
            className="min-h-[42px] px-4 py-2 rounded-xl border border-[#DFE9E7] bg-white hover:border-[#20B5A7] text-sm font-bold text-[#263D45] inline-flex items-center gap-2 cursor-pointer"
          >
            <FolderOpen className="w-4 h-4 text-[#168E86]" />
            <span>Выбрать готовый из библиотеки</span>
          </button>
        </div>
      </section>

      {/* PART 3: Create Custom Image & Upload PNG */}
      <section
        ref={createSectionRef}
        data-testid="lesson3-bonus-part3-create"
        className="rounded-3xl border border-[#DFE9E7] bg-white p-5 sm:p-6 space-y-5"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="text-sm font-extrabold text-[#168E86]">
              Часть 3 · Создание и загрузка PNG
            </div>
            <h3 className="font-display font-extrabold text-xl text-[#263D45]">
              Создай уникальную награду для своей игры
            </h3>
          </div>
          <div className="px-3.5 py-1.5 rounded-xl bg-[#EAF8F6] border border-[#20B5A7]/45 text-sm font-extrabold text-[#135954]">
            Формат изображения: 1:1 — квадрат («Профиль»)
          </div>
        </div>

        {/* Inputs */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label className="block text-sm font-bold text-[#263D45] mb-1.5">
              Название бонуса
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
              Дополнительная деталь для промпта (по желанию)
            </label>
            <input
              type="text"
              value={customIdea}
              onChange={(e) => setCustomIdea(e.target.value)}
              placeholder="Например: светящиеся крылья или золотой узор"
              className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] text-[15px] text-[#263D45]"
            />
          </div>
        </div>

        {/* Prompt box + primary action buttons */}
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
            data-testid="lesson3-bonus-prompt-text"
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

        {/* Condensed 4-step workflow + Before/After Visual Example */}
        <div className="rounded-2xl border border-[#9679DD]/35 bg-[#F7F4FD] p-4 sm:p-5 space-y-4">
          <div className="space-y-2">
            <div className="font-display font-extrabold text-base text-[#263D45]">
              Как сделать чистый прозрачный PNG за 4 простых шага:
            </div>
            <ol className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-sm text-[#263D45]">
              {[
                '1. Скопируй промпт и создай картинку 1:1 в Google Flow.',
                '2. Скачай картинку на компьютер.',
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

          <BonusBgRemovalComparison previewSrc={activePreviewImg} />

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

        {/* Upload + Current Bonus Preview */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          <div className="lg:col-span-7 rounded-2xl border border-[#DFE9E7] bg-[#F8FBFA] p-4 sm:p-5 flex flex-col justify-between gap-4">
            <div className="space-y-1.5">
              <div className="font-display font-extrabold text-[17px] text-[#263D45]">
                Загрузи готовый прозрачный PNG
              </div>
              <p className="text-[15px] text-[#4C656C] leading-snug">
                После загрузки картинка автоматически выравнивается и подгоняется под размер
                игровой клетки — ничего обрезать вручную не нужно.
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
                Твой выбранный бонус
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
                  Загрузи PNG или выбери готовый бонус ниже.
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

        {/* Optional collapsible Transform Editor (never mandatory) */}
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

      {/* PART 4: Inline Bonus Library */}
      <section
        ref={librarySectionRef}
        data-testid="lesson3-bonus-part4-library"
        className="rounded-3xl border border-[#DFE9E7] bg-white p-5 sm:p-6 space-y-4"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="text-sm font-extrabold text-[#168E86]">
              Часть 4 · Библиотека бонусов
            </div>
            <h3 className="font-display font-extrabold text-xl text-[#263D45]">
              Готовые бонусы для твоей игры
            </h3>
            <p className="text-[15px] text-[#4C656C]">
              Здесь собраны стандартные награды и все бонусы, которые ты создал сам. Можно выбрать любой и сразу проверить его в деле!
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#EAF8F6] hover:bg-[#D5F2EE] border border-[#20B5A7]/45 text-sm font-extrabold text-[#168E86] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Upload className="w-4 h-4" />
              <span>Загрузить PNG</span>
            </button>
            <button
              type="button"
              onClick={() => setLibraryOpen(true)}
              className="min-h-[40px] px-3.5 py-2 rounded-xl border border-[#DFE9E7] bg-white hover:border-[#20B5A7] text-sm font-bold text-[#263D45] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <FolderOpen className="w-4 h-4 text-[#168E86]" />
              <span>Вся библиотека</span>
            </button>
          </div>
        </div>

        {/* Search & Filters */}
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
          <div className="sm:col-span-5 relative">
            <Search className="w-4 h-4 text-[#667D82] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={libSearch}
              onChange={(e) => setLibSearch(e.target.value)}
              placeholder="Поиск по названию..."
              className="w-full min-h-[42px] pl-9 pr-3 py-2 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] text-sm text-[#263D45]"
            />
          </div>
          <div className="sm:col-span-4">
            <select
              aria-label="Фильтр по действию"
              value={libEffectFilter}
              onChange={(e) =>
                setLibEffectFilter(e.target.value as 'all' | SupportedBonusEffectId)
              }
              className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] text-sm font-semibold text-[#263D45]"
            >
              <option value="all">Все действия</option>
              {SUPPORTED_BONUS_EFFECTS.map((ef) => (
                <option key={ef.id} value={ef.id}>
                  {ef.title}
                </option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-3">
            <select
              aria-label="Фильтр по миру"
              value={libWorldFilter}
              onChange={(e) => setLibWorldFilter(e.target.value as 'all' | ThemeId)}
              className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] text-sm font-semibold text-[#263D45]"
            >
              <option value="all">Все миры</option>
              {THEME_PACKS.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.title}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Grid */}
        {libLoading && allLibraryItems.length === 0 ? (
          <div className="p-6 text-center text-sm text-[#667D82]">Загружаем бонусы...</div>
        ) : filteredLibraryItems.length === 0 ? (
          <div className="p-6 rounded-2xl border border-dashed border-[#DFE9E7] bg-[#F8FBFA] text-center text-sm text-[#667D82]">
            По твоему фильтру ничего не нашлось. Попробуй очистить поиск или выбери «Все действия».
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {filteredLibraryItems.map((entry) => {
              const effId = (entry.collectibleEffect as SupportedBonusEffectId) || 'points';
              const effBadge = EFFECT_BADGE_MAP[effId] || EFFECT_BADGE_MAP.points;
              const thumb = libPreviewUrls[entry.id];
              const isSelected =
                existingRef === entry.ref ||
                (entry.sourceKind === 'custom' &&
                  (existingRef === `blob:proj_${entry.id}` ||
                    (entry.profileAsset?.sourceAssetId &&
                      existingRef === `blob:${entry.profileAsset.sourceAssetId}`)));

              return (
                <div
                  key={entry.id}
                  className={`rounded-2xl border p-3.5 flex flex-col justify-between gap-3 transition-colors ${
                    isSelected
                      ? 'bg-[#EAF8F6] border-[#20B5A7]'
                      : 'bg-[#F8FBFA] border-[#DFE9E7] hover:border-[#20B5A7]'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <div className="w-16 h-16 rounded-xl bg-white border border-[#DFE9E7] shrink-0 flex items-center justify-center p-1.5">
                      {thumb ? (
                        <img
                          src={thumb}
                          alt={entry.title}
                          className="w-full h-full object-contain"
                        />
                      ) : (
                        <Sparkles className="w-5 h-5 text-[#20B5A7]" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="font-display font-extrabold text-[15px] text-[#263D45] leading-snug line-clamp-2">
                        {entry.title}
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`px-2 py-0.5 rounded-md border text-xs font-bold ${effBadge.badgeClass}`}
                        >
                          {effBadge.label}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-md text-xs font-bold ${
                            entry.sourceKind === 'custom'
                              ? 'bg-[#20B5A7] text-white'
                              : 'bg-white border border-[#DFE9E7] text-[#4C656C]'
                          }`}
                        >
                          {entry.sourceKind === 'custom' ? 'Мой' : 'Стандартный'}
                        </span>
                      </div>
                      {entry.worldTitle && (
                        <div className="text-xs text-[#667D82]">{entry.worldTitle}</div>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={attachingLibId === entry.id}
                      onClick={() => void applyLibraryEntryAsBonus(entry)}
                      className={`flex-1 min-h-[38px] px-3 py-1.5 rounded-xl text-sm font-extrabold cursor-pointer transition-colors ${
                        isSelected
                          ? 'bg-[#168E86] text-white'
                          : 'bg-[#20B5A7] hover:bg-[#168E86] text-white'
                      }`}
                    >
                      {attachingLibId === entry.id
                        ? 'Подключаем...'
                        : isSelected
                          ? 'Выбран'
                          : 'Использовать'}
                    </button>

                    {entry.sourceKind === 'custom' && entry.canDelete && (
                      <button
                        type="button"
                        aria-label={`Удалить ${entry.title}`}
                        title="Удалить из библиотеки"
                        onClick={() => {
                          const usedIn = findBonusUsageAcrossProject(project, entry);
                          setDeleteCandidate({ entry, usedIn });
                        }}
                        className="min-h-[38px] min-w-[38px] px-2.5 py-1.5 rounded-xl border border-[#F28C69]/60 bg-white hover:bg-[#FFF3EF] text-[#B54325] inline-flex items-center justify-center cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* PART 5: Playable Mini-Scene */}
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

      {/* Safe Delete Confirmation Modal for Custom "Мой" Bonus */}
      {deleteCandidate && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white rounded-3xl border border-[#DFE9E7] max-w-md w-full p-5 sm:p-6 space-y-4 shadow-xl">
            <div className="space-y-1.5">
              <div className="font-display font-extrabold text-lg text-[#263D45]">
                Удалить бонус «{deleteCandidate.entry.title}» из библиотеки?
              </div>
              <p className="text-sm text-[#4C656C] leading-relaxed">
                Предмет исчезнет только из списка библиотеки. Если ты уже использовал его на
                уровнях, его копия внутри проекта сохранится и ничего не сломается.
              </p>
            </div>

            {deleteCandidate.usedIn.length > 0 && (
              <div className="p-3 rounded-xl bg-[#FFFDF4] border border-[#F3C54A] text-sm text-[#5C4408]">
                Сейчас используется: <strong>{deleteCandidate.usedIn.join(', ')}</strong>.
              </div>
            )}

            <div className="flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setDeleteCandidate(null)}
                className="min-h-[40px] px-4 py-2 rounded-xl border border-[#DFE9E7] text-sm font-bold text-[#263D45] cursor-pointer"
              >
                Отмена
              </button>
              <button
                type="button"
                disabled={deletingLib}
                onClick={() => void handleConfirmDeleteLibItem()}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-[#E1583E] hover:bg-[#C6452E] text-white text-sm font-extrabold cursor-pointer"
              >
                {deletingLib ? 'Удаляем...' : 'Удалить из библиотеки'}
              </button>
            </div>
          </div>
        </div>
      )}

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

      {/* Full Library Modal (optional shortcut) */}
      <UnifiedAssetLibraryModal
        isOpen={libraryOpen}
        project={project}
        initialCategory="bonuses"
        selectionMode
        selectionButtonLabel="Выбрать для Урока 3"
        onClose={() => setLibraryOpen(false)}
        onSelectEntry={({ ref, assetRecord, entry }) => {
          setLibraryOpen(false);
          const resolvedEffect =
            (entry.collectibleEffect as SupportedBonusEffectId | undefined) || bonusEffect;
          setBonusEffect(resolvedEffect);
          setItemTitle(entry.title);
          setTitleTouched(true);
          const pts =
            resolvedEffect === 'points'
              ? normalizeBonusPointsValue(entry.collectiblePoints ?? bonusPoints)
              : SUPPORTED_BONUS_EFFECTS.find((e) => e.id === resolvedEffect)?.defaultPoints ?? 5;
          if (resolvedEffect === 'points') setBonusPoints(pts);

          onUpdateProject((prev) => {
            const prevM3 = prev.missions['mission-03'] ?? {
              missionId: 'mission-03',
              status: 'in_progress' as const,
              steps: {},
            };
            return {
              ...prev,
              runnerGame: {
                ...prev.runnerGame,
                objectSettings: {
                  ...(prev.runnerGame.objectSettings || {}),
                  [ref]: {
                    ...(prev.runnerGame.objectSettings?.[ref] || {}),
                    title: entry.title,
                    visualScale: entry.visualScale ?? 1,
                    visualOffsetX: entry.visualOffsetX ?? 0,
                    visualOffsetY: entry.visualOffsetY ?? 0,
                    surfaceOffsetPx: entry.surfaceOffsetPx ?? 0,
                    effect: resolvedEffect,
                    points: pts,
                    ...(resolvedEffect === 'energy' ? { energyDurationSec: 6 } : {}),
                  },
                },
              },
              assets: assetRecord
                ? [
                    ...prev.assets.filter((a) => a.assetId !== assetRecord.assetId),
                    {
                      ...assetRecord,
                      userLevelMaterial: true,
                      internalWorkshopOnly: false,
                      materialRole: 'collectible',
                    },
                  ]
                : prev.assets,
              missions: {
                ...prev.missions,
                'mission-03': {
                  ...prevM3,
                  lesson3: {
                    ...(prevM3.lesson3 || {}),
                    customBonusRef: ref,
                    customBonusAssetId: assetRecord?.assetId || entry.id,
                    customBonusEffect: resolvedEffect,
                    customBonusPoints: pts,
                    customBonusShapeId: shapeId,
                    customBonusTitle: entry.title,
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
