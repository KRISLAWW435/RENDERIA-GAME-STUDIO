import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  FolderOpen,
  HelpCircle,
  Music,
  Play,
  RefreshCw,
  Repeat,
  Sliders,
  Sparkles,
  Square,
  Upload,
  Volume2,
  VolumeX,
  Wand2,
} from 'lucide-react';
import {
  ATMOSPHERE_PRESETS,
  MUSIC_PRESETS,
  SFX_ALTERNATIVES,
  SFX_LABELS,
  SFX_LIBRARY_CATEGORIES,
  SFX_LIBRARY_CATALOG,
  type SfxLibraryCategoryId,
  studioAudio,
} from '../../../audio/audioEngine';
import {
  FLOW_MUSIC_GUIDE_STEPS,
  FLOW_MUSIC_MENTOR_SESSION_URL,
  FLOW_MUSIC_SUPPORT_URL,
  FLOW_MUSIC_URL,
} from '../../../data/flowMusicGuide';
import { saveAssetBlob } from '../../../storage/indexeddb';
import { saveCustomAssetToLibrary } from '../../../storage/profileAssetLibrary';
import { appendBuildEvent } from '../../../storage/projectFactory';
import {
  UNASSIGNED_PROFILE_ID,
  type AudioSubcategory,
  type Lesson3MusicIdeaState,
  type Project,
  type SfxEvent,
} from '../../../types/project';
import {
  formatAudioDuration,
  formatAudioSize,
  validateUploadedAudioFile,
} from '../../../utils/audioValidation';
import {
  MELEE_SOUND_PRESETS,
  resolveEffectiveHeroConfig,
} from '../../../utils/heroConfig';
import { soundFx } from '../../../utils/soundFx';
import {
  CUSTOM_SFX_IDEA_EXAMPLES,
  MUSIC_INSTRUMENT_OPTIONS,
  MUSIC_MOOD_OPTIONS,
  MUSIC_NUANCE_OPTIONS,
  MUSIC_STYLE_OPTIONS,
  MUSIC_TARGET_OPTIONS,
  MUSIC_TEMPO_OPTIONS,
  buildCustomSfxPrompt,
  buildMusicGenerationPrompt,
} from '../../../utils/soundPromptBuilder';
import { getMarkSpriteKey } from '../../../utils/spriteAssets';
import { SpriteImage } from '../../common/SpriteImage';
import { UnifiedAssetLibraryModal } from '../../library/UnifiedAssetLibraryModal';

interface Lesson3SoundStepProps {
  project: Project;
  onUpdateProject: (updater: (prev: Project) => Project) => void;
}

interface PendingAudioUpload {
  file: File;
  objectUrl: string;
  durationSec: number;
  mimeType: string;
  target: 'menu' | 'gameplay' | 'both' | SfxEvent | 'atmosphere';
  loopSmooth: boolean;
  loopWarning?: string;
}

const PROJECTILE_SOUND_PRESETS = [
  { id: 'shoot-laser', label: 'Лазер' },
  { id: 'shoot-magic', label: 'Магия' },
  { id: 'shoot-fire', label: 'Огонь' },
  { id: 'shoot-plasma', label: 'Импульс' },
  { id: 'shoot-whoosh', label: 'Свист' },
  { id: 'none', label: 'Без звука' },
] as const;

const BINDING_EVENTS_ORDER: SfxEvent[] = [
  'jump',
  'melee_attack',
  'shoot',
  'coin_collect',
  'collect',
  'player_damage',
  'enemy_hit',
  'enemy_defeat',
  'portal_open',
  'obstacle_hit',
  'level_complete',
  'victory',
  'game_over',
  'ui_click',
];

const DEFAULT_MUSIC_IDEA: Lesson3MusicIdeaState = {
  primaryMood: 'joyful',
  secondaryMood: 'none',
  style: 'adventure',
  customStyle: '',
  instruments: ['piano', 'drums', 'bells'],
  tempo: 'medium',
  nuance: 'cheerful',
  target: 'level',
  description: '',
  generatedPrompt: '',
  variantSeed: 0,
};

export function Lesson3SoundStep({
  project,
  onUpdateProject,
}: Lesson3SoundStepProps) {
  const audio = project.runnerGame.audio;
  const l3 = project.missions?.['mission-03']?.lesson3;
  const effGameplay = resolveEffectiveHeroConfig(project.runnerGame, 0);

  const musicUploadRef = useRef<HTMLInputElement>(null);
  const sfxReplaceUploadRef = useRef<HTMLInputElement>(null);
  const customDescriptionRef = useRef<HTMLTextAreaElement>(null);
  const createdUrlsRef = useRef<string[]>([]);

  const [musicIdea, setMusicIdea] = useState<Lesson3MusicIdeaState>(() => ({
    ...DEFAULT_MUSIC_IDEA,
    ...(l3?.soundMusicIdea || {}),
    instruments: l3?.soundMusicIdea?.instruments?.length
      ? l3.soundMusicIdea.instruments
      : DEFAULT_MUSIC_IDEA.instruments,
  }));
  const [uploadZoneTarget, setUploadZoneTarget] = useState<'gameplay' | 'menu' | 'both'>(
    'gameplay',
  );
  const [pendingUpload, setPendingUpload] = useState<PendingAudioUpload | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadNotice, setUploadNotice] = useState<string | null>(null);
  const [loopCheckStatus, setLoopCheckStatus] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<'music' | 'sfx' | null>(null);
  const [highlightDescription, setHighlightDescription] = useState(false);

  const [activeSfxCategory, setActiveSfxCategory] =
    useState<SfxLibraryCategoryId>('hero');
  const [customSfxIdea, setCustomSfxIdea] = useState('');
  const [sfxUploadTargetEvent, setSfxUploadTargetEvent] = useState<SfxEvent>('collect');
  const [previewPlayingMusicId, setPreviewPlayingMusicId] = useState<string | null>(null);
  const [sandboxBgPlaying, setSandboxBgPlaying] = useState(false);

  const [libraryOpen, setLibraryOpen] = useState(false);
  const [librarySubcategory, setLibrarySubcategory] = useState<AudioSubcategory>('music');
  const [libraryAttachTarget, setLibraryAttachTarget] = useState<
    'gameplay' | 'menu' | 'atmosphere' | SfxEvent
  >('gameplay');

  useEffect(() => {
    const urls = createdUrlsRef.current;
    return () => {
      studioAudio.stopMusic();
      studioAudio.stopAtmosphere();
      urls.forEach((u) => URL.revokeObjectURL(u));
    };
  }, []);

  const musicPromptText = useMemo(
    () =>
      buildMusicGenerationPrompt({
        primaryMood: musicIdea.primaryMood,
        secondaryMood: musicIdea.secondaryMood,
        style: musicIdea.style,
        customStyle: musicIdea.customStyle,
        instruments: musicIdea.instruments,
        tempo: musicIdea.tempo,
        nuance: musicIdea.nuance,
        target: musicIdea.target,
        description: musicIdea.description,
        worldName: project.gameBrief.world,
        variantSeed: musicIdea.variantSeed,
      }),
    [musicIdea, project.gameBrief.world],
  );
  const customSfxPromptText = useMemo(
    () => buildCustomSfxPrompt(customSfxIdea),
    [customSfxIdea],
  );

  const assignedEvents = useMemo(() => {
    const list = new Set<string>(l3?.soundAssignedEvents || []);
    // Also recognize configured non-empty presets if user tweaked them
    for (const evt of BINDING_EVENTS_ORDER) {
      if (audio.sfxPresets?.[evt]?.startsWith('blob:')) {
        list.add(evt);
      }
    }
    if (effGameplay.meleeSoundPreset) list.add('melee_attack');
    if (effGameplay.projectileSoundPreset) list.add('shoot');
    return Array.from(list);
  }, [l3?.soundAssignedEvents, audio.sfxPresets, effGameplay]);

  const musicTaskDone = Boolean(
    audio.gameplayMusicId?.startsWith('blob:') ||
      l3?.soundMusicIdea ||
      l3?.soundSkippedMusic ||
      l3?.soundDesignConfigured,
  );
  const sfxTaskDone = assignedEvents.length >= 3;
  const sandboxTaskDone = Boolean(l3?.soundTestedInSandbox);

  const updateLesson3Sound = (
    patch: Partial<NonNullable<typeof l3>>,
    nextAudio?: typeof audio,
    eventTitle?: string,
    eventDetail?: string,
  ) => {
    onUpdateProject((prev) => {
      const m3 = prev.missions['mission-03'] ?? {
        missionId: 'mission-03',
        status: 'in_progress' as const,
        steps: {},
      };
      const nextL3 = {
        ...(m3.lesson3 || {}),
        ...patch,
      };
      const resolvedAudio = nextAudio || prev.runnerGame.audio;
      const assignedCount = (nextL3.soundAssignedEvents || []).length;
      const ready = Boolean(
        (resolvedAudio.gameplayMusicId?.startsWith('blob:') ||
          nextL3.soundMusicIdea ||
          nextL3.soundSkippedMusic ||
          nextL3.soundDesignConfigured) &&
          assignedCount >= 3 &&
          nextL3.soundTestedInSandbox,
      );
      if (ready) {
        nextL3.soundDesignConfigured = true;
      }

      return {
        ...prev,
        runnerGame: {
          ...prev.runnerGame,
          audio: resolvedAudio,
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

  const commitMusicIdea = (updater: (prev: Lesson3MusicIdeaState) => Lesson3MusicIdeaState) => {
    setMusicIdea((prev) => {
      const next = updater(prev);
      const nextPrompt = buildMusicGenerationPrompt({
        primaryMood: next.primaryMood,
        secondaryMood: next.secondaryMood,
        style: next.style,
        customStyle: next.customStyle,
        instruments: next.instruments,
        tempo: next.tempo,
        nuance: next.nuance,
        target: next.target,
        description: next.description,
        worldName: project.gameBrief.world,
        variantSeed: next.variantSeed,
      });
      const withPrompt = { ...next, generatedPrompt: nextPrompt };
      updateLesson3Sound({ soundMusicIdea: withPrompt });
      return withPrompt;
    });
  };

  const handleCopyPrompt = async (kind: 'music' | 'sfx', text: string) => {
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      }
      soundFx.playSuccess();
      setCopiedKey(kind);
      if (kind === 'music') {
        updateLesson3Sound({ soundMusicIdea: musicIdea });
      }
      window.setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      setCopiedKey(kind);
      window.setTimeout(() => setCopiedKey(null), 2000);
    }
  };

  const handleAudioPatch = (
    patch: Partial<typeof audio>,
    eventTitle?: string,
    eventDetail?: string,
    extraL3?: Partial<NonNullable<typeof l3>>,
  ) => {
    const nextAudio = { ...audio, ...patch };
    studioAudio.updateConfig(nextAudio);
    updateLesson3Sound(
      {
        soundMusicIdea: musicIdea,
        ...(extraL3 || {}),
      },
      nextAudio,
      eventTitle,
      eventDetail,
    );
  };

  const handleSelectSfxForEvent = (evt: SfxEvent, presetId: string, recordCustomUrl?: Record<string, string>) => {
    studioAudio.updateConfig(
      {
        ...audio,
        enabled: true,
        sfxPresets: { ...audio.sfxPresets, [evt]: presetId },
      },
      recordCustomUrl,
    );
    studioAudio.playSfx(evt, presetId);

    const nextAssigned = Array.from(new Set([...(l3?.soundAssignedEvents || []), evt]));
    onUpdateProject((prev) => {
      const m3 = prev.missions['mission-03'] ?? {
        missionId: 'mission-03',
        status: 'in_progress' as const,
        steps: {},
      };
      const nextAudio = {
        ...prev.runnerGame.audio,
        sfxPresets: {
          ...prev.runnerGame.audio.sfxPresets,
          [evt]: presetId,
        },
      };
      const isMelee = evt === 'melee_attack';
      const isShoot = evt === 'shoot';
      const baseGp = resolveEffectiveHeroConfig(prev.runnerGame, 0);
      return {
        ...prev,
        runnerGame: {
          ...prev.runnerGame,
          audio: nextAudio,
          character:
            isMelee || isShoot
              ? {
                  ...prev.runnerGame.character,
                  gameplay: {
                    ...baseGp,
                    ...(isMelee ? { meleeSoundPreset: presetId } : {}),
                    ...(isShoot ? { projectileSoundPreset: presetId } : {}),
                  },
                }
              : prev.runnerGame.character,
        },
        missions: {
          ...prev.missions,
          'mission-03': {
            ...m3,
            lesson3: {
              ...(m3.lesson3 || {}),
              soundAssignedEvents: nextAssigned,
            },
          },
        },
      };
    });
  };

  const handleAutoAssignRecommendedSfx = () => {
    soundFx.playSuccess();
    const defaults: Partial<Record<SfxEvent, string>> = {
      jump: audio.sfxPresets.jump || 'jump-boing',
      coin_collect: audio.sfxPresets.coin_collect || 'coin-sparkle',
      collect: audio.sfxPresets.collect || 'collect-crystal',
      player_damage: audio.sfxPresets.player_damage || 'damage-crunch',
      enemy_defeat: audio.sfxPresets.enemy_defeat || 'enemy-pop',
      portal_open: audio.sfxPresets.portal_open || 'portal-whoosh',
    };
    const nextAssigned: SfxEvent[] = Array.from(
      new Set<SfxEvent>([
        ...(l3?.soundAssignedEvents || []),
        'jump',
        'coin_collect',
        'collect',
        'player_damage',
        'enemy_defeat',
        'portal_open',
      ]),
    );
    handleAudioPatch(
      {
        sfxPresets: {
          ...audio.sfxPresets,
          ...defaults,
        },
      },
      'Назначены звуки событий',
      'Подключены рекомендуемые звуки для прыжка, сбора, урона, врагов и портала.',
      { soundAssignedEvents: nextAssigned },
    );
  };

  const handlePickMusicFile = async (file: File) => {
    setUploadError(null);
    setUploadNotice(null);
    setLoopCheckStatus(null);
    const val = await validateUploadedAudioFile(file);
    if (!val.valid) {
      soundFx.playError();
      setUploadError(val.error || 'Не удалось проверить аудиофайл.');
      return;
    }
    const objUrl = URL.createObjectURL(file);
    createdUrlsRef.current.push(objUrl);

    if (pendingUpload?.objectUrl) {
      URL.revokeObjectURL(pendingUpload.objectUrl);
    }
    setPendingUpload({
      file,
      objectUrl: objUrl,
      durationSec: val.durationSec,
      mimeType: val.mimeType,
      target: uploadZoneTarget,
      loopSmooth: val.loopSmooth,
      loopWarning: val.loopWarning,
    });
  };

  const handleCommitPendingMusic = async () => {
    if (!pendingUpload) return;
    const { file, objectUrl, durationSec, mimeType, target } = pendingUpload;
    const assetId = `audio-${Date.now()}`;
    await saveAssetBlob(project.projectId, assetId, file, file.name);
    const ref = `blob:${assetId}`;

    // Also save to current student's profile audio library
    if (project.ownerProfileId && project.ownerProfileId !== UNASSIGNED_PROFILE_ID) {
      await saveCustomAssetToLibrary({
        ownerProfileId: project.ownerProfileId,
        category: 'audio',
        title: file.name.replace(/\.[^.]+$/, '') || 'Музыка игры',
        tags: ['урок 3', 'музыка', 'flow music'],
        purpose: 'audio',
        materialRole: 'audio',
        blob: file,
        fileName: file.name,
        source: 'lesson3-wizard',
        audioSubcategory: 'music',
        audioDurationSec: durationSec,
        audioTargetRole:
          target === 'menu'
            ? 'Музыка главного меню'
            : target === 'both'
              ? 'Музыка меню и уровней'
              : 'Основная музыка уровня',
      }).catch(() => {});
    }

    onUpdateProject((prev) => {
      const m3 = prev.missions['mission-03'] ?? {
        missionId: 'mission-03',
        status: 'in_progress' as const,
        steps: {},
      };
      const nextAudio = {
        ...prev.runnerGame.audio,
        menuMusicId:
          target === 'menu' || target === 'both'
            ? ref
            : prev.runnerGame.audio.menuMusicId,
        gameplayMusicId:
          target === 'gameplay' || target === 'both'
            ? ref
            : prev.runnerGame.audio.gameplayMusicId,
        customAudioMeta: {
          ...(prev.runnerGame.audio.customAudioMeta || {}),
          [ref]: {
            fileName: file.name,
            title: file.name.replace(/\.[^.]+$/, ''),
            sourceService: 'Flow Music / Авторский трек',
            createdAt: new Date().toISOString(),
            durationSec,
            mimeType,
            category: 'music' as const,
            targetRole:
              target === 'menu'
                ? 'Музыка меню'
                : target === 'both'
                  ? 'Меню и уровни'
                  : 'Музыка уровней',
            loopSmoothChecked: pendingUpload.loopSmooth,
          },
        },
      };
      studioAudio.updateConfig(nextAudio, { [ref]: objectUrl });
      return {
        ...prev,
        assets: [
          {
            assetId,
            fileName: file.name,
            mimeType,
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
            lesson3: {
              ...(m3.lesson3 || {}),
              soundMusicIdea: musicIdea,
              soundSkippedMusic: false,
            },
          },
        },
        buildEvents: appendBuildEvent(
          prev.buildEvents,
          'Добавлена музыка для игры',
          `Трек «${file.name}» подключён в проекте.`,
        ),
      };
    });

    soundFx.playSuccess();
    setUploadNotice(`Трек «${file.name}» (${formatAudioDuration(durationSec)}) подключён к игре!`);
    setPendingUpload(null);
  };

  const handleUploadCustomSfxForEvent = async (file: File, evt: SfxEvent) => {
    setUploadError(null);
    const val = await validateUploadedAudioFile(file);
    if (!val.valid) {
      soundFx.playError();
      setUploadError(val.error || 'Не удалось проверить аудиофайл.');
      return;
    }
    const assetId = `sfx-${Date.now()}`;
    await saveAssetBlob(project.projectId, assetId, file, file.name);
    const ref = `blob:${assetId}`;
    const objUrl = URL.createObjectURL(file);
    createdUrlsRef.current.push(objUrl);

    if (project.ownerProfileId && project.ownerProfileId !== UNASSIGNED_PROFILE_ID) {
      await saveCustomAssetToLibrary({
        ownerProfileId: project.ownerProfileId,
        category: 'audio',
        title: `${SFX_LABELS[evt]} (${file.name.replace(/\.[^.]+$/, '')})`,
        tags: ['урок 3', 'эффект', SFX_LABELS[evt].toLowerCase()],
        purpose: 'audio',
        materialRole: 'audio',
        blob: file,
        fileName: file.name,
        source: 'lesson3-wizard',
        audioSubcategory: 'sfx',
        audioDurationSec: val.durationSec,
        audioTargetRole: SFX_LABELS[evt],
      }).catch(() => {});
    }

    onUpdateProject((prev) => {
      const m3 = prev.missions['mission-03'] ?? {
        missionId: 'mission-03',
        status: 'in_progress' as const,
        steps: {},
      };
      const baseGp = resolveEffectiveHeroConfig(prev.runnerGame, 0);
      const nextAssigned = Array.from(
        new Set([...(m3.lesson3?.soundAssignedEvents || []), evt]),
      );
      const nextAudio = {
        ...prev.runnerGame.audio,
        sfxPresets: {
          ...prev.runnerGame.audio.sfxPresets,
          [evt]: ref,
        },
        customAudioMeta: {
          ...(prev.runnerGame.audio.customAudioMeta || {}),
          [ref]: {
            fileName: file.name,
            title: file.name.replace(/\.[^.]+$/, ''),
            sourceService: 'Загруженный звук',
            createdAt: new Date().toISOString(),
            durationSec: val.durationSec,
            mimeType: val.mimeType,
            category: 'sfx' as const,
            targetRole: SFX_LABELS[evt],
          },
        },
      };
      studioAudio.updateConfig(nextAudio, { [ref]: objUrl });
      studioAudio.playSfx(evt, ref);
      return {
        ...prev,
        assets: [
          {
            assetId,
            fileName: file.name,
            mimeType: val.mimeType,
            size: file.size,
            purpose: 'audio',
            label: `${SFX_LABELS[evt]}: ${file.name}`,
            createdAt: new Date().toISOString(),
          },
          ...prev.assets,
        ],
        runnerGame: {
          ...prev.runnerGame,
          audio: nextAudio,
          character:
            evt === 'melee_attack' || evt === 'shoot'
              ? {
                  ...prev.runnerGame.character,
                  gameplay: {
                    ...baseGp,
                    ...(evt === 'melee_attack' ? { meleeSoundPreset: ref } : {}),
                    ...(evt === 'shoot' ? { projectileSoundPreset: ref } : {}),
                  },
                }
              : prev.runnerGame.character,
        },
        missions: {
          ...prev.missions,
          'mission-03': {
            ...m3,
            lesson3: {
              ...(m3.lesson3 || {}),
              soundAssignedEvents: nextAssigned,
            },
          },
        },
      };
    });
    soundFx.playSuccess();
    setUploadNotice(`Для события «${SFX_LABELS[evt]}» загружен свой звук «${file.name}»!`);
  };

  const handleTestLoopSmoothness = async () => {
    const activeTrackId = audio.gameplayMusicId || 'adventure';
    studioAudio.updateConfig({
      ...audio,
      enabled: true,
      musicLoop: true,
    });
    studioAudio.previewMusicLoopSeam(activeTrackId);
    if (activeTrackId.startsWith('blob:')) {
      const meta = audio.customAudioMeta?.[activeTrackId];
      if (meta?.loopSmoothChecked === false) {
        setLoopCheckStatus(
          'На стыке повтора заметен перепад громкости или пауза — при желании можно загрузить другой фрагмент или оставить как есть.',
        );
      } else {
        setLoopCheckStatus(
          'Проигран конец трека с переходом на начало — проверь, плавно ли звучит повтор!',
        );
      }
      setTimeout(() => {
        studioAudio.stopMusic();
      }, 4800);
    } else {
      setPreviewPlayingMusicId(activeTrackId);
      setLoopCheckStatus('Встроенная мелодия звучит непрерывным ровным циклом.');
    }
  };

  const handleSandboxTrigger = (evt: SfxEvent, label: string) => {
    studioAudio.updateConfig({ ...audio, enabled: true });
    studioAudio.playSfx(evt);
    updateLesson3Sound(
      { soundTestedInSandbox: true },
      undefined,
      'Проверен звук игры',
      `Сработало тестовое событие: «${label}».`,
    );
  };

  const toggleSandboxMusicAndAtmo = () => {
    if (sandboxBgPlaying) {
      studioAudio.stopMusic();
      studioAudio.stopAtmosphere();
      setSandboxBgPlaying(false);
    } else {
      studioAudio.updateConfig({ ...audio, enabled: true });
      studioAudio.startMusic(audio.gameplayMusicId || 'adventure');
      if (audio.atmosphereId && audio.atmosphereId !== 'none') {
        studioAudio.startAtmosphere(audio.atmosphereId);
      }
      setSandboxBgPlaying(true);
      updateLesson3Sound({ soundTestedInSandbox: true });
    }
  };

  const customMusicTracks = Object.entries(audio.customAudioMeta || {}).filter(
    ([, meta]) => !meta?.category || meta.category === 'music',
  );
  const customSfxOptions = Object.entries(audio.customAudioMeta || {}).filter(
    ([, meta]) => meta?.category === 'sfx',
  );
  const currentCatalogItems = SFX_LIBRARY_CATALOG.filter(
    (entry) => entry.category === activeSfxCategory,
  );

  const selectedStyleObj = MUSIC_STYLE_OPTIONS.find((s) => s.id === musicIdea.style);

  return (
    <div data-testid="lesson3-sound-step" className="space-y-6">
      {/* Intro Banner + Always-open "Why this matters" + Mark's 3 tasks */}
      <section className="rounded-3xl border-2 border-[#20B5A7]/40 bg-gradient-to-br from-[#EAF8F6] via-white to-[#F6F3FD] p-5 sm:p-6 space-y-5 shadow-xs">
        <div className="flex flex-col sm:flex-row items-center sm:items-start gap-4">
          <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-2xl bg-white border border-[#DFE9E7] overflow-hidden shrink-0 flex items-end justify-center shadow-xs">
            <SpriteImage
              spriteKey={getMarkSpriteKey('welcome')}
              alt="Марк рассказывает про звуковой дизайн"
              className="w-full h-full object-contain object-bottom"
            />
          </div>
          <div className="flex-1 space-y-2 text-center sm:text-left">
            <div className="text-xs font-extrabold uppercase tracking-wider text-[#168E86]">
              Мастерская звука · Урок 3
            </div>
            <h2 className="font-display font-extrabold text-2xl sm:text-3xl text-[#263D45] leading-snug">
              Создай звуковой мир своей игры!
            </h2>
            <p className="text-sm text-[#263D45] leading-relaxed">
              Игры запоминаются не только красивой графикой. Музыка создаёт настроение, а звуки помогают понять, что происходит. Давай придумаем музыку для твоего мира и подберём звуки для героя, бонусов и противников!
            </p>
          </div>
        </div>

        {/* Always-open "Почему это важно?" */}
        <div
          data-testid="lesson3-sound-why-matters"
          className="rounded-2xl bg-white border border-[#DFE9E7] p-4 space-y-1.5"
        >
          <div className="text-xs font-extrabold text-[#6E52B8] flex items-center gap-1.5">
            <Sparkles className="w-4 h-4 shrink-0" />
            <span>Почему это важно?</span>
          </div>
          <p className="text-xs sm:text-sm text-[#355059] leading-relaxed">
            Представь игру без звука. Игрок собирает монету, получает удар, побеждает врага — но ничего не слышит. Звуковой дизайн помогает сделать каждое действие более выразительным.
          </p>
        </div>

        {/* Mark's 3-Task Progress */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
          {[
            {
              num: 1,
              title: 'Придумать музыкальную тему',
              sub: audio.gameplayMusicId?.startsWith('blob:')
                ? 'Свой трек подключён'
                : l3?.soundSkippedMusic
                  ? 'Выбран быстрый старт / встроенная тема'
                  : 'Идея и тема готовы',
              done: musicTaskDone,
            },
            {
              num: 2,
              title: 'Подобрать звуки для игровых действий',
              sub: `Назначено событий: ${assignedEvents.length} (минимум 3)`,
              done: sfxTaskDone,
            },
            {
              num: 3,
              title: 'Проверить звуковое оформление в игре',
              sub: sandboxTaskDone
                ? 'Звучание проверено в тесте'
                : 'Нажми кнопки в разделе проверки ниже',
              done: sandboxTaskDone,
            },
          ].map((task) => (
            <div
              key={task.num}
              className={`rounded-2xl border p-3.5 flex items-start gap-2.5 transition-colors ${
                task.done
                  ? 'bg-[#EAF8F6] border-[#20B5A7]/50 text-[#116E67]'
                  : 'bg-white border-[#DFE9E7] text-[#263D45]'
              }`}
            >
              <div
                className={`w-6 h-6 rounded-full text-xs font-extrabold flex items-center justify-center shrink-0 mt-0.5 ${
                  task.done
                    ? 'bg-[#20B5A7] text-white'
                    : 'bg-[#F4F8F7] text-[#4C656C] border border-[#D4E6E3]'
                }`}
              >
                {task.done ? <Check className="w-3.5 h-3.5" /> : task.num}
              </div>
              <div className="min-w-0">
                <div className="text-xs font-extrabold leading-snug">{task.title}</div>
                <div className="text-[11px] opacity-80 mt-0.5">{task.sub}</div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* PART 1: Music Idea Constructor */}
      <section
        data-testid="lesson3-music-constructor"
        className="rounded-3xl border border-[#DFE9E7] bg-white p-5 sm:p-6 space-y-5"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="text-xs font-extrabold uppercase tracking-wider text-[#6E52B8]">
              Часть 1 · Идея музыки
            </div>
            <h3 className="font-display font-extrabold text-xl text-[#263D45]">
              Как будет звучать твоя игра?
            </h3>
            <p className="text-xs text-[#597278] mt-1">
              Сначала придумай настроение и инструменты, а конструктор соберёт понятный промпт для создания собственной музыки.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              soundFx.playClick();
              updateLesson3Sound({ soundSkippedMusic: true });
            }}
            className="min-h-[36px] px-3 py-1.5 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] hover:border-[#20B5A7] text-xs font-bold text-[#4C656C] cursor-pointer"
          >
            {l3?.soundSkippedMusic
              ? 'Используем готовый старт ✓'
              : 'Пропустить создание музыки пока'}
          </button>
        </div>

        {/* 4.1 Mood */}
        <div className="space-y-2.5">
          <div className="text-xs font-extrabold text-[#263D45]">
            1. Выбери настроение музыки
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
            {MUSIC_MOOD_OPTIONS.map((mood) => {
              const active = musicIdea.primaryMood === mood.id;
              return (
                <button
                  key={mood.id}
                  type="button"
                  data-testid={`music-mood-${mood.id}`}
                  onClick={() => {
                    soundFx.playClick();
                    commitMusicIdea((p) => ({ ...p, primaryMood: mood.id }));
                  }}
                  className={`px-3 py-2.5 rounded-xl border text-left transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#EAF8F6] border-[#20B5A7] text-[#116E67] ring-1 ring-[#20B5A7]/30'
                      : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#263D45] hover:border-[#20B5A7]'
                  }`}
                >
                  <div className="text-xs font-extrabold leading-snug">{mood.label}</div>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <span className="text-[11px] font-bold text-[#597278]">
              Дополнительный оттенок настроения (по желанию):
            </span>
            <select
              aria-label="Дополнительное настроение музыки"
              value={musicIdea.secondaryMood || 'none'}
              onChange={(e) =>
                commitMusicIdea((p) => ({ ...p, secondaryMood: e.target.value }))
              }
              className="min-h-[34px] px-2.5 py-1 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] text-xs font-bold text-[#263D45]"
            >
              <option value="none">Без дополнительного оттенка</option>
              {MUSIC_MOOD_OPTIONS.filter((m) => m.id !== musicIdea.primaryMood).map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* 4.2 Style */}
        <div className="space-y-2 pt-2 border-t border-[#EDF3F2]">
          <div className="text-xs font-extrabold text-[#263D45]">
            2. Стиль музыки
          </div>
          <div className="flex flex-wrap gap-2">
            {MUSIC_STYLE_OPTIONS.map((styleOpt) => {
              const active = musicIdea.style === styleOpt.id;
              return (
                <button
                  key={styleOpt.id}
                  type="button"
                  data-testid={`music-style-${styleOpt.id}`}
                  onClick={() => {
                    soundFx.playClick();
                    commitMusicIdea((p) => ({ ...p, style: styleOpt.id }));
                  }}
                  className={`min-h-[36px] px-3 py-1.5 rounded-xl border text-xs font-bold cursor-pointer transition-colors ${
                    active
                      ? 'bg-[#6E52B8] border-[#6E52B8] text-white'
                      : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#263D45] hover:border-[#6E52B8]'
                  }`}
                >
                  {styleOpt.label}
                </button>
              );
            })}
          </div>
          {selectedStyleObj?.id === 'custom' && (
            <input
              type="text"
              value={musicIdea.customStyle || ''}
              onChange={(e) =>
                commitMusicIdea((p) => ({ ...p, customStyle: e.target.value }))
              }
              placeholder="Напиши свой стиль: например, музыка пиратского острова или зимняя сказка"
              className="w-full min-h-[40px] px-3.5 py-2 rounded-xl border border-[#9679DD]/50 bg-[#FAF8FE] text-xs font-semibold text-[#263D45]"
            />
          )}
        </div>

        {/* 4.3 Instruments */}
        <div className="space-y-2 pt-2 border-t border-[#EDF3F2]">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-extrabold text-[#263D45]">
              3. Инструменты (можно выбрать несколько)
            </span>
            <span className="text-[11px] text-[#597278]">
              Выбрано: {musicIdea.instruments.length}
            </span>
          </div>
          <div className="flex flex-wrap gap-2">
            {MUSIC_INSTRUMENT_OPTIONS.map((inst) => {
              const selected = musicIdea.instruments.includes(inst.id);
              return (
                <button
                  key={inst.id}
                  type="button"
                  data-testid={`music-instrument-${inst.id}`}
                  onClick={() => {
                    soundFx.playClick();
                    commitMusicIdea((p) => {
                      const next = p.instruments.includes(inst.id)
                        ? p.instruments.filter((x) => x !== inst.id)
                        : [...p.instruments, inst.id];
                      return { ...p, instruments: next };
                    });
                  }}
                  className={`min-h-[34px] px-3 py-1 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                    selected
                      ? 'bg-[#EAF8F6] border-[#20B5A7] text-[#116E67]'
                      : 'bg-white border-[#DFE9E7] text-[#355059] hover:border-[#20B5A7]'
                  }`}
                >
                  {selected && <Check className="w-3.5 h-3.5" />}
                  <span>{inst.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* 4.4 Tempo & Nuance + 4.5 Target */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-[#EDF3F2]">
          <div className="space-y-2.5">
            <div className="text-xs font-extrabold text-[#263D45]">
              4. Темп и характер звучания
            </div>
            <div className="flex flex-wrap gap-1.5">
              {MUSIC_TEMPO_OPTIONS.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    soundFx.playClick();
                    commitMusicIdea((p) => ({ ...p, tempo: t.id }));
                  }}
                  className={`min-h-[34px] px-3 py-1 rounded-xl border text-xs font-bold cursor-pointer ${
                    musicIdea.tempo === t.id
                      ? 'bg-[#20B5A7] border-[#20B5A7] text-white'
                      : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#263D45]'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {MUSIC_NUANCE_OPTIONS.map((n) => (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => {
                    soundFx.playClick();
                    commitMusicIdea((p) => ({ ...p, nuance: n.id }));
                  }}
                  className={`min-h-[32px] px-2.5 py-1 rounded-lg border text-[11px] font-bold cursor-pointer ${
                    musicIdea.nuance === n.id
                      ? 'bg-[#FFF3E0] border-[#D99B16] text-[#6E5109]'
                      : 'bg-white border-[#DFE9E7] text-[#597278]'
                  }`}
                >
                  {n.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2.5">
            <div className="text-xs font-extrabold text-[#263D45]">
              5. Для какого момента нужна музыка?
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              {MUSIC_TARGET_OPTIONS.map((tgt) => (
                <button
                  key={tgt.id}
                  type="button"
                  onClick={() => {
                    soundFx.playClick();
                    commitMusicIdea((p) => ({ ...p, target: tgt.id }));
                  }}
                  className={`min-h-[36px] px-3 py-1.5 rounded-xl border text-xs font-bold text-left cursor-pointer ${
                    musicIdea.target === tgt.id
                      ? 'bg-[#EAF8F6] border-[#20B5A7] text-[#116E67]'
                      : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#263D45]'
                  }`}
                >
                  {tgt.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* 4.6 Child's Custom Description */}
        <div
          className={`p-4 rounded-2xl border space-y-2 transition-colors ${
            highlightDescription
              ? 'bg-[#FFFDF4] border-[#F3C54A] ring-2 ring-[#F3C54A]/40'
              : 'bg-[#F8FBFA] border-[#DFE9E7]'
          }`}
        >
          <label className="block text-xs font-extrabold text-[#263D45]">
            6. А какую музыку ты представляешь?
          </label>
          <p className="text-[11px] text-[#597278]">
            Напиши своими словами, что игрок должен почувствовать, когда услышит эту музыку.
          </p>
          <textarea
            ref={customDescriptionRef}
            rows={2}
            data-testid="music-custom-description"
            value={musicIdea.description}
            onChange={(e) => {
              setHighlightDescription(false);
              commitMusicIdea((p) => ({ ...p, description: e.target.value }));
            }}
            placeholder="Например: герой бежит по светлому лесу утром, чувствуется лёгкость и радость открытия"
            className="w-full px-3.5 py-2 rounded-xl border border-[#D4E6E3] bg-white text-xs sm:text-sm text-[#263D45] focus:outline-none focus:border-[#20B5A7]"
          />
        </div>

        {/* Auto-Generated Music Prompt Result */}
        <div className="p-4 rounded-2xl bg-[#1B2A32] text-white space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs font-extrabold text-[#7CE0D3] inline-flex items-center gap-1.5">
              <Wand2 className="w-4 h-4" />
              <span>Готовый промпт для генерации музыки</span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                data-testid="copy-music-prompt-btn"
                onClick={() => void handleCopyPrompt('music', musicPromptText)}
                className="min-h-[34px] px-3 py-1 rounded-xl bg-[#20B5A7] hover:bg-[#19998D] text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
              >
                {copiedKey === 'music' ? (
                  <Check className="w-3.5 h-3.5" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                <span>
                  {copiedKey === 'music' ? 'Скопировано!' : 'Скопировать промпт'}
                </span>
              </button>
              <button
                type="button"
                data-testid="reroll-music-prompt-btn"
                onClick={() => {
                  soundFx.playClick();
                  commitMusicIdea((p) => ({
                    ...p,
                    variantSeed: (p.variantSeed || 0) + 1,
                  }));
                }}
                className="min-h-[34px] px-3 py-1 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Составить другой вариант</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setHighlightDescription(true);
                  customDescriptionRef.current?.focus();
                }}
                className="min-h-[34px] px-3 py-1 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold cursor-pointer"
              >
                Изменить описание
              </button>
            </div>
          </div>

          <p
            data-testid="generated-music-prompt"
            className="text-xs sm:text-sm leading-relaxed text-[#E2EEF0] bg-white/5 rounded-xl p-3 border border-white/10 select-all"
          >
            {musicPromptText}
          </p>
        </div>
      </section>

      {/* PART 2: Flow Music + MP3/WAV Import + Loop Check + Studio Presets */}
      <section
        data-testid="lesson3-flow-music-section"
        className="rounded-3xl border border-[#DFE9E7] bg-white p-5 sm:p-6 space-y-5"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="text-xs font-extrabold uppercase tracking-wider text-[#168E86]">
              Часть 2 · Создание и подключение музыки
            </div>
            <h3 className="font-display font-extrabold text-xl text-[#263D45]">
              Создай музыку в Google Flow Music и добавь её в игру
            </h3>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <a
              href={FLOW_MUSIC_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[38px] px-3.5 py-2 rounded-xl bg-[#6E52B8] hover:bg-[#5B40A0] text-white text-xs font-extrabold inline-flex items-center gap-1.5"
            >
              <span>Открыть Google Flow Music</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
            <a
              href={FLOW_MUSIC_MENTOR_SESSION_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[38px] px-3 py-2 rounded-xl bg-[#F5F2FC] border border-[#9679DD]/50 text-[#6E52B8] text-xs font-bold inline-flex items-center gap-1.5"
            >
              <span>Сессия наставника</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
            <a
              href={FLOW_MUSIC_SUPPORT_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[38px] px-3 py-2 rounded-xl bg-[#F8FBFA] border border-[#DFE9E7] text-[#355059] text-xs font-bold inline-flex items-center gap-1.5"
            >
              <HelpCircle className="w-3.5 h-3.5 text-[#168E86]" />
              <span>Справка Google</span>
            </a>
          </div>
        </div>

        {/* 6-step Guide */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {FLOW_MUSIC_GUIDE_STEPS.map((st) => (
            <div
              key={st.stepNumber}
              className="p-3 rounded-2xl bg-[#F8FBFA] border border-[#DFE9E7] space-y-1"
            >
              <div className="flex items-center gap-2">
                <span className="w-5 h-5 rounded-full bg-[#20B5A7] text-white text-[11px] font-extrabold inline-flex items-center justify-center shrink-0">
                  {st.stepNumber}
                </span>
                <span className="text-xs font-extrabold text-[#263D45]">{st.title}</span>
              </div>
              <p className="text-[11px] text-[#597278] leading-snug">{st.description}</p>
            </div>
          ))}
        </div>

        {/* Upload MP3/WAV + Target Zone + Library */}
        <div className="p-4 rounded-2xl bg-[#F4F8F7] border border-[#DFE9E7] space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-0.5">
              <div className="text-xs font-extrabold text-[#263D45]">
                Загрузи готовый музыкальный файл (MP3 или WAV)
              </div>
              <div className="text-[11px] text-[#597278]">
                Куда поставить музыку? Можно выбрать уровни, меню или обе зоны сразу.
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex rounded-xl border border-[#D4E6E3] bg-white p-0.5 text-[11px] font-bold">
                {(
                  [
                    { id: 'gameplay', label: 'На уровни' },
                    { id: 'menu', label: 'На меню' },
                    { id: 'both', label: 'Меню + уровни' },
                  ] as const
                ).map((z) => (
                  <button
                    key={z.id}
                    type="button"
                    onClick={() => setUploadZoneTarget(z.id)}
                    className={`px-2.5 py-1 rounded-lg cursor-pointer ${
                      uploadZoneTarget === z.id
                        ? 'bg-[#20B5A7] text-white'
                        : 'text-[#597278]'
                    }`}
                  >
                    {z.label}
                  </button>
                ))}
              </div>

              <input
                ref={musicUploadRef}
                type="file"
                accept=".mp3,.wav,audio/mpeg,audio/wav"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  e.currentTarget.value = '';
                  if (f) void handlePickMusicFile(f);
                }}
              />
              <button
                type="button"
                data-testid="upload-music-btn"
                onClick={() => musicUploadRef.current?.click()}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-[#20B5A7] hover:bg-[#168E86] text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Upload className="w-4 h-4" />
                <span>Загрузить MP3 / WAV</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setLibrarySubcategory('music');
                  setLibraryAttachTarget('gameplay');
                  setLibraryOpen(true);
                }}
                className="min-h-[40px] px-3.5 py-2 rounded-xl bg-white border border-[#D4E6E3] hover:border-[#20B5A7] text-xs font-bold text-[#263D45] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <FolderOpen className="w-4 h-4 text-[#168E86]" />
                <span>Из библиотеки</span>
              </button>
            </div>
          </div>

          {uploadError && (
            <div className="p-3 rounded-xl bg-[#FFF3EF] border border-[#F28C69] text-xs font-bold text-[#B54325] flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{uploadError}</span>
            </div>
          )}

          {uploadNotice && (
            <div className="p-3 rounded-xl bg-[#EAF8F6] border border-[#20B5A7]/50 text-xs font-bold text-[#116E67] flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{uploadNotice}</span>
            </div>
          )}

          {/* Pending Music Review Card (before applying to engine) */}
          {pendingUpload && (
            <div
              data-testid="pending-music-preview-card"
              className="p-4 rounded-2xl bg-white border-2 border-[#6E52B8]/50 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-extrabold text-[#6E52B8]">
                    Трек загружен! Послушай перед добавлением в игру:
                  </div>
                  <div className="text-sm font-extrabold text-[#263D45] mt-0.5">
                    {pendingUpload.file.name} · {formatAudioDuration(pendingUpload.durationSec)} ·{' '}
                    {formatAudioSize(pendingUpload.file.size)}
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    data-testid="commit-pending-music-btn"
                    onClick={() => void handleCommitPendingMusic()}
                    className="min-h-[38px] px-4 py-1.5 rounded-xl bg-[#20B5A7] hover:bg-[#168E86] text-white text-xs font-extrabold cursor-pointer"
                  >
                    Использовать в игре
                  </button>
                  <button
                    type="button"
                    onClick={() => musicUploadRef.current?.click()}
                    className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#F4F8F7] border border-[#DFE9E7] text-xs font-bold text-[#355059] cursor-pointer"
                  >
                    Заменить
                  </button>
                </div>
              </div>

              <audio controls src={pendingUpload.objectUrl} className="w-full h-9" />

              {!pendingUpload.loopSmooth && pendingUpload.loopWarning && (
                <div className="p-2.5 rounded-xl bg-[#FFF9E8] border border-[#F3C54A] text-[11px] font-bold text-[#6E5109] flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-[#D99B16]" />
                  <span>{pendingUpload.loopWarning}</span>
                </div>
              )}
            </div>
          )}

          {/* Loop & Seamlessness Check */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#DFE9E7]">
            <label className="inline-flex items-center gap-2 text-xs font-bold text-[#263D45] cursor-pointer">
              <input
                type="checkbox"
                checked={audio.musicLoop !== false}
                onChange={(e) =>
                  handleAudioPatch(
                    { musicLoop: e.target.checked },
                    'Повтор музыки обновлён',
                    e.target.checked ? 'Включён бесконечный повтор.' : 'Повтор выключен.',
                  )
                }
                className="w-4 h-4 accent-[#20B5A7] cursor-pointer"
              />
              <Repeat className="w-3.5 h-3.5 text-[#168E86]" />
              <span>Повторять музыку по кругу (для длинного уровня)</span>
            </label>

            <button
              type="button"
              data-testid="check-loop-smooth-btn"
              onClick={() => void handleTestLoopSmoothness()}
              className="min-h-[34px] px-3 py-1 rounded-xl bg-white border border-[#D4E6E3] hover:border-[#20B5A7] text-xs font-bold text-[#263D45] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Play className="w-3.5 h-3.5 text-[#168E86]" />
              <span>Проверить плавность повтора</span>
            </button>
          </div>
          {loopCheckStatus && (
            <div className="text-[11px] font-bold text-[#168E86]">{loopCheckStatus}</div>
          )}
        </div>

        {/* Custom Saved Tracks + Studio Ready Tracks */}
        {customMusicTracks.length > 0 && (
          <div className="space-y-2">
            <div className="text-xs font-extrabold text-[#6E52B8]">
              Твои загруженные треки ({customMusicTracks.length}):
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {customMusicTracks.map(([ref, meta]) => {
                const isMenu = audio.menuMusicId === ref;
                const isGame = audio.gameplayMusicId === ref;
                const playing = previewPlayingMusicId === ref;
                return (
                  <div
                    key={ref}
                    className={`p-3 rounded-2xl border flex items-center justify-between gap-2 ${
                      isGame || isMenu
                        ? 'bg-[#FAF8FE] border-[#9679DD]'
                        : 'bg-white border-[#DFE9E7]'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-extrabold text-[#263D45] truncate">
                        {meta.title || meta.fileName}
                      </div>
                      <div className="text-[11px] text-[#597278]">
                        {meta.durationSec ? `${formatAudioDuration(meta.durationSec)} · ` : ''}
                        {isGame ? 'На уровнях ✓' : isMenu ? 'В меню ✓' : 'Готов к выбору'}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          if (playing) {
                            studioAudio.stopMusic();
                            setPreviewPlayingMusicId(null);
                          } else {
                            studioAudio.updateConfig({ ...audio, enabled: true });
                            studioAudio.startMusic(ref);
                            setPreviewPlayingMusicId(ref);
                          }
                        }}
                        className="w-8 h-8 rounded-lg bg-[#EAF8F6] text-[#168E86] inline-flex items-center justify-center cursor-pointer"
                        aria-label={`Прослушать ${meta.fileName}`}
                      >
                        {playing ? (
                          <Square className="w-3.5 h-3.5 fill-current" />
                        ) : (
                          <Play className="w-3.5 h-3.5 fill-current" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          handleAudioPatch(
                            { gameplayMusicId: ref },
                            'Музыка уровней выбрана',
                            meta.fileName,
                          )
                        }
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                          isGame
                            ? 'bg-[#20B5A7] text-white'
                            : 'bg-[#F4F8F7] border border-[#DFE9E7] text-[#263D45]'
                        }`}
                      >
                        {isGame ? 'Уровни ✓' : 'На уровни'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        <div className="space-y-2">
          <div className="text-xs font-extrabold text-[#263D45]">
            Готовые темы студии (если пока нет своего трека):
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            {MUSIC_PRESETS.map((m) => {
              const isGame = audio.gameplayMusicId === m.id;
              const isMenu = audio.menuMusicId === m.id;
              const playing = previewPlayingMusicId === m.id;
              return (
                <div
                  key={m.id}
                  className={`p-3 rounded-2xl border space-y-2 ${
                    isGame
                      ? 'bg-[#EAF8F6] border-[#20B5A7]'
                      : 'bg-[#F8FBFA] border-[#DFE9E7]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-extrabold text-[#263D45] truncate">
                        {m.title}
                      </div>
                      <div className="text-[11px] text-[#597278]">{m.mood}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        if (playing) {
                          studioAudio.stopMusic();
                          setPreviewPlayingMusicId(null);
                        } else {
                          studioAudio.updateConfig({ ...audio, enabled: true });
                          studioAudio.startMusic(m.id);
                          setPreviewPlayingMusicId(m.id);
                        }
                      }}
                      className="w-8 h-8 rounded-lg bg-white border border-[#D4E6E3] text-[#168E86] inline-flex items-center justify-center shrink-0 cursor-pointer"
                      aria-label={`Прослушать ${m.title}`}
                    >
                      {playing ? (
                        <Square className="w-3.5 h-3.5 fill-current" />
                      ) : (
                        <Play className="w-3.5 h-3.5 fill-current" />
                      )}
                    </button>
                  </div>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        handleAudioPatch({ menuMusicId: m.id }, 'Музыка меню выбрана', m.title)
                      }
                      className={`flex-1 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                        isMenu
                          ? 'bg-[#6E52B8] text-white'
                          : 'bg-white border border-[#DFE9E7] text-[#355059]'
                      }`}
                    >
                      {isMenu ? 'Меню ✓' : 'В меню'}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        handleAudioPatch(
                          { gameplayMusicId: m.id },
                          'Музыка уровней выбрана',
                          m.title,
                        )
                      }
                      className={`flex-1 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                        isGame
                          ? 'bg-[#20B5A7] text-white'
                          : 'bg-white border border-[#DFE9E7] text-[#355059]'
                      }`}
                    >
                      {isGame ? 'Уровни ✓' : 'Уровни'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* PART 3 & 4: Categorized SFX Library + Preserved Hero Attack Sounds + Custom SFX Prompt */}
      <section
        data-testid="lesson3-sfx-library-section"
        className="rounded-3xl border border-[#DFE9E7] bg-white p-5 sm:p-6 space-y-5"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="text-xs font-extrabold uppercase tracking-wider text-[#6E52B8]">
              Часть 3 · Библиотека звуковых эффектов
            </div>
            <h3 className="font-display font-extrabold text-xl text-[#263D45]">
              Выбери звуки для героя, боя, бонусов и мира
            </h3>
          </div>
          <button
            type="button"
            onClick={() => {
              setLibrarySubcategory('sfx');
              setLibraryAttachTarget('collect');
              setLibraryOpen(true);
            }}
            className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-[#F5F2FC] border border-[#9679DD]/40 text-xs font-extrabold text-[#6E52B8] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <FolderOpen className="w-4 h-4" />
            <span>Открыть все «Звуки и музыка»</span>
          </button>
        </div>

        {/* Hidden input for custom SFX replace */}
        <input
          ref={sfxReplaceUploadRef}
          type="file"
          accept=".mp3,.wav,audio/mpeg,audio/wav"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.currentTarget.value = '';
            if (f) void handleUploadCustomSfxForEvent(f, sfxUploadTargetEvent);
          }}
        />

        {/* Hero Attack Sounds Card (Moved from Lesson3AttackStep, preserving uploaded MP3s) */}
        <div
          data-testid="lesson3-sound-hero-attack-card"
          className="rounded-2xl border border-[#F28C69]/45 bg-[#FFF8F5] p-4 space-y-3.5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-xs font-extrabold text-[#B54325]">
                Атака героя (звуки ближнего боя и выстрелов)
              </div>
              <p className="text-xs text-[#6E2D1A]">
                Здесь сохранены все авторские звуки ближнего удара (strike.mp3, effects.mp3, punch.mp3) и дальнего выстрела. Выбери нужный или загрузи свой MP3/WAV!
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
            {/* Melee attack sounds */}
            <div className="p-3.5 rounded-2xl bg-white border border-[#DFE9E7] space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-extrabold text-[#263D45]">
                  Звук ближнего удара
                </span>
                <button
                  type="button"
                  data-testid="melee-test-sound-btn"
                  onClick={() => {
                    const active = effGameplay.meleeSoundPreset || 'melee-slash';
                    if (active === 'none') return;
                    studioAudio.updateConfig({ ...audio, enabled: true });
                    studioAudio.playSfx('melee_attack', active);
                  }}
                  className="px-2.5 py-1 rounded-lg bg-[#EAF8F6] text-[#116E67] text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Volume2 className="w-3.5 h-3.5" />
                  <span>Проверить</span>
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {MELEE_SOUND_PRESETS.map((snd) => {
                  const active = (effGameplay.meleeSoundPreset || 'melee-slash') === snd.id;
                  return (
                    <button
                      key={snd.id}
                      type="button"
                      data-testid={`melee-sound-${snd.id}`}
                      onClick={() => handleSelectSfxForEvent('melee_attack', snd.id)}
                      className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer ${
                        active
                          ? 'bg-[#EAF8F6] border-[#20B5A7] text-[#116E67]'
                          : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#263D45] hover:border-[#20B5A7]'
                      }`}
                    >
                      {snd.id !== 'none' && <Volume2 className="w-3 h-3 shrink-0" />}
                      <span>{snd.label}</span>
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() => {
                    setSfxUploadTargetEvent('melee_attack');
                    sfxReplaceUploadRef.current?.click();
                  }}
                  className="px-2.5 py-1.5 rounded-lg border border-dashed border-[#20B5A7] bg-white text-[11px] font-bold text-[#168E86] inline-flex items-center gap-1 cursor-pointer"
                >
                  <Upload className="w-3 h-3" />
                  <span>Свой MP3/WAV</span>
                </button>
              </div>
            </div>

            {/* Ranged projectile sounds */}
            <div className="p-3.5 rounded-2xl bg-white border border-[#DFE9E7] space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-extrabold text-[#263D45]">
                  Звук выстрела / снаряда
                </span>
                <button
                  type="button"
                  data-testid="projectile-test-sound-btn"
                  onClick={() => {
                    const active = effGameplay.projectileSoundPreset || 'shoot-laser';
                    if (active === 'none') return;
                    studioAudio.updateConfig({ ...audio, enabled: true });
                    studioAudio.playSfx('shoot', active);
                  }}
                  className="px-2.5 py-1 rounded-lg bg-[#F5F2FC] text-[#6E52B8] text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Volume2 className="w-3.5 h-3.5" />
                  <span>Проверить</span>
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {PROJECTILE_SOUND_PRESETS.map((snd) => {
                  const active = (effGameplay.projectileSoundPreset || 'shoot-laser') === snd.id;
                  return (
                    <button
                      key={snd.id}
                      type="button"
                      data-testid={`projectile-sound-${snd.id}`}
                      onClick={() => handleSelectSfxForEvent('shoot', snd.id)}
                      className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer ${
                        active
                          ? 'bg-[#EAF8F6] border-[#20B5A7] text-[#116E67]'
                          : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#263D45] hover:border-[#20B5A7]'
                      }`}
                    >
                      {snd.id !== 'none' && <Volume2 className="w-3 h-3 shrink-0" />}
                      <span>{snd.label}</span>
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() => {
                    setSfxUploadTargetEvent('shoot');
                    sfxReplaceUploadRef.current?.click();
                  }}
                  className="px-2.5 py-1.5 rounded-lg border border-dashed border-[#6E52B8] bg-white text-[11px] font-bold text-[#6E52B8] inline-flex items-center gap-1 cursor-pointer"
                >
                  <Upload className="w-3 h-3" />
                  <span>Свой MP3/WAV</span>
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Category Tabs */}
        <div className="flex flex-wrap gap-1.5">
          {SFX_LIBRARY_CATEGORIES.map((cat) => {
            const active = activeSfxCategory === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                data-testid={`sfx-category-${cat.id}`}
                onClick={() => {
                  soundFx.playClick();
                  setActiveSfxCategory(cat.id);
                }}
                className={`min-h-[36px] px-3.5 py-1.5 rounded-xl text-xs font-extrabold cursor-pointer transition-colors ${
                  active
                    ? 'bg-[#20B5A7] text-white'
                    : 'bg-[#F4F8F7] text-[#355059] hover:bg-[#EAF4F2]'
                }`}
              >
                {cat.label}
              </button>
            );
          })}
        </div>

        {/* SFX Catalog Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {currentCatalogItems.map((item) => {
            const isAtmosphere = item.event === 'atmosphere';
            const isAssigned = isAtmosphere
              ? (audio.atmosphereId || 'none') === item.presetId
              : audio.sfxPresets?.[item.event as SfxEvent] === item.presetId;

            return (
              <div
                key={item.id}
                className={`p-3.5 rounded-2xl border flex flex-col justify-between gap-2.5 ${
                  isAssigned
                    ? 'bg-[#EAF8F6] border-[#20B5A7]'
                    : 'bg-[#F8FBFA] border-[#DFE9E7]'
                }`}
              >
                <div className="space-y-1">
                  <div className="flex items-start justify-between gap-2">
                    <div className="text-xs font-extrabold text-[#263D45]">
                      {item.title}
                    </div>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-white border border-[#DFE9E7] text-[#597278] shrink-0">
                      {item.purpose}
                    </span>
                  </div>
                  <p className="text-[11px] text-[#597278] leading-snug">
                    {item.description}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      studioAudio.updateConfig({ ...audio, enabled: true });
                      if (isAtmosphere) {
                        studioAudio.startAtmosphere(item.presetId);
                        window.setTimeout(() => studioAudio.stopAtmosphere(), 2200);
                      } else {
                        studioAudio.playSfx(item.event as SfxEvent, item.presetId);
                      }
                    }}
                    className="min-h-[32px] px-2.5 py-1 rounded-lg bg-white border border-[#D4E6E3] hover:border-[#20B5A7] text-xs font-bold text-[#168E86] inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Play className="w-3 h-3 fill-current" />
                    <span>Слушать</span>
                  </button>

                  <button
                    type="button"
                    data-testid={`assign-catalog-${item.id}`}
                    onClick={() => {
                      if (isAtmosphere) {
                        soundFx.playSuccess();
                        handleAudioPatch(
                          { atmosphereId: item.presetId },
                          'Выбрана атмосфера мира',
                          item.title,
                        );
                      } else {
                        handleSelectSfxForEvent(item.event as SfxEvent, item.presetId);
                      }
                    }}
                    className={`flex-1 min-h-[32px] px-2.5 py-1 rounded-lg text-xs font-extrabold cursor-pointer ${
                      isAssigned
                        ? 'bg-[#20B5A7] text-white'
                        : 'bg-[#263D45] hover:bg-[#1B2D33] text-white'
                    }`}
                  >
                    {isAssigned ? 'Назначен ✓' : 'Выбрать'}
                  </button>

                  {!isAtmosphere && (
                    <button
                      type="button"
                      onClick={() => {
                        setSfxUploadTargetEvent(item.event as SfxEvent);
                        sfxReplaceUploadRef.current?.click();
                      }}
                      title="Заменить своим MP3 / WAV"
                      className="min-h-[32px] px-2.5 py-1 rounded-lg bg-white border border-[#DFE9E7] hover:border-[#6E52B8] text-[11px] font-bold text-[#6E52B8] inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Upload className="w-3 h-3" />
                      <span>Заменить</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* PART 4: Optional Custom SFX Prompt Builder (honest & simple, no .fmx/VST) */}
        <div className="p-4 rounded-2xl bg-[#FAF8FE] border border-[#9679DD]/40 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-xs font-extrabold text-[#6E52B8]">
                Часть 4 · Хочешь создать свой звук?
              </div>
              <p className="text-[11px] text-[#43346D]">
                Опиши эффект (например, «магический звон кристалла» или «звонкий прыжок»), скопируй короткий промпт для генератора звуков и загрузи готовый MP3 или WAV файл к любому событию.
              </p>
            </div>
            <button
              type="button"
              onClick={() => void handleCopyPrompt('sfx', customSfxPromptText)}
              className="min-h-[36px] px-3 py-1.5 rounded-xl bg-[#6E52B8] hover:bg-[#5B40A0] text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
            >
              {copiedKey === 'sfx' ? (
                <Check className="w-3.5 h-3.5" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              <span>{copiedKey === 'sfx' ? 'Скопировано!' : 'Скопировать промпт'}</span>
            </button>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {CUSTOM_SFX_IDEA_EXAMPLES.map((ex) => (
              <button
                key={ex}
                type="button"
                onClick={() => setCustomSfxIdea(ex)}
                className="px-2.5 py-1 rounded-lg bg-white border border-[#E5DDF7] hover:border-[#9679DD] text-[11px] font-bold text-[#43346D] cursor-pointer"
              >
                {ex}
              </button>
            ))}
          </div>

          <input
            type="text"
            value={customSfxIdea}
            onChange={(e) => setCustomSfxIdea(e.target.value)}
            placeholder="Опиши короткий игровой звук: например, мягкий звон золотой монетки"
            className="w-full min-h-[38px] px-3.5 py-1.5 rounded-xl bg-white border border-[#E5DDF7] text-xs font-semibold text-[#263D45]"
          />

          <div className="text-[11px] text-[#43346D] bg-white rounded-xl p-2.5 border border-[#E5DDF7]">
            <span className="font-bold text-[#6E52B8]">Промпт: </span>
            {customSfxPromptText}
          </div>
        </div>
      </section>

      {/* PART 5: Event-to-Sound Table + 3 Volume Sliders + Game Test */}
      <section
        data-testid="lesson3-sound-mixer-section"
        className="rounded-3xl border border-[#DFE9E7] bg-white p-5 sm:p-6 space-y-5"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="text-xs font-extrabold uppercase tracking-wider text-[#168E86]">
              Часть 5 · Назначение на события и баланс громкости
            </div>
            <h3 className="font-display font-extrabold text-xl text-[#263D45]">
              Подключи звуки и послушай, как звучит твоя игра
            </h3>
          </div>
          <button
            type="button"
            data-testid="auto-assign-sfx-btn"
            onClick={handleAutoAssignRecommendedSfx}
            className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-[#EAF8F6] hover:bg-[#D5F2EE] border border-[#20B5A7]/40 text-xs font-extrabold text-[#116E67] cursor-pointer"
          >
            Назначить рекомендуемые звуки ({assignedEvents.length}/3 мин.)
          </button>
        </div>

        {/* 3 Independent Sliders + Global Mute + Atmosphere */}
        <div className="p-4 rounded-2xl bg-[#F4F8F7] border border-[#DFE9E7] space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs font-extrabold text-[#263D45] flex items-center gap-1.5">
              <Sliders className="w-4 h-4 text-[#168E86]" />
              <span>Настройка громкости</span>
            </div>
            <button
              type="button"
              data-testid="lesson3-sound-mute-btn"
              onClick={() =>
                handleAudioPatch(
                  { enabled: !audio.enabled },
                  'Переключён звук игры',
                  !audio.enabled ? 'Звук включён.' : 'Звук выключен.',
                )
              }
              className={`min-h-[36px] px-3.5 py-1.5 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer ${
                audio.enabled
                  ? 'bg-[#20B5A7] text-white'
                  : 'bg-white border border-[#DFE9E7] text-[#667D82]'
              }`}
            >
              {audio.enabled ? (
                <Volume2 className="w-4 h-4" />
              ) : (
                <VolumeX className="w-4 h-4" />
              )}
              <span>{audio.enabled ? 'Звук включён' : 'Звук выключен'}</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <label className="space-y-1 text-xs bg-white p-3 rounded-xl border border-[#DFE9E7]">
              <div className="flex justify-between font-bold text-[#263D45] tabular-nums">
                <span>Громкость музыки</span>
                <span>{Math.round(audio.musicVolume * 100)}%</span>
              </div>
              <input
                type="range"
                aria-label="Громкость музыки"
                data-testid="slider-music-volume"
                min={0}
                max={100}
                value={Math.round(audio.musicVolume * 100)}
                onChange={(e) =>
                  handleAudioPatch({ musicVolume: Number(e.target.value) / 100 })
                }
                className="w-full accent-[#20B5A7]"
              />
            </label>

            <label className="space-y-1 text-xs bg-white p-3 rounded-xl border border-[#DFE9E7]">
              <div className="flex justify-between font-bold text-[#263D45] tabular-nums">
                <span>Звуки действий</span>
                <span>{Math.round(audio.sfxVolume * 100)}%</span>
              </div>
              <input
                type="range"
                aria-label="Громкость звуков действий"
                data-testid="slider-sfx-volume"
                min={0}
                max={100}
                value={Math.round(audio.sfxVolume * 100)}
                onChange={(e) =>
                  handleAudioPatch({ sfxVolume: Number(e.target.value) / 100 })
                }
                className="w-full accent-[#6E52B8]"
              />
            </label>

            <label className="space-y-1 text-xs bg-white p-3 rounded-xl border border-[#DFE9E7]">
              <div className="flex justify-between font-bold text-[#263D45] tabular-nums">
                <span>Громкость атмосферы</span>
                <span>{Math.round((audio.atmosphereVolume ?? 0.35) * 100)}%</span>
              </div>
              <input
                type="range"
                aria-label="Громкость атмосферы"
                data-testid="slider-atmosphere-volume"
                min={0}
                max={100}
                value={Math.round((audio.atmosphereVolume ?? 0.35) * 100)}
                onChange={(e) =>
                  handleAudioPatch({ atmosphereVolume: Number(e.target.value) / 100 })
                }
                className="w-full accent-[#D99B16]"
              />
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="font-bold text-[#263D45]">Атмосфера мира:</span>
            <select
              aria-label="Выбор атмосферы"
              value={audio.atmosphereId || 'none'}
              onChange={(e) =>
                handleAudioPatch(
                  { atmosphereId: e.target.value },
                  'Выбрана атмосфера уровня',
                  e.target.value,
                )
              }
              className="min-h-[34px] px-3 py-1 rounded-xl border border-[#D4E6E3] bg-white text-xs font-bold text-[#263D45]"
            >
              {ATMOSPHERE_PRESETS.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.title}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Interactive Game Sound Check Sandbox */}
        <div
          data-testid="lesson3-sound-sandbox"
          className="p-4 sm:p-5 rounded-2xl border-2 border-[#20B5A7]/40 bg-gradient-to-r from-[#EAF8F6] to-[#F5F2FC] space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-sm font-display font-extrabold text-[#263D45]">
                Послушать, как звучит моя игра
              </div>
              <p className="text-xs text-[#4C656C]">
                Запусти музыку и атмосферу уровня, а затем нажимай кнопки событий по очереди — так легко услышать, как звуки сочетаются вместе.
              </p>
            </div>
            <button
              type="button"
              data-testid="sandbox-toggle-bg-music-btn"
              onClick={toggleSandboxMusicAndAtmo}
              className={`min-h-[40px] px-4 py-2 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer ${
                sandboxBgPlaying
                  ? 'bg-[#6E52B8] text-white'
                  : 'bg-[#20B5A7] hover:bg-[#168E86] text-white'
              }`}
            >
              {sandboxBgPlaying ? (
                <Square className="w-3.5 h-3.5 fill-current" />
              ) : (
                <Music className="w-4 h-4" />
              )}
              <span>
                {sandboxBgPlaying ? 'Остановить фон' : 'Запустить музыку и атмосферу'}
              </span>
            </button>
          </div>

          <div className="flex flex-wrap gap-2">
            {(
              [
                { evt: 'jump', label: 'Прыжок героя' },
                { evt: 'melee_attack', label: 'Ближняя атака' },
                { evt: 'shoot', label: 'Дальний выстрел' },
                { evt: 'coin_collect', label: 'Сбор монеты' },
                { evt: 'collect', label: 'Сбор бонуса' },
                { evt: 'player_damage', label: 'Урон герою' },
                { evt: 'enemy_defeat', label: 'Победа над врагом' },
                { evt: 'portal_open', label: 'Портал' },
                { evt: 'victory', label: 'Победа!' },
              ] as const
            ).map((btn) => (
              <button
                key={btn.evt}
                type="button"
                data-testid={`sandbox-trigger-${btn.evt}`}
                onClick={() => handleSandboxTrigger(btn.evt, btn.label)}
                className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-white border border-[#D4E6E3] hover:border-[#20B5A7] text-xs font-extrabold text-[#263D45] inline-flex items-center gap-1.5 cursor-pointer shadow-2xs"
              >
                <Volume2 className="w-3.5 h-3.5 text-[#168E86]" />
                <span>{btn.label}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Full Event Binding Table */}
        <div className="rounded-2xl border border-[#DFE9E7] overflow-hidden divide-y divide-[#EDF3F2]">
          <div className="px-4 py-2.5 bg-[#F4F8F7] text-[11px] font-extrabold uppercase tracking-wider text-[#597278] flex items-center justify-between">
            <span>Событие в игре</span>
            <span>Назначенный звук и проверка</span>
          </div>
          {BINDING_EVENTS_ORDER.map((evt) => {
            const presets = SFX_ALTERNATIVES[evt] || [];
            const selected = audio.sfxPresets?.[evt] || presets[0]?.id || '';
            const isAssigned = assignedEvents.includes(evt);
            return (
              <div
                key={evt}
                className={`px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs ${
                  isAssigned ? 'bg-[#F8FEFD]' : 'bg-white'
                }`}
              >
                <div className="flex items-center gap-2 min-w-[180px]">
                  <span className="font-bold text-[#263D45]">{SFX_LABELS[evt]}</span>
                  {isAssigned && (
                    <span className="text-[10px] font-extrabold text-[#168E86]">✓</span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <select
                    aria-label={SFX_LABELS[evt]}
                    value={selected}
                    onChange={(e) => handleSelectSfxForEvent(evt, e.target.value)}
                    className="min-h-[34px] px-2.5 py-1 rounded-lg border border-[#D4E6E3] bg-[#F8FBFA] text-xs font-semibold text-[#263D45]"
                  >
                    {presets.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.title}
                      </option>
                    ))}
                    {customSfxOptions.map(([ref, meta]) => (
                      <option key={ref} value={ref}>
                        Свой: {meta.title || meta.fileName}
                      </option>
                    ))}
                    {selected &&
                      !presets.some((o) => o.id === selected) &&
                      !customSfxOptions.some(([ref]) => ref === selected) && (
                        <option value={selected}>
                          {audio.customAudioMeta?.[selected]?.fileName || 'Свой звук'}
                        </option>
                      )}
                  </select>

                  <button
                    type="button"
                    onClick={() => {
                      studioAudio.updateConfig({ ...audio, enabled: true });
                      studioAudio.playSfx(evt, selected);
                    }}
                    className="min-h-[34px] px-2.5 py-1 rounded-lg bg-[#EAF8F6] hover:bg-[#20B5A7] text-[#168E86] hover:text-white font-bold inline-flex items-center gap-1 cursor-pointer transition-colors"
                  >
                    <Play className="w-3 h-3 fill-current" />
                    <span>Тест</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setSfxUploadTargetEvent(evt);
                      sfxReplaceUploadRef.current?.click();
                    }}
                    className="min-h-[34px] px-2.5 py-1 rounded-lg bg-white border border-[#DFE9E7] hover:border-[#6E52B8] text-[11px] font-bold text-[#6E52B8] inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Upload className="w-3 h-3" />
                    <span>Загрузить</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Audio Library Modal */}
      <UnifiedAssetLibraryModal
        isOpen={libraryOpen}
        project={project}
        initialCategory="audio"
        initialAudioSubcategory={librarySubcategory}
        selectionMode
        selectionButtonLabel="Подключить в игру"
        onClose={() => setLibraryOpen(false)}
        onSelectEntry={({ ref, assetRecord, entry }) => {
          onUpdateProject((prev) => {
            const nextAssets = assetRecord
              ? [
                  assetRecord,
                  ...prev.assets.filter((a) => a.assetId !== assetRecord.assetId),
                ]
              : prev.assets;
            let resolvedRef = ref;
            if (entry.sourceKind === 'standard') {
              if (ref.startsWith('preset:audio:music:')) {
                resolvedRef = ref.slice('preset:audio:music:'.length);
              } else if (ref.startsWith('preset:audio:atmo:')) {
                resolvedRef = ref.slice('preset:audio:atmo:'.length);
              } else if (ref.startsWith('preset:audio:sfx:')) {
                const parts = ref.split(':');
                resolvedRef = parts[parts.length - 1];
              }
            }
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
                      category: entry.audioSubcategory,
                      targetRole: entry.audioTargetRole,
                    },
                  }
                : prev.runnerGame.audio.customAudioMeta;

            const nextAudio = {
              ...prev.runnerGame.audio,
              customAudioMeta: nextMeta,
              ...(libraryAttachTarget === 'gameplay'
                ? { gameplayMusicId: resolvedRef }
                : libraryAttachTarget === 'menu'
                  ? { menuMusicId: resolvedRef }
                  : libraryAttachTarget === 'atmosphere'
                    ? { atmosphereId: resolvedRef }
                    : {
                        sfxPresets: {
                          ...prev.runnerGame.audio.sfxPresets,
                          [libraryAttachTarget]: resolvedRef,
                        },
                      }),
            };
            return {
              ...prev,
              assets: nextAssets,
              runnerGame: {
                ...prev.runnerGame,
                audio: nextAudio,
              },
            };
          });
          setUploadNotice(`Звук «${entry.title}» подключён из библиотеки!`);
        }}
      />
    </div>
  );
}
