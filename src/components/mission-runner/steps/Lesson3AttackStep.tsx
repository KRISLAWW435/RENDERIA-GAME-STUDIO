import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Download,
  Eraser,
  FolderOpen,
  Move,
  RefreshCw,
  Sparkles,
  Swords,
  Trash2,
  Upload,
  Wrench,
  Zap,
} from 'lucide-react';
import {
  CHARACTER_PRESETS,
  resolvePresetAssetDataUrl,
  resolvePresetAssetDataUrlAsync,
} from '../../../assets/starterLibrary';
import { getAssetBlob, saveAssetBlob } from '../../../storage/indexeddb';
import {
  restoreOriginalAssetFile,
  saveOriginalAssetBackup,
  upsertAssetRecord,
} from '../../../storage/assetOriginalBackup';
import { saveCustomAssetToLibrary } from '../../../storage/profileAssetLibrary';
import { appendBuildEvent } from '../../../storage/projectFactory';
import {
  downloadCharacterSpriteRef,
  sanitizeDownloadBaseName,
} from '../../../utils/assetDownload';
import {
  UNASSIGNED_PROFILE_ID,
  type AssetRecord,
  type LocomotionProfile,
  type Project,
  type RunnerLevelConfig,
  type SpriteNormalizationMeta,
} from '../../../types/project';
import {
  DEFAULT_CHARACTER_SPRITE_SETTINGS,
  analyzeUploadedCharacterSpriteFile,
  buildSpriteNormalizationMetaFromOpaqueBounds,
  clampCharacterSpriteSettings,
  clampSpriteNormalizationMeta,
  measureHtmlImageOpaqueBounds,
  mergeExistingNormalizationMeta,
  type SpriteUploadAnalysisResult,
} from '../../../utils/characterSprites';
import {
  HERO_LIMITS,
  MELEE_EFFECT_COLORS,
  MELEE_EFFECT_PRESETS,
  clampNumber,
  resolveEffectiveHeroConfig,
  resolveProjectHeroIdleCandidates,
} from '../../../utils/heroConfig';
import { extractHeroPassport } from '../../../utils/heroPromptBuilder';
import { isJpegImageFile, runTechnicalImageCheck } from '../../../utils/imageTechnicalCheck';
import {
  LESSON3_LOCOMOTION_CARDS,
  buildLesson3AttackPosePrompt,
  buildLesson3ProjectilePrompt,
  getAttackPromptBackgroundRecommendation,
  getCreatureAttackIdeas,
  getLocomotionOption,
  resolveLesson3HeroDisplayName,
} from '../../../utils/lesson3Prompts';
import { soundFx } from '../../../utils/soundFx';
import { getMarkSpriteKey } from '../../../utils/spriteAssets';
import { AssetBackgroundHelp } from '../../common/AssetBackgroundHelp';
import { AssetBlobImage, SpriteImage } from '../../common/SpriteImage';
import { SpriteNormalizationPreviewModal } from '../../common/SpriteNormalizationPreviewModal';
import {
  UnifiedAssetTransformEditor,
  type HeroEditorPoseId,
  type UnifiedAssetTransformValue,
} from '../../common/UnifiedAssetTransformEditor';
import { WhiteBgRemoverModal } from '../../common/WhiteBgRemoverModal';
import { PlayPreviewStage } from '../../game-builder/PlayPreviewStage';
import { UnifiedAssetLibraryModal } from '../../library/UnifiedAssetLibraryModal';
import {
  type IdleAttackCompareMetrics,
  LocomotionThumbnail,
  MeleeEffectPreviewCanvas,
  NormalizedPoseStageCanvas,
  compareIdleAndAttackImages,
  sampleHeroColorsFromImageUrl,
} from './Lesson3AttackVisuals';
import { Lesson3PromptGuideCard } from './Lesson3PromptGuideCard';
import { Lesson3SequentialStage } from './Lesson3SequentialStage';
import { Lesson3WarmupCard } from './Lesson3WarmupCard';
import { PngTransparencyMiniLesson } from './PngTransparencyMiniLesson';

interface Lesson3AttackStepProps {
  project: Project;
  onUpdateProject: (updater: (prev: Project) => Project) => void;
  onOpenHeroWorkshop?: () => void;
}

interface PendingAttackCandidate {
  sourceKind: 'upload' | 'library';
  file?: File;
  libraryRef?: string;
  libraryAssetRecord?: AssetRecord;
  previewUrl: string;
  normMeta?: SpriteNormalizationMeta;
  technicalCheck?: SpriteUploadAnalysisResult['technicalCheck'];
  title?: string;
}

async function resolveRefToDisplayUrl(
  projectId: string,
  ref: string,
): Promise<{ url: string; isObjectUrl: boolean } | null> {
  if (!ref) return null;
  if (ref.startsWith('blob:')) {
    const rec = await getAssetBlob(projectId, ref.slice(5));
    if (!rec) return null;
    return { url: URL.createObjectURL(rec.blob), isObjectUrl: true };
  }
  if (ref.startsWith('preset:')) {
    const url = (await resolvePresetAssetDataUrlAsync(ref)) || resolvePresetAssetDataUrl(ref);
    return url ? { url, isObjectUrl: false } : null;
  }
  return { url: ref, isObjectUrl: false };
}

function measureImageUrlToNormMeta(
  url: string,
  virtualSize: number,
): Promise<SpriteNormalizationMeta | undefined> {
  if (!url) return Promise.resolve(undefined);
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const opaque = measureHtmlImageOpaqueBounds(img);
      if (!opaque) {
        resolve(undefined);
        return;
      }
      resolve(
        buildSpriteNormalizationMetaFromOpaqueBounds(
          img.naturalWidth || 1,
          img.naturalHeight || 1,
          opaque,
          virtualSize,
        ),
      );
    };
    img.onerror = () => resolve(undefined);
    img.src = url;
  });
}

export function Lesson3AttackStep({
  project,
  onUpdateProject,
  onOpenHeroWorkshop,
}: Lesson3AttackStepProps) {
  const char = project.runnerGame.character;
  const lesson3State = project.missions?.['mission-03']?.lesson3;
  const heroDisplayName = resolveLesson3HeroDisplayName(project);
  const heroPassport = useMemo(
    () => extractHeroPassport(project.gameBrief, project.gameBrief.heroAppearance),
    [project.gameBrief],
  );
  const hasRealHeroTraits = Boolean(
    (char.name && char.name.trim().toLowerCase() !== 'герой') ||
      project.gameBrief.hero?.trim() ||
      project.gameBrief.heroAppearance?.creatureType?.trim(),
  );

  // ---- Idle Resolution & Self-Repair ----
  const [idleCheckDone, setIdleCheckDone] = useState(false);
  const [resolvedIdleRef, setResolvedIdleRef] = useState<string>(char.poses.idle || '');
  const [resolvedIdleUrl, setResolvedIdleUrl] = useState<string>('');
  const [sampledHeroColors, setSampledHeroColors] = useState<Array<[number, number, number]>>([]);
  const syncedIdleRef = useRef<string>('');

  const presetIdleFallback = useMemo(() => {
    if (!char.presetId) return '';
    return CHARACTER_PRESETS.find((p) => p.id === char.presetId)?.poses?.idle || '';
  }, [char.presetId]);

  useEffect(() => {
    let cancelled = false;
    const objectUrls: string[] = [];

    async function checkIdleCandidates() {
      const candidates = resolveProjectHeroIdleCandidates(project, presetIdleFallback);
      let foundRef = '';
      let foundUrl = '';
      let foundSource: string = 'none';

      for (const cand of candidates) {
        const res = await resolveRefToDisplayUrl(project.projectId, cand.ref);
        if (res) {
          if (res.isObjectUrl) objectUrls.push(res.url);
          foundRef = cand.ref;
          foundUrl = res.url;
          foundSource = cand.source;
          break;
        }
      }

      if (cancelled) {
        objectUrls.forEach((u) => URL.revokeObjectURL(u));
        return;
      }

      setResolvedIdleRef(foundRef);
      setResolvedIdleUrl(foundUrl);
      setIdleCheckDone(true);

      if (foundUrl) {
        const colors = await sampleHeroColorsFromImageUrl(foundUrl);
        if (!cancelled) setSampledHeroColors(colors);
      } else {
        setSampledHeroColors([]);
      }

      // Auto-sync poses.idle if we recovered a valid Idle source outside poses.idle
      if (
        foundRef &&
        foundSource !== 'poses.idle' &&
        char.poses.idle !== foundRef &&
        syncedIdleRef.current !== foundRef
      ) {
        syncedIdleRef.current = foundRef;
        onUpdateProject((prev) => ({
          ...prev,
          runnerGame: {
            ...prev.runnerGame,
            character: {
              ...prev.runnerGame.character,
              poses: {
                ...prev.runnerGame.character.poses,
                idle: foundRef,
              },
              idleFrames:
                prev.runnerGame.character.idleFrames &&
                prev.runnerGame.character.idleFrames.length > 0
                  ? prev.runnerGame.character.idleFrames
                  : [foundRef],
            },
          },
        }));
      }
    }

    void checkIdleCandidates();

    return () => {
      cancelled = true;
      objectUrls.forEach((u) => URL.revokeObjectURL(u));
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    project.projectId,
    char.poses.idle,
    char.lesson1HeroRef,
    char.idleFrames,
    char.presetId,
    project.assets.length,
    presetIdleFallback,
  ]);

  // ---- Active Attack Pose & Platform Surface Display URLs ----
  const [savedAttackUrl, setSavedAttackUrl] = useState<string>('');
  const [platformSurfaceUrl, setPlatformSurfaceUrl] = useState<string>('');
  const [heroEditorPoseId, setHeroEditorPoseId] = useState<HeroEditorPoseId>('attack');
  const [revertingOriginal, setRevertingOriginal] = useState(false);
  const rawAttackUploadFileRef = useRef<File | null>(null);
  const rawIdleUploadFileRef = useRef<File | null>(null);

  useEffect(() => {
    let cancelled = false;
    let objUrl = '';
    async function loadSavedAttack() {
      const ref = char.poses.attack || '';
      if (!ref) {
        setSavedAttackUrl('');
        return;
      }
      const res = await resolveRefToDisplayUrl(project.projectId, ref);
      if (cancelled) {
        if (res?.isObjectUrl) URL.revokeObjectURL(res.url);
        return;
      }
      if (res?.isObjectUrl) objUrl = res.url;
      setSavedAttackUrl(res?.url || '');
    }
    void loadSavedAttack();
    return () => {
      cancelled = true;
      if (objUrl) URL.revokeObjectURL(objUrl);
    };
  }, [project.projectId, char.poses.attack, project.assets.length]);

  const firstSolidPlatformRef =
    project.runnerGame.levels[0]?.tilemap?.cells.find((c) => c.kind === 'solid')?.ref || '';
  const activeSurfaceRef =
    project.runnerGame.levels[0]?.groundRef || firstSolidPlatformRef || 'preset:tile:forest-ground';

  useEffect(() => {
    let cancelled = false;
    let objUrl = '';
    async function loadSurface() {
      const res = await resolveRefToDisplayUrl(project.projectId, activeSurfaceRef);
      if (cancelled) {
        if (res?.isObjectUrl) URL.revokeObjectURL(res.url);
        return;
      }
      if (res?.isObjectUrl) objUrl = res.url;
      setPlatformSurfaceUrl(res?.url || '');
    }
    void loadSurface();
    return () => {
      cancelled = true;
      if (objUrl) URL.revokeObjectURL(objUrl);
    };
  }, [project.projectId, activeSurfaceRef, project.assets.length]);

  // ---- Locomotion Selection (All 6 options always open, no auto-detection) ----
  const savedLocomotion = char.locomotionProfile;
  const locomotionProfile: LocomotionProfile = savedLocomotion || 'biped';
  const locomotionOpt = useMemo(
    () => getLocomotionOption(locomotionProfile),
    [locomotionProfile],
  );

  // Normalize legacy 'serpentine' highlight onto 'crawling' card in the 6-card grid
  const activeCardId: LocomotionProfile | null = savedLocomotion
    ? savedLocomotion === 'serpentine'
      ? 'crawling'
      : savedLocomotion
    : null;

  const currentAttacks =
    char.gameplay?.attacks && char.gameplay.attacks.length > 0
      ? char.gameplay.attacks
      : resolveEffectiveHeroConfig(project.runnerGame, 0).attacks;
  const activeAttackType: 'melee' | 'ranged' =
    lesson3State?.attackType ||
    (currentAttacks.includes('ranged') && !currentAttacks.includes('melee')
      ? 'ranged'
      : 'melee');

  const creatureIdeas = useMemo(
    () =>
      getCreatureAttackIdeas({
        locomotionProfile,
        attackType: activeAttackType,
        brief: project.gameBrief,
        heroName: heroDisplayName,
      }),
    [locomotionProfile, activeAttackType, project.gameBrief, heroDisplayName],
  );

  const [customLocomotionLabel, setCustomLocomotionLabel] = useState(
    char.customLocomotionLabel || '',
  );
  const [attackActionIdea, setAttackActionIdea] = useState<string>(
    creatureIdeas[0] || '',
  );

  // Sync action idea if the current idea came from a previous locomotion/mode list
  useEffect(() => {
    setAttackActionIdea((prev) => {
      if (!prev.trim()) return creatureIdeas[0] || '';
      if (creatureIdeas.includes(prev)) return prev;
      // Keep user's custom text if they typed something not in any preset list, otherwise swap to new creature-appropriate idea
      return creatureIdeas[0] || prev;
    });
  }, [creatureIdeas]);

  const [projectileIdea, setProjectileIdea] = useState(
    lesson3State?.projectileCustomIdea || char.gameplay?.projectileTitle || 'энергетический заряд',
  );
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState('');
  const [busy, setBusy] = useState(false);

  // Normalization + Bg Removal state (reuses SpriteNormalizationPreviewModal + WhiteBgRemoverModal)
  const [normModalTarget, setNormModalTarget] = useState<'attack' | 'idle' | null>(null);
  const [normSourceMode, setNormSourceMode] = useState<'new-upload' | 'pending' | 'saved'>(
    'new-upload',
  );
  const [normFile, setNormFile] = useState<File | null>(null);
  const [normAnalysis, setNormAnalysis] = useState<SpriteUploadAnalysisResult | null>(null);

  const [bgModalTarget, setBgModalTarget] = useState<'attack' | 'idle' | 'projectile' | null>(
    null,
  );
  const [bgModalFile, setBgModalFile] = useState<File | null>(null);
  const [lastProjectileFile, setLastProjectileFile] = useState<File | null>(null);

  // Pending Attack Candidate (safe preview before overwriting working Attack pose)
  const [pendingCandidate, setPendingCandidate] = useState<PendingAttackCandidate | null>(null);
  const [compareMetrics, setCompareMetrics] = useState<IdleAttackCompareMetrics | null>(null);
  const [meleePreviewNonce, setMeleePreviewNonce] = useState(0);
  const [fallbackIdleMeta, setFallbackIdleMeta] = useState<SpriteNormalizationMeta | undefined>(
    undefined,
  );
  const [fallbackAttackMeta, setFallbackAttackMeta] = useState<SpriteNormalizationMeta | undefined>(
    undefined,
  );

  const [libraryOpenFor, setLibraryOpenFor] = useState<'attacks' | 'characters' | null>(null);

  const attackFileInputRef = useRef<HTMLInputElement>(null);
  const idleRecoveryInputRef = useRef<HTMLInputElement>(null);
  const projectileFileInputRef = useRef<HTMLInputElement>(null);

  // Cleanup pendingCandidate object URL when replaced/unmounted
  useEffect(() => {
    const url = pendingCandidate?.previewUrl;
    return () => {
      if (url && url.startsWith('blob:')) {
        URL.revokeObjectURL(url);
      }
    };
  }, [pendingCandidate?.previewUrl]);

  const displayedAttackUrl = pendingCandidate?.previewUrl || savedAttackUrl;
  const displayedAttackMeta =
    pendingCandidate?.normMeta || char.spriteSettings?.perStateMeta?.attack;
  const idleNormMeta = char.spriteSettings?.perStateMeta?.idle;
  const virtualSize =
    char.spriteSettings?.virtualSize || DEFAULT_CHARACTER_SPRITE_SETTINGS.virtualSize;

  useEffect(() => {
    let cancelled = false;
    if (idleNormMeta || !resolvedIdleUrl) {
      setFallbackIdleMeta(undefined);
      return;
    }
    void measureImageUrlToNormMeta(resolvedIdleUrl, virtualSize).then((meta) => {
      if (!cancelled) setFallbackIdleMeta(meta);
    });
    return () => {
      cancelled = true;
    };
  }, [idleNormMeta, resolvedIdleUrl, virtualSize]);

  useEffect(() => {
    let cancelled = false;
    if (displayedAttackMeta || !displayedAttackUrl) {
      setFallbackAttackMeta(undefined);
      return;
    }
    void measureImageUrlToNormMeta(displayedAttackUrl, virtualSize).then((meta) => {
      if (!cancelled) setFallbackAttackMeta(meta);
    });
    return () => {
      cancelled = true;
    };
  }, [displayedAttackMeta, displayedAttackUrl, virtualSize]);

  const effectiveIdleMeta = idleNormMeta || fallbackIdleMeta;
  const effectiveAttackMeta = displayedAttackMeta || fallbackAttackMeta;

  useEffect(() => {
    let cancelled = false;
    if (!resolvedIdleUrl || !displayedAttackUrl) {
      setCompareMetrics(null);
      return;
    }
    compareIdleAndAttackImages(
      resolvedIdleUrl,
      displayedAttackUrl,
      effectiveIdleMeta,
      effectiveAttackMeta,
    )
      .then((metrics) => {
        if (!cancelled) setCompareMetrics(metrics);
      })
      .catch(() => {
        if (!cancelled) setCompareMetrics(null);
      });
    return () => {
      cancelled = true;
    };
  }, [resolvedIdleUrl, displayedAttackUrl, effectiveIdleMeta, effectiveAttackMeta]);

  const bgRecommendation = useMemo(
    () => getAttackPromptBackgroundRecommendation(project.gameBrief, sampledHeroColors),
    [project.gameBrief, sampledHeroColors],
  );

  const canBuildValidPrompt = Boolean(resolvedIdleRef || hasRealHeroTraits);

  const attackPrompt = useMemo(() => {
    if (!canBuildValidPrompt) return '';
    return buildLesson3AttackPosePrompt({
      heroName: heroDisplayName,
      brief: project.gameBrief,
      locomotionProfile,
      customLocomotionLabel,
      attackType: activeAttackType,
      attackActionIdea,
      sampledHeroColors,
    });
  }, [
    canBuildValidPrompt,
    heroDisplayName,
    project.gameBrief,
    locomotionProfile,
    customLocomotionLabel,
    activeAttackType,
    attackActionIdea,
    sampledHeroColors,
  ]);

  const projectilePrompt = useMemo(
    () =>
      buildLesson3ProjectilePrompt({
        heroName: heroDisplayName,
        brief: project.gameBrief,
        idea: projectileIdea,
      }),
    [heroDisplayName, project.gameBrief, projectileIdea],
  );

  const handleCopyPrompt = async (key: string, text: string) => {
    if (!text) return;
    let copiedOk = false;
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(text);
        copiedOk = true;
      } catch {
        // Fallback below for iframe clipboard policies
      }
    }
    if (!copiedOk && typeof document !== 'undefined') {
      try {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.left = '-9999px';
        document.body.appendChild(ta);
        ta.select();
        copiedOk = document.execCommand('copy');
        document.body.removeChild(ta);
      } catch {
        copiedOk = false;
      }
    }
    if (copiedOk) {
      setCopiedKey(key);
      soundFx.playClick();
      setTimeout(() => setCopiedKey(null), 2000);
    } else {
      soundFx.playError();
    }
  };

  const handleChangeProjectileIdea = (nextIdea: string) => {
    setProjectileIdea(nextIdea);
    onUpdateProject((prev) => {
      const prevM3 = prev.missions['mission-03'] ?? {
        missionId: 'mission-03',
        status: 'in_progress' as const,
        steps: {},
      };
      return {
        ...prev,
        missions: {
          ...prev.missions,
          'mission-03': {
            ...prevM3,
            lesson3: {
              ...(prevM3.lesson3 || {}),
              projectileCustomIdea: nextIdea,
            },
          },
        },
      };
    });
  };

  const updateAttackConfig = (
    nextLocomotion: LocomotionProfile,
    nextAttackType: 'melee' | 'ranged',
    customLabel?: string,
  ) => {
    onUpdateProject((prev) => {
      const prevM3 = prev.missions['mission-03'] ?? {
        missionId: 'mission-03',
        status: 'in_progress' as const,
        steps: {},
      };
      const baseGameplay = resolveEffectiveHeroConfig(prev.runnerGame, 0);
      const nextAttacks: Array<'stomp' | 'melee' | 'ranged'> = ['stomp', nextAttackType];
      return {
        ...prev,
        runnerGame: {
          ...prev.runnerGame,
          character: {
            ...prev.runnerGame.character,
            locomotionProfile: nextLocomotion,
            ...(customLabel !== undefined
              ? { customLocomotionLabel: customLabel }
              : {}),
            gameplay: {
              ...baseGameplay,
              attacks: nextAttacks,
            },
          },
        },
        missions: {
          ...prev.missions,
          'mission-03': {
            ...prevM3,
            lesson3: {
              ...(prevM3.lesson3 || {}),
              attackType: nextAttackType,
              attackConfigured: Boolean(prev.runnerGame.character.poses.attack),
            },
          },
        },
      };
    });
  };

  // Start SpriteNormalizationPreviewModal for Idle/Attack upload or repeatable re-edit
  const startSpriteNormalization = async (
    file: File,
    target: 'attack' | 'idle',
    options?: {
      sourceMode?: 'new-upload' | 'pending' | 'saved';
      preserveMeta?: SpriteNormalizationMeta;
    },
  ) => {
    setBusy(true);
    setUploadError('');
    try {
      if (isJpegImageFile(file)) {
        setUploadError(
          'Формат JPG не поддерживает прозрачный фон — вокруг героя останется прямоугольный фон. Удали фон в PhotoRoom и загрузи прозрачный PNG.',
        );
        soundFx.playError();
        return;
      }
      const refBounds =
        target === 'attack' && effectiveIdleMeta ? [effectiveIdleMeta.bounds] : [];
      const analysis = await analyzeUploadedCharacterSpriteFile(file, {
        virtualSize,
        referenceBoundsList: refBounds,
      });
      if (!analysis.passed && analysis.errorMessage && !analysis.previewDataUrl) {
        setUploadError(analysis.errorMessage);
        soundFx.playError();
        return;
      }
      const mergedAnalysis =
        options?.preserveMeta && analysis.normalizationMeta
          ? {
              ...analysis,
              normalizationMeta: mergeExistingNormalizationMeta(
                analysis.normalizationMeta,
                options.preserveMeta,
                virtualSize,
              ),
            }
          : analysis;
      setNormSourceMode(options?.sourceMode ?? 'new-upload');
      setNormFile(file);
      setNormAnalysis(mergedAnalysis);
      setNormModalTarget(target);
    } catch (err) {
      setUploadError(
        err instanceof Error ? err.message : 'Не удалось проверить изображение',
      );
      soundFx.playError();
    } finally {
      setBusy(false);
    }
  };

  const resolveCurrentPoseFile = async (slot: 'attack' | 'idle'): Promise<File | null> => {
    if (slot === 'attack' && pendingCandidate?.file) {
      return pendingCandidate.file;
    }
    const ref =
      slot === 'attack'
        ? pendingCandidate?.libraryRef || char.poses.attack || ''
        : resolvedIdleRef || char.poses.idle || '';
    if (ref.startsWith('blob:')) {
      const rec = await getAssetBlob(project.projectId, ref.slice(5));
      if (rec?.blob) {
        return new File(
          [rec.blob],
          rec.fileName || (slot === 'idle' ? 'hero-idle.png' : 'hero-attack.png'),
          {
            type: rec.mimeType || rec.blob.type || 'image/png',
          },
        );
      }
    }
    const url =
      slot === 'attack' ? pendingCandidate?.previewUrl || savedAttackUrl : resolvedIdleUrl;
    if (url) {
      const resp = await fetch(url);
      if (resp.ok) {
        const blob = await resp.blob();
        return new File([blob], slot === 'idle' ? 'hero-idle.png' : 'hero-attack.png', {
          type: blob.type || 'image/png',
        });
      }
    }
    return null;
  };

  const reopenPoseNormalizationModal = async (slot: 'attack' | 'idle') => {
    const hasSource =
      slot === 'attack'
        ? Boolean(displayedAttackUrl || pendingCandidate || char.poses.attack)
        : Boolean(resolvedIdleUrl || resolvedIdleRef || char.poses.idle);
    if (!hasSource) return;
    setBusy(true);
    setUploadError('');
    try {
      const file = await resolveCurrentPoseFile(slot);
      if (!file) {
        setUploadError(
          slot === 'idle'
            ? 'Не удалось открыть обычную позу героя для настройки.'
            : 'Не удалось открыть текущую картинку позы атаки для настройки.',
        );
        soundFx.playError();
        return;
      }
      await startSpriteNormalization(file, slot, {
        sourceMode: slot === 'attack' && pendingCandidate ? 'pending' : 'saved',
        preserveMeta: slot === 'attack' ? effectiveAttackMeta : effectiveIdleMeta,
      });
    } catch (err) {
      setUploadError(
        err instanceof Error ? err.message : 'Не удалось открыть окно настройки позы',
      );
      soundFx.playError();
    } finally {
      setBusy(false);
    }
  };

  const applyInlinePoseMeta = (
    poseId: HeroEditorPoseId,
    nextValues: { offsetX: number; offsetY: number; scale: number },
  ) => {
    const baseMeta =
      (poseId === 'idle' ? effectiveIdleMeta : effectiveAttackMeta) ||
      clampSpriteNormalizationMeta(
        {
          naturalWidth: 128,
          naturalHeight: 128,
          virtualSize,
          bounds: {
            minX: 0,
            minY: 0,
            maxX: 127,
            maxY: 127,
            width: 128,
            height: 128,
            widthRatio: 1,
            heightRatio: 1,
            anchorXRatio: 0.5,
          },
        },
        virtualSize,
      );
    if (!baseMeta) return;
    const nextMeta = clampSpriteNormalizationMeta(
      {
        ...baseMeta,
        offsetX: nextValues.offsetX,
        offsetY: nextValues.offsetY,
        scale: nextValues.scale,
        updatedAt: new Date().toISOString(),
      },
      virtualSize,
    );
    if (!nextMeta) return;

    if (poseId === 'attack' && pendingCandidate) {
      setPendingCandidate((prev) =>
        prev
          ? {
              ...prev,
              normMeta: nextMeta,
            }
          : prev,
      );
      return;
    }

    onUpdateProject((prev) => {
      const prevSettings = clampCharacterSpriteSettings(
        prev.runnerGame.character.spriteSettings,
        prev.runnerGame.character.runVideoMeta?.fps,
      );
      const nextPerStateFrameMeta = { ...(prevSettings.perStateFrameMeta || {}) };
      const existingList = nextPerStateFrameMeta[poseId];
      if (Array.isArray(existingList) && existingList.length > 0) {
        const updatedArr = [...existingList];
        updatedArr[0] = nextMeta;
        nextPerStateFrameMeta[poseId] = updatedArr;
      }
      return {
        ...prev,
        runnerGame: {
          ...prev.runnerGame,
          character: {
            ...prev.runnerGame.character,
            spriteSettings: clampCharacterSpriteSettings({
              ...prevSettings,
              perStateMeta: {
                ...(prevSettings.perStateMeta || {}),
                [poseId]: nextMeta,
              },
              perStateFrameMeta: nextPerStateFrameMeta,
            }),
          },
        },
      };
    });
  };

  // Commit confirmed Idle recovery sprite
  const commitIdleSprite = async (file: File, adjustedMeta: SpriteNormalizationMeta) => {
    setBusy(true);
    try {
      const check = await runTechnicalImageCheck(file, 'character');
      const id = `l1-hero-${Date.now()}`;
      const ref = `blob:${id}`;
      const rawOriginal = rawIdleUploadFileRef.current || file;
      rawIdleUploadFileRef.current = null;
      await saveAssetBlob(project.projectId, id, file, file.name);
      const { originalAssetId, backupRecord } = await saveOriginalAssetBackup({
        projectId: project.projectId,
        targetAssetId: id,
        originalFile: rawOriginal,
        label: heroDisplayName || 'Герой Idle',
      });
      await saveCustomAssetToLibrary({
        ownerProfileId: project.ownerProfileId || UNASSIGNED_PROFILE_ID,
        category: 'characters',
        title: heroDisplayName || 'Герой',
        tags: ['Герой', 'Idle'],
        purpose: 'character',
        blob: file,
        fileName: file.name,
        width: check.width,
        height: check.height,
        hasAlpha: check.hasAlpha,
        source: 'user-upload',
      });
      const now = new Date().toISOString();
      onUpdateProject((prev) => ({
        ...prev,
        runnerGame: {
          ...prev.runnerGame,
          character: {
            ...prev.runnerGame.character,
            lesson1HeroRef: ref,
            poses: {
              ...prev.runnerGame.character.poses,
              idle: ref,
            },
            idleFrames: [ref],
            spriteSettings: {
              ...(prev.runnerGame.character.spriteSettings || DEFAULT_CHARACTER_SPRITE_SETTINGS),
              perStateMeta: {
                ...(prev.runnerGame.character.spriteSettings?.perStateMeta || {}),
                idle: adjustedMeta,
              },
            },
          },
        },
        assets: upsertAssetRecord(
          [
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
              poseSlot: 'idle',
              purpose: 'character',
              originalAssetId,
              label: `Базовый спрайт (${heroDisplayName})`,
              createdAt: now,
            },
          ],
          backupRecord,
        ),
      }));
      soundFx.playSuccess();
    } finally {
      setBusy(false);
    }
  };

  // Commit pending Attack candidate (user explicitly clicked "Использовать эту позу")
  const confirmPendingAttackCandidate = async () => {
    if (!pendingCandidate) return;
    setBusy(true);
    setUploadError('');
    try {
      const now = new Date().toISOString();
      if (pendingCandidate.sourceKind === 'upload' && pendingCandidate.file) {
        const file = pendingCandidate.file;
        const check =
          pendingCandidate.technicalCheck || (await runTechnicalImageCheck(file, 'character'));
        const id = `l3-attack-${Date.now()}`;
        const ref = `blob:${id}`;
        const rawOriginal = rawAttackUploadFileRef.current || file;
        rawAttackUploadFileRef.current = null;
        await saveAssetBlob(project.projectId, id, file, file.name);
        const { originalAssetId, backupRecord } = await saveOriginalAssetBackup({
          projectId: project.projectId,
          targetAssetId: id,
          originalFile: rawOriginal,
          label: `Поза атаки (${heroDisplayName})`,
        });
        await saveCustomAssetToLibrary({
          ownerProfileId: project.ownerProfileId || UNASSIGNED_PROFILE_ID,
          category: 'attacks',
          title: `Атака: ${heroDisplayName}`,
          tags: [locomotionOpt.title, activeAttackType === 'melee' ? 'Ближний удар' : 'Выстрел'],
          purpose: 'character',
          materialRole: 'attack',
          blob: file,
          fileName: file.name,
          width: check.width,
          height: check.height,
          hasAlpha: check.hasAlpha,
          source: 'lesson3-wizard',
          attackType: activeAttackType,
        });

        onUpdateProject((prev) => {
          const prevM3 = prev.missions['mission-03'] ?? {
            missionId: 'mission-03',
            status: 'in_progress' as const,
            steps: {},
          };
          const baseGameplay = resolveEffectiveHeroConfig(prev.runnerGame, 0);
          return {
            ...prev,
            runnerGame: {
              ...prev.runnerGame,
              character: {
                ...prev.runnerGame.character,
                locomotionProfile,
                poses: {
                  ...prev.runnerGame.character.poses,
                  attack: ref,
                },
                attackFrames: [ref],
                gameplay: {
                  ...baseGameplay,
                  attacks: ['stomp', activeAttackType],
                },
                spriteSettings: (() => {
                  const baseSettings = clampCharacterSpriteSettings(
                    prev.runnerGame.character.spriteSettings || DEFAULT_CHARACTER_SPRITE_SETTINGS,
                    prev.runnerGame.character.runVideoMeta?.fps,
                  );
                  const nextFrameMeta = { ...(baseSettings.perStateFrameMeta || {}) };
                  delete nextFrameMeta.attack;
                  return clampCharacterSpriteSettings({
                    ...baseSettings,
                    perStateMeta: {
                      ...(baseSettings.perStateMeta || {}),
                      ...(pendingCandidate.normMeta ? { attack: pendingCandidate.normMeta } : {}),
                    },
                    perStateFrameMeta: nextFrameMeta,
                  });
                })(),
                poseWorkflow: {
                  ...(prev.runnerGame.character.poseWorkflow || {}),
                  attack: {
                    status: 'verified',
                    identityConfirmed: true,
                    technicalCheck: check,
                    updatedAt: now,
                    source: 'upload',
                  },
                },
              },
            },
            assets: upsertAssetRecord(
              [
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
                  poseSlot: 'attack',
                  purpose: 'character',
                  originalAssetId,
                  internalWorkshopOnly: true,
                  label: `Поза атаки (${heroDisplayName})`,
                  createdAt: now,
                },
              ],
              backupRecord,
            ),
            buildEvents: appendBuildEvent(
              prev.buildEvents,
              'Добавлена поза атаки героя',
              `${check.width}×${check.height} px`,
            ),
            missions: {
              ...prev.missions,
              'mission-03': {
                ...prevM3,
                lesson3: {
                  ...(prevM3.lesson3 || {}),
                  attackType: activeAttackType,
                  attackConfigured: true,
                },
              },
            },
          };
        });
      } else if (pendingCandidate.libraryRef) {
        const ref = pendingCandidate.libraryRef;
        const assetRecord = pendingCandidate.libraryAssetRecord;
        onUpdateProject((prev) => {
          const prevM3 = prev.missions['mission-03'] ?? {
            missionId: 'mission-03',
            status: 'in_progress' as const,
            steps: {},
          };
          const baseGameplay = resolveEffectiveHeroConfig(prev.runnerGame, 0);
          return {
            ...prev,
            runnerGame: {
              ...prev.runnerGame,
              character: {
                ...prev.runnerGame.character,
                locomotionProfile,
                poses: {
                  ...prev.runnerGame.character.poses,
                  attack: ref,
                },
                attackFrames: [ref],
                gameplay: {
                  ...baseGameplay,
                  attacks: ['stomp', activeAttackType],
                },
                spriteSettings: (() => {
                  const baseSettings = clampCharacterSpriteSettings(
                    prev.runnerGame.character.spriteSettings || DEFAULT_CHARACTER_SPRITE_SETTINGS,
                    prev.runnerGame.character.runVideoMeta?.fps,
                  );
                  const nextFrameMeta = { ...(baseSettings.perStateFrameMeta || {}) };
                  delete nextFrameMeta.attack;
                  const nextStateMeta = { ...(baseSettings.perStateMeta || {}) };
                  if (pendingCandidate.normMeta) {
                    nextStateMeta.attack = pendingCandidate.normMeta;
                  } else {
                    delete nextStateMeta.attack;
                  }
                  return clampCharacterSpriteSettings({
                    ...baseSettings,
                    perStateMeta: nextStateMeta,
                    perStateFrameMeta: nextFrameMeta,
                  });
                })(),
                poseWorkflow: {
                  ...(prev.runnerGame.character.poseWorkflow || {}),
                  attack: {
                    status: 'verified',
                    identityConfirmed: true,
                    updatedAt: now,
                    source: 'upload',
                  },
                },
              },
            },
            assets: assetRecord
              ? [...prev.assets.filter((a) => a.assetId !== assetRecord.assetId), assetRecord]
              : prev.assets,
            missions: {
              ...prev.missions,
              'mission-03': {
                ...prevM3,
                lesson3: {
                  ...(prevM3.lesson3 || {}),
                  attackConfigured: true,
                  attackType: activeAttackType,
                },
              },
            },
          };
        });
      }
      setPendingCandidate(null);
      soundFx.playSuccess();
    } catch (err) {
      setUploadError(
        err instanceof Error ? err.message : 'Не удалось сохранить позу атаки',
      );
      soundFx.playError();
    } finally {
      setBusy(false);
    }
  };

  const persistProjectileFile = async (file: File, skipBgCheck = false) => {
    setBusy(true);
    setUploadError('');
    try {
      if (isJpegImageFile(file)) {
        setUploadError(
          'Формат JPG не поддерживает прозрачный фон — вокруг снаряда останется прямоугольный фон. Удали фон в PhotoRoom и загрузи PNG.',
        );
        soundFx.playError();
        return;
      }
      const check = await runTechnicalImageCheck(file, 'object');
      if (!check.passed && (check.width ?? 0) >= 96 && (check.height ?? 0) >= 96 && !check.hasAlpha && !skipBgCheck) {
        setBgModalFile(file);
        setBgModalTarget('projectile');
        return;
      }
      if (!check.passed && !skipBgCheck) {
        setUploadError(
          check.warnings[0] ||
            'Снаряд должен быть прозрачным PNG с чётким контуром. Проверь изображение в PhotoRoom.',
        );
        soundFx.playError();
        return;
      }

      const id = `l3-projectile-${Date.now()}`;
      const ref = `blob:${id}`;
      await saveAssetBlob(project.projectId, id, file, file.name);
      await saveCustomAssetToLibrary({
        ownerProfileId: project.ownerProfileId || UNASSIGNED_PROFILE_ID,
        category: 'attacks',
        title: `Снаряд: ${projectileIdea || 'Заряд'}`,
        tags: [locomotionOpt.title, 'Выстрел'],
        purpose: 'character',
        materialRole: 'projectile',
        blob: file,
        fileName: file.name,
        width: check.width,
        height: check.height,
        hasAlpha: check.hasAlpha,
        source: 'lesson3-wizard',
        attackType: 'ranged',
      });
      setLastProjectileFile(file);
      const now = new Date().toISOString();
      onUpdateProject((prev) => {
        const baseGameplay = resolveEffectiveHeroConfig(prev.runnerGame, 0);
        return {
          ...prev,
          runnerGame: {
            ...prev.runnerGame,
            character: {
              ...prev.runnerGame.character,
              gameplay: {
                ...baseGameplay,
                attacks: ['stomp', activeAttackType],
                projectileSpriteRef: ref,
                projectileTitle: projectileIdea.trim() || 'Снаряд героя',
              },
            },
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
              purpose: 'other',
              internalWorkshopOnly: true,
              label: `Снаряд (${projectileIdea || 'Выстрел'})`,
              createdAt: now,
            },
          ],
          buildEvents: appendBuildEvent(
            prev.buildEvents,
            'Добавлен снаряд героя',
            `${check.width}×${check.height} px`,
          ),
        };
      });
      soundFx.playSuccess();
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Не удалось загрузить снаряд');
      soundFx.playError();
    } finally {
      setBusy(false);
    }
  };

  // Dedicated training sandbox with nearby targets so melee & ranged hits verify smoothly
  const sandboxProject = useMemo<Project>(() => {
    const baseLevel = project.runnerGame.levels[0];
    const themeId = project.runnerGame.themeId || 'forest';
    const groundRef = baseLevel?.groundRef || 'preset:tile:forest-ground';
    const enemyRef = baseLevel?.enemyRefs?.[0] || 'preset:enemy:forest-slime';
    const cells = [];
    for (let c = 0; c < 20; c++) {
      cells.push({
        col: c,
        row: 10,
        ref: groundRef,
        category: 'surface' as const,
        kind: 'solid' as const,
      });
    }
    cells.push({
      col: 7,
      row: 9,
      ref: enemyRef,
      category: 'object' as const,
      kind: 'enemy' as const,
      enemyConfig: {
        hp: 2,
        speed: 35,
        patrolSpan: 1,
        behavior: 'patrol' as const,
        movementType: 'ground' as const,
      },
    });
    cells.push({
      col: 12,
      row: 9,
      ref: enemyRef,
      category: 'object' as const,
      kind: 'enemy' as const,
      enemyConfig: {
        hp: 2,
        speed: 45,
        patrolSpan: 2,
        behavior: 'patrol' as const,
        movementType: 'ground' as const,
      },
    });
    const sandboxLevel: RunnerLevelConfig = {
      id: 'l3-attack-sandbox',
      name: 'Тренировка атаки',
      themeId,
      gameplayMode: 'platformer',
      backgroundRef: baseLevel?.backgroundRef || 'preset:bg:forest',
      groundRef,
      portalRef: baseLevel?.portalRef || 'preset:portal:magic',
      groundColor: baseLevel?.groundColor || '#4C7A49',
      groundAccentColor: baseLevel?.groundAccentColor || '#7BC46E',
      obstacleRefs: [],
      collectibleRefs: [],
      enemyRefs: [enemyRef],
      collectiblePoints: 5,
      speedPreset: 'normal',
      jumpPreset: 'standard',
      density: 'low',
      pattern: 'classic',
      durationSeconds: 60,
      targetScore: 10,
      tilemap: {
        cols: 20,
        rows: 12,
        tileSize: 45,
        cells,
        spawn: { col: 3, row: 9 },
        portal: { col: 18, row: 9 },
      },
    };
    const baseGameplay = resolveEffectiveHeroConfig(project.runnerGame, 0);
    return {
      ...project,
      runnerGame: {
        ...project.runnerGame,
        character: {
          ...project.runnerGame.character,
          poses: {
            ...project.runnerGame.character.poses,
            ...(resolvedIdleRef ? { idle: resolvedIdleRef } : {}),
          },
          gameplay: {
            ...baseGameplay,
            attacks: ['stomp', activeAttackType],
          },
        },
        levels: [sandboxLevel],
      },
    };
  }, [project, resolvedIdleRef, activeAttackType]);

  const hasAttackPose = Boolean(char.poses.attack);
  const testedAttack = Boolean(lesson3State?.attackTestedInSandbox);
  const enemyHit = Boolean(lesson3State?.attackEnemyHitInSandbox);
  const [attackModeConfirmed, setAttackModeConfirmed] = useState<boolean>(() =>
    Boolean(lesson3State?.attackType || hasAttackPose || testedAttack),
  );
  const warmupSolved = Boolean(
    lesson3State?.warmupAnswers?.['m3-s1-attack']?.solved ||
      hasAttackPose ||
      testedAttack,
  );
  const locomotionDone = Boolean(activeCardId || hasAttackPose || testedAttack);
  const attackModeDone = Boolean(
    attackModeConfirmed || lesson3State?.attackType || hasAttackPose || testedAttack,
  );
  const pngCheckDone = Boolean(
    lesson3State?.pngMiniQuiz?.solved || hasAttackPose || testedAttack,
  );
  const idleMissingOrBroken = idleCheckDone && !resolvedIdleUrl;
  const rawCreatureType = heroPassport.creatureType?.trim() || '';
  const showCreatureSuffix =
    Boolean(rawCreatureType) &&
    rawCreatureType.toLowerCase() !== 'оригинальный игровой герой' &&
    rawCreatureType.toLowerCase() !== heroDisplayName.toLowerCase();

  return (
    <div className="space-y-6" data-testid="lesson3-attack-step">

      {/* Hidden inputs for Idle recovery & Attack upload */}
      <input
        ref={idleRecoveryInputRef}
        type="file"
        accept="image/png,image/webp,image/*"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (file) {
            rawIdleUploadFileRef.current = file;
            void startSpriteNormalization(file, 'idle');
          }
        }}
      />
      <input
        ref={attackFileInputRef}
        type="file"
        accept="image/png,image/webp,image/*"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (file) {
            rawAttackUploadFileRef.current = file;
            void startSpriteNormalization(file, 'attack');
          }
        }}
      />

      {/* Inter-task Theory Warmup from Mark (L1-3 AI Literacy & PNG) */}
      <Lesson3WarmupCard
        project={project}
        stepId="m3-s1-attack"
        onUpdateProject={onUpdateProject}
      />

      {/* Idle Missing / Corrupted Recovery Banner */}
      {idleMissingOrBroken && (
        <div
          data-testid="idle-missing-recovery-banner"
          className="rounded-3xl border-2 border-[#F28C69] bg-[#FFF4F0] p-5 space-y-3"
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="w-5 h-5 text-[#C64528] shrink-0 mt-0.5" />
            <div className="space-y-1">
              <div className="font-display font-extrabold text-sm sm:text-base text-[#8E351B]">
                Базовый спрайт героя (обычная поза) не найден или повреждён
              </div>
              <p className="text-xs sm:text-sm text-[#6E2D1A] leading-relaxed">
                Чтобы поза атаки получилась того же персонажа и такого же роста, сначала выбери или загрузи обычный спрайт своего героя.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => idleRecoveryInputRef.current?.click()}
              className="min-h-[42px] px-4 py-2 rounded-xl bg-[#20B5A7] hover:bg-[#168E86] text-white text-xs font-extrabold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Upload className="w-4 h-4" />
              <span>Загрузить спрайт героя</span>
            </button>
            <button
              type="button"
              onClick={() => setLibraryOpenFor('characters')}
              className="min-h-[42px] px-4 py-2 rounded-xl border border-[#DFE9E7] bg-white hover:border-[#20B5A7] text-xs font-bold text-[#263D45] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FolderOpen className="w-4 h-4 text-[#168E86]" />
              <span>Выбрать из Библиотеки</span>
            </button>
            {onOpenHeroWorkshop && (
              <button
                type="button"
                onClick={onOpenHeroWorkshop}
                className="min-h-[42px] px-4 py-2 rounded-xl border border-[#F28C69] bg-white hover:bg-[#FFF9F6] text-xs font-bold text-[#B54325] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Wrench className="w-4 h-4" />
                <span>Открыть редактор героя</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* 1. Locomotion Selection (6 Kid-Friendly Cards + Bespoke Illustrations) */}
      <Lesson3SequentialStage
        unlocked={warmupSolved}
        completed={locomotionDone}
        lockHint="Сначала ответь на короткий вопрос разминки выше — откроется настройка движения героя."
      >
      <div className="rounded-3xl border border-[#DFE9E7] bg-white p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="text-xs font-extrabold text-[#168E86]">
              Этап мастерской 1 из 4
            </div>
            <h3 className="font-display font-extrabold text-lg text-[#263D45]">
              Как передвигается твой герой?
            </h3>
            <p className="text-xs text-[#667D82]">
              Герой:{' '}
              <strong className="text-[#263D45]" data-testid="lesson3-hero-identity">
                {heroDisplayName}
              </strong>
              {showCreatureSuffix ? ` (${rawCreatureType.toLowerCase()})` : ''}. От способа движения зависит, как выглядит поза атаки.
            </p>
          </div>
          {resolvedIdleUrl && (
            <div className="flex items-center gap-2.5 rounded-2xl border border-[#DFE9E7] bg-[#F8FBFA] px-3 py-2 shrink-0">
              <img
                src={resolvedIdleUrl}
                alt={heroDisplayName}
                referrerPolicy="no-referrer"
                className="w-14 h-14 object-contain"
              />
              <span className="text-xs font-bold text-[#4C656C] pr-1">
                Твой герой
              </span>
            </div>
          )}
        </div>

        {/* 6 Visual Locomotion Cards Grid — Always Open */}
        <div className="space-y-3" data-testid="locomotion-cards-grid">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {LESSON3_LOCOMOTION_CARDS.map((card) => {
              const active = activeCardId === card.id;
              return (
                <button
                  key={card.id}
                  type="button"
                  data-testid={`locomotion-card-${card.id}`}
                  onClick={() => {
                    soundFx.playClick();
                    updateAttackConfig(card.id, activeAttackType, customLocomotionLabel);
                  }}
                  className={`p-3 rounded-2xl border-2 text-left space-y-2.5 cursor-pointer transition-colors ${
                    active
                      ? 'bg-[#EAF8F6] border-[#20B5A7] shadow-xs'
                      : 'bg-[#F8FBFA] border-[#DFE9E7] hover:border-[#20B5A7]'
                  }`}
                >
                  <LocomotionThumbnail profile={card.id} active={active} />
                  <div className="flex items-start justify-between gap-2 px-0.5">
                    <div>
                      <div className="font-display font-extrabold text-sm text-[#263D45]">
                        {card.title}
                      </div>
                      <p className="text-[11px] text-[#667D82] leading-snug mt-0.5">
                        {card.examples}
                      </p>
                    </div>
                    {active && <CheckCircle2 className="w-4 h-4 text-[#168E86] shrink-0 mt-0.5" />}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {locomotionProfile === 'custom' && (
          <input
            type="text"
            value={customLocomotionLabel}
            onChange={(e) => {
              setCustomLocomotionLabel(e.target.value);
              updateAttackConfig('custom', activeAttackType, e.target.value);
            }}
            placeholder="Опиши коротко, как двигается твой герой (например: на щупальцах или на колёсах)"
            className="w-full min-h-[44px] px-4 py-2 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] text-sm text-[#263D45]"
          />
        )}

        <div className="rounded-2xl bg-[#F5F2FC] border border-[#9679DD]/35 px-4 py-3 text-xs text-[#43346D]">
          <strong>Как сохраним образ героя:</strong>{' '}
          {activeCardId
            ? locomotionOpt.anatomyRule
            : 'Выбери подходящий способ движения выше — от него зависит подсказка для позы атаки.'}
        </div>
      </div>
      </Lesson3SequentialStage>

      {/* 2. Attack Mode Selection + Creature-Specific Ideas */}
      <Lesson3SequentialStage
        unlocked={warmupSolved && locomotionDone}
        completed={attackModeDone}
        lockHint="Сначала выбери, как передвигается твой герой, на этапе 1 выше."
      >
      <div className="rounded-3xl border border-[#DFE9E7] bg-white p-5 space-y-4">
        <div className="space-y-1">
          <div className="text-xs font-extrabold text-[#168E86]">
            Этап мастерской 2 из 4
          </div>
          <h3 className="font-display font-extrabold text-lg text-[#263D45]">
            Как твой герой будет атаковать?
          </h3>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => {
              soundFx.playClick();
              setAttackModeConfirmed(true);
              updateAttackConfig(locomotionProfile, 'melee');
            }}
            className={`p-4 rounded-2xl border-2 text-left flex items-start gap-3 cursor-pointer transition-colors ${
              activeAttackType === 'melee'
                ? 'bg-[#FFF4F1] border-[#E06B47]'
                : 'bg-[#F8FBFA] border-[#DFE9E7] hover:border-[#E06B47]/60'
            }`}
          >
            <div className="w-11 h-11 rounded-xl bg-white border border-[#F28C69]/50 text-[#B54325] flex items-center justify-center shrink-0">
              <Swords className="w-5 h-5" />
            </div>
            <div className="space-y-1">
              <div className="font-display font-extrabold text-sm text-[#263D45]">
                Атака вблизи
              </div>
              <p className="text-xs text-[#4C656C] leading-snug">
                Герой бьёт врага прямо перед собой — например, ударом лапой, клювом, взмахом меча или быстрым рывком.
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => {
              soundFx.playClick();
              setAttackModeConfirmed(true);
              updateAttackConfig(locomotionProfile, 'ranged');
            }}
            className={`p-4 rounded-2xl border-2 text-left flex items-start gap-3 cursor-pointer transition-colors ${
              activeAttackType === 'ranged'
                ? 'bg-[#F5F2FC] border-[#9679DD]'
                : 'bg-[#F8FBFA] border-[#DFE9E7] hover:border-[#9679DD]/60'
            }`}
          >
            <div className="w-11 h-11 rounded-xl bg-white border border-[#9679DD]/40 text-[#6E52B8] flex items-center justify-center shrink-0">
              <Zap className="w-5 h-5" />
            </div>
            <div className="space-y-1">
              <div className="font-display font-extrabold text-sm text-[#263D45]">
                Атака на расстоянии
              </div>
              <p className="text-xs text-[#4C656C] leading-snug">
                Герой запускает снаряд во врага издалека — например, лазерный луч, магическую искру или светящееся перо.
              </p>
            </div>
          </button>
        </div>

        {/* Creature-Aware Action Idea Chips */}
        <div className="space-y-2">
          <div className="text-xs font-bold text-[#263D45]">
            Какое движение покажем на картинке? (подобрано под твоего героя)
          </div>
          <div className="flex flex-wrap gap-2">
            {creatureIdeas.map((idea) => (
              <button
                key={idea}
                type="button"
                onClick={() => {
                  soundFx.playClick();
                  setAttackActionIdea(idea);
                }}
                className={`min-h-[38px] px-3 py-1.5 rounded-xl border text-xs font-bold cursor-pointer ${
                  attackActionIdea === idea
                    ? 'bg-[#20B5A7] border-[#20B5A7] text-white'
                    : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#263D45] hover:border-[#20B5A7]'
                }`}
              >
                {idea}
              </button>
            ))}
          </div>
          <input
            type="text"
            value={attackActionIdea}
            onChange={(e) => setAttackActionIdea(e.target.value)}
            placeholder="Или опиши движение атаки своими словами..."
            className="w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] text-xs sm:text-sm text-[#263D45]"
          />
        </div>

        {!attackModeDone && (
          <div className="flex justify-end pt-1">
            <button
              type="button"
              data-testid="confirm-attack-mode-btn"
              onClick={() => {
                soundFx.playSuccess();
                setAttackModeConfirmed(true);
                updateAttackConfig(locomotionProfile, activeAttackType);
              }}
              className="min-h-[40px] px-4 py-2 rounded-xl bg-[#20B5A7] hover:bg-[#168E86] text-white text-xs font-extrabold cursor-pointer"
            >
              Подтвердить: «{activeAttackType === 'ranged' ? 'Атака на расстоянии' : 'Атака вблизи'}» →
            </button>
          </div>
        )}
      </div>
      </Lesson3SequentialStage>

      {/* 3a. PNG Transparency Mini-Lesson (teach & check right before image creation) */}
      <Lesson3SequentialStage
        unlocked={warmupSolved && locomotionDone && attackModeDone}
        completed={pngCheckDone}
        lockHint="Сначала выбери или подтверди тип атаки героя на этапе 2 выше."
      >
        <PngTransparencyMiniLesson project={project} onUpdateProject={onUpdateProject} />
      </Lesson3SequentialStage>

      {/* 3b. Prompt + Normalized Upload + Side-by-Side Comparison */}
      <Lesson3SequentialStage
        unlocked={warmupSolved && locomotionDone && attackModeDone && pngCheckDone}
        completed={hasAttackPose}
        lockHint="Прочитай памятку про прозрачный PNG выше и ответь на короткий вопрос — откроется создание позы атаки."
      >
      <div className="rounded-3xl border border-[#DFE9E7] bg-white p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-xs font-extrabold text-[#168E86]">
              Этап мастерской 3 из 4
            </div>
            <h3 className="font-display font-extrabold text-lg text-[#263D45]">
              Создай позу атаки и сравни с обычной позой
            </h3>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {resolvedIdleRef && (
              <button
                type="button"
                data-testid="lesson3-download-idle-btn"
                onClick={() => {
                  soundFx.playClick();
                  void downloadCharacterSpriteRef(
                    project.projectId,
                    resolvedIdleRef,
                    `${sanitizeDownloadBaseName(heroDisplayName)}_idle.png`,
                  );
                }}
                className="min-h-[42px] px-3.5 py-2 rounded-xl bg-white hover:bg-[#F4F8F7] border border-[#DFE9E7] hover:border-[#20B5A7] text-xs font-bold text-[#263D45] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Download className="w-4 h-4 text-[#168E86]" />
                <span>Скачать позу (Idle)</span>
              </button>
            )}
            <button
              type="button"
              disabled={!canBuildValidPrompt}
              onClick={() => void handleCopyPrompt('attack', attackPrompt)}
              className="min-h-[42px] px-4 py-2 rounded-xl bg-[#EAF8F6] hover:bg-[#D5F2EE] disabled:opacity-45 border border-[#20B5A7]/50 text-xs font-extrabold text-[#168E86] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {copiedKey === 'attack' ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              <span>{copiedKey === 'attack' ? 'Подсказка скопирована!' : 'Скопировать подсказку'}</span>
            </button>
          </div>
        </div>

        {canBuildValidPrompt ? (
          <div className="space-y-3">
            <div className="text-xs text-[#4C656C] flex items-center gap-2">
              <span
                className="w-3.5 h-3.5 rounded-sm border border-[#BBD0CC] inline-block shrink-0"
                style={{ backgroundColor: bgRecommendation.recommended.hex }}
              />
              <span>
                Фон в подсказке: <strong>{bgRecommendation.recommended.label}</strong> ({bgRecommendation.reason})
              </span>
            </div>

            <Lesson3PromptGuideCard
              project={project}
              onUpdateProject={onUpdateProject}
              promptKey="attack"
              title="1. Прочитай и скопируй промпт для позы атаки"
              promptText={attackPrompt}
              promptReadChecklist={[
                'В промпте описан именно твой герой (внешний вид, лапы/крылья/колёса)',
                'Указан однотонный фон, чтобы потом легко убрать его в PhotoRoom',
                'Действие в промпте совпадает с твоим выбором («вблизи» или «на расстоянии»)',
              ]}
              whatToDoBeforeLink={[
                'Нажми «Скачать позу (PNG)» под обычной позой слева — её можно прикрепить в Google Flow как образец героя.',
                'Прочитай промпт и скопируй его, затем открой Google Flow.',
                'Скачай готовую позу, убери фон в PhotoRoom (чтобы была клеточка PNG) и загрузи её справа!',
              ]}
              aiQualityChecks={[
                'Герой остался похож на себя',
                'Фон полностью прозрачный (PNG без белого квадрата)',
                'Поза атаки заметно отличается от спокойной стойки',
              ]}
              onCopyPrompt={() => handleCopyPrompt('attack', attackPrompt)}
              copied={copiedKey === 'attack'}
              hideExternalLinks
            />

            <AssetBackgroundHelp variant="light" objectLabel="поза атаки" />
          </div>
        ) : (
          <div className="rounded-2xl border border-[#F3C54A] bg-[#FFFDF4] p-3.5 text-xs text-[#6E5109]">
            Сначала подключи базовый спрайт героя выше, чтобы подсказка знала, как выглядит твой персонаж.
          </div>
        )}

        {/* Pending Confirmation Banner */}
        {pendingCandidate && (
          <div
            data-testid="pending-attack-confirm-bar"
            className="rounded-2xl border-2 border-[#20B5A7] bg-[#EAF8F6] p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3"
          >
            <div className="space-y-0.5">
              <div className="font-display font-extrabold text-sm text-[#116E67]">
                Проверь новую позу рядом с обычным героем!
              </div>
              <p className="text-xs text-[#264D53]">
                Прежний спрайт атаки пока не заменён. Нажми «Использовать эту позу», если новый вариант подходит.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setPendingCandidate(null)}
                className="min-h-[40px] px-3.5 py-1.5 rounded-xl border border-[#DFE9E7] bg-white text-xs font-bold text-[#667D82] whitespace-nowrap shrink-0 cursor-pointer"
              >
                Отменить
              </button>
              <button
                type="button"
                data-testid="confirm-use-attack-pose-btn"
                disabled={busy}
                onClick={() => void confirmPendingAttackCandidate()}
                className="min-h-[40px] px-4 py-1.5 rounded-xl bg-[#20B5A7] hover:bg-[#168E86] text-white text-xs font-extrabold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Check className="w-4 h-4" />
                <span>Использовать эту позу</span>
              </button>
            </div>
          </div>
        )}

        {/* Side-by-Side Comparison: Idle vs Attack inside identical virtual frame */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="rounded-2xl border border-[#DFE9E7] bg-[#F8FBFA] p-4 flex flex-col justify-between gap-3">
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-extrabold text-[#4C656C]">
                  Обычная поза (Idle)
                </span>
                {resolvedIdleRef && (
                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      disabled={busy}
                      data-testid="lesson3-card-edit-idle-btn"
                      onClick={() => {
                        soundFx.playClick();
                        void reopenPoseNormalizationModal('idle');
                      }}
                      className="text-[11px] font-bold text-[#168E86] hover:underline cursor-pointer disabled:opacity-50"
                    >
                      Настроить
                    </button>
                    <button
                      type="button"
                      onClick={() => idleRecoveryInputRef.current?.click()}
                      className="text-[11px] font-bold text-[#4C656C] hover:text-[#168E86] hover:underline cursor-pointer"
                    >
                      Заменить
                    </button>
                  </div>
                )}
              </div>
              {resolvedIdleUrl ? (
                <NormalizedPoseStageCanvas
                  imageUrl={resolvedIdleUrl}
                  animState="idle"
                  normMeta={effectiveIdleMeta}
                  virtualSize={virtualSize}
                />
              ) : (
                <div className="h-[220px] rounded-xl bg-white border border-dashed border-[#B7D1CD] flex flex-col items-center justify-center p-4 text-center gap-2">
                  <span className="text-xs text-[#667D82]">
                    {idleCheckDone ? 'Базовый спрайт не выбран' : 'Загружаем базовый спрайт...'}
                  </span>
                  {idleCheckDone && (
                    <button
                      type="button"
                      onClick={() => idleRecoveryInputRef.current?.click()}
                      className="px-3 py-1.5 rounded-lg bg-[#EAF8F6] text-xs font-bold text-[#168E86] cursor-pointer"
                    >
                      Загрузить Idle
                    </button>
                  )}
                </div>
              )}
            </div>

            {resolvedIdleRef && (
              <button
                type="button"
                data-testid="lesson3-card-download-idle-btn"
                onClick={() => {
                  soundFx.playClick();
                  void downloadCharacterSpriteRef(
                    project.projectId,
                    resolvedIdleRef,
                    `${sanitizeDownloadBaseName(heroDisplayName)}_idle.png`,
                  );
                }}
                className="w-full min-h-[44px] px-4 py-2 rounded-xl bg-white hover:bg-[#EAF8F6] border-2 border-[#CBD8D7] hover:border-[#20B5A7] text-xs sm:text-sm font-extrabold text-[#263D45] inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
              >
                <Download className="w-4 h-4 text-[#168E86]" />
                <span>Скачать позу (PNG)</span>
              </button>
            )}
          </div>

          <div className="rounded-2xl border border-[#20B5A7]/50 bg-[#F4FBF9] p-4 flex flex-col justify-between gap-3">
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-extrabold text-[#168E86]">
                  {pendingCandidate ? 'Новый вариант позы атаки' : 'Поза атаки (Attack)'}
                </span>
                <div className="flex items-center gap-2">
                  {pendingCandidate ? (
                    <span className="text-[11px] font-extrabold text-[#8A6108]">
                      Ожидает подтверждения
                    </span>
                  ) : hasAttackPose ? (
                    <span className="text-[11px] font-bold text-[#168E86] inline-flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Подключена</span>
                    </span>
                  ) : null}
                </div>
              </div>
              {displayedAttackUrl ? (
                <NormalizedPoseStageCanvas
                  imageUrl={displayedAttackUrl}
                  animState="attack"
                  normMeta={effectiveAttackMeta}
                  virtualSize={virtualSize}
                />
              ) : (
                <div className="h-[220px] rounded-xl bg-white border border-dashed border-[#20B5A7]/40 flex flex-col items-center justify-center p-4 text-center gap-1.5">
                  <Sparkles className="w-6 h-6 text-[#20B5A7]" />
                  <div className="text-xs font-bold text-[#4C656C]">
                    Загрузи картинку позы атаки (PNG)
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              disabled={busy}
              data-testid="lesson3-card-upload-attack-btn"
              onClick={() => attackFileInputRef.current?.click()}
              className="w-full min-h-[44px] px-4 py-2 rounded-xl bg-[#20B5A7] hover:bg-[#168E86] text-white text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
            >
              <Upload className="w-4 h-4" />
              <span>Загрузить вариант позы атаки</span>
            </button>
          </div>
        </div>

        {/* Comparison Quality Checks */}
        {compareMetrics && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
            <div
              className={`px-3 py-2 rounded-xl border flex items-center gap-2 ${
                compareMetrics.scaleStatus === 'ok'
                  ? 'bg-[#EAF8F6] border-[#20B5A7]/35 text-[#116E67]'
                  : 'bg-[#FFF8E6] border-[#F3C54A] text-[#6E5109]'
              }`}
            >
              {compareMetrics.scaleStatus === 'ok' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              ) : (
                <AlertTriangle className="w-4 h-4 shrink-0 text-[#D98B14]" />
              )}
              <span>{compareMetrics.scaleMessage}</span>
            </div>
            <div
              className={`px-3 py-2 rounded-xl border flex items-center gap-2 ${
                compareMetrics.differsFromIdle
                  ? 'bg-[#EAF8F6] border-[#20B5A7]/35 text-[#116E67]'
                  : 'bg-[#FFF8E6] border-[#F3C54A] text-[#6E5109]'
              }`}
            >
              {compareMetrics.differsFromIdle ? (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              ) : (
                <AlertTriangle className="w-4 h-4 shrink-0 text-[#D98B14]" />
              )}
              <span>{compareMetrics.diffMessage}</span>
            </div>
            <div
              className={`px-3 py-2 rounded-xl border flex items-center gap-2 ${
                compareMetrics.attackHasAlpha
                  ? 'bg-[#EAF8F6] border-[#20B5A7]/35 text-[#116E67]'
                  : 'bg-[#FFF8E6] border-[#F3C54A] text-[#6E5109]'
              }`}
            >
              {compareMetrics.attackHasAlpha ? (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              ) : (
                <AlertTriangle className="w-4 h-4 shrink-0 text-[#D98B14]" />
              )}
              <span>{compareMetrics.alphaMessage}</span>
            </div>
          </div>
        )}

        {/* Essential Controls Only: Upload / Replace & Pose/Size Adjustment */}
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={busy}
            data-testid="lesson3-upload-attack-btn"
            onClick={() => attackFileInputRef.current?.click()}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-[#20B5A7] hover:bg-[#168E86] text-white font-display font-bold text-xs sm:text-sm inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Upload className="w-4 h-4" />
            <span>
              {displayedAttackUrl ? 'Загрузить другой вариант' : 'Загрузить позу атаки PNG'}
            </span>
          </button>

          {displayedAttackUrl && (
            <button
              type="button"
              disabled={busy}
              data-testid="lesson3-edit-attack-pose-btn"
              onClick={() => {
                soundFx.playClick();
                void reopenPoseNormalizationModal('attack');
              }}
              className="min-h-[44px] px-4 py-2 rounded-xl border border-[#20B5A7]/50 bg-[#EAF8F6] hover:bg-[#D7F3EE] text-xs sm:text-sm font-bold text-[#116E67] inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
            >
              <Move className="w-4 h-4" />
              <span>Настроить позу и размер</span>
            </button>
          )}
        </div>

        {uploadError && (
          <div className="p-3 rounded-xl bg-[#FFF3EF] border border-[#F28C69] text-xs font-bold text-[#B54325] flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{uploadError}</span>
          </div>
        )}

        {(displayedAttackUrl || resolvedIdleUrl) &&
          (() => {
            const poseOptions = [
              ...(resolvedIdleUrl
                ? [{ id: 'idle' as const, label: 'Обычная (Idle)', src: resolvedIdleUrl }]
                : []),
              ...(displayedAttackUrl
                ? [{ id: 'attack' as const, label: 'Атака (Attack)', src: displayedAttackUrl }]
                : []),
            ];
            const activePoseId: HeroEditorPoseId =
              heroEditorPoseId === 'idle' && resolvedIdleUrl
                ? 'idle'
                : displayedAttackUrl
                  ? 'attack'
                  : 'idle';
            const activeSpriteSettings = clampCharacterSpriteSettings(
              char.spriteSettings,
              char.runVideoMeta?.fps,
            );
            const activeAssetId =
              activePoseId === 'attack' && !pendingCandidate && char.poses.attack?.startsWith('blob:')
                ? char.poses.attack.slice(5)
                : activePoseId === 'idle' && resolvedIdleRef.startsWith('blob:')
                  ? resolvedIdleRef.slice(5)
                  : '';
            const activeAssetRec = activeAssetId
              ? project.assets.find((a) => a.assetId === activeAssetId)
              : undefined;
            const canRevertSaved = Boolean(activeAssetId && activeAssetRec?.originalAssetId);
            const canRevertPending = Boolean(
              activePoseId === 'attack' &&
                pendingCandidate?.sourceKind === 'upload' &&
                rawAttackUploadFileRef.current &&
                pendingCandidate.file !== rawAttackUploadFileRef.current,
            );
            const transformValue: UnifiedAssetTransformValue = {
              visualScale: char.scale ?? 1,
              visualOffsetX: activeSpriteSettings.offsetX ?? 0,
              visualOffsetY: 0,
              baselineOffset: char.baselineOffset ?? activeSpriteSettings.offsetY ?? 0,
            };
            const ghostPose =
              activePoseId === 'attack' && resolvedIdleUrl
                ? {
                    id: 'idle' as const,
                    label: 'Обычная (Idle)',
                    src: resolvedIdleUrl,
                    normMeta: effectiveIdleMeta,
                  }
                : activePoseId === 'idle' && displayedAttackUrl
                  ? {
                      id: 'attack' as const,
                      label: 'Атака (Attack)',
                      src: displayedAttackUrl,
                      normMeta: effectiveAttackMeta,
                    }
                  : undefined;

            return (
              <UnifiedAssetTransformEditor
                mode="hero"
                title="Точная подгонка поз и стоп героя (как в анимации)"
                imageSrc={
                  activePoseId === 'idle'
                    ? resolvedIdleUrl
                    : displayedAttackUrl || resolvedIdleUrl
                }
                imageAlt={heroDisplayName}
                heroReferenceSrc={resolvedIdleUrl || undefined}
                heroPoseOptions={poseOptions}
                activeHeroPoseId={activePoseId}
                onSelectHeroPose={(poseId) => setHeroEditorPoseId(poseId)}
                heroPoseAlign={{
                  activePoseId,
                  virtualSize,
                  activeNormMeta:
                    activePoseId === 'idle' ? effectiveIdleMeta : effectiveAttackMeta,
                  ghostPose,
                  onChangePoseMeta: (next) => applyInlinePoseMeta(activePoseId, next),
                  onOpenModalForActivePose: () =>
                    void reopenPoseNormalizationModal(
                      activePoseId === 'idle' ? 'idle' : 'attack',
                    ),
                  onReplaceActivePose: () =>
                    (activePoseId === 'idle'
                      ? idleRecoveryInputRef
                      : attackFileInputRef
                    ).current?.click(),
                  replaceActivePoseLabel:
                    activePoseId === 'idle' ? 'Заменить позу опоры' : 'Заменить позу атаки',
                }}
                platformSurfaceSrc={platformSurfaceUrl || undefined}
                value={transformValue}
                canRevertOriginal={canRevertSaved || canRevertPending}
                revertingOriginal={revertingOriginal}
                onChange={(next) => {
                  const nextBaseline = Math.round(next.baselineOffset ?? 0);
                  const nextOffsetX = Math.round(next.visualOffsetX ?? 0);
                  const nextScale = Math.max(0.65, Math.min(1.6, Number(next.visualScale || 1)));
                  onUpdateProject((prev) => {
                    const prevSettings = clampCharacterSpriteSettings(
                      prev.runnerGame.character.spriteSettings,
                      prev.runnerGame.character.runVideoMeta?.fps,
                    );
                    return {
                      ...prev,
                      runnerGame: {
                        ...prev.runnerGame,
                        character: {
                          ...prev.runnerGame.character,
                          scale: nextScale,
                          baselineOffset: nextBaseline,
                          spriteSettings: clampCharacterSpriteSettings({
                            ...prevSettings,
                            offsetX: nextOffsetX,
                            offsetY: nextBaseline,
                          }),
                        },
                      },
                    };
                  });
                }}
                onRevertOriginal={
                  canRevertPending && rawAttackUploadFileRef.current
                    ? () => {
                        const rawFile = rawAttackUploadFileRef.current!;
                        const previewUrl = URL.createObjectURL(rawFile);
                        setPendingCandidate((prev) =>
                          prev
                            ? {
                                ...prev,
                                file: rawFile,
                                previewUrl,
                                normMeta: undefined,
                              }
                            : prev,
                        );
                        soundFx.playSuccess();
                      }
                    : canRevertSaved && activeAssetRec?.originalAssetId
                      ? async () => {
                          setRevertingOriginal(true);
                          try {
                            const restored = await restoreOriginalAssetFile({
                              projectId: project.projectId,
                              originalAssetId: activeAssetRec.originalAssetId!,
                              fallbackAssetId: activeAssetId,
                            });
                            if (!restored) return;
                            await saveAssetBlob(
                              project.projectId,
                              activeAssetId,
                              restored,
                              restored.name,
                            );
                            const restoredUrl = URL.createObjectURL(restored);
                            if (activePoseId === 'attack') {
                              setSavedAttackUrl(restoredUrl);
                            } else {
                              setResolvedIdleUrl(restoredUrl);
                            }
                            onUpdateProject((prev) => {
                              const prevSettings = clampCharacterSpriteSettings(
                                prev.runnerGame.character.spriteSettings,
                                prev.runnerGame.character.runVideoMeta?.fps,
                              );
                              const nextPerState = { ...(prevSettings.perStateMeta || {}) };
                              delete nextPerState[activePoseId];
                              return {
                                ...prev,
                                assets: prev.assets.map((a) =>
                                  a.assetId === activeAssetId
                                    ? {
                                        ...a,
                                        fileName: restored.name,
                                        size: restored.size,
                                      }
                                    : a,
                                ),
                                runnerGame: {
                                  ...prev.runnerGame,
                                  character: {
                                    ...prev.runnerGame.character,
                                    scale: 1,
                                    baselineOffset: 0,
                                    spriteSettings: clampCharacterSpriteSettings({
                                      ...prevSettings,
                                      offsetX: 0,
                                      offsetY: 0,
                                      perStateMeta: nextPerState,
                                    }),
                                  },
                                },
                              };
                            });
                            soundFx.playSuccess();
                          } finally {
                            setRevertingOriginal(false);
                          }
                        }
                      : undefined
                }
              />
            );
          })()}
      </div>

      {/* Melee Attack Visual Effects Customization */}
      {activeAttackType === 'melee' &&
        (() => {
          const effGameplay = resolveEffectiveHeroConfig(project.runnerGame, 0);
          const meleeEffectType = effGameplay.meleeEffectType || 'sparks';
          const meleeEffectColor = effGameplay.meleeEffectColor || '#FACC15';
          const activeEffectMeta =
            MELEE_EFFECT_PRESETS.find((e) => e.id === meleeEffectType) || MELEE_EFFECT_PRESETS[0];

          const updateMeleeGameplay = (patch: Partial<typeof effGameplay>) => {
            onUpdateProject((prev) => {
              const baseGameplay = resolveEffectiveHeroConfig(prev.runnerGame, 0);
              return {
                ...prev,
                runnerGame: {
                  ...prev.runnerGame,
                  character: {
                    ...prev.runnerGame.character,
                    gameplay: {
                      ...baseGameplay,
                      attacks: ['stomp', activeAttackType],
                      ...patch,
                    },
                  },
                },
              };
            });
          };

          return (
            <div
              data-testid="lesson3-melee-card"
              className="rounded-3xl border border-[#F28C69]/55 bg-[#FFF8F5] p-5 space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-extrabold text-[#B54325]">
                    Визуальный эффект для атаки вблизи
                  </div>
                  <p className="text-xs text-[#6E2D1A]">
                    Выбери визуальный эффект удара (например, яркие искры или световую дугу) и его цвет. Звук удара подберём на отдельном этапе «Создай звуковой мир своей игры!».
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 pt-1">
                {/* Live Melee Preview Stage */}
                <div className="lg:col-span-4 rounded-2xl border border-[#F28C69]/35 bg-[#1B2436] p-4 flex flex-col items-center justify-between gap-3">
                  <div className="w-full flex items-center justify-between text-[11px] font-bold text-[#CBD5E1]">
                    <span>Превью удара</span>
                    <span className="text-[#FDE047]">{activeEffectMeta.label}</span>
                  </div>

                  <MeleeEffectPreviewCanvas
                    heroImageUrl={displayedAttackUrl || resolvedIdleUrl}
                    effectType={meleeEffectType}
                    effectColor={meleeEffectColor}
                    playNonce={meleePreviewNonce}
                  />

                  <button
                    type="button"
                    onClick={() => {
                      soundFx.playClick();
                      setMeleePreviewNonce((n) => n + 1);
                    }}
                    className="w-full min-h-[34px] px-2.5 py-1 rounded-xl bg-white/10 hover:bg-white/20 text-white text-[11px] font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5 text-[#FDE047]" />
                    <span>Повторить эффект удара</span>
                  </button>
                </div>

                {/* Controls: Visual Effect + Color */}
                <div className="lg:col-span-8 space-y-3 rounded-2xl border border-[#DFE9E7] bg-white p-4">
                  {/* Visual Effect */}
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-extrabold text-[#263D45] inline-flex items-center gap-1.5">
                        <Sparkles className="w-3.5 h-3.5 text-[#F59E0B]" />
                        <span>Визуальный эффект удара</span>
                      </span>
                      <span className="text-[11px] text-[#667D82]">
                        {activeEffectMeta.hint}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      {MELEE_EFFECT_PRESETS.map((eff) => {
                        const active = meleeEffectType === eff.id;
                        return (
                          <button
                            key={eff.id}
                            type="button"
                            data-testid={`melee-effect-${eff.id}`}
                            onClick={() => {
                              soundFx.playClick();
                              updateMeleeGameplay({ meleeEffectType: eff.id });
                              setMeleePreviewNonce((n) => n + 1);
                            }}
                            className={`px-3 py-2 rounded-xl border text-left transition-colors cursor-pointer ${
                              active
                                ? 'bg-[#FFF3EF] border-[#E06B47] text-[#8E351B] ring-1 ring-[#E06B47]/30'
                                : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#263D45] hover:border-[#E06B47]'
                            }`}
                          >
                            <div className="text-xs font-extrabold">{eff.label}</div>
                            <div className="text-[10px] text-[#667D82] leading-tight mt-0.5">
                              {eff.hint}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Effect Color */}
                  {meleeEffectType !== 'none' && (
                    <div className="pt-2 border-t border-[#EDF3F2] space-y-2">
                      <span className="text-xs font-extrabold text-[#263D45] block">
                        Цвет эффекта
                      </span>
                      <div className="flex flex-wrap items-center gap-2">
                        {MELEE_EFFECT_COLORS.map((col) => {
                          const active =
                            meleeEffectColor.toLowerCase() === col.hex.toLowerCase();
                          return (
                            <button
                              key={col.id}
                              type="button"
                              data-testid={`melee-effect-color-${col.id}`}
                              onClick={() => {
                                soundFx.playClick();
                                updateMeleeGameplay({ meleeEffectColor: col.hex });
                                setMeleePreviewNonce((n) => n + 1);
                              }}
                              className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                                active
                                  ? 'bg-[#FFF3EF] border-[#E06B47] text-[#263D45]'
                                  : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#4C656C] hover:border-[#E06B47]'
                              }`}
                            >
                              <span
                                className="w-3 h-3 rounded-full border border-black/15 shrink-0"
                                style={{ backgroundColor: col.hex }}
                              />
                              <span>{col.label}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Note about Sound Design Workshop */}
                  <div className="pt-2 border-t border-[#EDF3F2] text-[11px] text-[#4C656C]">
                    Звук ближнего боя можно будет подобрать в мастерской <strong>«Создай звуковой мир своей игры!»</strong>.
                  </div>
                </div>
              </div>
            </div>
          );
        })()}

      {/* Optional Ranged Projectile */}
      {activeAttackType === 'ranged' &&
        (() => {
          const effGameplay = resolveEffectiveHeroConfig(project.runnerGame, 0);
          const projSize = clampNumber(
            Number(effGameplay.projectileSize) || 1,
            HERO_LIMITS.minProjectileSize,
            HERO_LIMITS.maxProjectileSize,
          );
          const projGlow = effGameplay.projectileGlow !== false;
          const projGlowColor =
            effGameplay.projectileGlowColor || effGameplay.projectileColor || '#38BDF8';
          const projPreviewPx = Math.max(16, Math.round(30 * projSize));

          const updateProjectileGameplay = (patch: Partial<typeof effGameplay>) => {
            onUpdateProject((prev) => {
              const baseGameplay = resolveEffectiveHeroConfig(prev.runnerGame, 0);
              return {
                ...prev,
                runnerGame: {
                  ...prev.runnerGame,
                  character: {
                    ...prev.runnerGame.character,
                    gameplay: {
                      ...baseGameplay,
                      attacks: ['stomp', activeAttackType],
                      ...patch,
                    },
                  },
                },
              };
            });
          };

          const SIZE_PRESETS = [
            { id: 'sm', label: 'Мелкий', value: 0.7 },
            { id: 'md', label: 'Обычный', value: 1.0 },
            { id: 'lg', label: 'Крупный', value: 1.5 },
            { id: 'xl', label: 'Большой', value: 2.0 },
          ];

          const GLOW_COLORS = [
            { id: 'cyan', label: 'Голубое', hex: '#38BDF8' },
            { id: 'gold', label: 'Золотое', hex: '#FACC15' },
            { id: 'violet', label: 'Фиолетовое', hex: '#A855F7' },
            { id: 'fire', label: 'Огненное', hex: '#F97316' },
            { id: 'emerald', label: 'Изумрудное', hex: '#34D399' },
            { id: 'rose', label: 'Розовое', hex: '#FB7185' },
          ];

          const PROJECTILE_IDEA_PRESETS = [
            'огненная искра',
            'ледяная звезда',
            'энергетическая молния',
            'магический шар',
            'светящееся перо',
          ];

          return (
            <div
              data-testid="lesson3-projectile-card"
              className="rounded-3xl border border-[#9679DD]/45 bg-[#F9F7FE] p-5 space-y-4"
            >
              <div className="space-y-1">
                <div className="text-xs font-extrabold text-[#6E52B8]">
                  Дополнительно для дальнего боя · 4 шага создания снаряда
                </div>
                <h4 className="font-display font-extrabold text-base sm:text-lg text-[#263D45]">
                  Картинка снаряда для выстрела (по желанию)
                </h4>
                <p className="text-xs sm:text-sm text-[#43346D]">
                  Можешь создать свой прозрачный PNG снаряда по инструкции ниже или оставить встроенный энергетический заряд и настроить размер с сиянием.
                </p>
              </div>

              {/* Шаг 1. Придумай снаряд */}
              <div className="rounded-2xl border border-[#DFE9E7] bg-white p-4 space-y-2.5">
                <div className="text-xs sm:text-sm font-extrabold text-[#263D45]">
                  1. Придумай, чем стреляет герой (выбери идею или напиши свою):
                </div>
                <div className="flex flex-wrap gap-2">
                  {PROJECTILE_IDEA_PRESETS.map((presetLabel) => {
                    const active = projectileIdea.trim().toLowerCase() === presetLabel;
                    return (
                      <button
                        key={presetLabel}
                        type="button"
                        data-testid={`projectile-preset-${presetLabel}`}
                        onClick={() => {
                          soundFx.playClick();
                          handleChangeProjectileIdea(presetLabel);
                        }}
                        className={`min-h-[36px] px-3 py-1.5 rounded-xl border text-xs font-bold cursor-pointer transition-colors ${
                          active
                            ? 'bg-[#6E52B8] border-[#6E52B8] text-white'
                            : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#263D45] hover:border-[#6E52B8]'
                        }`}
                      >
                        {presetLabel}
                      </button>
                    );
                  })}
                </div>
                <input
                  type="text"
                  data-testid="projectile-idea-input"
                  value={projectileIdea}
                  onChange={(e) => handleChangeProjectileIdea(e.target.value)}
                  placeholder="Например: огненная искра или ледяная звезда"
                  className="w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] focus:bg-white text-xs sm:text-sm text-[#263D45]"
                />
              </div>

              {/* Шаг 2 и 3. Видимый промпт + проверка перед копированием + Google Flow / PhotoRoom */}
              <Lesson3PromptGuideCard
                project={project}
                onUpdateProject={onUpdateProject}
                promptKey="projectile"
                title="2. Прочитай промпт снаряда и скопируй его"
                promptText={projectilePrompt}
                promptReadChecklist={[
                  'В промпте написано, какой именно снаряд нужен (например: ' + (projectileIdea.trim() || 'заряд') + ')',
                  'Снаряд летит вправо в 2D-игре на чистом однотонном фоне',
                ]}
                whatToDoBeforeLink={[
                  'Нажми большую кнопку Google Flow и сгенерируй картинку снаряда.',
                  'Убери фон в PhotoRoom и скачай чистый PNG (без белого квадрата).',
                  'Вернись сюда и загрузи PNG кнопкой ниже.',
                ]}
                aiQualityChecks={[
                  'Снаряд получился один и по центру',
                  'Хорошо заметен и летит вправо',
                  'Фон полностью прозрачный (PNG)',
                ]}
                onCopyPrompt={() => handleCopyPrompt('projectile', projectilePrompt)}
                copied={copiedKey === 'projectile'}
                hideExternalLinks
              />

              <AssetBackgroundHelp
                variant="light"
                compact
                objectLabel="снаряд"
                onOpenBuiltInRemover={
                  lastProjectileFile
                    ? () => {
                        setBgModalFile(lastProjectileFile);
                        setBgModalTarget('projectile');
                      }
                    : undefined
                }
              />

              {/* Шаг 4. Загрузка готового PNG */}
              <div className="rounded-2xl border border-[#DFE9E7] bg-white p-4 space-y-3">
                <div className="text-xs sm:text-sm font-extrabold text-[#263D45]">
                  3. Загрузи готовый прозрачный PNG снаряда (или оставь встроенный):
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <input
                    ref={projectileFileInputRef}
                    type="file"
                    accept="image/png,image/webp,image/*"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      e.target.value = '';
                      if (file) void persistProjectileFile(file);
                    }}
                  />

                  <button
                    type="button"
                    data-testid="upload-projectile-png-btn"
                    onClick={() => projectileFileInputRef.current?.click()}
                    className="min-h-[46px] px-5 py-2.5 rounded-xl bg-[#6E52B8] hover:bg-[#5B40A0] text-white text-xs sm:text-sm font-extrabold inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Upload className="w-4 h-4" />
                    <span>
                      {char.gameplay?.projectileSpriteRef
                        ? 'Заменить снаряд PNG'
                        : 'Загрузить снаряд PNG'}
                    </span>
                  </button>

                  {lastProjectileFile && (
                    <button
                      type="button"
                      onClick={() => {
                        setBgModalFile(lastProjectileFile);
                        setBgModalTarget('projectile');
                      }}
                      className="min-h-[46px] px-4 py-2 rounded-xl border border-[#F3C54A] bg-white text-xs font-bold text-[#8A6108] inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Eraser className="w-4 h-4" />
                      <span>Убрать фон</span>
                    </button>
                  )}

                  {char.gameplay?.projectileSpriteRef && (
                    <button
                      type="button"
                      onClick={() => {
                        soundFx.playClick();
                        setLastProjectileFile(null);
                        updateProjectileGameplay({ projectileSpriteRef: undefined });
                      }}
                      className="min-h-[46px] px-4 py-2 rounded-xl border border-[#DFE9E7] bg-white hover:border-[#D95D39] text-xs font-bold text-[#667D82] hover:text-[#8E351B] inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Обычный заряд</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Live Projectile Preview + Size & Glow Controls */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 pt-1">
                {/* Preview Stage */}
                <div className="lg:col-span-4 rounded-2xl border border-[#9679DD]/30 bg-[#1B2436] p-4 flex flex-col items-center justify-between gap-3 min-h-[156px]">
                  <div className="w-full flex items-center justify-between text-[11px] font-bold text-[#CBD5E1]">
                    <span>Превью снаряда</span>
                    <span className="tabular-nums text-[#7DD3FC]">
                      {projSize.toFixed(1)}× ({projPreviewPx} px)
                    </span>
                  </div>

                  <div className="relative flex items-center justify-center w-28 h-28">
                    {projGlow && (
                      <div
                        className="absolute rounded-full pointer-events-none animate-pulse"
                        style={{
                          width: `${Math.round(projPreviewPx * 1.95)}px`,
                          height: `${Math.round(projPreviewPx * 1.95)}px`,
                          background: `radial-gradient(circle, ${projGlowColor}88 0%, ${projGlowColor}33 50%, transparent 75%)`,
                        }}
                      />
                    )}
                    {char.gameplay?.projectileSpriteRef?.startsWith('blob:') ? (
                      <div
                        className="relative flex items-center justify-center"
                        style={{
                          width: `${projPreviewPx}px`,
                          height: `${projPreviewPx}px`,
                          filter: projGlow
                            ? `drop-shadow(0 0 ${Math.round(10 * projSize)}px ${projGlowColor})`
                            : undefined,
                        }}
                      >
                        <AssetBlobImage
                          projectId={project.projectId}
                          assetId={char.gameplay.projectileSpriteRef.slice(5)}
                          alt="Снаряд героя"
                          className="w-full h-full object-contain"
                        />
                      </div>
                    ) : (
                      <div
                        className="relative rounded-full flex items-center justify-center"
                        style={{
                          width: `${Math.round(18 * projSize)}px`,
                          height: `${Math.round(18 * projSize)}px`,
                          backgroundColor: projGlow ? projGlowColor : effGameplay.projectileColor || '#38BDF8',
                          boxShadow: projGlow
                            ? `0 0 ${Math.round(16 * projSize)}px ${projGlowColor}, 0 0 ${Math.round(6 * projSize)}px #ffffff`
                            : undefined,
                        }}
                      >
                        <div
                          className="rounded-full bg-white"
                          style={{
                            width: `${Math.max(4, Math.round(7 * projSize))}px`,
                            height: `${Math.max(4, Math.round(7 * projSize))}px`,
                          }}
                        />
                      </div>
                    )}
                  </div>

                  <div className="w-full text-center text-[11px] font-semibold text-[#CBD5E1]">
                    Визуальный вид выстрела
                  </div>
                </div>

                {/* Controls: Size + Glow */}
                <div className="lg:col-span-8 space-y-3 rounded-2xl border border-[#DFE9E7] bg-white p-4">
                  {/* Size */}
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-extrabold text-[#263D45]">
                        Размер снаряда
                      </span>
                      <span className="text-[11px] font-bold text-[#6E52B8] tabular-nums">
                        {projSize.toFixed(1)}× · ~{projPreviewPx} px
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {SIZE_PRESETS.map((preset) => {
                        const active = Math.abs(projSize - preset.value) < 0.08;
                        return (
                          <button
                            key={preset.id}
                            type="button"
                            data-testid={`projectile-size-${preset.id}`}
                            onClick={() => {
                              soundFx.playClick();
                              updateProjectileGameplay({ projectileSize: preset.value });
                            }}
                            className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-bold cursor-pointer ${
                              active
                                ? 'bg-[#6E52B8] border-[#6E52B8] text-white'
                                : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#263D45] hover:border-[#6E52B8]'
                            }`}
                          >
                            {preset.label} ({preset.value.toFixed(1)}×)
                          </button>
                        );
                      })}
                    </div>
                    <input
                      type="range"
                      aria-label="Размер снаряда"
                      data-testid="projectile-size-slider"
                      min={HERO_LIMITS.minProjectileSize}
                      max={HERO_LIMITS.maxProjectileSize}
                      step={0.1}
                      value={projSize}
                      onChange={(e) =>
                        updateProjectileGameplay({ projectileSize: Number(e.target.value) })
                      }
                      className="w-full accent-[#6E52B8] cursor-pointer"
                    />
                  </div>

                  {/* Glow Effect */}
                  <div className="pt-2 border-t border-[#EDF3F2] space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-extrabold text-[#263D45]">
                        Эффект сияния
                      </span>
                      <button
                        type="button"
                        data-testid="projectile-glow-toggle"
                        onClick={() => {
                          soundFx.playClick();
                          updateProjectileGameplay({ projectileGlow: !projGlow });
                        }}
                        className={`min-h-[30px] px-3 py-1 rounded-lg border text-[11px] font-extrabold inline-flex items-center gap-1.5 cursor-pointer ${
                          projGlow
                            ? 'bg-[#EAF8F6] border-[#20B5A7] text-[#116E67]'
                            : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#667D82]'
                        }`}
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>{projGlow ? 'Сияние включено ✓' : 'Без сияния'}</span>
                      </button>
                    </div>

                    {projGlow && (
                      <div className="flex flex-wrap items-center gap-2">
                        {GLOW_COLORS.map((col) => {
                          const active =
                            projGlowColor.toLowerCase() === col.hex.toLowerCase();
                          return (
                            <button
                              key={col.id}
                              type="button"
                              data-testid={`projectile-glow-color-${col.id}`}
                              onClick={() => {
                                soundFx.playClick();
                                updateProjectileGameplay({
                                  projectileGlow: true,
                                  projectileGlowColor: col.hex,
                                  projectileColor: col.hex,
                                });
                              }}
                              className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                                active
                                  ? 'bg-[#F5F2FC] border-[#6E52B8] text-[#263D45]'
                                  : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#4C656C] hover:border-[#6E52B8]'
                              }`}
                            >
                              <span
                                className="w-3 h-3 rounded-full border border-black/15 shrink-0"
                                style={{ backgroundColor: col.hex }}
                              />
                              <span>{col.label}</span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  <div className="pt-2 border-t border-[#EDF3F2] text-[11px] text-[#4C656C]">
                    Звук выстрела можно будет подобрать в мастерской <strong>«Создай звуковой мир своей игры!»</strong>.
                  </div>
                </div>
              </div>
            </div>
          );
        })()}
      </Lesson3SequentialStage>

      {/* 4. Live Attack Verification */}
      <Lesson3SequentialStage
        unlocked={hasAttackPose}
        completed={testedAttack && enemyHit}
        lockHint="Сначала загрузи позу атаки PNG выше — после этого откроется тренировка в игре."
      >
      <div className="rounded-3xl border border-[#DFE9E7] bg-white p-5 space-y-3.5">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="space-y-1">
            <div className="text-xs font-extrabold text-[#168E86]">
              Этап мастерской 4 из 4
            </div>
            <h3 className="font-display font-extrabold text-base sm:text-lg text-[#263D45]">
              Попробуй атаковать тренировочную цель!
            </h3>
            <p className="text-xs text-[#4C656C]">
              Подойди к противнику и нажми кнопку Атака. Посмотри, как работает твоя новая способность.
            </p>
            <div className="text-[11px] font-semibold text-[#667D82]">
              Управление: <strong>← / →</strong> или <strong>A / D</strong> — движение · <strong>J / X / F</strong> или кнопка <strong>«АТАКА»</strong>
            </div>
          </div>
          <div className="text-xs font-bold text-[#168E86] tabular-nums shrink-0">
            {testedAttack && enemyHit
              ? 'Атака проверена ✓'
              : testedAttack
                ? 'Удар есть · попади в цель'
                : 'Нажми Play'}
          </div>
        </div>

        <PlayPreviewStage
          project={sandboxProject}
          activeLevelIndex={0}
          previewTarget="level"
          allowDebugToggles={false}
          defaultShowSafeZones={false}
          onPlayProgress={(info) => {
            if (!info.attacked && !info.enemyHit) return;
            onUpdateProject((prev) => {
              const prevM3 = prev.missions['mission-03'] ?? {
                missionId: 'mission-03',
                status: 'in_progress' as const,
                steps: {},
              };
              const l3 = prevM3.lesson3 || {};
              const nextTested = Boolean(l3.attackTestedInSandbox || info.attacked);
              const nextHit = Boolean(l3.attackEnemyHitInSandbox || info.enemyHit);
              if (
                nextTested === Boolean(l3.attackTestedInSandbox) &&
                nextHit === Boolean(l3.attackEnemyHitInSandbox)
              ) {
                return prev;
              }
              return {
                ...prev,
                missions: {
                  ...prev.missions,
                  'mission-03': {
                    ...prevM3,
                    lesson3: {
                      ...l3,
                      attackConfigured: Boolean(prev.runnerGame.character.poses.attack),
                      attackType: activeAttackType,
                      attackTestedInSandbox: nextTested,
                      attackEnemyHitInSandbox: nextHit,
                    },
                  },
                },
              };
            });
          }}
        />

        {testedAttack && enemyHit && (
          <div
            data-testid="mark-attack-success-note"
            className="rounded-2xl border border-[#20B5A7]/45 bg-[#EAF8F6] p-3.5 flex items-center gap-3"
          >
            <div className="w-16 h-16 rounded-xl bg-white border border-[#20B5A7]/30 overflow-hidden shrink-0 flex items-end justify-center">
              <SpriteImage
                spriteKey={getMarkSpriteKey('celebrating')}
                alt="Марк поздравляет с атакой"
                className="w-full h-full object-contain object-bottom"
              />
            </div>
            <div className="text-xs sm:text-sm text-[#116E67] font-semibold leading-snug">
              Отлично! Твой герой переходит в позу атаки,{' '}
              {activeAttackType === 'ranged'
                ? 'выпускает снаряд вперёд'
                : 'бьёт перед собой'}{' '}
              и уверенно поражает цель. Теперь он готов ко второму уровню!
            </div>
          </div>
        )}
      </div>
      </Lesson3SequentialStage>

      {/* Existing SpriteNormalizationPreviewModal (single unified normalization flow) */}
      <SpriteNormalizationPreviewModal
        isOpen={Boolean(normModalTarget && normFile && normAnalysis)}
        file={normFile}
        targetSlot={normModalTarget === 'idle' ? 'idle' : 'attack'}
        slotLabel={normModalTarget === 'idle' ? 'Базовый герой (Idle)' : 'Поза атаки (Attack)'}
        analysis={normAnalysis}
        idleReferenceUrl={normModalTarget === 'attack' ? resolvedIdleUrl : undefined}
        idleNormMeta={normModalTarget === 'attack' ? effectiveIdleMeta : undefined}
        virtualSize={virtualSize}
        onCancel={() => {
          setNormModalTarget(null);
          setNormSourceMode('new-upload');
          setNormFile(null);
          setNormAnalysis(null);
        }}
        onOpenBgRemover={
          normFile
            ? () => {
                if (normModalTarget === 'attack' && !rawAttackUploadFileRef.current) {
                  rawAttackUploadFileRef.current = normFile;
                }
                setBgModalTarget(normModalTarget || 'attack');
                setBgModalFile(normFile);
                setNormModalTarget(null);
                setNormSourceMode('new-upload');
              }
            : undefined
        }
        onConfirm={async (adjustedMeta) => {
          const target = normModalTarget;
          const file = normFile;
          const analysis = normAnalysis;
          const sourceMode = normSourceMode;
          setNormModalTarget(null);
          setNormSourceMode('new-upload');
          setNormFile(null);
          setNormAnalysis(null);
          if (!file || !target) return;
          if (target === 'idle') {
            if (sourceMode === 'saved') {
              onUpdateProject((prev) => {
                const prevSettings = clampCharacterSpriteSettings(
                  prev.runnerGame.character.spriteSettings,
                  prev.runnerGame.character.runVideoMeta?.fps,
                );
                const nextPerStateFrameMeta = { ...(prevSettings.perStateFrameMeta || {}) };
                if (Array.isArray(nextPerStateFrameMeta.idle) && nextPerStateFrameMeta.idle.length > 0) {
                  const updatedArr = [...nextPerStateFrameMeta.idle];
                  updatedArr[0] = adjustedMeta;
                  nextPerStateFrameMeta.idle = updatedArr;
                }
                return {
                  ...prev,
                  runnerGame: {
                    ...prev.runnerGame,
                    character: {
                      ...prev.runnerGame.character,
                      spriteSettings: clampCharacterSpriteSettings({
                        ...prevSettings,
                        perStateMeta: {
                          ...(prevSettings.perStateMeta || {}),
                          idle: adjustedMeta,
                        },
                        perStateFrameMeta: nextPerStateFrameMeta,
                      }),
                    },
                  },
                };
              });
              soundFx.playSuccess();
              return;
            }
            await commitIdleSprite(file, adjustedMeta);
            return;
          }
          if (sourceMode === 'pending' && pendingCandidate) {
            setPendingCandidate((prev) =>
              prev
                ? {
                    ...prev,
                    normMeta: adjustedMeta,
                    technicalCheck: analysis?.technicalCheck || prev.technicalCheck,
                  }
                : prev,
            );
            soundFx.playSuccess();
            return;
          }
          if (sourceMode === 'saved') {
            onUpdateProject((prev) => {
              const prevSettings = clampCharacterSpriteSettings(
                prev.runnerGame.character.spriteSettings,
                prev.runnerGame.character.runVideoMeta?.fps,
              );
              const nextPerStateFrameMeta = { ...(prevSettings.perStateFrameMeta || {}) };
              if (Array.isArray(nextPerStateFrameMeta.attack) && nextPerStateFrameMeta.attack.length > 0) {
                const updatedArr = [...nextPerStateFrameMeta.attack];
                updatedArr[0] = adjustedMeta;
                nextPerStateFrameMeta.attack = updatedArr;
              }
              return {
                ...prev,
                runnerGame: {
                  ...prev.runnerGame,
                  character: {
                    ...prev.runnerGame.character,
                    spriteSettings: clampCharacterSpriteSettings({
                      ...prevSettings,
                      perStateMeta: {
                        ...(prevSettings.perStateMeta || {}),
                        attack: adjustedMeta,
                      },
                      perStateFrameMeta: nextPerStateFrameMeta,
                    }),
                  },
                },
              };
            });
            soundFx.playSuccess();
            return;
          }
          // Stage in pendingCandidate for side-by-side comparison before overwriting working Attack
          const previewUrl = URL.createObjectURL(file);
          setPendingCandidate({
            sourceKind: 'upload',
            file,
            previewUrl,
            normMeta: adjustedMeta,
            technicalCheck: analysis?.technicalCheck,
          });
          soundFx.playSuccess();
        }}
      />

      {/* Existing WhiteBgRemoverModal */}
      <WhiteBgRemoverModal
        isOpen={Boolean(bgModalTarget && bgModalFile)}
        sourceFile={bgModalFile}
        title="Удаление фона вокруг спрайта"
        onClose={() => {
          setBgModalTarget(null);
          setBgModalFile(null);
        }}
        onApply={async (cleanedFile) => {
          const target = bgModalTarget || 'attack';
          setBgModalTarget(null);
          setBgModalFile(null);
          if (target === 'projectile') {
            await persistProjectileFile(cleanedFile, true);
          } else {
            await startSpriteNormalization(cleanedFile, target);
          }
        }}
      />

      {/* Library Picker for Idle Characters when Idle recovery banner is triggered */}
      <UnifiedAssetLibraryModal
        isOpen={libraryOpenFor !== null}
        project={project}
        initialCategory={libraryOpenFor === 'characters' ? 'characters' : 'attacks'}
        selectionMode
        selectionButtonLabel={
          libraryOpenFor === 'characters' ? 'Выбрать базового героя' : 'Сравнить и выбрать позу'
        }
        onClose={() => setLibraryOpenFor(null)}
        onSelectEntry={async ({ ref, assetRecord, entry }) => {
          const kind = libraryOpenFor;
          setLibraryOpenFor(null);
          if (kind === 'characters') {
            onUpdateProject((prev) => ({
              ...prev,
              runnerGame: {
                ...prev.runnerGame,
                character: {
                  ...prev.runnerGame.character,
                  lesson1HeroRef: ref,
                  poses: {
                    ...prev.runnerGame.character.poses,
                    idle: ref,
                  },
                  idleFrames: [ref],
                },
              },
              assets: assetRecord
                ? [...prev.assets.filter((a) => a.assetId !== assetRecord.assetId), assetRecord]
                : prev.assets,
            }));
            return;
          }
          const resolved = await resolveRefToDisplayUrl(project.projectId, ref);
          setPendingCandidate({
            sourceKind: 'library',
            libraryRef: ref,
            libraryAssetRecord: assetRecord,
            previewUrl: resolved?.url || '',
            title: entry.title,
          });
        }}
      />
    </div>
  );
}
