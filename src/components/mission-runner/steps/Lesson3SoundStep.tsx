import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  FolderOpen,
  Heart,
  Music,
  Pause,
  Play,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Square,
  Upload,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import menuWorldImg from '../../../assets/images/sound_menu_world_scene_1797329422461.jpg';
import levelWorldImg from '../../../assets/images/sound_level_adventure_scene_1797329421102.jpg';
import damageSparkImg from '../../../assets/images/sound_damage_spark_scene_1797329421496.jpg';
import { resolvePresetAssetDataUrlAsync } from '../../../assets/starterLibrary';
import { MUSIC_PRESETS, studioAudio } from '../../../audio/audioEngine';
import { getAssetBlob, saveAssetBlob } from '../../../storage/indexeddb';
import { saveCustomAssetToLibrary } from '../../../storage/profileAssetLibrary';
import { appendBuildEvent } from '../../../storage/projectFactory';
import { UNASSIGNED_PROFILE_ID, type Project, type SfxEvent } from '../../../types/project';
import {
  formatAudioDuration,
  validateUploadedAudioFile,
} from '../../../utils/audioValidation';
import { soundFx } from '../../../utils/soundFx';
import { getMarkSpriteKey } from '../../../utils/spriteAssets';
import { SpriteImage } from '../../common/SpriteImage';
import { UnifiedAssetLibraryModal } from '../../library/UnifiedAssetLibraryModal';

interface Lesson3SoundStepProps {
  project: Project;
  onUpdateProject: (updater: (prev: Project) => Project) => void;
}

type MusicSlotTarget = 'single' | 'menu' | 'gameplay';

interface DamageOptionCard {
  id: 'damage-crunch' | 'damage-zap' | 'damage-soft';
  title: string;
  description: string;
  accentBg: string;
  accentBorder: string;
  accentText: string;
}

const DAMAGE_SOUND_OPTIONS: DamageOptionCard[] = [
  {
    id: 'damage-crunch',
    title: 'Резкий удар',
    description: 'Чёткий плотный удар — сразу предупреждает о столкновении.',
    accentBg: 'bg-[#FFF3F1]',
    accentBorder: 'border-[#E66B5B]',
    accentText: 'text-[#B23D2E]',
  },
  {
    id: 'damage-zap',
    title: 'Магический импульс',
    description: 'Энергетический разряд для ярких, сказочных и космических миров.',
    accentBg: 'bg-[#F5F1FD]',
    accentBorder: 'border-[#8D6CE0]',
    accentText: 'text-[#5C41A8]',
  },
  {
    id: 'damage-soft',
    title: 'Мягкий сигнал',
    description: 'Спокойный понижающийся сигнал без резкого шума.',
    accentBg: 'bg-[#EAF8F6]',
    accentBorder: 'border-[#20B5A7]',
    accentText: 'text-[#116E67]',
  },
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
  const l3 = project.missions?.['mission-03']?.lesson3;

  const uploadInputRef = useRef<HTMLInputElement>(null);
  const createdUrlsRef = useRef<string[]>([]);
  const customAudioUrlsRef = useRef<Record<string, string>>({});

  // Mode A (single track) is selected by default unless student picked dual mode
  const musicMode: 'single' | 'dual' = l3?.soundMusicMode === 'dual' ? 'dual' : 'single';

  const [uploadTargetSlot, setUploadTargetSlot] = useState<MusicSlotTarget>('single');
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadNotice, setUploadNotice] = useState<string | null>(null);
  const [playingSlot, setPlayingSlot] = useState<MusicSlotTarget | null>(null);

  const [libraryOpen, setLibraryOpen] = useState(false);
  const [libraryTargetSlot, setLibraryTargetSlot] = useState<MusicSlotTarget>('single');

  // Interactive Stage ("Послушай свою игру") state
  const [scenePlaying, setScenePlaying] = useState(false);
  const [scenePhase, setScenePhase] = useState<'menu' | 'playing'>('menu');
  const [sceneDamageFlash, setSceneDamageFlash] = useState(false);
  const [sceneJumpAnim, setSceneJumpAnim] = useState(false);
  const [sceneHearts, setSceneHearts] = useState(3);
  const [sceneLastEventLabel, setSceneLastEventLabel] = useState<string | null>(null);

  // Resolved preview visuals for interactive stage
  const [heroImgUrl, setHeroImgUrl] = useState<string>('');
  const [levelBgUrl, setLevelBgUrl] = useState<string>('');

  // Hydrate custom audio blob URLs from IndexedDB so uploaded tracks play smoothly
  useEffect(() => {
    let cancelled = false;
    const refs = new Set<string>(
      [audio.menuMusicId, audio.gameplayMusicId, ...Object.keys(audio.customAudioMeta || {})].filter(
        (id): id is string => Boolean(id && id.startsWith('blob:')),
      ),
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
  }, [project.projectId, audio.menuMusicId, audio.gameplayMusicId, audio.customAudioMeta]);

  // Resolve student's hero sprite & level background for the interactive listening stage
  useEffect(() => {
    let cancelled = false;
    const heroRef =
      project.runnerGame.character.poses.idle ||
      project.runnerGame.character.poses.runA ||
      project.runnerGame.character.lesson1HeroRef;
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
    void loadRef(bgRef, setLevelBgUrl);

    return () => {
      cancelled = true;
    };
  }, [
    project.projectId,
    project.runnerGame.character.poses.idle,
    project.runnerGame.character.poses.runA,
    project.runnerGame.character.lesson1HeroRef,
    project.runnerGame.levels,
  ]);

  useEffect(() => {
    const urls = createdUrlsRef.current;
    return () => {
      studioAudio.stopMusic();
      studioAudio.stopAtmosphere();
      urls.forEach((u) => URL.revokeObjectURL(u));
    };
  }, []);

  const rawDamagePreset = audio.sfxPresets?.player_damage || 'damage-crunch';
  const activeDamageId: 'damage-crunch' | 'damage-zap' | 'damage-soft' =
    rawDamagePreset === 'damage-zap'
      ? 'damage-zap'
      : rawDamagePreset === 'damage-soft'
        ? 'damage-soft'
        : 'damage-crunch';

  const musicSelectedDone = Boolean(
    l3?.soundMusicSelected ||
      l3?.soundMusicMode ||
      audio.menuMusicId?.startsWith('blob:') ||
      audio.gameplayMusicId?.startsWith('blob:') ||
      l3?.soundSkippedMusic ||
      l3?.soundDesignConfigured,
  );
  const damageSelectedDone = Boolean(
    l3?.soundDamageSelected ||
      (l3?.soundAssignedEvents || []).includes('player_damage') ||
      l3?.soundDesignConfigured,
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
        nextL3.soundDamageSelected
      ) {
        nextL3.soundDesignConfigured = true;
      }
      return {
        ...prev,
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

  const handleSelectMusicMode = (nextMode: 'single' | 'dual') => {
    soundFx.playClick();
    if (nextMode === 'single') {
      const sharedTrack = audio.gameplayMusicId || audio.menuMusicId || 'adventure';
      const nextAudio = {
        ...audio,
        enabled: true,
        menuMusicId: sharedTrack,
        gameplayMusicId: sharedTrack,
      };
      updateSoundState(
        { soundMusicMode: 'single', soundMusicSelected: true },
        nextAudio,
        'Выбран режим одной композиции',
        'Один трек звучит и в главном меню, и на всех уровнях.',
      );
      if (scenePlaying || playingSlot) {
        studioAudio.startMusic(sharedTrack);
      }
    } else {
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
        { soundMusicMode: 'dual', soundMusicSelected: true },
        nextAudio,
        'Выбран режим двух композиций',
        'Отдельные треки для главного меню и игровых уровней.',
      );
      if (scenePlaying) {
        studioAudio.startMusic(scenePhase === 'menu' ? nextMenu : nextGame);
      }
    }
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
        ...(prevL3.soundDamageSelected ? { soundDesignConfigured: true } : {}),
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

  const handleSelectDamageSound = (option: DamageOptionCard, previewOnly = false) => {
    studioAudio.updateConfig({ ...audio, enabled: true }, customAudioUrlsRef.current);
    studioAudio.playSfx('player_damage', option.id);

    if (previewOnly) return;

    const nextAssigned: SfxEvent[] = Array.from(
      new Set<SfxEvent>([...(l3?.soundAssignedEvents || []), 'player_damage']),
    );
    const nextAudio = {
      ...audio,
      enabled: true,
      sfxPresets: {
        ...audio.sfxPresets,
        player_damage: option.id,
      },
    };
    updateSoundState(
      {
        soundDamageSelected: true,
        soundAssignedEvents: nextAssigned,
      },
      nextAudio,
      'Выбран звук получения урона',
      `Назначен эффект: «${option.title}».`,
    );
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

  const handleTriggerSceneDamage = () => {
    studioAudio.updateConfig({ ...audio, enabled: true }, customAudioUrlsRef.current);
    studioAudio.playSfx('player_damage', activeDamageId);
    if (!scenePlaying) {
      setScenePlaying(true);
      setScenePhase('playing');
      studioAudio.startMusic(musicMode === 'single' ? singleTrackId : gameplayTrackId);
    }
    setSceneDamageFlash(true);
    setSceneHearts((h) => (h > 1 ? h - 1 : 3));
    setSceneLastEventLabel(
      `Герой получил урон · проигран эффект «${
        DAMAGE_SOUND_OPTIONS.find((d) => d.id === activeDamageId)?.title || 'Резкий удар'
      }»`,
    );
    window.setTimeout(() => setSceneDamageFlash(false), 600);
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
        {/* Game-world illustration banner */}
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

        {/* Preset picker + Library & File Upload */}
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

  return (
    <div data-testid="lesson3-sound-step" className="space-y-7">
      {/* Hidden audio file input supporting MP3, WAV, OGG, M4A */}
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

      {/* INTRO: Single concise methodological explanation (appears ONCE) */}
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
                  настроение.
                </span>
              </li>
              <li className="flex items-start gap-2 justify-center sm:justify-start">
                <Volume2 className="w-4 h-4 text-[#6E52B8] shrink-0 mt-1" />
                <span>
                  <strong className="text-[#263D45]">Звуковые эффекты</strong> сопровождают
                  события: прыжок, получение урона, сбор предметов.
                </span>
              </li>
            </ul>
            <p className="text-sm sm:text-base font-semibold text-[#116E67] pt-0.5">
              Большинство игровых эффектов уже настроено. Тебе осталось выбрать музыку и звук
              получения урона.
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
              damageSelectedDone
                ? 'bg-[#EAF8F6] border-[#20B5A7] text-[#116E67]'
                : 'bg-white border-[#DFE9E7] text-[#263D45]'
            }`}
          >
            <div
              className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 font-extrabold text-xs ${
                damageSelectedDone
                  ? 'bg-[#20B5A7] text-white'
                  : 'bg-[#F4F8F7] text-[#4C656C] border border-[#D4E6E3]'
              }`}
            >
              {damageSelectedDone ? <Check className="w-4 h-4" /> : '2'}
            </div>
            <div className="min-w-0">
              <div className="text-sm font-extrabold">Звук получения урона</div>
              <div className="text-xs opacity-85 truncate">
                {damageSelectedDone
                  ? DAMAGE_SOUND_OPTIONS.find((d) => d.id === activeDamageId)?.title
                  : 'Выбери один из трёх вариантов ниже'}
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
            Музыка помогает почувствовать атмосферу игры. Подумай, какой должна быть твоя история:
            загадочной, весёлой, спокойной или захватывающей.
          </p>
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
      </section>

      {/* PART 2: Звук получения урона */}
      <section
        data-testid="lesson3-sound-damage-section"
        className="rounded-3xl border border-[#DFE9E7] bg-white p-5 sm:p-6 space-y-5"
      >
        <div className="grid grid-cols-1 lg:grid-cols-[1.2fr_1fr] gap-5 items-center">
          <div className="space-y-2">
            <div className="text-xs font-extrabold uppercase tracking-wider text-[#B23D2E]">
              Шаг 2 · Звуковой эффект
            </div>
            <h3 className="font-display font-extrabold text-2xl text-[#263D45]">
              Как будет звучать получение урона?
            </h3>
            <p className="text-sm sm:text-base text-[#4C656C] leading-relaxed">
              Когда герой касается врага или опасного препятствия, он теряет жизнь. Выбери звук,
              который поможет игроку заметить этот момент.
            </p>
          </div>

          <div className="rounded-2xl overflow-hidden border border-[#DFE9E7] h-40 sm:h-44 relative bg-[#1D2D35]">
            <img
              src={damageSparkImg}
              alt="Момент получения урона героем"
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#132128]/85 to-transparent px-3.5 py-2.5 flex items-center gap-2 text-white text-xs font-bold">
              <ShieldAlert className="w-4 h-4 text-[#F3C54A] shrink-0" />
              <span>Событие: герой коснулся препятствия или врага</span>
            </div>
          </div>
        </div>

        {/* Exactly 3 damage sound options */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
          {DAMAGE_SOUND_OPTIONS.map((opt) => {
            const isSelected = activeDamageId === opt.id && damageSelectedDone;
            return (
              <div
                key={opt.id}
                data-testid={`damage-option-${opt.id}`}
                onClick={() => handleSelectDamageSound(opt)}
                className={`rounded-2xl border-2 p-4 flex flex-col justify-between gap-4 cursor-pointer transition-all ${
                  isSelected
                    ? `${opt.accentBg} ${opt.accentBorder} ring-2 ring-[#20B5A7]/25 shadow-xs`
                    : 'bg-[#F8FBFA] border-[#DFE9E7] hover:border-[#20B5A7]'
                }`}
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="font-display font-extrabold text-lg text-[#263D45]">
                      {opt.title}
                    </div>
                    {isSelected && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-[#20B5A7] text-white text-xs font-extrabold shrink-0">
                        <Check className="w-3.5 h-3.5" />
                        Выбрано
                      </span>
                    )}
                  </div>
                  <p className="text-sm text-[#4C656C] leading-snug">{opt.description}</p>
                </div>

                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    data-testid={`damage-preview-${opt.id}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      handleSelectDamageSound(opt, true);
                    }}
                    className="min-h-[40px] px-3.5 py-2 rounded-xl bg-white border border-[#D4E6E3] hover:border-[#20B5A7] text-xs sm:text-sm font-extrabold text-[#116E67] inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Volume2 className="w-4 h-4" />
                    <span>Послушать</span>
                  </button>
                  <button
                    type="button"
                    data-testid={`damage-select-${opt.id}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      handleSelectDamageSound(opt);
                    }}
                    className={`flex-1 min-h-[40px] px-3.5 py-2 rounded-xl text-xs sm:text-sm font-extrabold cursor-pointer transition-colors ${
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
          })}
        </div>
      </section>

      {/* PART 3: Послушай свою игру (Interactive Stage) */}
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
              Переключайся между меню и уровнем, чтобы услышать музыку, и проверь звук получения
              урона на сцене.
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
          {/* Backdrop image */}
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
                  : sceneDamageFlash
                    ? 'bg-[#E66B5B]/35'
                    : 'bg-[#12252A]/20'
              }`}
            />

            {/* Top HUD strip */}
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
                <div className="px-3 py-1.5 rounded-xl bg-[#132128]/80 backdrop-blur-xs flex items-center gap-1.5 border border-white/15">
                  {[1, 2, 3].map((idx) => (
                    <Heart
                      key={idx}
                      className={`w-4 h-4 transition-transform ${
                        idx <= sceneHearts
                          ? 'text-[#FF6B6B] fill-[#FF6B6B]'
                          : 'text-white/30'
                      }`}
                    />
                  ))}
                </div>
              )}
            </div>

            {/* Menu Screen Overlay OR Active Level Scene */}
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
                {/* Ground strip */}
                <div className="absolute inset-x-0 bottom-0 h-8 bg-[#1F4A44]/90 border-t-2 border-[#4AE0D2]/60" />

                {/* Hero Avatar */}
                <button
                  type="button"
                  onClick={handleTriggerSceneJump}
                  title="Нажми на героя, чтобы прыгнуть"
                  className={`relative z-10 cursor-pointer transition-transform duration-300 ${
                    sceneJumpAnim
                      ? '-translate-y-12 scale-105'
                      : sceneDamageFlash
                        ? '-translate-x-2 rotate-[-8deg] brightness-125'
                        : 'translate-y-0'
                  }`}
                >
                  {heroImgUrl ? (
                    <img
                      src={heroImgUrl}
                      alt="Герой"
                      className="h-24 sm:h-28 w-auto object-contain drop-shadow-[0_6px_12px_rgba(0,0,0,0.45)]"
                    />
                  ) : (
                    <div className="w-16 h-20 rounded-2xl bg-[#20B5A7] border-2 border-white flex items-center justify-center text-white font-extrabold text-sm shadow-lg">
                      Герой
                    </div>
                  )}
                  {sceneDamageFlash && (
                    <div className="absolute -top-4 -right-4 w-9 h-9 rounded-full bg-[#FF6B6B] text-white flex items-center justify-center shadow-md animate-bounce">
                      <Zap className="w-5 h-5 fill-current" />
                    </div>
                  )}
                </button>

                {/* Interactive Hazard Crystal (clickable to test damage!) */}
                <button
                  type="button"
                  data-testid="scene-hazard-hitbox"
                  onClick={handleTriggerSceneDamage}
                  className="relative z-10 group cursor-pointer flex flex-col items-center gap-1"
                >
                  <div className="px-2.5 py-1 rounded-lg bg-[#FF6B6B] text-white text-[11px] font-extrabold shadow-sm group-hover:scale-105 transition-transform">
                    Нажми для проверки урона
                  </div>
                  <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-[#2A1B2E]/85 border-2 border-[#FF6B6B] flex items-center justify-center shadow-lg group-hover:bg-[#3E2036] transition-colors">
                    <ShieldAlert className="w-9 h-9 text-[#FF8878]" />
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
                data-testid="sandbox-trigger-player_damage"
                onClick={handleTriggerSceneDamage}
                className="min-h-[42px] px-4 py-2 rounded-xl bg-[#FFF3F1] hover:bg-[#FFE3DF] border border-[#E66B5B] text-xs sm:text-sm font-extrabold text-[#B23D2E] inline-flex items-center gap-2 cursor-pointer"
              >
                <ShieldAlert className="w-4 h-4" />
                <span>Проверить звук урона</span>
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
                    ...(prevL3.soundDamageSelected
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
