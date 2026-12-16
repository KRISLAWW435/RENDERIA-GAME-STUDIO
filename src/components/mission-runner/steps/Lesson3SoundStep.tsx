import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  CheckSquare,
  Copy,
  ExternalLink,
  FolderOpen,
  Music,
  Pause,
  Play,
  RefreshCw,
  Sparkles,
  Square,
  Swords,
  Upload,
  Volume2,
  VolumeX,
  Wand2,
  Zap,
} from 'lucide-react';
import menuWorldImg from '../../../assets/images/casual_game_splash_scene_1796057915451.jpg';
import levelWorldImg from '../../../assets/images/pano_theme_magic_forest_1797327009127.jpg';
import { resolvePresetAssetDataUrlAsync } from '../../../assets/starterLibrary';
import {
  MUSIC_PRESETS,
  SFX_ALTERNATIVES,
  studioAudio,
} from '../../../audio/audioEngine';
import {
  FLOW_MUSIC_DOWNLOAD_SCREENSHOT,
  FLOW_MUSIC_GUIDE_STEPS,
  FLOW_MUSIC_URL,
} from '../../../data/flowMusicGuide';
import { getAssetBlob, saveAssetBlob } from '../../../storage/indexeddb';
import { saveCustomAssetToLibrary } from '../../../storage/profileAssetLibrary';
import { appendBuildEvent } from '../../../storage/projectFactory';
import {
  UNASSIGNED_PROFILE_ID,
  type Lesson3MusicIdeaState,
  type Project,
  type SfxEvent,
} from '../../../types/project';
import {
  formatAudioDuration,
  validateUploadedAudioFile,
} from '../../../utils/audioValidation';
import { clampHeroGameplayConfig } from '../../../utils/heroConfig';
import {
  MUSIC_MOOD_OPTIONS,
  MUSIC_STYLE_OPTIONS,
  MUSIC_TARGET_OPTIONS,
  MUSIC_TEMPO_OPTIONS,
  buildMusicGenerationPrompt,
} from '../../../utils/soundPromptBuilder';
import { soundFx } from '../../../utils/soundFx';
import { getMarkSpriteKey } from '../../../utils/spriteAssets';
import { SpriteImage } from '../../common/SpriteImage';
import { UnifiedAssetLibraryModal } from '../../library/UnifiedAssetLibraryModal';
import { Lesson3SequentialStage } from './Lesson3SequentialStage';
import { Lesson3WarmupCard } from './Lesson3WarmupCard';

interface Lesson3SoundStepProps {
  project: Project;
  onUpdateProject: (updater: (prev: Project) => Project) => void;
}

type MusicSlotTarget = 'single' | 'menu' | 'gameplay';
type AttackSoundGroup = 'melee' | 'ranged';

interface AttackSoundOptionCard {
  id: string;
  title: string;
  description: string;
  slot: AttackSoundGroup;
  event: 'melee_attack' | 'shoot';
}

const MELEE_DESCRIPTIONS: Record<string, string> = {
  'melee-slash': 'Быстрый чистый взмах клинка или энергии вблизи.',
  'melee-whoosh': 'Воздушный рывок для лёгких и быстрых героев.',
  'melee-punch': 'Чёткий удар лапой, кулаком или посохом.',
  'melee-sparks': 'Звонкие электрические искры и вспышка при ударе.',
  'melee-claw': 'Двойной резкий выпад для хищных или крылатых героев.',
  'melee-magic': 'Волшебный импульс с переливом при взмахе.',
  'melee-heavy': 'Мощный сокрушительный удар с басовым акцентом.',
};

const SHOOT_DESCRIPTIONS: Record<string, string> = {
  'shoot-laser': 'Яркий энергетический импульс для фантастики и лазеров.',
  'shoot-magic': 'Волшебная искра с лёгким звенящим хвостом.',
  'shoot-fire': 'Мощный огненный залп с рычащим шлейфом.',
  'shoot-plasma': 'Плотный футуристичный выстрел плазмой.',
  'shoot-whoosh': 'Быстрый свист броска пера, камня или стрелы.',
};

const ATTACK_MELEE_OPTIONS: AttackSoundOptionCard[] = [
  ...SFX_ALTERNATIVES.melee_attack.map((opt) => ({
    id: opt.id,
    title: opt.title,
    description: MELEE_DESCRIPTIONS[opt.id] || 'Звук ближнего удара героя.',
    slot: 'melee' as const,
    event: 'melee_attack' as const,
  })),
  {
    id: 'none',
    title: 'Без звука удара',
    description: 'Ближняя атака срабатывает бесшумно.',
    slot: 'melee',
    event: 'melee_attack',
  },
];

const ATTACK_RANGED_OPTIONS: AttackSoundOptionCard[] = [
  ...SFX_ALTERNATIVES.shoot.map((opt) => ({
    id: opt.id,
    title: opt.title,
    description: SHOOT_DESCRIPTIONS[opt.id] || 'Звук выстрела или дальней атаки.',
    slot: 'ranged' as const,
    event: 'shoot' as const,
  })),
  {
    id: 'none',
    title: 'Без звука выстрела',
    description: 'Дальняя атака запускает снаряд бесшумно.',
    slot: 'ranged',
    event: 'shoot',
  },
];

const ALL_ATTACK_OPTIONS: AttackSoundOptionCard[] = [
  ...ATTACK_MELEE_OPTIONS,
  ...ATTACK_RANGED_OPTIONS,
];

function resolveTrackTitle(
  trackId: string | undefined,
  customMeta: Project['runnerGame']['audio']['customAudioMeta'],
): { title: string; fileName?: string; isCustom: boolean } {
  if (!trackId || trackId === 'none') {
    return { title: 'Мелодия не выбрана', isCustom: false };
  }
  const preset = MUSIC_PRESETS.find((m) => m.id === trackId);
  if (preset) {
    return { title: preset.title, isCustom: false };
  }
  const meta = customMeta?.[trackId];
  if (meta) {
    return {
      title: meta.title || meta.fileName || 'Загруженный трек',
      fileName: meta.fileName,
      isCustom: true,
    };
  }
  if (trackId.startsWith('blob:')) {
    return { title: 'Свой аудиофайл', isCustom: true };
  }
  return { title: trackId, isCustom: false };
}

export function Lesson3SoundStep({ project, onUpdateProject }: Lesson3SoundStepProps) {
  const audio = project.runnerGame.audio;
  const gameplay = project.runnerGame.character.gameplay;
  const l3 = project.missions?.['mission-03']?.lesson3;

  const uploadInputRef = useRef<HTMLInputElement>(null);
  const attackUploadInputRef = useRef<HTMLInputElement>(null);
  const createdUrlsRef = useRef<string[]>([]);
  const customAudioUrlsRef = useRef<Record<string, string>>({});

  // Music role selection: 'menu' | 'level' | 'both'
  const musicMode: 'single' | 'dual' = l3?.soundMusicMode === 'dual' ? 'dual' : 'single';
  const [focusedDualSlot, setFocusedDualSlot] = useState<'menu' | 'level'>(() =>
    l3?.soundMusicIdea?.target === 'menu' ? 'menu' : 'level',
  );
  const selectedMusicChoice: 'menu' | 'level' | 'both' =
    musicMode === 'single' ? 'both' : focusedDualSlot;

  const [uploadTargetSlot, setUploadTargetSlot] = useState<MusicSlotTarget>('single');
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadNotice, setUploadNotice] = useState<string | null>(null);
  const [playingSlot, setPlayingSlot] = useState<MusicSlotTarget | null>(null);
  const [promptCopied, setPromptCopied] = useState(false);

  const [libraryOpen, setLibraryOpen] = useState(false);
  const [libraryTargetSlot, setLibraryTargetSlot] = useState<MusicSlotTarget>('single');

  // Always-available Google Flow Music prompt generator state (synced cleanly to lesson3.soundMusicIdea)
  const defaultIdea: Lesson3MusicIdeaState = useMemo(() => {
    const saved = l3?.soundMusicIdea;
    const resolvedTarget: Lesson3MusicIdeaState['target'] =
      saved?.target === 'menu' || saved?.target === 'level' || saved?.target === 'both'
        ? saved.target
        : musicMode === 'dual'
          ? 'menu'
          : 'both';
    const base: Lesson3MusicIdeaState = {
      primaryMood: saved?.primaryMood || 'adventure',
      secondaryMood: saved?.secondaryMood,
      style: saved?.style || 'adventure',
      customStyle: saved?.customStyle || '',
      instruments: saved?.instruments?.length ? saved.instruments : ['piano', 'strings'],
      tempo: saved?.tempo || 'medium',
      nuance: saved?.nuance,
      target: resolvedTarget,
      description: saved?.description || '',
      variantSeed: saved?.variantSeed ?? 0,
      generatedPrompt: saved?.generatedPrompt || '',
    };
    return {
      ...base,
      generatedPrompt: buildMusicGenerationPrompt({
        ...base,
        worldName: project.gameBrief.world,
      }),
    };
  }, [l3?.soundMusicIdea, musicMode, project.gameBrief.world]);

  const [musicIdea, setMusicIdea] = useState<Lesson3MusicIdeaState>(defaultIdea);

  useEffect(() => {
    if (l3?.soundMusicIdea) {
      if (l3.soundMusicIdea.target === 'menu' || l3.soundMusicIdea.target === 'level') {
        setFocusedDualSlot(l3.soundMusicIdea.target);
      }
      setMusicIdea((prev) => ({
        ...prev,
        ...l3.soundMusicIdea,
        generatedPrompt: buildMusicGenerationPrompt({
          ...prev,
          ...l3.soundMusicIdea,
          worldName: project.gameBrief.world,
        }),
      }));
    }
  }, [l3?.soundMusicIdea, project.gameBrief.world]);

  // Interactive Stage & Part 2 Live Attack Preview state
  const [scenePlaying, setScenePlaying] = useState(false);
  const [scenePhase, setScenePhase] = useState<'menu' | 'playing'>('menu');
  const [sceneAttackFlash, setSceneAttackFlash] = useState(false);
  const [sceneJumpAnim, setSceneJumpAnim] = useState(false);
  const [sceneLastEventLabel, setSceneLastEventLabel] = useState<string | null>(null);
  const [attackPreviewAnimating, setAttackPreviewAnimating] = useState(false);
  const [attackPreviewSlot, setAttackPreviewSlot] = useState<AttackSoundGroup | null>(null);
  const [showOtherAttackGroup, setShowOtherAttackGroup] = useState(false);
  const attackPreviewTimerRef = useRef<number | null>(null);

  // Resolved preview visuals for interactive stage
  const [heroImgUrl, setHeroImgUrl] = useState<string>('');
  const [heroAttackImgUrl, setHeroAttackImgUrl] = useState<string>('');
  const [projectileImgUrl, setProjectileImgUrl] = useState<string>('');
  const [levelBgUrl, setLevelBgUrl] = useState<string>('');

  // Hydrate custom audio blob URLs from IndexedDB so uploaded tracks & SFX play smoothly
  useEffect(() => {
    let cancelled = false;
    const refs = new Set<string>(
      [
        audio.menuMusicId,
        audio.gameplayMusicId,
        audio.sfxPresets?.melee_attack,
        audio.sfxPresets?.shoot,
        ...Object.keys(audio.customAudioMeta || {}),
      ].filter((id): id is string => Boolean(id && id.startsWith('blob:'))),
    );
    if (refs.size === 0) return;

    void Promise.all(
      Array.from(refs).map(async (ref) => {
        if (customAudioUrlsRef.current[ref]) return;
        const rec = await getAssetBlob(project.projectId, ref.slice(5)).catch(() => null);
        if (!rec?.blob || cancelled) return;
        const url = URL.createObjectURL(rec.blob);
        createdUrlsRef.current.push(url);
        customAudioUrlsRef.current[ref] = url;
      }),
    ).then(() => {
      if (!cancelled) {
        studioAudio.updateConfig(audio, customAudioUrlsRef.current);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [
    project.projectId,
    audio.menuMusicId,
    audio.gameplayMusicId,
    audio.sfxPresets?.melee_attack,
    audio.sfxPresets?.shoot,
    audio.customAudioMeta,
  ]);

  // Resolve student's hero idle + attack + projectile sprites & level background for the interactive previews
  useEffect(() => {
    let cancelled = false;
    const heroRef =
      project.runnerGame.character.poses.idle ||
      project.runnerGame.character.poses.runA ||
      project.runnerGame.character.lesson1HeroRef;
    const attackRef = project.runnerGame.character.poses.attack || heroRef;
    const projRef = project.runnerGame.character.gameplay?.projectileSpriteRef;
    const bgRef =
      project.runnerGame.levels[1]?.backgroundRef ||
      project.runnerGame.levels[0]?.backgroundRef;

    const loadRef = async (ref: string | undefined, setter: (url: string) => void) => {
      if (!ref) {
        setter('');
        return;
      }
      if (ref.startsWith('preset:')) {
        const url = await resolvePresetAssetDataUrlAsync(ref).catch(() => '');
        if (!cancelled) setter(url);
        return;
      }
      if (ref.startsWith('blob:')) {
        const rec = await getAssetBlob(project.projectId, ref.slice(5)).catch(() => null);
        if (!rec?.blob || cancelled) return;
        const url = URL.createObjectURL(rec.blob);
        createdUrlsRef.current.push(url);
        setter(url);
      }
    };

    void loadRef(heroRef, setHeroImgUrl);
    void loadRef(attackRef, setHeroAttackImgUrl);
    void loadRef(projRef, setProjectileImgUrl);
    void loadRef(bgRef, setLevelBgUrl);

    return () => {
      cancelled = true;
    };
  }, [
    project.projectId,
    project.runnerGame.character.poses.idle,
    project.runnerGame.character.poses.runA,
    project.runnerGame.character.poses.attack,
    project.runnerGame.character.lesson1HeroRef,
    project.runnerGame.character.gameplay?.projectileSpriteRef,
    project.runnerGame.levels,
  ]);

  useEffect(() => {
    const urls = createdUrlsRef.current;
    return () => {
      if (attackPreviewTimerRef.current !== null) {
        window.clearTimeout(attackPreviewTimerRef.current);
      }
      studioAudio.stopMusic();
      studioAudio.stopAtmosphere();
      urls.forEach((u) => URL.revokeObjectURL(u));
    };
  }, []);

  // Always follow the attack type chosen by the student on previous steps (Step 2)
  const step2ChosenAttackType: AttackSoundGroup = useMemo(() => {
    if (l3?.attackType === 'ranged') return 'ranged';
    if (l3?.attackType === 'melee') return 'melee';
    const attacks = gameplay?.attacks || [];
    if (attacks.includes('ranged') && !attacks.includes('melee')) return 'ranged';
    if (attacks.includes('ranged') && Boolean(gameplay?.projectileSpriteRef)) return 'ranged';
    return 'melee';
  }, [l3?.attackType, gameplay?.attacks, gameplay?.projectileSpriteRef]);

  const heroUsesRanged = step2ChosenAttackType === 'ranged';

  // Reset local override if Step 2 choice changed
  useEffect(() => {
    setAttackPreviewSlot(null);
  }, [step2ChosenAttackType]);

  const activeAttackSlot: AttackSoundGroup = step2ChosenAttackType;

  const activeMeleeId =
    audio.sfxPresets?.melee_attack ||
    gameplay?.meleeSoundPreset ||
    'melee-slash';
  const activeShootId =
    audio.sfxPresets?.shoot ||
    gameplay?.projectileSoundPreset ||
    'shoot-laser';

  const activeAttackPresetId =
    activeAttackSlot === 'ranged'
      ? activeShootId
      : activeMeleeId;

  const activeAttackEvent: 'melee_attack' | 'shoot' =
    activeAttackSlot === 'ranged' ? 'shoot' : 'melee_attack';

  const previewDisplaySlot: AttackSoundGroup = attackPreviewSlot || activeAttackSlot;
  const meleeFxColor = gameplay?.meleeEffectColor || '#4AE0D2';
  const projectileFxColor = gameplay?.projectileColor || '#38BDF8';
  const flowScreenshotSrc = `${import.meta.env.BASE_URL}${FLOW_MUSIC_DOWNLOAD_SCREENSHOT}`;

  const triggerAttackPreviewVisual = (slot: AttackSoundGroup) => {
    setAttackPreviewSlot(slot);
    setAttackPreviewAnimating(false);
    if (attackPreviewTimerRef.current !== null) {
      window.clearTimeout(attackPreviewTimerRef.current);
    }
    window.requestAnimationFrame(() => {
      setAttackPreviewAnimating(true);
      attackPreviewTimerRef.current = window.setTimeout(() => {
        setAttackPreviewAnimating(false);
        attackPreviewTimerRef.current = null;
      }, 620);
    });
  };

  const activeAttackTitle = useMemo(() => {
    const match = ALL_ATTACK_OPTIONS.find(
      (opt) => opt.slot === activeAttackSlot && opt.id === activeAttackPresetId,
    );
    if (match) return match.title;
    const customMeta = audio.customAudioMeta?.[activeAttackPresetId];
    if (customMeta) return customMeta.title || customMeta.fileName;
    return activeAttackSlot === 'ranged' ? 'Лазерный луч' : 'Взмах клинка';
  }, [activeAttackSlot, activeAttackPresetId, audio.customAudioMeta]);

  const musicSelectedDone = Boolean(
    l3?.soundMusicSelected ||
      l3?.soundMusicMode ||
      audio.menuMusicId?.startsWith('blob:') ||
      audio.gameplayMusicId?.startsWith('blob:') ||
      l3?.soundSkippedMusic ||
      l3?.soundDesignConfigured,
  );
  const attackSelectedDone = Boolean(
    l3?.soundAttackSelected ||
      l3?.soundDamageSelected ||
      (l3?.soundAssignedEvents || []).includes('melee_attack') ||
      (l3?.soundAssignedEvents || []).includes('shoot') ||
      l3?.soundDesignConfigured,
  );
  const warmupSolved = Boolean(
    l3?.warmupAnswers?.['m3-s5b-sound']?.solved ||
      l3?.soundDesignConfigured ||
      (musicSelectedDone && attackSelectedDone),
  );

  const singleTrackId = audio.gameplayMusicId || audio.menuMusicId || 'adventure';
  const menuTrackId = audio.menuMusicId || 'calm';
  const gameplayTrackId = audio.gameplayMusicId || 'adventure';

  const singleTrackInfo = useMemo(
    () => resolveTrackTitle(singleTrackId, audio.customAudioMeta),
    [singleTrackId, audio.customAudioMeta],
  );
  const menuTrackInfo = useMemo(
    () => resolveTrackTitle(menuTrackId, audio.customAudioMeta),
    [menuTrackId, audio.customAudioMeta],
  );
  const gameplayTrackInfo = useMemo(
    () => resolveTrackTitle(gameplayTrackId, audio.customAudioMeta),
    [gameplayTrackId, audio.customAudioMeta],
  );

  const customMusicEntries = useMemo(
    () =>
      Object.entries(audio.customAudioMeta || {}).filter(
        ([, meta]) => !meta?.category || meta.category === 'music',
      ),
    [audio.customAudioMeta],
  );

  const updateSoundState = (
    patchL3: Partial<NonNullable<typeof l3>>,
    nextAudio: typeof audio,
    eventTitle?: string,
    eventDetail?: string,
    nextGameplay?: Project['runnerGame']['character']['gameplay'],
  ) => {
    studioAudio.updateConfig(nextAudio, customAudioUrlsRef.current);
    onUpdateProject((prev) => {
      const m3 = prev.missions['mission-03'] ?? {
        missionId: 'mission-03',
        status: 'in_progress' as const,
        steps: {},
      };
      const nextL3 = {
        ...(m3.lesson3 || {}),
        ...patchL3,
      };
      if (
        (nextL3.soundMusicSelected || nextL3.soundMusicMode) &&
        (nextL3.soundAttackSelected || nextL3.soundDamageSelected)
      ) {
        nextL3.soundDesignConfigured = true;
      }
      return {
        ...prev,
        runnerGame: {
          ...prev.runnerGame,
          audio: nextAudio,
          ...(nextGameplay
            ? {
                character: {
                  ...prev.runnerGame.character,
                  gameplay: nextGameplay,
                },
              }
            : {}),
        },
        missions: {
          ...prev.missions,
          'mission-03': {
            ...m3,
            lesson3: nextL3,
          },
        },
        ...(eventTitle
          ? {
              buildEvents: appendBuildEvent(
                prev.buildEvents,
                eventTitle,
                eventDetail || '',
              ),
            }
          : {}),
      };
    });
  };

  const commitMusicIdea = (
    patch: Partial<Lesson3MusicIdeaState>,
    incrementVariant = false,
  ) => {
    const nextVariantSeed = incrementVariant
      ? (musicIdea.variantSeed ?? 0) + 1
      : (patch.variantSeed ?? musicIdea.variantSeed ?? 0);
    const mergedBase: Lesson3MusicIdeaState = {
      ...musicIdea,
      ...patch,
      variantSeed: nextVariantSeed,
    };
    const nextPrompt = buildMusicGenerationPrompt({
      ...mergedBase,
      worldName: project.gameBrief.world,
    });
    const nextIdea: Lesson3MusicIdeaState = {
      ...mergedBase,
      generatedPrompt: nextPrompt,
    };
    setMusicIdea(nextIdea);
    updateSoundState({ soundMusicIdea: nextIdea }, { ...audio });
  };

  const handleRegenerateMusicPrompt = () => {
    soundFx.playClick();
    setPromptCopied(false);
    commitMusicIdea({}, true);
  };

  const handleCopyMusicPrompt = async () => {
    soundFx.playSuccess();
    try {
      await navigator.clipboard.writeText(musicIdea.generatedPrompt);
    } catch {
      // Clipboard may be unavailable in restricted contexts
    }
    setPromptCopied(true);
    window.setTimeout(() => setPromptCopied(false), 2400);
  };

  const handleSelectMusicRole = (choice: 'menu' | 'level' | 'both') => {
    soundFx.playClick();
    const nextIdeaBase: Lesson3MusicIdeaState = {
      ...musicIdea,
      target: choice,
    };
    const nextIdea: Lesson3MusicIdeaState = {
      ...nextIdeaBase,
      generatedPrompt: buildMusicGenerationPrompt({
        ...nextIdeaBase,
        worldName: project.gameBrief.world,
      }),
    };
    setMusicIdea(nextIdea);

    if (choice === 'both') {
      const sharedTrack = audio.gameplayMusicId || audio.menuMusicId || 'adventure';
      const nextAudio = {
        ...audio,
        enabled: true,
        menuMusicId: sharedTrack,
        gameplayMusicId: sharedTrack,
      };
      updateSoundState(
        { soundMusicMode: 'single', soundMusicSelected: true, soundMusicIdea: nextIdea },
        nextAudio,
        'Выбрана общая музыка для всей игры',
        'Один трек звучит и в главном меню, и на всех уровнях.',
      );
      if (scenePlaying || playingSlot) {
        studioAudio.startMusic(sharedTrack);
      }
    } else {
      setFocusedDualSlot(choice);
      const nextMenu = audio.menuMusicId || 'calm';
      const nextGame =
        audio.gameplayMusicId && audio.gameplayMusicId !== nextMenu
          ? audio.gameplayMusicId
          : 'adventure';
      const nextAudio = {
        ...audio,
        enabled: true,
        menuMusicId: nextMenu,
        gameplayMusicId: nextGame,
      };
      updateSoundState(
        { soundMusicMode: 'dual', soundMusicSelected: true, soundMusicIdea: nextIdea },
        nextAudio,
        choice === 'menu' ? 'Настройка музыки главного меню' : 'Настройка основной музыки уровня',
        'Можно создать и загрузить отдельный трек для меню и для уровней.',
      );
      if (scenePlaying) {
        studioAudio.startMusic(scenePhase === 'menu' ? nextMenu : nextGame);
      }
    }
  };

  const handleSelectMusicMode = (mode: 'single' | 'dual') => {
    handleSelectMusicRole(mode === 'single' ? 'both' : focusedDualSlot);
  };

  const handleAssignTrack = (slot: MusicSlotTarget, trackId: string, label?: string) => {
    soundFx.playClick();
    const nextAudio =
      slot === 'single'
        ? {
            ...audio,
            enabled: true,
            menuMusicId: trackId,
            gameplayMusicId: trackId,
          }
        : slot === 'menu'
          ? {
              ...audio,
              enabled: true,
              menuMusicId: trackId,
            }
          : {
              ...audio,
              enabled: true,
              gameplayMusicId: trackId,
            };

    updateSoundState(
      {
        soundMusicMode: slot === 'single' ? 'single' : 'dual',
        soundMusicSelected: true,
        soundSkippedMusic: false,
      },
      nextAudio,
      'Выбрана фоновая музыка',
      label || resolveTrackTitle(trackId, audio.customAudioMeta).title,
    );

    if (playingSlot === slot || scenePlaying) {
      if (scenePlaying) {
        const targetTrack =
          slot === 'single'
            ? trackId
            : scenePhase === 'menu'
              ? nextAudio.menuMusicId
              : nextAudio.gameplayMusicId;
        studioAudio.startMusic(targetTrack);
      } else {
        studioAudio.startMusic(trackId);
      }
    }
  };

  const handleToggleSlotPreview = (slot: MusicSlotTarget, trackId: string) => {
    if (playingSlot === slot) {
      studioAudio.stopMusic();
      setPlayingSlot(null);
      return;
    }
    setScenePlaying(false);
    studioAudio.updateConfig({ ...audio, enabled: true }, customAudioUrlsRef.current);
    studioAudio.startMusic(trackId);
    setPlayingSlot(slot);
    if (!l3?.soundMusicSelected) {
      updateSoundState(
        { soundMusicMode: musicMode, soundMusicSelected: true },
        { ...audio, enabled: true },
      );
    }
  };

  const handleUploadTrackFile = async (file: File, slot: MusicSlotTarget) => {
    setUploadError(null);
    setUploadNotice(null);
    const val = await validateUploadedAudioFile(file);
    if (!val.valid) {
      soundFx.playError();
      setUploadError(val.error || 'Не удалось загрузить аудиофайл.');
      return;
    }

    const assetId = `audio-${Date.now()}`;
    await saveAssetBlob(project.projectId, assetId, file, file.name);
    const ref = `blob:${assetId}`;
    const objUrl = URL.createObjectURL(file);
    createdUrlsRef.current.push(objUrl);
    customAudioUrlsRef.current[ref] = objUrl;

    if (project.ownerProfileId && project.ownerProfileId !== UNASSIGNED_PROFILE_ID) {
      await saveCustomAssetToLibrary({
        ownerProfileId: project.ownerProfileId,
        category: 'audio',
        title: file.name.replace(/\.[^.]+$/, '') || 'Музыка игры',
        tags: ['урок 3', 'музыка'],
        purpose: 'audio',
        materialRole: 'audio',
        blob: file,
        fileName: file.name,
        source: 'lesson3-wizard',
        audioSubcategory: 'music',
        audioDurationSec: val.durationSec,
        audioTargetRole:
          slot === 'menu'
            ? 'Музыка главного меню'
            : slot === 'gameplay'
              ? 'Музыка игровых уровней'
              : 'Музыка меню и уровней',
      }).catch(() => {});
    }

    onUpdateProject((prev) => {
      const m3 = prev.missions['mission-03'] ?? {
        missionId: 'mission-03',
        status: 'in_progress' as const,
        steps: {},
      };
      const prevL3 = m3.lesson3 || {};
      const nextAudio = {
        ...prev.runnerGame.audio,
        enabled: true,
        menuMusicId:
          slot === 'menu' || slot === 'single' ? ref : prev.runnerGame.audio.menuMusicId,
        gameplayMusicId:
          slot === 'gameplay' || slot === 'single'
            ? ref
            : prev.runnerGame.audio.gameplayMusicId,
        customAudioMeta: {
          ...(prev.runnerGame.audio.customAudioMeta || {}),
          [ref]: {
            fileName: file.name,
            title: file.name.replace(/\.[^.]+$/, '') || file.name,
            sourceService: 'Загруженный файл',
            createdAt: new Date().toISOString(),
            durationSec: val.durationSec,
            mimeType: val.mimeType,
            category: 'music' as const,
            targetRole:
              slot === 'menu'
                ? 'Главное меню'
                : slot === 'gameplay'
                  ? 'Игровые уровни'
                  : 'Вся игра',
            loopSmoothChecked: val.loopSmooth,
          },
        },
      };
      studioAudio.updateConfig(nextAudio, customAudioUrlsRef.current);
      const nextL3 = {
        ...prevL3,
        soundMusicMode: (slot === 'single' ? 'single' : 'dual') as 'single' | 'dual',
        soundMusicSelected: true,
        soundSkippedMusic: false,
        ...(prevL3.soundAttackSelected || prevL3.soundDamageSelected
          ? { soundDesignConfigured: true }
          : {}),
      };
      return {
        ...prev,
        assets: [
          {
            assetId,
            fileName: file.name,
            mimeType: val.mimeType,
            size: file.size,
            purpose: 'audio',
            label: `Музыка: ${file.name}`,
            createdAt: new Date().toISOString(),
          },
          ...prev.assets,
        ],
        runnerGame: {
          ...prev.runnerGame,
          audio: nextAudio,
        },
        missions: {
          ...prev.missions,
          'mission-03': {
            ...m3,
            lesson3: nextL3,
          },
        },
        buildEvents: appendBuildEvent(
          prev.buildEvents,
          'Загружена фоновая музыка',
          `Файл «${file.name}» подключён к игре.`,
        ),
      };
    });

    soundFx.playSuccess();
    setUploadNotice(
      `Файл «${file.name}» (${formatAudioDuration(val.durationSec)}) подключён!`,
    );
  };

  const handleSelectAttackSound = (
    option: AttackSoundOptionCard,
    previewOnly = false,
  ) => {
    studioAudio.updateConfig({ ...audio, enabled: true }, customAudioUrlsRef.current);
    if (option.id === 'none') {
      soundFx.playClick();
    } else {
      studioAudio.playSfx(option.event, option.id);
    }
    triggerAttackPreviewVisual(option.slot);

    if (previewOnly) return;

    const nextAssigned: SfxEvent[] = Array.from(
      new Set<SfxEvent>([...(l3?.soundAssignedEvents || []), option.event]),
    );
    const nextAudio = {
      ...audio,
      enabled: true,
      sfxPresets: {
        ...audio.sfxPresets,
        [option.event]: option.id,
      },
    };
    const nextGameplay = clampHeroGameplayConfig({
      ...gameplay,
      ...(option.slot === 'melee'
        ? {
            meleeSoundPreset:
              option.id as NonNullable<typeof gameplay>['meleeSoundPreset'],
          }
        : {
            projectileSoundPreset:
              option.id as NonNullable<typeof gameplay>['projectileSoundPreset'],
          }),
    });

    updateSoundState(
      {
        soundAttackSelected: true,
        soundAttackSlot: option.slot,
        soundAttackPresetId: option.id,
        soundAssignedEvents: nextAssigned,
      },
      nextAudio,
      'Выбран звук атаки персонажа',
      `Назначен эффект: «${option.title}».`,
      nextGameplay,
    );
  };

  const handleUploadCustomAttackSfx = async (file: File) => {
    setUploadError(null);
    setUploadNotice(null);
    const val = await validateUploadedAudioFile(file);
    if (!val.valid) {
      soundFx.playError();
      setUploadError(val.error || 'Не удалось загрузить звуковой эффект атаки.');
      return;
    }

    const assetId = `sfx-attack-${Date.now()}`;
    await saveAssetBlob(project.projectId, assetId, file, file.name);
    const ref = `blob:${assetId}`;
    const objUrl = URL.createObjectURL(file);
    createdUrlsRef.current.push(objUrl);
    customAudioUrlsRef.current[ref] = objUrl;

    const targetEvent: 'melee_attack' | 'shoot' = heroUsesRanged ? 'shoot' : 'melee_attack';
    const targetSlot: AttackSoundGroup = heroUsesRanged ? 'ranged' : 'melee';
    const cleanTitle = file.name.replace(/\.[^.]+$/, '') || 'Звук атаки';

    const nextAssigned: SfxEvent[] = Array.from(
      new Set<SfxEvent>([...(l3?.soundAssignedEvents || []), targetEvent]),
    );
    const nextAudio = {
      ...audio,
      enabled: true,
      sfxPresets: {
        ...audio.sfxPresets,
        [targetEvent]: ref,
      },
      customAudioMeta: {
        ...(audio.customAudioMeta || {}),
        [ref]: {
          fileName: file.name,
          title: cleanTitle,
          sourceService: 'Загруженный файл',
          createdAt: new Date().toISOString(),
          durationSec: val.durationSec,
          mimeType: val.mimeType,
          category: 'sfx' as const,
          targetRole: 'Атака героя',
        },
      },
    };

    studioAudio.updateConfig(nextAudio, customAudioUrlsRef.current);
    studioAudio.playSfx(targetEvent, ref);
    triggerAttackPreviewVisual(targetSlot);

    onUpdateProject((prev) => {
      const m3 = prev.missions['mission-03'] ?? {
        missionId: 'mission-03',
        status: 'in_progress' as const,
        steps: {},
      };
      const prevL3 = m3.lesson3 || {};
      const nextL3 = {
        ...prevL3,
        soundAttackSelected: true,
        soundAttackSlot: targetSlot,
        soundAttackPresetId: ref,
        soundAssignedEvents: nextAssigned,
        ...(prevL3.soundMusicSelected || prevL3.soundMusicMode
          ? { soundDesignConfigured: true }
          : {}),
      };
      return {
        ...prev,
        assets: [
          {
            assetId,
            fileName: file.name,
            mimeType: val.mimeType,
            size: file.size,
            purpose: 'audio',
            label: `Атака: ${cleanTitle}`,
            createdAt: new Date().toISOString(),
          },
          ...prev.assets,
        ],
        runnerGame: {
          ...prev.runnerGame,
          audio: nextAudio,
        },
        missions: {
          ...prev.missions,
          'mission-03': {
            ...m3,
            lesson3: nextL3,
          },
        },
        buildEvents: appendBuildEvent(
          prev.buildEvents,
          'Загружен свой звук атаки',
          `Файл «${file.name}» назначен на атаку героя.`,
        ),
      };
    });

    soundFx.playSuccess();
    setUploadNotice(`Звук атаки «${cleanTitle}» подключён!`);
  };

  // Interactive Scene Controls ("Послушай свою игру")
  const activeStageTrackId =
    musicMode === 'single'
      ? singleTrackId
      : scenePhase === 'menu'
        ? menuTrackId
        : gameplayTrackId;
  const activeStageTrackInfo = resolveTrackTitle(activeStageTrackId, audio.customAudioMeta);

  const handleStartInteractiveScene = (phase: 'menu' | 'playing') => {
    setPlayingSlot(null);
    setScenePhase(phase);
    setScenePlaying(true);
    const trackId =
      musicMode === 'single'
        ? singleTrackId
        : phase === 'menu'
          ? menuTrackId
          : gameplayTrackId;
    studioAudio.updateConfig({ ...audio, enabled: true }, customAudioUrlsRef.current);
    if (phase === 'playing') {
      studioAudio.playSfx('game_start');
    } else {
      soundFx.playClick();
    }
    studioAudio.startMusic(trackId);
    setSceneLastEventLabel(
      phase === 'menu'
        ? `Открыто главное меню · звучит «${resolveTrackTitle(trackId, audio.customAudioMeta).title}»`
        : musicMode === 'dual'
          ? `Переход на уровень · музыка переключилась на «${resolveTrackTitle(trackId, audio.customAudioMeta).title}»`
          : `Уровень запущен · звучит «${resolveTrackTitle(trackId, audio.customAudioMeta).title}»`,
    );
    if (!l3?.soundTestedInSandbox) {
      updateSoundState({ soundTestedInSandbox: true }, { ...audio, enabled: true });
    }
  };

  const handleStopInteractiveScene = () => {
    studioAudio.stopMusic();
    setScenePlaying(false);
    setPlayingSlot(null);
    setSceneLastEventLabel('Звук поставлен на паузу');
  };

  const handleTriggerSceneAttack = () => {
    studioAudio.updateConfig({ ...audio, enabled: true }, customAudioUrlsRef.current);
    if (activeAttackPresetId !== 'none') {
      studioAudio.playSfx(activeAttackEvent, activeAttackPresetId);
    }
    if (!scenePlaying) {
      setScenePlaying(true);
      setScenePhase('playing');
      studioAudio.startMusic(musicMode === 'single' ? singleTrackId : gameplayTrackId);
    }
    setSceneAttackFlash(false);
    window.requestAnimationFrame(() => setSceneAttackFlash(true));
    triggerAttackPreviewVisual(activeAttackSlot);
    setSceneLastEventLabel(
      activeAttackSlot === 'ranged'
        ? `Дальний выстрел · проигран эффект «${activeAttackTitle}»`
        : `Ближний удар · проигран эффект «${activeAttackTitle}»`,
    );
    window.setTimeout(() => setSceneAttackFlash(false), 620);
    if (!l3?.soundTestedInSandbox) {
      updateSoundState({ soundTestedInSandbox: true }, { ...audio, enabled: true });
    }
  };

  const handleTriggerSceneJump = () => {
    studioAudio.updateConfig({ ...audio, enabled: true }, customAudioUrlsRef.current);
    studioAudio.playSfx('jump');
    setSceneJumpAnim(true);
    setSceneLastEventLabel('Прыжок героя · работает встроенный звук движка');
    window.setTimeout(() => setSceneJumpAnim(false), 480);
  };

  const renderTrackSlotCard = (
    slot: MusicSlotTarget,
    title: string,
    subtitle: string,
    selectedTrackId: string,
    trackInfo: { title: string; fileName?: string; isCustom: boolean },
    artworkSrc: string,
    tone: 'teal' | 'violet',
  ) => {
    const isPlayingThis = playingSlot === slot;
    const borderAccent =
      tone === 'violet'
        ? 'border-[#9679DD]/50 bg-[#FAF8FE]'
        : 'border-[#20B5A7]/50 bg-[#F4FBF9]';
    const badgeClasses =
      tone === 'violet'
        ? 'bg-[#EDE6FB] text-[#5C41A8]'
        : 'bg-[#DFF5F2] text-[#116E67]';

    return (
      <div
        key={slot}
        data-testid={`music-slot-${slot}`}
        className={`rounded-3xl border-2 overflow-hidden flex flex-col ${borderAccent}`}
      >
        <div className="relative h-40 sm:h-44 overflow-hidden bg-[#1D2D35]">
          <img
            src={artworkSrc}
            alt={title}
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#132128]/90 via-[#132128]/35 to-transparent" />
          <div className="absolute inset-x-4 bottom-3 flex items-end justify-between gap-3">
            <div>
              <span
                className={`inline-block text-xs font-extrabold px-2.5 py-1 rounded-lg mb-1.5 ${badgeClasses}`}
              >
                {title}
              </span>
              <div className="font-display font-extrabold text-lg sm:text-xl text-white leading-tight">
                {trackInfo.title}
              </div>
              {trackInfo.fileName && (
                <div className="text-xs font-semibold text-white/85 mt-0.5 truncate max-w-[260px]">
                  Файл: {trackInfo.fileName}
                </div>
              )}
            </div>

            <button
              type="button"
              data-testid={`music-play-btn-${slot}`}
              onClick={() => handleToggleSlotPreview(slot, selectedTrackId)}
              aria-label={isPlayingThis ? 'Пауза' : 'Слушать'}
              className={`min-h-[46px] px-4 py-2 rounded-2xl font-extrabold text-sm inline-flex items-center gap-2 shrink-0 cursor-pointer transition-transform active:scale-95 shadow-md ${
                isPlayingThis
                  ? 'bg-[#F3C54A] text-[#263D45]'
                  : 'bg-white text-[#263D45] hover:bg-[#EAF8F6]'
              }`}
            >
              {isPlayingThis ? (
                <>
                  <Pause className="w-4 h-4 fill-current" />
                  <span>Пауза</span>
                </>
              ) : (
                <>
                  <Play className="w-4 h-4 fill-current" />
                  <span>Слушать</span>
                </>
              )}
            </button>
          </div>
        </div>

        <div className="p-4 sm:p-5 bg-white space-y-4 flex-1 flex flex-col justify-between">
          <div className="space-y-2.5">
            <div className="text-xs sm:text-sm font-bold text-[#4C656C]">{subtitle}</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {MUSIC_PRESETS.map((preset) => {
                const isSelected = selectedTrackId === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    data-testid={`music-preset-${slot}-${preset.id}`}
                    onClick={() => handleAssignTrack(slot, preset.id, preset.title)}
                    className={`min-h-[44px] px-3.5 py-2 rounded-2xl border-2 text-left flex items-center justify-between gap-2 cursor-pointer transition-all ${
                      isSelected
                        ? tone === 'violet'
                          ? 'bg-[#F5F1FD] border-[#7E60CF] text-[#452D8C] ring-2 ring-[#9679DD]/25'
                          : 'bg-[#EAF8F6] border-[#20B5A7] text-[#116E67] ring-2 ring-[#20B5A7]/25'
                        : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#263D45] hover:border-[#20B5A7]'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-extrabold truncate">{preset.title}</div>
                      <div className="text-xs text-[#597278] truncate">{preset.mood}</div>
                    </div>
                    {isSelected && (
                      <CheckCircle2 className="w-4 h-4 shrink-0 text-current" />
                    )}
                  </button>
                );
              })}

              {customMusicEntries.map(([ref, meta]) => {
                const isSelected = selectedTrackId === ref;
                return (
                  <button
                    key={ref}
                    type="button"
                    data-testid={`music-custom-${slot}-${ref}`}
                    onClick={() =>
                      handleAssignTrack(slot, ref, meta.title || meta.fileName)
                    }
                    className={`min-h-[44px] px-3.5 py-2 rounded-2xl border-2 text-left flex items-center justify-between gap-2 cursor-pointer transition-all ${
                      isSelected
                        ? tone === 'violet'
                          ? 'bg-[#F5F1FD] border-[#7E60CF] text-[#452D8C] ring-2 ring-[#9679DD]/25'
                          : 'bg-[#EAF8F6] border-[#20B5A7] text-[#116E67] ring-2 ring-[#20B5A7]/25'
                        : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#263D45] hover:border-[#20B5A7]'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-extrabold truncate">
                        {meta.title || meta.fileName}
                      </div>
                      <div className="text-xs text-[#597278] truncate">
                        Файл: {meta.fileName}
                      </div>
                    </div>
                    {isSelected && (
                      <CheckCircle2 className="w-4 h-4 shrink-0 text-current" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-wrap gap-2 pt-2 border-t border-[#EDF3F2]">
            <button
              type="button"
              data-testid={`music-library-btn-${slot}`}
              onClick={() => {
                soundFx.playClick();
                setLibraryTargetSlot(slot);
                setLibraryOpen(true);
              }}
              className="flex-1 min-h-[42px] px-3.5 py-2 rounded-xl border border-[#D4E6E3] bg-[#F8FBFA] hover:border-[#20B5A7] text-xs sm:text-sm font-extrabold text-[#263D45] inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <FolderOpen className="w-4 h-4 text-[#168E86]" />
              <span>Из библиотеки</span>
            </button>

            <button
              type="button"
              data-testid={`music-upload-btn-${slot}`}
              onClick={() => {
                soundFx.playClick();
                setUploadTargetSlot(slot);
                uploadInputRef.current?.click();
              }}
              className="flex-1 min-h-[42px] px-3.5 py-2 rounded-xl border-2 border-dashed border-[#20B5A7]/70 bg-white hover:bg-[#EAF8F6] text-xs sm:text-sm font-extrabold text-[#116E67] inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              {trackInfo.isCustom ? (
                <>
                  <RefreshCw className="w-4 h-4" />
                  <span>Заменить файл</span>
                </>
              ) : (
                <>
                  <Upload className="w-4 h-4" />
                  <span>Загрузить аудио</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    );
  };

  const renderAttackCard = (opt: AttackSoundOptionCard) => {
    const isSelected =
      attackSelectedDone &&
      activeAttackSlot === opt.slot &&
      activeAttackPresetId === opt.id;
    return (
      <div
        key={`${opt.slot}-${opt.id}`}
        data-testid={`attack-option-${opt.slot}-${opt.id}`}
        onClick={() => handleSelectAttackSound(opt)}
        className={`rounded-2xl border-2 p-3.5 flex flex-col justify-between gap-3 cursor-pointer transition-all ${
          isSelected
            ? opt.slot === 'ranged'
              ? 'bg-[#F5F1FD] border-[#7E60CF] ring-2 ring-[#9679DD]/25 shadow-xs'
              : 'bg-[#EAF8F6] border-[#20B5A7] ring-2 ring-[#20B5A7]/25 shadow-xs'
            : 'bg-[#F8FBFA] border-[#DFE9E7] hover:border-[#20B5A7]'
        }`}
      >
        <div className="space-y-1.5">
          <div className="flex items-start justify-between gap-2">
            <div className="font-display font-extrabold text-base text-[#263D45]">
              {opt.title}
            </div>
            {isSelected && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[#20B5A7] text-white text-[11px] font-extrabold shrink-0">
                <Check className="w-3 h-3" />
                Выбрано
              </span>
            )}
          </div>
          <p className="text-xs sm:text-sm text-[#4C656C] leading-snug">{opt.description}</p>
        </div>

        <div className="flex items-center gap-2 pt-1">
          {opt.id !== 'none' && (
            <button
              type="button"
              data-testid={`attack-preview-${opt.slot}-${opt.id}`}
              onClick={(e) => {
                e.stopPropagation();
                handleSelectAttackSound(opt, true);
              }}
              className="min-h-[38px] px-3 py-1.5 rounded-xl bg-white border border-[#D4E6E3] hover:border-[#20B5A7] text-xs font-extrabold text-[#116E67] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Volume2 className="w-3.5 h-3.5" />
              <span>Послушать</span>
            </button>
          )}
          <button
            type="button"
            data-testid={`attack-select-${opt.slot}-${opt.id}`}
            onClick={(e) => {
              e.stopPropagation();
              handleSelectAttackSound(opt);
            }}
            className={`flex-1 min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-extrabold cursor-pointer transition-colors ${
              isSelected
                ? 'bg-[#20B5A7] text-white'
                : 'bg-[#263D45] hover:bg-[#1B2D33] text-white'
            }`}
          >
            {isSelected ? 'Выбрано ✓' : 'Выбрать'}
          </button>
        </div>
      </div>
    );
  };

  const [musicPromptChecks, setMusicPromptChecks] = useState<number[]>(() =>
    project.missions?.['mission-03']?.lesson3?.promptChecklistConfirmed?.music
      ? [0, 1, 2]
      : [],
  );
  const [musicAiChecks, setMusicAiChecks] = useState<number[]>(() =>
    project.missions?.['mission-03']?.lesson3?.aiSelfCheckConfirmed?.music
      ? [0, 1, 2]
      : [],
  );
  const [musicGuideExpanded, setMusicGuideExpanded] = useState(true);

  const toggleMusicPromptCheck = (idx: number) => {
    soundFx.playClick();
    const next = musicPromptChecks.includes(idx)
      ? musicPromptChecks.filter((i) => i !== idx)
      : [...musicPromptChecks, idx];
    setMusicPromptChecks(next);
    if (next.length >= 3) {
      updateSoundState(
        {
          promptChecklistConfirmed: {
            ...(project.missions?.['mission-03']?.lesson3?.promptChecklistConfirmed || {}),
            music: true,
          },
        },
        { ...audio },
      );
    }
  };

  const toggleMusicAiCheck = (idx: number) => {
    soundFx.playClick();
    const next = musicAiChecks.includes(idx)
      ? musicAiChecks.filter((i) => i !== idx)
      : [...musicAiChecks, idx];
    setMusicAiChecks(next);
    if (next.length >= 3) {
      updateSoundState(
        {
          aiSelfCheckConfirmed: {
            ...(project.missions?.['mission-03']?.lesson3?.aiSelfCheckConfirmed || {}),
            music: true,
          },
        },
        { ...audio },
      );
    }
  };

  return (
    <div data-testid="lesson3-sound-step" className="space-y-7">
      <Lesson3WarmupCard
        project={project}
        stepId="m3-s5b-sound"
        onUpdateProject={onUpdateProject}
      />
      {/* Hidden audio inputs supporting MP3, WAV, OGG, M4A */}
      <input
        ref={uploadInputRef}
        type="file"
        data-testid="lesson3-sound-file-input"
        accept=".mp3,.wav,.ogg,.m4a,audio/mpeg,audio/wav,audio/ogg,audio/mp4,audio/x-m4a"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) void handleUploadTrackFile(f, uploadTargetSlot);
        }}
      />
      <input
        ref={attackUploadInputRef}
        type="file"
        data-testid="lesson3-attack-file-input"
        accept=".mp3,.wav,.ogg,.m4a,audio/mpeg,audio/wav,audio/ogg,audio/mp4,audio/x-m4a"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) void handleUploadCustomAttackSfx(f);
        }}
      />

      {/* INTRO: Single concise methodological explanation */}
      <Lesson3SequentialStage
        unlocked={warmupSolved}
        completed={musicSelectedDone}
        testId="lesson3-sound-music-stage"
        lockHint="Сначала ответь на вопрос разминки вверху — и откроется выбор саундтрека."
      >
      <div className="space-y-6">
      <section className="rounded-3xl border-2 border-[#20B5A7]/35 bg-gradient-to-br from-[#EAF8F6] via-white to-[#F6F3FD] p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row items-center sm:items-start gap-4">
          <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-2xl bg-white border border-[#DFE9E7] overflow-hidden shrink-0 flex items-end justify-center shadow-xs">
            <SpriteImage
              spriteKey={getMarkSpriteKey('welcome')}
              alt="Марк помогает выбрать звук"
              className="w-full h-full object-contain object-bottom"
            />
          </div>
          <div
            data-testid="lesson3-sound-intro-explanation"
            className="flex-1 space-y-2.5 text-center sm:text-left"
          >
            <div className="text-sm sm:text-base font-extrabold text-[#263D45]">
              В игре есть два вида звукового оформления:
            </div>
            <ul className="space-y-1.5 text-sm sm:text-base text-[#355059] leading-relaxed">
              <li className="flex items-start gap-2 justify-center sm:justify-start">
                <Music className="w-4 h-4 text-[#168E86] shrink-0 mt-1" />
                <span>
                  <strong className="text-[#263D45]">Музыка</strong> звучит фоном и создаёт
                  настроение мира.
                </span>
              </li>
              <li className="flex items-start gap-2 justify-center sm:justify-start">
                <Volume2 className="w-4 h-4 text-[#6E52B8] shrink-0 mt-1" />
                <span>
                  <strong className="text-[#263D45]">Звуковые эффекты</strong> сопровождают
                  действия: прыжок, атаку, сбор предметов.
                </span>
              </li>
            </ul>
            <p className="text-sm sm:text-base font-semibold text-[#116E67] pt-0.5">
              Большинство игровых эффектов уже настроено. Тебе осталось выбрать музыку и звук атаки
              персонажа!
            </p>
          </div>
        </div>

        {/* Compact 2-item readiness status */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
          <div
            className={`rounded-2xl border px-4 py-3 flex items-center gap-3 ${
              musicSelectedDone
                ? 'bg-[#EAF8F6] border-[#20B5A7] text-[#116E67]'
                : 'bg-white border-[#DFE9E7] text-[#263D45]'
            }`}
          >
            <div
              className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 font-extrabold text-xs ${
                musicSelectedDone
                  ? 'bg-[#20B5A7] text-white'
                  : 'bg-[#F4F8F7] text-[#4C656C] border border-[#D4E6E3]'
              }`}
            >
              {musicSelectedDone ? <Check className="w-4 h-4" /> : '1'}
            </div>
            <div className="min-w-0">
              <div className="text-sm font-extrabold">Фоновая музыка</div>
              <div className="text-xs opacity-85 truncate">
                {musicMode === 'dual'
                  ? `Меню: ${menuTrackInfo.title} · Уровень: ${gameplayTrackInfo.title}`
                  : `Одна мелодия: ${singleTrackInfo.title}`}
              </div>
            </div>
          </div>

          <div
            className={`rounded-2xl border px-4 py-3 flex items-center gap-3 ${
              attackSelectedDone
                ? 'bg-[#EAF8F6] border-[#20B5A7] text-[#116E67]'
                : 'bg-white border-[#DFE9E7] text-[#263D45]'
            }`}
          >
            <div
              className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 font-extrabold text-xs ${
                attackSelectedDone
                  ? 'bg-[#20B5A7] text-white'
                  : 'bg-[#F4F8F7] text-[#4C656C] border border-[#D4E6E3]'
              }`}
            >
              {attackSelectedDone ? <Check className="w-4 h-4" /> : '2'}
            </div>
            <div className="min-w-0">
              <div className="text-sm font-extrabold">Звук атаки персонажа</div>
              <div className="text-xs opacity-85 truncate">
                {attackSelectedDone
                  ? activeAttackTitle
                  : 'Выбери звук ближнего удара или выстрела'}
              </div>
            </div>
          </div>
        </div>
      </section>

      {uploadError && (
        <div className="p-3.5 rounded-2xl bg-[#FFF3F1] border border-[#E66B5B] text-sm font-bold text-[#A53425] flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{uploadError}</span>
        </div>
      )}
      {uploadNotice && (
        <div className="p-3.5 rounded-2xl bg-[#EAF8F6] border border-[#20B5A7] text-sm font-bold text-[#116E67] flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{uploadNotice}</span>
        </div>
      )}

      {/* PART 1: Музыка игрового мира */}
      <section
        data-testid="lesson3-sound-music-section"
        className="rounded-3xl border border-[#DFE9E7] bg-white p-5 sm:p-6 space-y-5"
      >
        <div className="space-y-1.5">
          <div className="text-xs font-extrabold uppercase tracking-wider text-[#168E86]">
            Шаг 1 · Музыка мира
          </div>
          <h3 className="font-display font-extrabold text-2xl text-[#263D45]">
            Выбери музыку для своей игры
          </h3>
          <p className="text-sm sm:text-base text-[#4C656C] leading-relaxed">
            Музыка помогает почувствовать атмосферу игры. Выбери готовую мелодию или сгенерируй
            свой саундтрек в Google Flow Music и загрузи файл в игру.
          </p>
        </div>

        {/* Always-Working Google Flow Music Prompt Generator + Regeneration + Guide */}
        <div
          data-testid="music-prompt-generator"
          className="rounded-2xl border-2 border-[#9679DD]/35 bg-gradient-to-br from-[#F7F4FD] via-white to-[#EAF8F6] p-4 sm:p-5 space-y-4"
        >
          <div className="flex items-center gap-2">
            <Wand2 className="w-5 h-5 text-[#6E52B8] shrink-0" />
            <div>
              <h4 className="font-display font-extrabold text-base sm:text-lg text-[#263D45]">
                Генератор описания (промпта) для своей музыки
              </h4>
              <p className="text-xs text-[#4C656C]">
                Сначала настрой параметры, прочитай промпт и проверь его, а затем открывай Google Flow Music по большой кнопке ниже
              </p>
            </div>
          </div>

          {/* Mood, Style, Tempo, Target controls */}
          <div className="space-y-3">
            <div>
              <div className="text-xs font-extrabold text-[#263D45] mb-1.5">Настроение:</div>
              <div className="flex flex-wrap gap-1.5">
                {MUSIC_MOOD_OPTIONS.map((m) => {
                  const active = musicIdea.primaryMood === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => {
                        soundFx.playClick();
                        commitMusicIdea({ primaryMood: m.id });
                      }}
                      className={`min-h-[34px] px-3 py-1 rounded-xl border text-xs font-bold cursor-pointer transition-colors ${
                        active
                          ? 'bg-[#6E52B8] border-[#6E52B8] text-white'
                          : 'bg-white border-[#DFE9E7] text-[#263D45] hover:border-[#6E52B8]'
                      }`}
                    >
                      {m.badge} {m.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1.5 text-xs">
              <span className="font-extrabold text-[#263D45] block">
                Для чего создаёшь музыку (можно сделать для меню и уровня отдельно):
              </span>
              <div
                data-testid="music-role-buttons"
                className="grid grid-cols-1 sm:grid-cols-3 gap-2"
              >
                {MUSIC_TARGET_OPTIONS.map((tg) => {
                  const active = selectedMusicChoice === tg.id;
                  return (
                    <button
                      key={tg.id}
                      type="button"
                      data-testid={`music-role-btn-${tg.id}`}
                      onClick={() => handleSelectMusicRole(tg.id)}
                      className={`p-2.5 rounded-xl border-2 text-left transition-all cursor-pointer space-y-0.5 ${
                        active
                          ? 'bg-[#EAF8F6] border-[#20B5A7] text-[#116E67] ring-2 ring-[#20B5A7]/20'
                          : 'bg-white border-[#DFE9E7] text-[#263D45] hover:border-[#20B5A7]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1.5 font-extrabold text-xs">
                        <span>{tg.label}</span>
                        {active && <CheckCircle2 className="w-3.5 h-3.5 text-[#168E86] shrink-0" />}
                      </div>
                      <div className="text-[11px] font-medium text-[#597278] leading-snug">
                        {tg.hint}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <label className="block space-y-1 text-xs">
                <span className="font-extrabold text-[#263D45]">Стиль музыки</span>
                <select
                  value={musicIdea.style}
                  onChange={(e) => commitMusicIdea({ style: e.target.value })}
                  className="w-full min-h-[38px] px-2.5 py-1.5 rounded-xl border border-[#DFE9E7] bg-white font-bold text-[#263D45]"
                >
                  {MUSIC_STYLE_OPTIONS.filter((s) => s.id !== 'custom').map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1 text-xs">
                <span className="font-extrabold text-[#263D45]">Темп</span>
                <select
                  value={musicIdea.tempo}
                  onChange={(e) => commitMusicIdea({ tempo: e.target.value })}
                  className="w-full min-h-[38px] px-2.5 py-1.5 rounded-xl border border-[#DFE9E7] bg-white font-bold text-[#263D45]"
                >
                  {MUSIC_TEMPO_OPTIONS.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <label className="block space-y-1 text-xs">
              <span className="font-extrabold text-[#263D45]">
                Твоя идея (по желанию — например: «лесная поляна с колокольчиками»)
              </span>
              <input
                type="text"
                data-testid="music-idea-input"
                value={musicIdea.description}
                onChange={(e) => commitMusicIdea({ description: e.target.value })}
                placeholder="Опиши, какая мелодия подойдёт твоему миру..."
                className="w-full min-h-[38px] px-3 py-1.5 rounded-xl border border-[#DFE9E7] bg-white text-sm text-[#263D45]"
              />
            </label>
          </div>

          {/* Generated Prompt + Always-Working Regenerate + Copy */}
          <div className="rounded-2xl bg-white border border-[#DFE9E7] p-3.5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-extrabold text-[#168E86]">
                Готовый промпт (вариант #{(musicIdea.variantSeed ?? 0) + 1}):
              </span>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  data-testid="music-regenerate-prompt-btn"
                  onClick={handleRegenerateMusicPrompt}
                  className="min-h-[36px] px-3 py-1 rounded-xl border border-[#D4E6E3] bg-[#F8FBFA] hover:border-[#6E52B8] text-xs font-extrabold text-[#263D45] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5 text-[#6E52B8]" />
                  <span>Сгенерировать ещё вариант</span>
                </button>
                <button
                  type="button"
                  data-testid="music-copy-prompt-btn"
                  onClick={() => void handleCopyMusicPrompt()}
                  className="min-h-[36px] px-3 py-1 rounded-xl bg-[#20B5A7] hover:bg-[#168E86] text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {promptCopied ? (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      <span>Скопировано!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Скопировать промпт</span>
                    </>
                  )}
                </button>
              </div>
            </div>
            <p
              data-testid="music-generated-prompt-text"
              className="text-xs sm:text-sm text-[#263D45] leading-relaxed bg-[#F8FBFA] rounded-xl p-3 border border-[#EDF3F2] select-all"
            >
              {musicIdea.generatedPrompt}
            </p>

            {/* Read-first prompt check */}
            <div className="rounded-xl border border-[#9679DD]/35 bg-[#F8F5FE] p-3 space-y-1.5">
              <div className="text-xs font-extrabold text-[#4B3687]">
                Сначала прочитай промпт и отметь:
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5">
                {[
                  'Настроение и темп подходят игре',
                  'Есть фраза «Без вокала», чтобы голос не мешал',
                  'Понятно, это трек для меню или для уровня',
                ].map((label, idx) => {
                  const checked =
                    Boolean(project.missions?.['mission-03']?.lesson3?.promptChecklistConfirmed?.music) ||
                    musicPromptChecks.includes(idx);
                  return (
                    <button
                      key={label}
                      type="button"
                      onClick={() => toggleMusicPromptCheck(idx)}
                      className={`min-h-[36px] px-2.5 py-1.5 rounded-lg border text-left text-[11px] font-bold flex items-center gap-1.5 cursor-pointer ${
                        checked
                          ? 'bg-[#EAF8F6] border-[#20B5A7] text-[#116E67]'
                          : 'bg-white border-[#DFE9E7] text-[#263D45] hover:border-[#9679DD]'
                      }`}
                    >
                      {checked ? (
                        <CheckSquare className="w-3.5 h-3.5 text-[#168E86] shrink-0" />
                      ) : (
                        <Square className="w-3.5 h-3.5 text-[#8DA2A6] shrink-0" />
                      )}
                      <span className="leading-snug">{label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Pre-link Action Plan + LARGE Action Buttons below prompt */}
          <div className="rounded-2xl border-2 border-[#20B5A7]/35 bg-white p-4 space-y-3.5">
            <div className="space-y-1">
              <div className="text-sm sm:text-base font-extrabold text-[#116E67]">
                Что нужно сделать дальше — прочитай перед открытием Google Flow Music:
              </div>
              <ol className="space-y-1 text-xs sm:text-sm text-[#263D45] font-semibold">
                <li className="flex items-start gap-2">
                  <span className="w-5 h-5 rounded-md bg-[#20B5A7] text-white text-xs font-extrabold inline-flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
                    1
                  </span>
                  <span>Нажми «Скопировать промпт» чуть выше и открой Google Flow Music большой фиолетовой кнопкой.</span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="w-5 h-5 rounded-md bg-[#20B5A7] text-white text-xs font-extrabold inline-flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
                    2
                  </span>
                  <span>Послушай 2–3 варианта от нейросети и выбери тот, который не мешает играть.</span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="w-5 h-5 rounded-md bg-[#20B5A7] text-white text-xs font-extrabold inline-flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
                    3
                  </span>
                  <span>Скачай трек именно в формате MP3 или WAV (не .fmx!) и загрузи его в слот ниже.</span>
                </li>
              </ol>
            </div>

            <div className="flex flex-wrap items-stretch gap-3">
              <button
                type="button"
                onClick={() => {
                  soundFx.playClick();
                  setMusicGuideExpanded((prev) => !prev);
                }}
                className="min-h-[50px] px-5 py-3 rounded-xl border-2 border-[#6E52B8] bg-white hover:bg-[#F5F2FC] text-sm font-extrabold text-[#4B3687] inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <BookOpen className="w-4 h-4 text-[#6E52B8]" />
                <span>{musicGuideExpanded ? 'Скрыть инструкцию' : 'Открыть инструкцию'}</span>
              </button>

              <a
                href={FLOW_MUSIC_URL}
                target="_blank"
                rel="noopener noreferrer"
                data-testid="open-flow-music-link"
                onClick={() => soundFx.playClick()}
                className="min-h-[50px] px-5 py-3 rounded-xl bg-[#6E52B8] hover:bg-[#593FA1] text-white text-sm font-extrabold inline-flex items-center justify-center gap-2 shadow-xs"
              >
                <Sparkles className="w-4 h-4 shrink-0" />
                <span>Нажми, чтобы открыть Google Flow Music</span>
                <ExternalLink className="w-4 h-4 shrink-0" />
              </a>
            </div>
          </div>

          {/* Step-by-step instructions on how to generate & download MP3 music */}
          {musicGuideExpanded && (
            <div
              data-testid="music-generation-instructions"
              className="rounded-2xl bg-white/90 border border-[#DFE9E7] p-3.5 space-y-3"
            >
              <div className="text-xs font-extrabold text-[#263D45]">
                Как создать свою музыку в Google Flow Music и скачать её в MP3:
              </div>
              <div className="grid grid-cols-1 lg:grid-cols-[1.45fr_1fr] gap-3 items-start">
                <ol className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-[#4C656C]">
                  {FLOW_MUSIC_GUIDE_STEPS.map((st) => (
                    <li
                      key={st.stepNumber}
                      className="rounded-xl bg-[#F8FBFA] border border-[#EDF3F2] p-2.5 flex items-start gap-2"
                    >
                      <span className="w-5 h-5 rounded-full bg-[#20B5A7] text-white text-[11px] font-extrabold flex items-center justify-center shrink-0 mt-0.5">
                        {st.stepNumber}
                      </span>
                      <div className="min-w-0">
                        <div className="font-extrabold text-[#263D45]">{st.title}</div>
                        <div className="leading-snug mt-0.5">{st.description}</div>
                      </div>
                    </li>
                  ))}
                </ol>

                <div className="rounded-xl border border-[#DFE9E7] bg-[#131922] overflow-hidden shadow-xs">
                  <img
                    src={flowScreenshotSrc}
                    alt="Как скачать MP3 в Google Flow Music: нажми на три точки (•••) → Download → MP3"
                    data-testid="flow-music-download-screenshot"
                    className="w-full h-auto max-h-56 object-cover object-center"
                  />
                  <div className="px-3 py-2 bg-[#1D2733] text-[11px] font-bold text-[#D7ECE9] leading-snug">
                    Когда трек будет готов: нажми на три точки (<strong className="text-white">•••</strong>) →{' '}
                    <strong className="text-[#4AE0D2]">Download</strong> → выбери{' '}
                    <strong className="text-[#F3C54A]">MP3</strong>.
                  </div>
                </div>
              </div>

              {/* AI Audio Quality Self-Check */}
              <div className="rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] p-3 space-y-2">
                <div className="text-xs font-extrabold text-[#263D45]">
                  Проверь скачанный трек перед загрузкой (нейросеть предлагает, решаешь ты):
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {[
                    'Подходит по настроению миру',
                    'Длительность ровная, без резких обрывов',
                    'Не глушит звуковые эффекты',
                  ].map((label, idx) => {
                    const checked =
                      Boolean(project.missions?.['mission-03']?.lesson3?.aiSelfCheckConfirmed?.music) ||
                      musicAiChecks.includes(idx);
                    return (
                      <button
                        key={label}
                        type="button"
                        onClick={() => toggleMusicAiCheck(idx)}
                        className={`min-h-[38px] px-2.5 py-1.5 rounded-lg border text-left text-[11px] font-bold flex items-center gap-1.5 cursor-pointer ${
                          checked
                            ? 'bg-[#EAF8F6] border-[#20B5A7] text-[#116E67]'
                            : 'bg-white border-[#DFE9E7] text-[#4C656C] hover:border-[#20B5A7]'
                        }`}
                      >
                        {checked ? (
                          <CheckSquare className="w-3.5 h-3.5 text-[#168E86] shrink-0" />
                        ) : (
                          <Square className="w-3.5 h-3.5 text-[#8DA2A6] shrink-0" />
                        )}
                        <span className="leading-snug">{label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Mode A vs Mode B Selector */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          <button
            type="button"
            data-testid="sound-mode-single"
            onClick={() => handleSelectMusicMode('single')}
            className={`p-4 rounded-2xl border-2 text-left transition-all cursor-pointer space-y-1.5 ${
              musicMode === 'single'
                ? 'bg-[#EAF8F6] border-[#20B5A7] ring-2 ring-[#20B5A7]/25'
                : 'bg-[#F8FBFA] border-[#DFE9E7] hover:border-[#20B5A7]'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-display font-extrabold text-base text-[#263D45]">
                Режим А. Одна композиция для всей игры
              </span>
              {musicMode === 'single' && (
                <CheckCircle2 className="w-5 h-5 text-[#168E86] shrink-0" />
              )}
            </div>
            <p className="text-sm text-[#4C656C]">
              Один трек звучит и в главном меню, и на всех игровых уровнях.
            </p>
          </button>

          <button
            type="button"
            data-testid="sound-mode-dual"
            onClick={() => handleSelectMusicMode('dual')}
            className={`p-4 rounded-2xl border-2 text-left transition-all cursor-pointer space-y-1.5 ${
              musicMode === 'dual'
                ? 'bg-[#F5F1FD] border-[#7E60CF] ring-2 ring-[#9679DD]/25'
                : 'bg-[#F8FBFA] border-[#DFE9E7] hover:border-[#7E60CF]'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-display font-extrabold text-base text-[#263D45]">
                Режим Б. Две композиции
              </span>
              {musicMode === 'dual' && (
                <CheckCircle2 className="w-5 h-5 text-[#6E52B8] shrink-0" />
              )}
            </div>
            <p className="text-sm text-[#4C656C]">
              Первая — для главного меню, вторая — для уровней. Переключаются автоматически!
            </p>
          </button>
        </div>

        {/* Visual scheme "Меню -> Уровень" */}
        <div
          data-testid="menu-to-level-scheme"
          className="p-4 rounded-2xl bg-[#F4F8F7] border border-[#DFE9E7] flex flex-col sm:flex-row items-center justify-between gap-3"
        >
          <div className="flex items-center gap-3 w-full sm:w-auto">
            <img
              src={menuWorldImg}
              alt="Экран меню"
              className="w-16 h-11 rounded-xl object-cover border border-[#9679DD]/50 shrink-0"
            />
            <div className="min-w-0">
              <div className="text-xs font-extrabold uppercase text-[#6E52B8]">
                Главное меню
              </div>
              <div className="text-sm font-extrabold text-[#263D45] truncate">
                {musicMode === 'single' ? singleTrackInfo.title : menuTrackInfo.title}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white border border-[#D4E6E3] text-xs font-extrabold text-[#168E86] shrink-0">
            <span>Меню</span>
            <ArrowRight className="w-4 h-4" />
            <span>Уровень</span>
            <span className="text-[#597278] font-bold hidden md:inline">
              · {musicMode === 'single' ? 'одна музыка' : 'автосмена трека'}
            </span>
          </div>

          <div className="flex items-center gap-3 w-full sm:w-auto sm:justify-end">
            <img
              src={levelWorldImg}
              alt="Игровой уровень"
              className="w-16 h-11 rounded-xl object-cover border border-[#20B5A7]/50 shrink-0"
            />
            <div className="min-w-0">
              <div className="text-xs font-extrabold uppercase text-[#168E86]">
                Игровые уровни
              </div>
              <div className="text-sm font-extrabold text-[#263D45] truncate">
                {musicMode === 'single' ? singleTrackInfo.title : gameplayTrackInfo.title}
              </div>
            </div>
          </div>
        </div>

        {/* Composition card(s) */}
        {musicMode === 'single' ? (
          <div>
            {renderTrackSlotCard(
              'single',
              'Меню и все уровни',
              'Выбери готовую мелодию или загрузи свой файл (MP3, WAV, OGG, M4A):',
              singleTrackId,
              singleTrackInfo,
              levelWorldImg,
              'teal',
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {renderTrackSlotCard(
              'menu',
              'Главное меню',
              'Спокойная или загадочная тема для первого экрана игры:',
              menuTrackId,
              menuTrackInfo,
              menuWorldImg,
              'violet',
            )}
            {renderTrackSlotCard(
              'gameplay',
              'Игровые уровни',
              'Энергичная или приключенческая тема для прохождения уровней:',
              gameplayTrackId,
              gameplayTrackInfo,
              levelWorldImg,
              'teal',
            )}
          </div>
        )}

        {!musicSelectedDone && (
          <div className="pt-2 border-t border-[#EDF3F2] flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#4C656C]">
              Выбери режим/мелодию выше или подтверди текущую музыку, чтобы открыть выбор звука атаки:
            </span>
            <button
              type="button"
              data-testid="sound-confirm-music-btn"
              onClick={() => {
                soundFx.playSuccess();
                updateSoundState(
                  {
                    soundMusicSelected: true,
                    soundMusicMode: musicMode,
                  },
                  { ...audio, enabled: true },
                  'Выбрана музыка игры',
                );
              }}
              className="min-h-[42px] px-4 py-2 rounded-xl bg-[#20B5A7] hover:bg-[#168E86] text-white text-xs sm:text-sm font-extrabold inline-flex items-center gap-2 cursor-pointer shadow-xs"
            >
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>Подтвердить музыку и перейти к звуку атаки</span>
            </button>
          </div>
        )}
      </section>
      </div>
      </Lesson3SequentialStage>

      {/* PART 2: Звук атаки персонажа (синхронизировано с типом атаки из Шага 2 + живое превью) */}
      <Lesson3SequentialStage
        unlocked={warmupSolved && musicSelectedDone}
        completed={attackSelectedDone}
        testId="lesson3-sound-attack-stage"
        lockHint="Сначала выбери режим и музыку для игры выше (или нажми кнопку подтверждения музыки) — тогда откроется звук атаки."
      >
      <section
        data-testid="lesson3-sound-attack-section"
        className="rounded-3xl border border-[#DFE9E7] bg-white p-5 sm:p-6 space-y-5"
      >
        <div className="grid grid-cols-1 lg:grid-cols-[1.15fr_1fr] gap-5 items-center">
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-extrabold uppercase tracking-wider text-[#6E52B8]">
                Шаг 2 · Звуковой эффект атаки
              </span>
              <span
                data-testid="step2-attack-sync-badge"
                className={`text-[11px] font-extrabold px-2.5 py-0.5 rounded-lg ${
                  heroUsesRanged
                    ? 'bg-[#F5F1FD] text-[#5C41A8] border border-[#9679DD]/40'
                    : 'bg-[#EAF8F6] text-[#116E67] border border-[#20B5A7]/40'
                }`}
              >
                {heroUsesRanged ? 'Выбрано в Шаге 2: Дальний выстрел' : 'Выбрано в Шаге 2: Ближний удар'}
              </span>
            </div>
            <h3 className="font-display font-extrabold text-2xl text-[#263D45]">
              Выбери звук атаки персонажа
            </h3>
            <p className="text-sm sm:text-base text-[#4C656C] leading-relaxed">
              {heroUsesRanged
                ? 'На предыдущих шагах ты выбрал дальнюю атаку. Послушай варианты выстрела и проверь, как твой герой атакует со звуком на живом превью!'
                : 'На предыдущих шагах ты выбрал ближнюю атаку. Послушай варианты удара и проверь, как твой герой атакует со звуком на живом превью!'}
            </p>
            <div className="pt-1 flex flex-wrap items-center gap-2">
              <button
                type="button"
                data-testid="upload-custom-attack-sfx-btn"
                onClick={() => {
                  soundFx.playClick();
                  attackUploadInputRef.current?.click();
                }}
                className="min-h-[38px] px-3.5 py-1.5 rounded-xl border border-dashed border-[#6E52B8]/70 bg-[#F7F4FD] hover:bg-[#EDE6FB] text-xs font-extrabold text-[#5C41A8] inline-flex items-center gap-2 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Загрузить свой звук атаки (MP3 / WAV)</span>
              </button>
              <button
                type="button"
                data-testid="attack-live-preview-btn"
                onClick={() => {
                  studioAudio.updateConfig({ ...audio, enabled: true }, customAudioUrlsRef.current);
                  if (activeAttackPresetId !== 'none') {
                    studioAudio.playSfx(activeAttackEvent, activeAttackPresetId);
                  } else {
                    soundFx.playClick();
                  }
                  triggerAttackPreviewVisual(activeAttackSlot);
                }}
                className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-[#20B5A7] hover:bg-[#168E86] text-white text-xs font-extrabold inline-flex items-center gap-2 cursor-pointer shadow-xs"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>Проверить атаку со звуком</span>
              </button>
            </div>
          </div>

          {/* Live Animated Hero Attack Preview Stage */}
          <div
            data-testid="lesson3-attack-live-preview"
            onClick={() => {
              studioAudio.updateConfig({ ...audio, enabled: true }, customAudioUrlsRef.current);
              if (activeAttackPresetId !== 'none') {
                studioAudio.playSfx(activeAttackEvent, activeAttackPresetId);
              } else {
                soundFx.playClick();
              }
              triggerAttackPreviewVisual(activeAttackSlot);
            }}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                studioAudio.updateConfig({ ...audio, enabled: true }, customAudioUrlsRef.current);
                if (activeAttackPresetId !== 'none') {
                  studioAudio.playSfx(activeAttackEvent, activeAttackPresetId);
                }
                triggerAttackPreviewVisual(activeAttackSlot);
              }
            }}
            className="rounded-2xl overflow-hidden border-2 border-[#20B5A7]/40 h-44 sm:h-48 relative bg-[#162730] cursor-pointer group select-none"
          >
            <img
              src={levelBgUrl || levelWorldImg}
              alt="Игровая сцена атаки"
              className="w-full h-full object-cover opacity-80"
            />
            <div
              className={`absolute inset-0 transition-colors duration-300 ${
                attackPreviewAnimating ? 'bg-[#20B5A7]/25' : 'bg-[#132128]/35'
              }`}
            />
            <div className="absolute inset-x-0 bottom-0 h-7 bg-[#1F4A44]/90 border-t border-[#4AE0D2]/50" />

            {/* Hero sprite */}
            <div
              className={`absolute left-6 bottom-5 z-10 transition-transform duration-300 ${
                attackPreviewAnimating
                  ? previewDisplaySlot === 'melee'
                    ? 'translate-x-8 scale-105'
                    : 'scale-105'
                  : 'translate-x-0'
              }`}
            >
              {(attackPreviewAnimating ? heroAttackImgUrl || heroImgUrl : heroImgUrl) ? (
                <img
                  src={attackPreviewAnimating ? heroAttackImgUrl || heroImgUrl : heroImgUrl}
                  alt="Герой атакует"
                  className="h-24 w-auto object-contain drop-shadow-[0_6px_10px_rgba(0,0,0,0.5)]"
                />
              ) : (
                <div className="w-14 h-20 rounded-2xl bg-[#20B5A7] border-2 border-white flex items-center justify-center text-white font-extrabold text-xs shadow-md">
                  Герой
                </div>
              )}

              {/* Melee arc FX */}
              {attackPreviewAnimating && previewDisplaySlot === 'melee' && (
                <div
                  className="pointer-events-none absolute -right-10 top-2 w-14 h-14 flex items-center justify-center"
                  style={{ color: meleeFxColor }}
                >
                  <svg viewBox="0 0 64 64" className="w-14 h-14 drop-shadow-[0_0_10px_currentColor]">
                    <path
                      d="M14 10 Q48 32 14 54"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="6"
                      strokeLinecap="round"
                    />
                    <path
                      d="M22 16 Q50 32 22 48"
                      fill="none"
                      stroke="#FFFFFF"
                      strokeWidth="3"
                      strokeLinecap="round"
                    />
                  </svg>
                </div>
              )}
            </div>

            {/* Ranged projectile FX */}
            {previewDisplaySlot === 'ranged' && (
              <div
                className="pointer-events-none absolute left-20 right-16 bottom-12 h-8 flex items-center z-20"
                aria-hidden="true"
              >
                <div
                  className={`w-9 h-9 flex items-center justify-center ${
                    attackPreviewAnimating
                      ? 'transition-all duration-500 ease-out opacity-100 translate-x-[135px] sm:translate-x-[170px]'
                      : 'opacity-0 translate-x-0'
                  }`}
                  style={{ color: projectileFxColor }}
                >
                  {projectileImgUrl ? (
                    <img
                      src={projectileImgUrl}
                      alt="Снаряд"
                      className="w-8 h-8 object-contain drop-shadow-[0_0_8px_rgba(255,255,255,0.85)]"
                    />
                  ) : (
                    <div
                      className="w-6 h-6 rounded-full border-2 border-white shadow-[0_0_12px_currentColor]"
                      style={{ backgroundColor: projectileFxColor }}
                    />
                  )}
                </div>
              </div>
            )}

            {/* Target */}
            <div
              className={`absolute right-6 bottom-7 z-10 w-12 h-12 rounded-2xl border-2 flex items-center justify-center transition-all ${
                attackPreviewAnimating
                  ? 'bg-[#F28C69]/50 border-[#FFD2C2] scale-90 rotate-6'
                  : 'bg-[#1D283A]/85 border-[#4AE0D2]'
              }`}
            >
              {previewDisplaySlot === 'ranged' ? (
                <Zap className="w-6 h-6 text-[#38BDF8]" />
              ) : (
                <Swords className="w-6 h-6 text-[#4AE0D2]" />
              )}
            </div>

            <div className="absolute inset-x-0 top-2.5 px-3 flex items-center justify-between gap-2 text-white text-[11px] font-bold">
              <span className="px-2.5 py-1 rounded-lg bg-[#132128]/80 border border-white/15 inline-flex items-center gap-1.5">
                {previewDisplaySlot === 'ranged' ? (
                  <Zap className="w-3.5 h-3.5 text-[#38BDF8]" />
                ) : (
                  <Swords className="w-3.5 h-3.5 text-[#4AE0D2]" />
                )}
                <span>{activeAttackTitle}</span>
              </span>
              <span className="px-2 py-1 rounded-lg bg-[#20B5A7]/90 text-white font-extrabold group-hover:scale-105 transition-transform">
                Нажми для теста
              </span>
            </div>
          </div>
        </div>

        {/* Primary Attack Sound Group matching Step 2 */}
        {heroUsesRanged ? (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h4 className="font-display font-extrabold text-base text-[#263D45] flex items-center gap-2">
                <Zap className="w-4 h-4 text-[#6E52B8]" />
                <span>Дальний выстрел (твой тип атаки из Шага 2)</span>
              </h4>
              <span className="text-xs font-bold text-[#667D82]">
                {ATTACK_RANGED_OPTIONS.length} вариантов
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {ATTACK_RANGED_OPTIONS.map((opt) => renderAttackCard(opt))}
            </div>
          </div>
        ) : (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h4 className="font-display font-extrabold text-base text-[#263D45] flex items-center gap-2">
                <Swords className="w-4 h-4 text-[#168E86]" />
                <span>Ближний удар (твой тип атаки из Шага 2)</span>
              </h4>
              <span className="text-xs font-bold text-[#667D82]">
                {ATTACK_MELEE_OPTIONS.length} вариантов
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {ATTACK_MELEE_OPTIONS.map((opt) => renderAttackCard(opt))}
            </div>
          </div>
        )}

        {/* Collapsible secondary attack group for reference */}
        <div className="pt-2 border-t border-[#EDF3F2] space-y-2.5">
          <button
            type="button"
            onClick={() => {
              soundFx.playClick();
              setShowOtherAttackGroup((v) => !v);
            }}
            className="text-xs font-extrabold text-[#4C656C] hover:text-[#168E86] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <span>
              {showOtherAttackGroup
                ? 'Скрыть звуки другого типа атаки'
                : heroUsesRanged
                  ? 'Посмотреть также звуки ближнего удара'
                  : 'Посмотреть также звуки дальнего выстрела'}
            </span>
          </button>
          {showOtherAttackGroup && (
            heroUsesRanged ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {ATTACK_MELEE_OPTIONS.map((opt) => renderAttackCard(opt))}
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {ATTACK_RANGED_OPTIONS.map((opt) => renderAttackCard(opt))}
              </div>
            )
          )}
        </div>

        {!attackSelectedDone && (
          <div className="pt-2 border-t border-[#EDF3F2] flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#4C656C]">
              Нажми на карточку звука выше или подтверди текущий ({activeAttackTitle}):
            </span>
            <button
              type="button"
              data-testid="sound-confirm-attack-btn"
              onClick={() => {
                soundFx.playSuccess();
                updateSoundState(
                  {
                    soundAttackSelected: true,
                    soundAssignedEvents: Array.from(
                      new Set([...(l3?.soundAssignedEvents || []), activeAttackEvent]),
                    ),
                  },
                  {
                    ...audio,
                    enabled: true,
                    sfxPresets: {
                      ...(audio.sfxPresets || {}),
                      [activeAttackEvent]: activeAttackPresetId,
                    },
                  },
                  `Выбран звук атаки: ${activeAttackTitle}`,
                );
              }}
              className="min-h-[42px] px-4 py-2 rounded-xl bg-[#20B5A7] hover:bg-[#168E86] text-white text-xs sm:text-sm font-extrabold inline-flex items-center gap-2 cursor-pointer shadow-xs"
            >
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>Оставить «{activeAttackTitle}» и открыть проверку</span>
            </button>
          </div>
        )}
      </section>
      </Lesson3SequentialStage>

      {/* PART 3: Послушай свою игру (Interactive Stage) */}
      <Lesson3SequentialStage
        unlocked={warmupSolved && musicSelectedDone && attackSelectedDone}
        completed={Boolean(scenePlaying || l3?.soundDesignConfigured)}
        testId="lesson3-sound-sandbox-stage"
        lockHint="Сначала выбери музыку и звук атаки выше — тогда откроется живая сцена для проверки."
      >
      <section
        data-testid="lesson3-sound-sandbox"
        className="rounded-3xl border-2 border-[#20B5A7]/40 bg-white p-5 sm:p-6 space-y-5"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="text-xs font-extrabold uppercase tracking-wider text-[#6E52B8]">
              Шаг 3 · Проверка в игре
            </div>
            <h3 className="font-display font-extrabold text-2xl text-[#263D45]">
              Послушай свою игру
            </h3>
            <p className="text-sm sm:text-base text-[#4C656C]">
              Переключайся между меню и уровнем, чтобы услышать музыку, и проверь звук атаки
              персонажа на сцене.
            </p>
          </div>

          {scenePlaying && (
            <button
              type="button"
              data-testid="sandbox-stop-audio-btn"
              onClick={handleStopInteractiveScene}
              className="min-h-[42px] px-4 py-2 rounded-xl bg-[#F4F8F7] hover:bg-[#E7F0EE] border border-[#D4E6E3] text-xs sm:text-sm font-extrabold text-[#263D45] inline-flex items-center gap-2 cursor-pointer"
            >
              <Square className="w-3.5 h-3.5 fill-current" />
              <span>Остановить звук</span>
            </button>
          )}
        </div>

        {/* Interactive Game Scene Stage */}
        <div className="rounded-3xl overflow-hidden border-2 border-[#263D45]/15 bg-[#162730] relative">
          <div className="relative h-64 sm:h-72 overflow-hidden">
            <img
              src={
                scenePhase === 'menu'
                  ? menuWorldImg
                  : levelBgUrl || levelWorldImg
              }
              alt="Сцена игры"
              className="w-full h-full object-cover transition-all duration-500"
            />
            <div
              className={`absolute inset-0 transition-colors duration-300 ${
                scenePhase === 'menu'
                  ? 'bg-[#121D2D]/55'
                  : sceneAttackFlash
                    ? 'bg-[#20B5A7]/25'
                    : 'bg-[#12252A]/20'
              }`}
            />

            <div className="absolute top-3 inset-x-4 flex flex-wrap items-center justify-between gap-2">
              <div className="px-3 py-1.5 rounded-xl bg-[#132128]/80 backdrop-blur-xs text-white text-xs sm:text-sm font-bold inline-flex items-center gap-2 border border-white/15">
                <Music className="w-4 h-4 text-[#4AE0D2]" />
                <span>
                  {scenePlaying
                    ? `Звучит: ${activeStageTrackInfo.title}`
                    : `Готово к запуску: ${activeStageTrackInfo.title}`}
                </span>
              </div>

              {scenePhase === 'playing' && (
                <div className="px-3 py-1.5 rounded-xl bg-[#132128]/80 backdrop-blur-xs text-[#9DECE3] text-xs font-extrabold inline-flex items-center gap-1.5 border border-white/15">
                  <Swords className="w-3.5 h-3.5" />
                  <span>Атака: {activeAttackTitle}</span>
                </div>
              )}
            </div>

            {scenePhase === 'menu' ? (
              <div className="absolute inset-0 flex flex-col items-center justify-center p-5 text-center space-y-4">
                <div className="space-y-1">
                  <div className="text-xs font-extrabold uppercase tracking-wider text-[#9DECE3]">
                    Экран главного меню
                  </div>
                  <div className="font-display font-extrabold text-2xl sm:text-3xl text-white drop-shadow">
                    {project.runnerGame.poster?.title || project.gameBrief.title || 'Моя игра'}
                  </div>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-3">
                  {!scenePlaying && (
                    <button
                      type="button"
                      data-testid="sandbox-start-menu-btn"
                      onClick={() => handleStartInteractiveScene('menu')}
                      className="min-h-[44px] px-5 py-2.5 rounded-2xl bg-white/95 hover:bg-white text-[#263D45] font-extrabold text-sm inline-flex items-center gap-2 cursor-pointer shadow-md"
                    >
                      <Play className="w-4 h-4 fill-current text-[#6E52B8]" />
                      <span>Включить музыку меню</span>
                    </button>
                  )}
                  <button
                    type="button"
                    data-testid="sandbox-enter-level-btn"
                    onClick={() => handleStartInteractiveScene('playing')}
                    className="min-h-[44px] px-6 py-2.5 rounded-2xl bg-[#20B5A7] hover:bg-[#199C90] text-white font-extrabold text-sm inline-flex items-center gap-2 cursor-pointer shadow-lg"
                  >
                    <Play className="w-4 h-4 fill-current" />
                    <span>Начать игру (перейти на уровень)</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="absolute inset-0 flex items-end justify-between px-6 sm:px-12 pb-6">
                <div className="absolute inset-x-0 bottom-0 h-8 bg-[#1F4A44]/90 border-t-2 border-[#4AE0D2]/60" />

                {/* Hero Avatar */}
                <button
                  type="button"
                  onClick={handleTriggerSceneJump}
                  title="Нажми на героя, чтобы прыгнуть"
                  className={`relative z-10 cursor-pointer transition-transform duration-300 ${
                    sceneJumpAnim
                      ? '-translate-y-12 scale-105'
                      : sceneAttackFlash
                        ? activeAttackSlot === 'melee'
                          ? 'translate-x-10 scale-105 brightness-110'
                          : 'scale-105 brightness-110'
                        : 'translate-y-0'
                  }`}
                >
                  {(sceneAttackFlash ? heroAttackImgUrl || heroImgUrl : heroImgUrl) ? (
                    <img
                      src={sceneAttackFlash ? heroAttackImgUrl || heroImgUrl : heroImgUrl}
                      alt="Герой"
                      className="h-24 sm:h-28 w-auto object-contain drop-shadow-[0_6px_12px_rgba(0,0,0,0.45)]"
                    />
                  ) : (
                    <div className="w-16 h-20 rounded-2xl bg-[#20B5A7] border-2 border-white flex items-center justify-center text-white font-extrabold text-sm shadow-lg">
                      Герой
                    </div>
                  )}
                  {sceneAttackFlash && activeAttackSlot === 'melee' && (
                    <div
                      className="pointer-events-none absolute -right-12 top-2 w-16 h-16 flex items-center justify-center"
                      style={{ color: meleeFxColor }}
                    >
                      <svg viewBox="0 0 64 64" className="w-16 h-16 drop-shadow-[0_0_10px_currentColor]">
                        <path
                          d="M14 10 Q48 32 14 54"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="6"
                          strokeLinecap="round"
                        />
                        <path
                          d="M22 16 Q50 32 22 48"
                          fill="none"
                          stroke="#FFFFFF"
                          strokeWidth="3"
                          strokeLinecap="round"
                        />
                      </svg>
                    </div>
                  )}
                </button>

                {activeAttackSlot === 'ranged' && (
                  <div
                    className="pointer-events-none absolute left-24 sm:left-32 right-24 bottom-12 h-8 flex items-center z-20"
                    aria-hidden="true"
                  >
                    <div
                      className={`w-10 h-10 flex items-center justify-center ${
                        sceneAttackFlash
                          ? 'transition-all duration-500 ease-out opacity-100 translate-x-[180px] sm:translate-x-[320px]'
                          : 'opacity-0 translate-x-0'
                      }`}
                      style={{ color: projectileFxColor }}
                    >
                      {projectileImgUrl ? (
                        <img
                          src={projectileImgUrl}
                          alt="Снаряд"
                          className="w-9 h-9 object-contain drop-shadow-[0_0_8px_rgba(255,255,255,0.85)]"
                        />
                      ) : (
                        <div
                          className="w-7 h-7 rounded-full border-2 border-white shadow-[0_0_14px_currentColor]"
                          style={{ backgroundColor: projectileFxColor }}
                        />
                      )}
                    </div>
                  </div>
                )}

                {/* Interactive Training Target (clickable to test attack sound!) */}
                <button
                  type="button"
                  data-testid="scene-attack-target"
                  onClick={handleTriggerSceneAttack}
                  className="relative z-10 group cursor-pointer flex flex-col items-center gap-1"
                >
                  <div className="px-2.5 py-1 rounded-lg bg-[#20B5A7] text-white text-[11px] font-extrabold shadow-sm group-hover:scale-105 transition-transform">
                    Нажми для атаки
                  </div>
                  <div
                    className={`w-16 h-16 sm:w-20 sm:h-20 rounded-2xl border-2 flex items-center justify-center shadow-lg transition-all ${
                      sceneAttackFlash
                        ? 'bg-[#F28C69]/40 border-[#FFD2C2] scale-95 rotate-3'
                        : 'bg-[#1D283A]/85 border-[#4AE0D2] group-hover:bg-[#24374C]'
                    }`}
                  >
                    {activeAttackSlot === 'ranged' ? (
                      <Zap className="w-9 h-9 text-[#38BDF8]" />
                    ) : (
                      <Swords className="w-9 h-9 text-[#4AE0D2]" />
                    )}
                  </div>
                </button>
              </div>
            )}
          </div>

          {/* Interactive Action Controls Bar */}
          <div className="p-4 bg-[#F8FBFA] border-t border-[#DFE9E7] flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                data-testid="sandbox-toggle-menu-btn"
                onClick={() => handleStartInteractiveScene('menu')}
                className={`min-h-[42px] px-4 py-2 rounded-xl text-xs sm:text-sm font-extrabold inline-flex items-center gap-2 cursor-pointer transition-colors ${
                  scenePlaying && scenePhase === 'menu'
                    ? 'bg-[#6E52B8] text-white'
                    : 'bg-white border border-[#D4E6E3] text-[#263D45] hover:border-[#6E52B8]'
                }`}
              >
                <Music className="w-4 h-4" />
                <span>Слушать меню</span>
              </button>

              <button
                type="button"
                data-testid="sandbox-toggle-bg-music-btn"
                onClick={() => handleStartInteractiveScene('playing')}
                className={`min-h-[42px] px-4 py-2 rounded-xl text-xs sm:text-sm font-extrabold inline-flex items-center gap-2 cursor-pointer transition-colors ${
                  scenePlaying && scenePhase === 'playing'
                    ? 'bg-[#20B5A7] text-white'
                    : 'bg-white border border-[#D4E6E3] text-[#263D45] hover:border-[#20B5A7]'
                }`}
              >
                <Play className="w-4 h-4 fill-current" />
                <span>Слушать уровень</span>
              </button>

              <button
                type="button"
                data-testid="sandbox-trigger-attack"
                onClick={handleTriggerSceneAttack}
                className="min-h-[42px] px-4 py-2 rounded-xl bg-[#EAF8F6] hover:bg-[#D5F3EE] border border-[#20B5A7] text-xs sm:text-sm font-extrabold text-[#116E67] inline-flex items-center gap-2 cursor-pointer"
              >
                <Swords className="w-4 h-4" />
                <span>Проверить звук атаки</span>
              </button>

              <button
                type="button"
                data-testid="sandbox-jump-btn"
                onClick={handleTriggerSceneJump}
                className="min-h-[42px] px-3.5 py-2 rounded-xl bg-white hover:bg-[#EAF8F6] border border-[#D4E6E3] text-xs sm:text-sm font-bold text-[#263D45] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Sparkles className="w-4 h-4 text-[#168E86]" />
                <span>Прыжок</span>
              </button>
            </div>

            {!audio.enabled && (
              <button
                type="button"
                onClick={() =>
                  updateSoundState({}, { ...audio, enabled: true })
                }
                className="min-h-[40px] px-3 py-1.5 rounded-xl bg-[#FFF3E0] border border-[#D99B16] text-xs font-extrabold text-[#6E5109] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <VolumeX className="w-4 h-4" />
                <span>Включить звук игры</span>
              </button>
            )}
          </div>
        </div>

        {sceneLastEventLabel && (
          <div
            data-testid="sandbox-event-feedback"
            className="px-4 py-2.5 rounded-2xl bg-[#EAF8F6] border border-[#20B5A7]/35 text-xs sm:text-sm font-bold text-[#116E67]"
          >
            {sceneLastEventLabel}
          </div>
        )}
      </section>
      </Lesson3SequentialStage>

      {/* Audio Library Modal (music tracks only) */}
      <UnifiedAssetLibraryModal
        isOpen={libraryOpen}
        project={project}
        initialCategory="audio"
        initialAudioSubcategory="music"
        selectionMode
        selectionButtonLabel="Выбрать музыку"
        onClose={() => setLibraryOpen(false)}
        onSelectEntry={({ ref, assetRecord, entry }) => {
          let resolvedRef = ref;
          if (entry.sourceKind === 'standard' && ref.startsWith('preset:audio:music:')) {
            resolvedRef = ref.slice('preset:audio:music:'.length);
          }

          onUpdateProject((prev) => {
            const m3 = prev.missions['mission-03'] ?? {
              missionId: 'mission-03',
              status: 'in_progress' as const,
              steps: {},
            };
            const prevL3 = m3.lesson3 || {};
            const nextAssets = assetRecord
              ? [
                  assetRecord,
                  ...prev.assets.filter((a) => a.assetId !== assetRecord.assetId),
                ]
              : prev.assets;
            const nextMeta =
              entry.sourceKind === 'custom'
                ? {
                    ...(prev.runnerGame.audio.customAudioMeta || {}),
                    [resolvedRef]: {
                      fileName: assetRecord?.fileName || entry.title,
                      title: entry.title,
                      sourceService: 'Из библиотеки студии',
                      createdAt: new Date().toISOString(),
                      durationSec: entry.audioDurationSec,
                      mimeType: entry.mimeType,
                      category: 'music' as const,
                      targetRole:
                        libraryTargetSlot === 'menu'
                          ? 'Главное меню'
                          : libraryTargetSlot === 'gameplay'
                            ? 'Игровые уровни'
                            : 'Вся игра',
                    },
                  }
                : prev.runnerGame.audio.customAudioMeta;

            const nextAudio = {
              ...prev.runnerGame.audio,
              enabled: true,
              customAudioMeta: nextMeta,
              menuMusicId:
                libraryTargetSlot === 'menu' || libraryTargetSlot === 'single'
                  ? resolvedRef
                  : prev.runnerGame.audio.menuMusicId,
              gameplayMusicId:
                libraryTargetSlot === 'gameplay' || libraryTargetSlot === 'single'
                  ? resolvedRef
                  : prev.runnerGame.audio.gameplayMusicId,
            };

            return {
              ...prev,
              assets: nextAssets,
              runnerGame: {
                ...prev.runnerGame,
                audio: nextAudio,
              },
              missions: {
                ...prev.missions,
                'mission-03': {
                  ...m3,
                  lesson3: {
                    ...prevL3,
                    soundMusicMode:
                      libraryTargetSlot === 'single' ? 'single' : 'dual',
                    soundMusicSelected: true,
                    soundSkippedMusic: false,
                    ...(prevL3.soundAttackSelected || prevL3.soundDamageSelected
                      ? { soundDesignConfigured: true }
                      : {}),
                  },
                },
              },
            };
          });
          setUploadNotice(`Музыка «${entry.title}» выбрана из библиотеки!`);
        }}
      />
    </div>
  );
}
