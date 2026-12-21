import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  Check,
  Copy,
  CopyPlus,
  ExternalLink,
  Loader2,
  Mic,
  MoreHorizontal,
  Music,
  PenLine,
  Play,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Square,
  Swords,
  Trash2,
  Upload,
  Volume2,
} from 'lucide-react';
import {
  CHARACTER_PRESETS,
  resolvePresetAssetDataUrlAsync,
} from '../../../assets/starterLibrary';
import {
  MUSIC_PRESETS,
  SFX_ALTERNATIVES,
  studioAudio,
} from '../../../audio/audioEngine';
import { introVoice } from '../../../audio/introVoiceEngine';
import type { ExtractedAudioResult } from '../../../audio/mp4AudioExtractor';
import {
  FLOW_MUSIC_DOWNLOAD_SCREENSHOT,
  FLOW_MUSIC_GUIDE_STEPS,
  FLOW_MUSIC_URL,
} from '../../../data/flowMusicGuide';
import {
  LESSON4_SOUND_QUOTE,
  getLesson4State,
  withLesson4State,
} from '../../../data/lesson4Config';
import {
  deleteAssetBlob,
  getAllProjectBlobs,
  getAssetBlob,
  saveAssetBlob,
} from '../../../storage/indexeddb';
import type {
  AssetRecord,
  Lesson3MusicIdeaState,
  Project,
} from '../../../types/project';
import { validateUploadedAudioFile } from '../../../utils/audioValidation';
import { sanitizeIntroStoryText } from '../../../utils/heroPromptBuilder';
import {
  MUSIC_DIRECTOR_TARGET_OPTIONS,
  MUSIC_MOOD_OPTIONS,
  buildDirectorMusicPrompts,
  buildMusicGenerationPrompt,
} from '../../../utils/soundPromptBuilder';
import { soundFx } from '../../../utils/soundFx';
import { getMarkSpriteKey } from '../../../utils/spriteAssets';
import { SpriteImage } from '../../common/SpriteImage';
import { GoogleVidsVoiceSection } from './GoogleVidsVoiceSection';
import { Lesson3SequentialStage } from './Lesson3SequentialStage';

interface Lesson4SoundStepProps {
  project: Project;
  onUpdateProject: (updater: (prev: Project) => Project) => void;
}

type AttackKind = 'melee' | 'ranged';

async function copyTextSafe(text: string): Promise<boolean> {
  try {
    if (navigator?.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

export function Lesson4SoundStep({
  project,
  onUpdateProject,
}: Lesson4SoundStepProps) {
  const l4 = getLesson4State(project);
  const audio = project.runnerGame.audio;
  const intro = project.runnerGame.introStory;
  const char = project.runnerGame.character;
  const flowScreenshotSrc = `${import.meta.env.BASE_URL}${FLOW_MUSIC_DOWNLOAD_SCREENSHOT}`;

  const [blobUrls, setBlobUrls] = useState<Record<string, string>>({});
  const blobUrlsRef = useRef<Record<string, string>>({});
  const [playingMusicSlot, setPlayingMusicSlot] = useState<'menu' | 'gameplay' | null>(null);
  const [busySlot, setBusySlot] = useState<string | null>(null);
  const [dragMusicSlot, setDragMusicSlot] = useState<'menu' | 'gameplay' | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [storyEditorOpen, setStoryEditorOpen] = useState(false);
  const [promptCopied, setPromptCopied] = useState(false);
  const [copiedPromptKind, setCopiedPromptKind] = useState<'menu' | 'gameplay' | null>(null);
  const [musicPicked, setMusicPicked] = useState(false);
  const [voiceSkipped, setVoiceSkipped] = useState(false);

  // Hero SFX preview state (shows the student's actual hero attacking/taking damage)
  const [heroSprites, setHeroSprites] = useState<{
    idle: string;
    attack: string;
    hit: string;
    projectile: string;
  }>({ idle: '', attack: '', hit: '', projectile: '' });
  const [isAttacking, setIsAttacking] = useState(false);
  const [attackAnimKey, setAttackAnimKey] = useState(0);
  const attackTimerRef = useRef<number | null>(null);
  const [isDamaged, setIsDamaged] = useState(false);
  const [damageAnimKey, setDamageAnimKey] = useState(0);
  const damageTimerRef = useRef<number | null>(null);

  const sanitizedIntroStoryText = useMemo(
    () => sanitizeIntroStoryText(intro?.text || ''),
    [intro?.text],
  );

  const initialMusicIdea: Lesson3MusicIdeaState = useMemo(() => {
    const saved = l4.soundMusicIdea ?? project.missions?.['mission-03']?.lesson3?.soundMusicIdea;
    if (saved) return saved;
    const base: Lesson3MusicIdeaState = {
      primaryMood: 'adventure',
      style: 'adventure',
      instruments: ['piano', 'bells'],
      tempo: 'medium',
      nuance: 'soft',
      target: 'both',
      description: '',
      variantSeed: 0,
      generatedPrompt: '',
    };
    const prompts = buildDirectorMusicPrompts({
      primaryMood: base.primaryMood,
      customMood: base.customMood,
      description: base.description,
      gameTitle: project.runnerGame.startScreen.title || project.gameBrief?.title,
      worldName: project.gameBrief?.world,
      genre: project.gameBrief?.genre,
      visualStyle: project.gameBrief?.visualStyle,
      storyTitle: intro?.title,
      storyText: sanitizedIntroStoryText,
      goal: project.gameBrief?.goal,
      themeId: project.runnerGame.levels[0]?.themeId || project.runnerGame.themeId,
    });
    return {
      ...base,
      menuPrompt: prompts.menuPrompt,
      gameplayPrompt: prompts.gameplayPrompt,
      generatedPrompt: prompts.gameplayPrompt,
    };
  }, [
    l4.soundMusicIdea,
    project.missions,
    project.gameBrief?.title,
    project.gameBrief?.world,
    project.gameBrief?.genre,
    project.gameBrief?.visualStyle,
    project.gameBrief?.goal,
    project.runnerGame.startScreen.title,
    project.runnerGame.levels,
    project.runnerGame.themeId,
    intro?.title,
    sanitizedIntroStoryText,
  ]);

  const [musicIdea, setMusicIdea] = useState<Lesson3MusicIdeaState>(initialMusicIdea);

  const defaultAttackKind: AttackKind = useMemo(() => {
    const attacks = project.runnerGame.character.gameplay?.attacks || [];
    if (attacks.includes('ranged') && !attacks.includes('melee')) return 'ranged';
    if (project.missions?.['mission-03']?.lesson3?.attackType === 'ranged') return 'ranged';
    return 'melee';
  }, [project.runnerGame.character.gameplay?.attacks, project.missions]);

  const [attackKind, setAttackKind] = useState<AttackKind>(defaultAttackKind);

  const musicMode: 'single' | 'dual' = useMemo(() => {
    if (l4.soundMusicMode) return l4.soundMusicMode;
    return audio.menuMusicId && audio.gameplayMusicId && audio.menuMusicId !== audio.gameplayMusicId
      ? 'dual'
      : 'single';
  }, [l4.soundMusicMode, audio.menuMusicId, audio.gameplayMusicId]);

  const directorTarget: 'menu' | 'level' | 'both' =
    musicIdea.target === 'menu' || musicIdea.target === 'level' ? musicIdea.target : 'both';

  const directorPrompts = useMemo(
    () =>
      buildDirectorMusicPrompts({
        primaryMood: musicIdea.primaryMood,
        customMood: musicIdea.customMood,
        description: musicIdea.description,
        gameTitle: project.runnerGame.startScreen.title || project.gameBrief?.title,
        worldName: project.gameBrief?.world,
        genre: project.gameBrief?.genre,
        visualStyle: project.gameBrief?.visualStyle,
        storyTitle: intro?.title,
        storyText: sanitizedIntroStoryText,
        goal: project.gameBrief?.goal,
        themeId: project.runnerGame.levels[0]?.themeId || project.runnerGame.themeId,
      }),
    [
      musicIdea.primaryMood,
      musicIdea.customMood,
      musicIdea.description,
      project.runnerGame.startScreen.title,
      project.gameBrief?.title,
      project.gameBrief?.world,
      project.gameBrief?.genre,
      project.gameBrief?.visualStyle,
      project.gameBrief?.goal,
      project.runnerGame.levels,
      project.runnerGame.themeId,
      intro?.title,
      sanitizedIntroStoryText,
    ],
  );

  const menuPromptText =
    musicIdea.menuPromptEdited && musicIdea.menuPrompt !== undefined
      ? musicIdea.menuPrompt
      : directorPrompts.menuPrompt;
  const gameplayPromptText =
    musicIdea.gameplayPromptEdited && musicIdea.gameplayPrompt !== undefined
      ? musicIdea.gameplayPrompt
      : directorPrompts.gameplayPrompt;

  // Resolve hero sprites (idle, attack, hit, projectile) for live SFX preview
  useEffect(() => {
    let active = true;
    const createdObjectUrls: string[] = [];

    const resolveOne = async (ref?: string): Promise<string> => {
      if (!ref) return '';
      if (ref.startsWith('blob:')) {
        const rec = await getAssetBlob(project.projectId, ref.slice(5)).catch(() => null);
        if (!rec) return '';
        const url = URL.createObjectURL(rec.blob);
        createdObjectUrls.push(url);
        return url;
      }
      if (ref.startsWith('preset:')) {
        return (await resolvePresetAssetDataUrlAsync(ref).catch(() => '')) || '';
      }
      return ref;
    };

    const presetFallback =
      CHARACTER_PRESETS.find((p) => p.id === char.presetId) ?? CHARACTER_PRESETS[0];
    const idleRef =
      char.idleFrames?.[0] ||
      char.poses.idle ||
      presetFallback?.poses?.idle ||
      '';
    const attackRef =
      char.attackFrames?.[0] ||
      char.poses.attack ||
      idleRef;
    const hitRef =
      char.hitFrames?.[0] ||
      char.poses.hit ||
      char.poses.hurt ||
      char.poses.fall ||
      idleRef;
    const projectileRef = char.gameplay?.projectileSpriteRef || '';

    void Promise.all([
      resolveOne(idleRef),
      resolveOne(attackRef),
      resolveOne(hitRef),
      resolveOne(projectileRef),
    ]).then(([idleUrl, attackUrl, hitUrl, projectileUrl]) => {
      if (!active) {
        createdObjectUrls.forEach((u) => URL.revokeObjectURL(u));
        return;
      }
      setHeroSprites({
        idle: idleUrl,
        attack: attackUrl || idleUrl,
        hit: hitUrl || idleUrl,
        projectile: projectileUrl,
      });
    });

    return () => {
      active = false;
      createdObjectUrls.forEach((u) => URL.revokeObjectURL(u));
    };
  }, [
    project.projectId,
    char.presetId,
    char.poses.idle,
    char.poses.attack,
    char.poses.hit,
    char.poses.hurt,
    char.poses.fall,
    char.idleFrames,
    char.attackFrames,
    char.hitFrames,
    char.gameplay?.projectileSpriteRef,
  ]);

  // Mark sound step viewed
  useEffect(() => {
    if (l4.soundReviewed) return;
    onUpdateProject((prev) => withLesson4State(prev, { soundReviewed: true }));
  }, [l4.soundReviewed, onUpdateProject]);

  // Load existing custom audio blobs
  useEffect(() => {
    let active = true;
    void getAllProjectBlobs(project.projectId).then((records) => {
      if (!active) return;
      const next: Record<string, string> = {};
      for (const rec of records) {
        if (
          rec.mimeType?.startsWith('audio/') ||
          rec.assetId.startsWith('aud-') ||
          rec.assetId.startsWith('voice-') ||
          rec.assetId.startsWith('intro-voice-')
        ) {
          next[`blob:${rec.assetId}`] = URL.createObjectURL(rec.blob);
        }
      }
      Object.values(blobUrlsRef.current).forEach((u) => URL.revokeObjectURL(u));
      blobUrlsRef.current = next;
      setBlobUrls(next);
      studioAudio.updateConfig(project.runnerGame.audio, next);
    });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [project.projectId]);

  // Sync studioAudio config and stop playback on unmount
  useEffect(() => {
    studioAudio.updateConfig(audio, blobUrlsRef.current);
  }, [audio]);

  useEffect(() => {
    return () => {
      studioAudio.stopMusic();
      introVoice.stop();
      if (attackTimerRef.current) window.clearTimeout(attackTimerRef.current);
      if (damageTimerRef.current) window.clearTimeout(damageTimerRef.current);
      Object.values(blobUrlsRef.current).forEach((u) => URL.revokeObjectURL(u));
      blobUrlsRef.current = {};
    };
  }, []);

  const triggerAttackPreview = useCallback(() => {
    if (attackTimerRef.current) window.clearTimeout(attackTimerRef.current);
    setAttackAnimKey((k) => k + 1);
    setIsAttacking(true);
    attackTimerRef.current = window.setTimeout(() => {
      setIsAttacking(false);
    }, 520);
  }, []);

  const triggerDamagePreview = useCallback(() => {
    if (damageTimerRef.current) window.clearTimeout(damageTimerRef.current);
    setDamageAnimKey((k) => k + 1);
    setIsDamaged(true);
    damageTimerRef.current = window.setTimeout(() => {
      setIsDamaged(false);
    }, 480);
  }, []);

  const registerBlobUrl = useCallback((ref: string, blob: Blob): string => {
    const prevUrl = blobUrlsRef.current[ref];
    if (prevUrl) URL.revokeObjectURL(prevUrl);
    const url = URL.createObjectURL(blob);
    blobUrlsRef.current = { ...blobUrlsRef.current, [ref]: url };
    setBlobUrls({ ...blobUrlsRef.current });
    return url;
  }, []);

  const commitMusicIdea = (patch: Partial<Lesson3MusicIdeaState>) => {
    const merged: Lesson3MusicIdeaState = {
      ...musicIdea,
      ...patch,
      variantSeed: 0,
    };
    const nextPrompts = buildDirectorMusicPrompts({
      primaryMood: merged.primaryMood,
      customMood: merged.customMood,
      description: merged.description,
      gameTitle: project.runnerGame.startScreen.title || project.gameBrief?.title,
      worldName: project.gameBrief?.world,
      genre: project.gameBrief?.genre,
      visualStyle: project.gameBrief?.visualStyle,
      storyTitle: intro?.title,
      storyText: sanitizedIntroStoryText,
      goal: project.gameBrief?.goal,
      themeId: project.runnerGame.levels[0]?.themeId || project.runnerGame.themeId,
    });
    const nextMenuPrompt =
      merged.menuPromptEdited && merged.menuPrompt !== undefined
        ? merged.menuPrompt
        : nextPrompts.menuPrompt;
    const nextGameplayPrompt =
      merged.gameplayPromptEdited && merged.gameplayPrompt !== undefined
        ? merged.gameplayPrompt
        : nextPrompts.gameplayPrompt;
    const legacyFallback = buildMusicGenerationPrompt({
      primaryMood: merged.primaryMood,
      customMood: merged.customMood,
      style: merged.style || 'adventure',
      instruments: merged.instruments || [],
      tempo: merged.tempo || 'medium',
      target: merged.target,
      description: merged.description,
      worldName: project.gameBrief?.world,
      variantSeed: 0,
    });
    const nextIdea: Lesson3MusicIdeaState = {
      ...merged,
      menuPrompt: nextMenuPrompt,
      gameplayPrompt: nextGameplayPrompt,
      generatedPrompt:
        (merged.target === 'menu' ? nextMenuPrompt : nextGameplayPrompt) || legacyFallback,
    };
    setMusicIdea(nextIdea);
    setCopiedPromptKind(null);
    onUpdateProject((prev) => withLesson4State(prev, { soundMusicIdea: nextIdea }));
  };

  const handlePromptTextChange = (kind: 'menu' | 'gameplay', value: string) => {
    setCopiedPromptKind(null);
    const nextIdea: Lesson3MusicIdeaState = {
      ...musicIdea,
      ...(kind === 'menu'
        ? { menuPrompt: value, menuPromptEdited: true }
        : { gameplayPrompt: value, gameplayPromptEdited: true }),
      generatedPrompt: value,
    };
    setMusicIdea(nextIdea);
    onUpdateProject((prev) => withLesson4State(prev, { soundMusicIdea: nextIdea }));
  };

  const handleResetPrompt = (kind: 'menu' | 'gameplay') => {
    soundFx.playClick();
    setCopiedPromptKind(null);
    const nextIdea: Lesson3MusicIdeaState = {
      ...musicIdea,
      ...(kind === 'menu'
        ? { menuPrompt: directorPrompts.menuPrompt, menuPromptEdited: false }
        : { gameplayPrompt: directorPrompts.gameplayPrompt, gameplayPromptEdited: false }),
      generatedPrompt:
        kind === 'menu' ? directorPrompts.menuPrompt : directorPrompts.gameplayPrompt,
    };
    setMusicIdea(nextIdea);
    onUpdateProject((prev) => withLesson4State(prev, { soundMusicIdea: nextIdea }));
  };

  const handleCopyPrompt = async (kind: 'menu' | 'gameplay', text: string) => {
    const ok = await copyTextSafe(text);
    if (ok) {
      soundFx.playSuccess();
      setPromptCopied(true);
      setCopiedPromptKind(kind);
      window.setTimeout(() => {
        setCopiedPromptKind((cur) => (cur === kind ? null : cur));
      }, 2600);
    }
  };

  const findAssetFileName = (ref?: string): string => {
    if (!ref) return '';
    if (!ref.startsWith('blob:')) {
      return MUSIC_PRESETS.find((m) => m.id === ref)?.title || ref;
    }
    const id = ref.slice(5);
    return project.assets.find((a) => a.assetId === id)?.fileName || 'Загруженный аудиофайл';
  };

  const setMode = (mode: 'single' | 'dual') => {
    soundFx.playClick();
    studioAudio.stopMusic();
    setPlayingMusicSlot(null);
    onUpdateProject((prev) => {
      const next = withLesson4State(prev, { soundMusicMode: mode });
      const prevAudio = next.runnerGame.audio;
      if (mode === 'single') {
        const chosen = prevAudio.gameplayMusicId || prevAudio.menuMusicId || 'adventure';
        return {
          ...next,
          runnerGame: {
            ...next.runnerGame,
            audio: {
              ...prevAudio,
              enabled: true,
              musicLoop: prevAudio.musicLoop ?? true,
              menuMusicId: chosen,
              gameplayMusicId: chosen,
            },
          },
        };
      }
      return {
        ...next,
        runnerGame: {
          ...next.runnerGame,
          audio: {
            ...prevAudio,
            enabled: true,
            musicLoop: prevAudio.musicLoop ?? true,
            menuMusicId: prevAudio.menuMusicId || 'calm',
            gameplayMusicId: prevAudio.gameplayMusicId || 'adventure',
          },
        },
      };
    });
  };

  const applyMusicRef = (slot: 'menu' | 'gameplay', ref: string) => {
    setMusicPicked(true);
    studioAudio.stopMusic();
    setPlayingMusicSlot(null);
    onUpdateProject((prev) => {
      const prevAudio = prev.runnerGame.audio;
      const nextAudio =
        musicMode === 'single'
          ? {
              ...prevAudio,
              enabled: true,
              musicLoop: true,
              menuMusicId: ref,
              gameplayMusicId: ref,
            }
          : slot === 'menu'
            ? {
                ...prevAudio,
                enabled: true,
                menuMusicId: ref,
                gameplayMusicId: prevAudio.gameplayMusicId || 'adventure',
              }
            : {
                ...prevAudio,
                enabled: true,
                musicLoop: true,
                menuMusicId: prevAudio.menuMusicId || 'calm',
                gameplayMusicId: ref,
              };
      return {
        ...prev,
        runnerGame: {
          ...prev.runnerGame,
          audio: nextAudio,
        },
      };
    });
  };

  const toggleGameplayMusicLoop = () => {
    soundFx.playClick();
    onUpdateProject((prev) => ({
      ...prev,
      runnerGame: {
        ...prev.runnerGame,
        audio: {
          ...prev.runnerGame.audio,
          musicLoop: prev.runnerGame.audio.musicLoop === false,
        },
      },
    }));
  };

  const assignTrackToBothSlots = (ref: string) => {
    setMusicPicked(true);
    studioAudio.stopMusic();
    setPlayingMusicSlot(null);
    soundFx.playSuccess();
    onUpdateProject((prev) => ({
      ...prev,
      runnerGame: {
        ...prev.runnerGame,
        audio: {
          ...prev.runnerGame.audio,
          enabled: true,
          musicLoop: true,
          menuMusicId: ref,
          gameplayMusicId: ref,
        },
      },
    }));
  };

  const handleRemoveMusicFromSlot = (slot: 'menu' | 'gameplay') => {
    studioAudio.stopMusic();
    setPlayingMusicSlot(null);
    soundFx.playClick();
    onUpdateProject((prev) => {
      const prevAudio = prev.runnerGame.audio;
      const nextAudio =
        musicMode === 'single'
          ? {
              ...prevAudio,
              enabled: true,
              musicLoop: true,
              menuMusicId: 'adventure',
              gameplayMusicId: 'adventure',
            }
          : slot === 'menu'
            ? { ...prevAudio, enabled: true, menuMusicId: 'calm' }
            : { ...prevAudio, enabled: true, musicLoop: true, gameplayMusicId: 'adventure' };
      return {
        ...prev,
        runnerGame: {
          ...prev.runnerGame,
          audio: nextAudio,
        },
      };
    });
  };

  const togglePlayMusic = (slot: 'menu' | 'gameplay', ref: string) => {
    if (playingMusicSlot === slot) {
      studioAudio.stopMusic();
      setPlayingMusicSlot(null);
      return;
    }
    introVoice.stop();
    studioAudio.updateConfig({ ...audio, enabled: true }, blobUrlsRef.current);
    studioAudio.startMusic(ref || 'adventure', true);
    setPlayingMusicSlot(slot);
  };

  const handleUploadMusic = async (slot: 'menu' | 'gameplay', file: File) => {
    setStatusError(null);
    setBusySlot(`music-${slot}`);
    try {
      const check = await validateUploadedAudioFile(file);
      if (!check.valid) {
        setStatusError(
          check.error || 'Не удалось загрузить аудиофайл. Поддерживаются MP3, WAV, OGG и M4A.',
        );
        return;
      }
      const assetId = `aud-m4-${slot}-${Date.now()}`;
      const ref = `blob:${assetId}`;
      await saveAssetBlob(project.projectId, assetId, file, file.name);
      registerBlobUrl(ref, file);
      const record: AssetRecord = {
        assetId,
        fileName: file.name,
        mimeType: check.mimeType || file.type || 'audio/mpeg',
        size: file.size,
        purpose: 'audio',
        materialRole: 'audio',
        label: slot === 'menu' ? 'Музыка меню / игры' : 'Музыка уровней',
        createdAt: new Date().toISOString(),
      };
      setMusicPicked(true);
      studioAudio.stopMusic();
      setPlayingMusicSlot(null);
      const nowIso = new Date().toISOString();
      onUpdateProject((prev) => {
        const prevAudio = prev.runnerGame.audio;
        const nextCustomMeta = {
          ...(prevAudio.customAudioMeta || {}),
          [ref]: {
            fileName: file.name,
            sourceService: 'Google Flow Music / Загружено',
            createdAt: nowIso,
          },
        };
        const nextAudio =
          musicMode === 'single'
            ? {
                ...prevAudio,
                enabled: true,
                musicLoop: true,
                menuMusicId: ref,
                gameplayMusicId: ref,
                customAudioMeta: nextCustomMeta,
              }
            : slot === 'menu'
              ? {
                  ...prevAudio,
                  enabled: true,
                  menuMusicId: ref,
                  gameplayMusicId: prevAudio.gameplayMusicId || 'adventure',
                  customAudioMeta: nextCustomMeta,
                }
              : {
                  ...prevAudio,
                  enabled: true,
                  musicLoop: true,
                  menuMusicId: prevAudio.menuMusicId || 'calm',
                  gameplayMusicId: ref,
                  customAudioMeta: nextCustomMeta,
                };
        return {
          ...prev,
          assets: [record, ...prev.assets],
          runnerGame: {
            ...prev.runnerGame,
            audio: nextAudio,
          },
        };
      });
      soundFx.playSuccess();
    } catch {
      setStatusError('Ошибка при сохранении аудиофайла. Попробуй другой файл MP3/WAV.');
    } finally {
      setBusySlot(null);
    }
  };

  const handleSaveExtractedVoice = useCallback(
    async (result: ExtractedAudioResult) => {
      const assetId = `voice-m4-${Date.now()}`;
      const prevRef = intro?.audioAssetId;
      const prevAssetId = prevRef?.startsWith('blob:') ? prevRef.slice(5) : '';
      const ref = `blob:${assetId}`;
      await saveAssetBlob(project.projectId, assetId, result.blob, result.fileName);
      if (prevAssetId) {
        await deleteAssetBlob(project.projectId, prevAssetId).catch(() => {});
      }
      registerBlobUrl(ref, result.blob);
      const now = new Date().toISOString();
      const record: AssetRecord = {
        assetId,
        fileName: result.fileName,
        mimeType: result.mimeType,
        size: result.sizeBytes,
        purpose: 'audio',
        materialRole: 'audio',
        label: 'Голосовая озвучка вступления',
        createdAt: now,
      };
      onUpdateProject((prev) => {
        const prevIntro = prev.runnerGame.introStory;
        const cleanedAssets = prevAssetId
          ? prev.assets.filter((a) => a.assetId !== prevAssetId)
          : prev.assets;
        return {
          ...prev,
          assets: [record, ...cleanedAssets],
          runnerGame: {
            ...prev.runnerGame,
            introStory: {
              enabled: prevIntro?.enabled ?? true,
              title: prevIntro?.title || 'Начало приключения',
              text: prevIntro?.text || '',
              ...(prevIntro || {}),
              voiceEnabled: true,
              voiceSource: 'audio',
              audioAssetId: ref,
              audioFileName: result.fileName,
              audioDurationSec: result.durationSec,
              audioSizeBytes: result.sizeBytes,
              audioMimeType: result.mimeType,
              audioUpdatedAt: now,
              audioStoryTextSnapshot: (prevIntro?.text || '').trim(),
            },
          },
        };
      });
      soundFx.playSuccess();
    },
    [intro?.audioAssetId, onUpdateProject, project.projectId, registerBlobUrl],
  );

  const handleRemoveVoice = async () => {
    introVoice.stop();
    const prevRef = intro?.audioAssetId;
    const oldId = prevRef?.startsWith('blob:') ? prevRef.slice(5) : '';
    if (oldId) {
      await deleteAssetBlob(project.projectId, oldId).catch(() => {});
    }
    onUpdateProject((prev) => {
      const prevIntro = prev.runnerGame.introStory;
      if (!prevIntro) return prev;
      return {
        ...prev,
        assets: oldId ? prev.assets.filter((a) => a.assetId !== oldId) : prev.assets,
        runnerGame: {
          ...prev.runnerGame,
          introStory: {
            ...prevIntro,
            audioAssetId: undefined,
            audioFileName: undefined,
            audioDurationSec: undefined,
            audioSizeBytes: undefined,
            audioMimeType: undefined,
            audioUpdatedAt: undefined,
            audioStoryTextSnapshot: undefined,
          },
        },
      };
    });
  };

  const handleChooseTextOnly = () => {
    setVoiceSkipped(true);
    introVoice.stop();
    onUpdateProject((prev) => ({
      ...prev,
      runnerGame: {
        ...prev.runnerGame,
        introStory: {
          enabled: prev.runnerGame.introStory?.enabled ?? true,
          title: prev.runnerGame.introStory?.title || 'Начало приключения',
          text: prev.runnerGame.introStory?.text || '',
          ...(prev.runnerGame.introStory || {}),
          voiceEnabled: false,
        },
      },
    }));
  };

  const handleChooseGoogleVids = () => {
    onUpdateProject((prev) => ({
      ...prev,
      runnerGame: {
        ...prev.runnerGame,
        introStory: {
          enabled: prev.runnerGame.introStory?.enabled ?? true,
          title: prev.runnerGame.introStory?.title || 'Начало приключения',
          text: prev.runnerGame.introStory?.text || '',
          ...(prev.runnerGame.introStory || {}),
          voiceEnabled: true,
        },
      },
    }));
  };

  const handleConfirmKeepOldAudio = () => {
    onUpdateProject((prev) => {
      const prevIntro = prev.runnerGame.introStory;
      if (!prevIntro) return prev;
      return {
        ...prev,
        runnerGame: {
          ...prev.runnerGame,
          introStory: {
            ...prevIntro,
            audioStoryTextSnapshot: (prevIntro.text || '').trim(),
          },
        },
      };
    });
  };

  const attackEvent: 'melee_attack' | 'shoot' = attackKind === 'ranged' ? 'shoot' : 'melee_attack';
  const currentAttackPreset =
    audio.sfxPresets?.[attackEvent] ||
    (attackKind === 'ranged'
      ? project.runnerGame.character.gameplay?.projectileSoundPreset || 'shoot-laser'
      : project.runnerGame.character.gameplay?.meleeSoundPreset || 'melee-slash');
  const currentDamagePreset = audio.sfxPresets?.player_damage || 'damage-crunch';

  const applySfx = (event: 'melee_attack' | 'shoot' | 'player_damage', ref: string) => {
    onUpdateProject((prev) => {
      const nextAudio = {
        ...prev.runnerGame.audio,
        enabled: true,
        sfxPresets: {
          ...prev.runnerGame.audio.sfxPresets,
          [event]: ref,
        },
      };
      const prevGameplay = prev.runnerGame.character.gameplay;
      const nextGameplay = prevGameplay
        ? {
            ...prevGameplay,
            ...(event === 'melee_attack' ? { meleeSoundPreset: ref } : {}),
            ...(event === 'shoot' ? { projectileSoundPreset: ref } : {}),
          }
        : prevGameplay;
      return {
        ...prev,
        runnerGame: {
          ...prev.runnerGame,
          audio: nextAudio,
          character: {
            ...prev.runnerGame.character,
            ...(nextGameplay ? { gameplay: nextGameplay } : {}),
          },
        },
      };
    });
    studioAudio.updateConfig({ ...audio, enabled: true }, blobUrlsRef.current);
    studioAudio.playSfx(event, ref);
    if (event === 'player_damage') {
      triggerDamagePreview();
    } else {
      triggerAttackPreview();
    }
  };

  const handleUploadSfx = async (event: 'melee_attack' | 'shoot' | 'player_damage', file: File) => {
    setStatusError(null);
    setBusySlot(`sfx-${event}`);
    try {
      const check = await validateUploadedAudioFile(file);
      if (!check.valid) {
        setStatusError(check.error || 'Поддерживаются файлы MP3, WAV, OGG и M4A.');
        return;
      }
      const assetId = `aud-sfx-${event}-${Date.now()}`;
      const ref = `blob:${assetId}`;
      await saveAssetBlob(project.projectId, assetId, file, file.name);
      registerBlobUrl(ref, file);
      const record: AssetRecord = {
        assetId,
        fileName: file.name,
        mimeType: check.mimeType || file.type || 'audio/mpeg',
        size: file.size,
        purpose: 'audio',
        materialRole: 'audio',
        label: event === 'player_damage' ? 'Звук получения урона' : 'Звук атаки героя',
        createdAt: new Date().toISOString(),
      };
      onUpdateProject((prev) => ({
        ...prev,
        assets: [record, ...prev.assets],
      }));
      applySfx(event, ref);
    } catch {
      setStatusError('Не удалось сохранить звуковой эффект.');
    } finally {
      setBusySlot(null);
    }
  };

  const renderMusicSlot = (slot: 'menu' | 'gameplay', title: string, subtitle: string) => {
    const activeRef =
      slot === 'menu' ? audio.menuMusicId || 'calm' : audio.gameplayMusicId || 'adventure';
    const otherRef =
      slot === 'menu' ? audio.gameplayMusicId || 'adventure' : audio.menuMusicId || 'calm';
    const isCustom = activeRef.startsWith('blob:');
    const isSharedWithOther = musicMode === 'dual' && activeRef === otherRef;
    const isPlaying = playingMusicSlot === slot;
    const isDragging = dragMusicSlot === slot;
    const loopEnabled = audio.musicLoop !== false;
    const showLoopControl = slot === 'gameplay' || musicMode === 'single';
    return (
      <div
        data-testid={`lesson4-music-slot-${slot}`}
        className="rounded-2xl bg-[#F8FBFA] border border-[#DFE9E7] p-4 space-y-3.5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-sm font-display font-extrabold text-[#263D45]">{title}</div>
            <div className="text-[11px] text-[#5B737B]">{subtitle}</div>
            {isSharedWithOther && (
              <div className="text-[11px] font-bold text-[#116E67] mt-0.5">
                Этот же трек сейчас назначен и для заставок, и для уровней.
              </div>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {showLoopControl && (
              <button
                type="button"
                data-testid="lesson4-music-loop-toggle"
                onClick={toggleGameplayMusicLoop}
                className={`min-h-[38px] px-3 py-1.5 rounded-xl border text-[11px] font-extrabold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                  loopEnabled
                    ? 'border-[#20B5A7]/60 bg-[#EAF8F6] text-[#116E67]'
                    : 'border-[#DFE9E7] bg-white text-[#5B737B]'
                }`}
              >
                <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                <span>{loopEnabled ? 'Повтор: Вкл. (по кругу)' : 'Повтор: Выкл.'}</span>
              </button>
            )}
            {musicMode === 'dual' && !isSharedWithOther && (
              <button
                type="button"
                data-testid={`lesson4-music-share-${slot}-btn`}
                onClick={() => assignTrackToBothSlots(activeRef)}
                className="min-h-[38px] px-3 py-1.5 rounded-xl border border-[#20B5A7]/60 bg-white hover:bg-[#EAF8F6] text-[11px] font-extrabold text-[#116E67] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <CopyPlus className="w-3.5 h-3.5 shrink-0" />
                <span>{slot === 'menu' ? 'Поставить и для игры' : 'Поставить и для меню'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => togglePlayMusic(slot, activeRef)}
              className={`min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer ${
                isPlaying
                  ? 'bg-[#263D45] text-white'
                  : 'bg-[#20B5A7] hover:bg-[#168E86] text-white'
              }`}
            >
              {isPlaying ? <Square className="w-3.5 h-3.5 fill-current" /> : <Play className="w-3.5 h-3.5 fill-current" />}
              <span>{isPlaying ? 'Стоп' : 'Послушать'}</span>
            </button>
          </div>
        </div>

        {/* Highlighted MP3 Upload Dropzone */}
        <div
          data-testid={`lesson4-music-upload-zone-${slot}`}
          onDragOver={(e) => {
            e.preventDefault();
            setDragMusicSlot(slot);
          }}
          onDragLeave={() => setDragMusicSlot(null)}
          onDrop={(e) => {
            e.preventDefault();
            setDragMusicSlot(null);
            const f = e.dataTransfer.files?.[0];
            if (f) void handleUploadMusic(slot, f);
          }}
          className={`rounded-2xl border-2 border-dashed p-3.5 flex flex-wrap items-center justify-between gap-3 transition-colors ${
            isDragging
              ? 'border-[#168E86] bg-[#D8F3EF]'
              : isCustom
                ? 'border-[#20B5A7] bg-[#EAF8F6]'
                : 'border-[#20B5A7]/65 bg-white'
          }`}
        >
          <div className="space-y-0.5 min-w-0">
            <div className="text-xs font-extrabold text-[#116E67]">
              {isCustom
                ? `Загружен твой трек: ${findAssetFileName(activeRef)}`
                : 'Загрузи сюда MP3, скачанный из Google Flow Music'}
            </div>
            <div className="text-[11px] text-[#5B737B]">
              Поддерживаются MP3, WAV, OGG и M4A — перетащи файл сюда или нажми кнопку справа.
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label className="min-h-[42px] px-4 py-2 rounded-xl bg-[#20B5A7] hover:bg-[#168E86] text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shadow-xs">
              {busySlot === `music-${slot}` ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Upload className="w-4 h-4" />
              )}
              <span>{isCustom ? 'Заменить MP3' : 'Загрузить свою музыку (MP3)'}</span>
              <input
                type="file"
                data-testid={`lesson4-music-upload-input-${slot}`}
                accept=".mp3,.wav,.ogg,.m4a,audio/*"
                className="sr-only"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  e.target.value = '';
                  if (f) void handleUploadMusic(slot, f);
                }}
              />
            </label>

            {isCustom && (
              <>
                <button
                  type="button"
                  data-testid={`lesson4-music-remove-${slot}-btn`}
                  onClick={() => handleRemoveMusicFromSlot(slot)}
                  className="min-h-[38px] px-3 py-1.5 rounded-xl border border-[#F28C69]/60 bg-white hover:bg-[#FFF2EC] text-xs font-bold text-[#9B3B1E] inline-flex items-center gap-1 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Удалить</span>
                </button>
                <button
                  type="button"
                  onClick={() => applyMusicRef(slot, 'adventure')}
                  className="min-h-[38px] px-3 py-1.5 rounded-xl border border-[#DFE9E7] bg-white hover:bg-[#FFF2EC] text-xs font-bold text-[#667D82] inline-flex items-center gap-1 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Вернуть стандартный</span>
                </button>
              </>
            )}
          </div>
        </div>

        {/* Built-in Studio Presets */}
        <div className="space-y-1.5">
          <div className="text-[11px] font-bold text-[#5B737B]">
            Или выбери готовую мелодию студии:
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
            {MUSIC_PRESETS.map((preset) => {
              const selected = activeRef === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => applyMusicRef(slot, preset.id)}
                  className={`rounded-xl border p-2.5 text-left cursor-pointer transition-colors ${
                    selected
                      ? 'bg-[#EAF8F6] border-[#20B5A7] text-[#116E67]'
                      : 'bg-white border-[#DFE9E7] text-[#263D45] hover:border-[#20B5A7]/50'
                  }`}
                >
                  <div className="text-xs font-extrabold truncate">{preset.title}</div>
                  <div className="text-[10px] opacity-80 truncate">{preset.mood}</div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    );
  };

  const savedStoryTitle = intro?.title || '';
  const savedStoryText = sanitizeIntroStoryText(intro?.text || '');

  const musicTaskDone = Boolean(
    musicPicked ||
      promptCopied ||
      l4.soundMusicMode ||
      l4.soundMusicIdea ||
      audio.menuMusicId?.startsWith('blob:') ||
      audio.gameplayMusicId?.startsWith('blob:') ||
      project.missions?.['mission-03']?.lesson3?.soundMusicSelected,
  );
  const voiceTaskDone = Boolean(
    voiceSkipped ||
      intro?.audioAssetId ||
      intro?.voiceEnabled === false,
  );

  return (
    <div className="space-y-6" data-testid="lesson4-sound-step">
      {/* Mark Quote */}
      <div className="rounded-2xl bg-[#EAF8F6] border border-[#20B5A7]/35 p-4 flex items-center gap-3.5">
        <div className="w-12 h-12 rounded-2xl bg-white border border-[#20B5A7]/30 overflow-hidden shrink-0">
          <SpriteImage
            spriteKey={getMarkSpriteKey('explaining')}
            alt="Марк"
            className="w-full h-full object-cover object-top"
          />
        </div>
        <div className="space-y-0.5 min-w-0">
          <p className="text-xs sm:text-sm font-bold text-[#263D45] leading-snug">
            «{LESSON4_SOUND_QUOTE}»
          </p>
          <p className="text-[11px] text-[#116E67] font-semibold">
            Создай свою музыку в Google Flow Music и при желании озвучь историю через Google Vids — или оставь готовые звуки студии.
          </p>
        </div>
      </div>

      {statusError && (
        <div className="rounded-2xl bg-[#FFF2EC] border border-[#F28C69] p-3 text-xs font-bold text-[#9B3B1E]">
          {statusError}
        </div>
      )}

      {/* SECTION 1: Background Music with Google Flow Music Prompt Builder & Download Guide */}
      <section className="rounded-3xl bg-white border border-[#DFE9E7] p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Music className="w-5 h-5 text-[#168E86]" />
            <h3 className="font-display font-extrabold text-base sm:text-lg text-[#263D45]">
              1. Фоновая музыка в Google Flow Music
            </h3>
          </div>
          <div className="flex items-center gap-1.5 bg-[#F4F8F7] p-1 rounded-xl border border-[#DFE9E7]">
            <button
              type="button"
              data-testid="l4-sound-mode-single"
              onClick={() => setMode('single')}
              className={`px-3 py-1.5 rounded-lg text-xs font-extrabold cursor-pointer ${
                musicMode === 'single'
                  ? 'bg-white text-[#116E67] shadow-sm'
                  : 'text-[#5B737B] hover:text-[#263D45]'
              }`}
            >
              1 трек на всю игру
            </button>
            <button
              type="button"
              data-testid="l4-sound-mode-dual"
              onClick={() => setMode('dual')}
              className={`px-3 py-1.5 rounded-lg text-xs font-extrabold cursor-pointer ${
                musicMode === 'dual'
                  ? 'bg-white text-[#116E67] shadow-sm'
                  : 'text-[#5B737B] hover:text-[#263D45]'
              }`}
            >
              2 трека (меню + игра)
            </button>
          </div>
        </div>

        {/* Interactive Flow Music Prompt Builder */}
        <div
          data-testid="lesson4-flow-music-studio"
          className="rounded-2xl bg-gradient-to-br from-[#EAF8F6] via-white to-[#F5F2FC] border-2 border-[#20B5A7]/40 p-4 sm:p-5 space-y-5"
        >
          {/* Large Prominent Link Banner */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-[#D7E8E5]">
            <div className="space-y-1 max-w-xl">
              <div className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#116E67]">
                <Sparkles className="w-4 h-4 text-[#20B5A7]" />
                <span>Создаём свою музыку бесплатно</span>
              </div>
              <h4 className="font-display font-extrabold text-base sm:text-lg text-[#263D45]">
                Побудь музыкальным режиссёром — создай промпты для flowmusic.app
              </h4>
              <p className="text-xs sm:text-sm text-[#4C656C] leading-relaxed">
                Просто выбери настроение и экран — студия сама подготовит два разных описания музыки с учётом твоей игры. Тебе не нужно знать жанры, темпы или названия инструментов.
              </p>
            </div>
            <a
              href={FLOW_MUSIC_URL}
              target="_blank"
              rel="noopener noreferrer"
              data-testid="lesson4-open-flow-music-btn"
              onClick={() => soundFx.playClick()}
              className="min-h-[54px] px-6 py-3 rounded-2xl bg-[#20B5A7] hover:bg-[#168E86] text-white text-sm sm:text-base font-display font-extrabold inline-flex items-center justify-center gap-2.5 shadow-md whitespace-nowrap shrink-0 transition-colors"
            >
              <Music className="w-5 h-5 shrink-0" />
              <span>Открыть Google Flow Music</span>
              <ExternalLink className="w-4 h-4 shrink-0" />
            </a>
          </div>

          {/* Simplified 3-Step Music Director */}
          <div data-testid="lesson4-music-prompt-builder" className="space-y-5">
            {/* Step 1: Visual Mood Cards */}
            <div className="space-y-2">
              <div className="text-xs sm:text-sm font-extrabold text-[#263D45]">
                1. Какое настроение у твоей игры?
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-5 gap-2">
                {MUSIC_MOOD_OPTIONS.map((mood) => {
                  const active = musicIdea.primaryMood === mood.id;
                  return (
                    <button
                      key={mood.id}
                      type="button"
                      data-testid={`l4-music-mood-${mood.id}`}
                      onClick={() => {
                        soundFx.playClick();
                        commitMusicIdea({ primaryMood: mood.id });
                      }}
                      className={`rounded-xl border-2 p-2.5 text-left transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#EAF8F6] text-[#116E67] shadow-xs'
                          : 'bg-white border-[#DFE9E7] text-[#263D45] hover:border-[#20B5A7]/50'
                      }`}
                      style={active ? { borderColor: mood.accentHex } : undefined}
                    >
                      <div className="text-xs font-extrabold flex items-center gap-1.5">
                        <span aria-hidden="true">{mood.badge}</span>
                        <span className="truncate">{mood.label}</span>
                      </div>
                      <div className="text-[10px] opacity-80 leading-snug mt-0.5 line-clamp-2">
                        {mood.description}
                      </div>
                    </button>
                  );
                })}
                <button
                  type="button"
                  data-testid="l4-music-mood-custom"
                  onClick={() => {
                    soundFx.playClick();
                    commitMusicIdea({ primaryMood: 'custom' });
                  }}
                  className={`rounded-xl border-2 p-2.5 text-left transition-colors cursor-pointer ${
                    musicIdea.primaryMood === 'custom'
                      ? 'bg-[#EAF8F6] border-[#20B5A7] text-[#116E67] shadow-xs'
                      : 'bg-white border-dashed border-[#20B5A7]/60 text-[#263D45] hover:border-[#20B5A7]'
                  }`}
                >
                  <div className="text-xs font-extrabold flex items-center gap-1.5">
                    <PenLine className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span className="truncate">Свой вариант</span>
                  </div>
                  <div className="text-[10px] opacity-80 leading-snug mt-0.5 line-clamp-2">
                    Опиши атмосферу своими словами
                  </div>
                </button>
              </div>
              {musicIdea.primaryMood === 'custom' && (
                <input
                  type="text"
                  data-testid="l4-music-mood-custom-input"
                  value={musicIdea.customMood || ''}
                  onChange={(e) => commitMusicIdea({ customMood: e.target.value })}
                  placeholder="Например: сказочно-космическое и немного смешное"
                  className="w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-[#20B5A7]/60 bg-white text-xs sm:text-sm text-[#263D45] focus:outline-hidden focus:border-[#20B5A7]"
                />
              )}
            </div>

            {/* Step 2: Target Screen Selector + Optional Idea */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
              <div className="lg:col-span-7 space-y-2">
                <div className="text-xs sm:text-sm font-extrabold text-[#263D45]">
                  2. Для чего сейчас делаем музыку?
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {MUSIC_DIRECTOR_TARGET_OPTIONS.map((opt) => {
                    const active = directorTarget === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        data-testid={`l4-music-target-${opt.id}`}
                        onClick={() => {
                          soundFx.playClick();
                          commitMusicIdea({ target: opt.id });
                          if (opt.id === 'both' && musicMode !== 'dual') {
                            setMode('dual');
                          }
                        }}
                        className={`rounded-xl border-2 p-3 text-left cursor-pointer transition-colors ${
                          active
                            ? 'bg-[#EAF8F6] border-[#20B5A7] text-[#116E67] shadow-xs'
                            : 'bg-white border-[#DFE9E7] text-[#263D45] hover:border-[#20B5A7]/60'
                        }`}
                      >
                        <div className="text-xs font-extrabold flex items-center gap-1.5">
                          <span aria-hidden="true">{opt.badge}</span>
                          <span>{opt.label}</span>
                        </div>
                        <div className="text-[10px] opacity-80 leading-snug mt-1">
                          {opt.description}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <label className="lg:col-span-5 block space-y-2">
                <span className="text-xs sm:text-sm font-extrabold text-[#263D45]">
                  3. Дополнительные пожелания (необязательно)
                </span>
                <textarea
                  rows={2}
                  data-testid="l4-music-wish-input"
                  value={musicIdea.description}
                  onChange={(e) => commitMusicIdea({ description: e.target.value })}
                  placeholder="Например: лёгкий шум дождя, волшебные искры или ощущение скорости"
                  className="w-full min-h-[74px] px-3.5 py-2.5 rounded-xl border border-[#DFE9E7] bg-white text-xs sm:text-sm text-[#263D45] focus:outline-hidden focus:border-[#20B5A7] resize-y"
                />
              </label>
            </div>

            {/* Auto-included Game Context Note */}
            {directorPrompts.usedContextLabels.length > 0 && (
              <div
                data-testid="lesson4-music-context-summary"
                className="rounded-xl bg-[#F4FBF9] border border-[#20B5A7]/30 px-3.5 py-2 text-[11px] sm:text-xs text-[#116E67] font-semibold"
              >
                В промпты автоматически добавлены данные твоей игры:{' '}
                <strong className="text-[#263D45]">
                  {directorPrompts.usedContextLabels.join(', ')}
                </strong>
                .
              </div>
            )}

            {/* Two Independent Prompt Cards (A: Menu, B: Gameplay) */}
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
              {([
                {
                  kind: 'menu' as const,
                  title: 'A. Музыка меню и всех заставок',
                  subtitle:
                    'Спокойнее и мелодичнее — звучит на стартовом экране, в истории вступления, перед миссией и везде, кроме самих уровней.',
                  text: menuPromptText,
                  edited: Boolean(musicIdea.menuPromptEdited),
                  copyLabel: 'Скопировать промпт меню',
                  accentClass: 'border-[#9679DD]/55 bg-[#FAF9FE]',
                  badgeClass: 'text-[#4B3687]',
                  orderClass: directorTarget === 'level' ? 'xl:order-2' : 'xl:order-1',
                  highlighted: directorTarget === 'menu' || directorTarget === 'both',
                },
                {
                  kind: 'gameplay' as const,
                  title: 'B. Музыка игрового процесса (для уровней)',
                  subtitle:
                    'Более живая и собранная — включается на уровнях и автоматически повторяется по кругу, пока идёт игра.',
                  text: gameplayPromptText,
                  edited: Boolean(musicIdea.gameplayPromptEdited),
                  copyLabel: 'Скопировать промпт игры',
                  accentClass: 'border-[#20B5A7]/55 bg-[#F4FBF9]',
                  badgeClass: 'text-[#116E67]',
                  orderClass: directorTarget === 'level' ? 'xl:order-1' : 'xl:order-2',
                  highlighted: directorTarget === 'level' || directorTarget === 'both',
                },
              ]).map((card) => {
                const isCopied = copiedPromptKind === card.kind;
                return (
                  <div
                    key={card.kind}
                    data-testid={`lesson4-music-prompt-card-${card.kind}`}
                    className={`rounded-2xl border-2 p-4 space-y-3 transition-opacity ${card.orderClass} ${
                      card.highlighted
                        ? card.accentClass
                        : 'border-[#DFE9E7] bg-white opacity-90'
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="space-y-0.5 min-w-0">
                        <div className={`text-sm font-display font-extrabold ${card.badgeClass}`}>
                          {card.title}
                        </div>
                        <p className="text-[11px] text-[#4C656C] leading-snug">
                          {card.subtitle}
                        </p>
                      </div>
                      {card.edited && (
                        <button
                          type="button"
                          data-testid={`lesson4-reset-${card.kind}-prompt-btn`}
                          onClick={() => handleResetPrompt(card.kind)}
                          className="text-[11px] font-bold text-[#5B737B] hover:text-[#116E67] inline-flex items-center gap-1 cursor-pointer shrink-0"
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>Вернуть автотекст</span>
                        </button>
                      )}
                    </div>

                    <textarea
                      data-testid={`lesson4-music-prompt-${card.kind}-text`}
                      rows={5}
                      value={card.text}
                      onChange={(e) => handlePromptTextChange(card.kind, e.target.value)}
                      aria-label={`Текст промпта: ${card.title}`}
                      className="w-full rounded-xl bg-white border border-[#DFE9E7] focus:border-[#20B5A7] focus:outline-hidden p-3 text-xs sm:text-sm text-[#263D45] leading-relaxed resize-y"
                    />

                    <div className="flex flex-wrap items-center gap-2.5">
                      <button
                        type="button"
                        data-testid={`lesson4-copy-${card.kind}-prompt-btn`}
                        onClick={() => void handleCopyPrompt(card.kind, card.text)}
                        className="min-h-[42px] px-4 py-2 rounded-xl bg-[#263D45] hover:bg-[#1B2C32] text-white text-xs font-extrabold inline-flex items-center gap-2 cursor-pointer"
                      >
                        {isCopied ? (
                          <>
                            <Check className="w-4 h-4 text-[#4AE0D2]" />
                            <span>Скопировано!</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-4 h-4" />
                            <span>{card.copyLabel}</span>
                          </>
                        )}
                      </button>
                      <a
                        href={FLOW_MUSIC_URL}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => soundFx.playClick()}
                        className="min-h-[42px] px-4 py-2 rounded-xl bg-[#20B5A7] hover:bg-[#168E86] text-white text-xs font-extrabold inline-flex items-center gap-1.5"
                      >
                        <span>flowmusic.app</span>
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Step-by-Step Guide including User's Screenshot for Download MP3 */}
          <div
            data-testid="lesson4-flow-music-guide"
            className="rounded-2xl bg-white border border-[#DFE9E7] p-4 sm:p-5 space-y-4"
          >
            <h4 className="font-display font-extrabold text-sm sm:text-base text-[#263D45]">
              Пошаговая инструкция: как создать и скачать MP3
            </h4>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {FLOW_MUSIC_GUIDE_STEPS.map((st) => (
                <div
                  key={st.stepNumber}
                  className={`rounded-2xl border p-3 space-y-1.5 ${
                    st.stepNumber === 5
                      ? 'bg-[#FFF5F0] border-[#F28C69]'
                      : 'bg-[#F8FBFA] border-[#DFE9E7]'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <span
                      className="w-6 h-6 rounded-lg text-white text-xs font-extrabold inline-flex items-center justify-center shrink-0 tabular-nums"
                      style={{ backgroundColor: st.accentColor }}
                    >
                      {st.stepNumber}
                    </span>
                    <span className="text-xs font-display font-extrabold text-[#263D45] leading-snug">
                      {st.title}
                    </span>
                  </div>
                  <p className="text-[11px] text-[#4C656C] leading-relaxed">{st.description}</p>
                </div>
              ))}
            </div>

            {/* Highlighted Download MP3 Screenshot Card */}
            <div className="rounded-2xl bg-[#FFF7F3] border-2 border-[#F28C69]/70 p-4 grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
              <div className="lg:col-span-6 space-y-3">
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#F28C69]/15 text-[#9B3B1E] text-xs font-extrabold">
                  <MoreHorizontal className="w-4 h-4" />
                  <span>Как правильно скачать MP3 (смотри на скриншот)</span>
                </div>
                <ol className="space-y-2 text-xs sm:text-sm text-[#263D45] font-semibold">
                  <li className="flex items-start gap-2">
                    <span className="w-5 h-5 rounded-md bg-[#E11D48] text-white text-xs font-extrabold inline-flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
                      1
                    </span>
                    <span>
                      Слева рядом с готовым треком нажми на <strong>три точки (•••)</strong> — это первая красная отметка на картинке.
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="w-5 h-5 rounded-md bg-[#E11D48] text-white text-xs font-extrabold inline-flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
                      2
                    </span>
                    <span>
                      В открывшемся списке выбери пункт <strong>Download</strong> — вторая красная отметка.
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="w-5 h-5 rounded-md bg-[#E11D48] text-white text-xs font-extrabold inline-flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
                      3
                    </span>
                    <span>
                      В подменю справа нажми <strong>MP3</strong> — третья красная отметка. Файл сохранится на компьютер!
                    </span>
                  </li>
                </ol>
              </div>
              <div className="lg:col-span-6">
                <figure className="space-y-1.5">
                  <img
                    src={flowScreenshotSrc}
                    alt="Скриншот Google Flow Music: нажать на три точки (•••), затем Download, затем MP3"
                    className="w-full max-h-[300px] object-contain rounded-xl border border-[#DFE9E7] bg-[#14171A]"
                  />
                  <figcaption className="text-[11px] text-center font-bold text-[#7A351F]">
                    ••• → Download → MP3 (три красные отметки на скриншоте)
                  </figcaption>
                </figure>
              </div>
            </div>
          </div>

          {/* Visual pointer to Upload Slot */}
          <div className="rounded-xl bg-[#EAF8F6] border border-[#20B5A7]/50 px-4 py-2.5 flex items-center justify-center gap-2 text-xs sm:text-sm font-extrabold text-[#116E67]">
            <ArrowDown className="w-4 h-4 shrink-0" />
            <span>Скачал MP3? Загрузи его прямо в рамку ниже!</span>
            <ArrowDown className="w-4 h-4 shrink-0" />
          </div>
        </div>

        {/* Music Upload & Studio Presets */}
        {musicMode === 'single' ? (
          renderMusicSlot(
            'menu',
            'Общая музыка игры (сюда загружаем MP3)',
            'Звучит в главном меню, на всех заставках и повторно по кругу на уровнях',
          )
        ) : (
          <div className="space-y-3">
            {renderMusicSlot(
              'menu',
              'Вторая музыка: меню и все заставки (везде, кроме уровня)',
              'Включается на стартовом экране, в истории вступления, на карточке миссии, в выборе уровня, на паузе и на экране итогов',
            )}
            {renderMusicSlot(
              'gameplay',
              'Музыка для уровня (играет повторно по кругу)',
              'Включается только во время прохождения уровней и автоматически повторяется по кругу',
            )}
          </div>
        )}
      </section>

      {/* SECTION 2: Google Vids Voiceover (Moved prominently from Lesson 3) */}
      <Lesson3SequentialStage
        subtleLocked
        testId="lesson4-sound-stage-voice"
        unlocked={musicTaskDone}
        completed={voiceTaskDone}
        lockHint="Сначала выбери, создай или загрузи фоновую музыку в задании 1 — тогда откроется озвучка!"
      >
      <section className="rounded-3xl bg-white border border-[#DFE9E7] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Mic className="w-5 h-5 text-[#6E52B8]" />
            <h3 className="font-display font-extrabold text-base sm:text-lg text-[#263D45]">
              2. А теперь давай озвучим твой текст для вступления
            </h3>
            <span className="px-2 py-0.5 rounded-lg bg-[#EFEAFB] text-[#4B3687] text-[10px] font-extrabold uppercase">
              Необязательно
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {musicTaskDone && !voiceTaskDone && (
              <button
                type="button"
                data-testid="lesson4-skip-voice-btn"
                onClick={() => {
                  soundFx.playClick();
                  handleChooseTextOnly();
                }}
                className="min-h-[32px] px-3 py-1 rounded-xl border border-[#9679DD]/40 bg-[#FAF9FE] hover:bg-[#EFEAFB] text-xs font-extrabold text-[#4B3687] cursor-pointer"
              >
                Пропустить озвучку → к звукам
              </button>
            )}
            <button
              type="button"
              onClick={() => setStoryEditorOpen((v) => !v)}
              className="text-xs font-bold text-[#6E52B8] hover:underline cursor-pointer"
            >
              {storyEditorOpen ? 'Скрыть редактор текста' : 'Изменить текст истории'}
            </button>
          </div>
        </div>

        {/* Always-visible saved story text from Lesson 3 */}
        <div
          data-testid="lesson4-saved-story-preview"
          className="rounded-2xl bg-[#FAF9FE] border border-[#9679DD]/35 p-4 space-y-2"
        >
          <div className="text-xs font-extrabold text-[#4B3687]">
            Твой текст истории из Урока 3 (именно он будет озвучиваться):
          </div>
          {!storyEditorOpen ? (
            savedStoryText.trim() || savedStoryTitle.trim() ? (
              <div className="rounded-xl bg-white border border-[#E5DCFA] p-3 space-y-1">
                {savedStoryTitle.trim() && (
                  <div className="font-display font-extrabold text-xs sm:text-sm text-[#263D45]">
                    {savedStoryTitle.trim()}
                  </div>
                )}
                {savedStoryText.trim() && (
                  <p className="text-xs sm:text-sm text-[#355059] leading-relaxed whitespace-pre-wrap">
                    {savedStoryText.trim()}
                  </p>
                )}
              </div>
            ) : (
              <p className="text-xs text-[#5B737B]">
                Текст истории пока пуст — нажми «Изменить текст истории», чтобы написать пару предложений для озвучки.
              </p>
            )
          ) : (
            <div className="space-y-2.5 pt-1">
              <label className="inline-flex items-center gap-2 text-xs font-extrabold text-[#263D45] cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(intro?.enabled)}
                  onChange={(e) =>
                    onUpdateProject((prev) => ({
                      ...prev,
                      runnerGame: {
                        ...prev.runnerGame,
                        introStory: {
                          title: prev.runnerGame.introStory?.title || 'Начало приключения',
                          text: prev.runnerGame.introStory?.text || '',
                          ...(prev.runnerGame.introStory || {}),
                          enabled: e.target.checked,
                        },
                      },
                    }))
                  }
                />
                <span>Показывать вступительную историю перед Уровнем 1</span>
              </label>
              <input
                type="text"
                value={savedStoryTitle}
                onChange={(e) =>
                  onUpdateProject((prev) => ({
                    ...prev,
                    runnerGame: {
                      ...prev.runnerGame,
                      introStory: {
                        enabled: prev.runnerGame.introStory?.enabled ?? true,
                        text: prev.runnerGame.introStory?.text || '',
                        ...(prev.runnerGame.introStory || {}),
                        title: e.target.value,
                      },
                    },
                  }))
                }
                placeholder="Заголовок истории"
                className="w-full rounded-xl border border-[#DFE9E7] bg-white px-3 py-2 text-xs font-bold text-[#263D45]"
              />
              <textarea
                rows={3}
                value={savedStoryText}
                onChange={(e) =>
                  onUpdateProject((prev) => ({
                    ...prev,
                    runnerGame: {
                      ...prev.runnerGame,
                      introStory: {
                        enabled: prev.runnerGame.introStory?.enabled ?? true,
                        title: prev.runnerGame.introStory?.title || 'Начало приключения',
                        ...(prev.runnerGame.introStory || {}),
                        text: e.target.value,
                      },
                    },
                  }))
                }
                placeholder="Напиши 2–3 предложения, с чего начинается приключение героя..."
                className="w-full rounded-xl border border-[#DFE9E7] bg-white px-3 py-2 text-xs text-[#263D45]"
              />
            </div>
          )}
        </div>

        {/* Full GoogleVidsVoiceSection directly visible (no hidden accordion!) */}
        <GoogleVidsVoiceSection
          storyTitle={savedStoryTitle || 'Начало приключения'}
          storyText={savedStoryText}
          voiceEnabled={intro?.voiceEnabled ?? true}
          audioAssetId={intro?.audioAssetId || ''}
          audioFileName={intro?.audioFileName || ''}
          audioDurationSec={intro?.audioDurationSec}
          audioSizeBytes={intro?.audioSizeBytes}
          audioStoryTextSnapshot={intro?.audioStoryTextSnapshot}
          audioObjectUrl={intro?.audioAssetId ? blobUrls[intro.audioAssetId] || '' : ''}
          onAudioExtracted={handleSaveExtractedVoice}
          onRemoveAudio={handleRemoveVoice}
          onChooseTextOnly={handleChooseTextOnly}
          onChooseGoogleVids={handleChooseGoogleVids}
          onConfirmKeepOldAudio={handleConfirmKeepOldAudio}
        />
      </section>
      </Lesson3SequentialStage>

      {/* SECTION 3: Only 2 Game Sound Effects */}
      <Lesson3SequentialStage
        subtleLocked
        testId="lesson4-sound-stage-sfx"
        unlocked={musicTaskDone && voiceTaskDone}
        lockHint={
          !musicTaskDone
            ? 'Сначала выполни задания 1 и 2 выше — тогда откроются звуковые эффекты!'
            : 'Загрузи озвучку или нажми «Пропустить озвучку → к звуковым эффектам» выше!'
        }
      >
      <section className="rounded-3xl bg-white border border-[#DFE9E7] p-5 space-y-4">
        <div className="flex items-center gap-2">
          <Volume2 className="w-5 h-5 text-[#168E86]" />
          <h3 className="font-display font-extrabold text-base sm:text-lg text-[#263D45]">
            3. Игровые звуковые эффекты (только 2 главных)
          </h3>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Effect 1: Hero Attack */}
          <div className="rounded-2xl bg-[#F8FBFA] border border-[#DFE9E7] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Swords className="w-4 h-4 text-[#168E86]" />
                <span className="text-sm font-display font-extrabold text-[#263D45]">
                  Звук атаки героя
                </span>
              </div>
              <div className="flex gap-1 bg-white p-0.5 rounded-lg border border-[#DFE9E7]">
                <button
                  type="button"
                  onClick={() => {
                    setAttackKind('melee');
                    triggerAttackPreview();
                    studioAudio.updateConfig({ ...audio, enabled: true }, blobUrlsRef.current);
                    studioAudio.playSfx(
                      'melee_attack',
                      audio.sfxPresets?.melee_attack ||
                        char.gameplay?.meleeSoundPreset ||
                        'melee-slash',
                    );
                  }}
                  className={`px-2 py-1 rounded-md text-[11px] font-bold cursor-pointer ${
                    attackKind === 'melee' ? 'bg-[#EAF8F6] text-[#116E67]' : 'text-[#5B737B]'
                  }`}
                >
                  Ближняя
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAttackKind('ranged');
                    triggerAttackPreview();
                    studioAudio.updateConfig({ ...audio, enabled: true }, blobUrlsRef.current);
                    studioAudio.playSfx(
                      'shoot',
                      audio.sfxPresets?.shoot ||
                        char.gameplay?.projectileSoundPreset ||
                        'shoot-laser',
                    );
                  }}
                  className={`px-2 py-1 rounded-md text-[11px] font-bold cursor-pointer ${
                    attackKind === 'ranged' ? 'bg-[#EAF8F6] text-[#116E67]' : 'text-[#5B737B]'
                  }`}
                >
                  Дальняя
                </button>
              </div>
            </div>

            {/* Live Hero Attack Preview Stage */}
            <button
              type="button"
              data-testid="lesson4-hero-attack-stage"
              onClick={() => {
                studioAudio.updateConfig({ ...audio, enabled: true }, blobUrlsRef.current);
                studioAudio.playSfx(attackEvent, currentAttackPreset);
                triggerAttackPreview();
              }}
              title="Нажми, чтобы ещё раз увидеть атаку и услышать звук"
              className="relative w-full h-36 rounded-2xl border border-[#CBE4DF] bg-gradient-to-b from-[#E9F6F4] via-[#F5FBFA] to-[#DCECE8] overflow-hidden flex items-end px-6 pb-4 cursor-pointer text-left group"
            >
              {/* Subtle studio ground */}
              <div className="absolute inset-x-0 bottom-0 h-5 bg-[#B9D8D2]/60 border-t border-[#9AC5BD]" />

              {/* Label top-left */}
              <div className="absolute top-2.5 left-3 flex items-center gap-1.5 text-[11px] font-extrabold text-[#116E67]">
                <span>{char.name || 'Твой герой'}</span>
                <span className="text-[#5B737B] font-semibold">
                  · {isAttacking ? (attackKind === 'ranged' ? 'Выстрел!' : 'Удар!') : 'нажми, чтобы ударить'}
                </span>
              </div>

              {/* Hero sprite + lunge/recoil animation */}
              <div
                key={`attack-hero-${attackAnimKey}`}
                className={`relative z-10 flex items-end ${
                  isAttacking
                    ? attackKind === 'ranged'
                      ? 'animate-hero-ranged'
                      : 'animate-hero-melee'
                    : ''
                }`}
              >
                {heroSprites.idle || heroSprites.attack ? (
                  <img
                    src={isAttacking ? heroSprites.attack || heroSprites.idle : heroSprites.idle || heroSprites.attack}
                    alt={char.name || 'Герой'}
                    className="h-24 w-auto max-w-[112px] object-contain drop-shadow-md select-none pointer-events-none"
                  />
                ) : (
                  <div className="w-16 h-20 rounded-2xl bg-[#20B5A7]/20 border border-[#20B5A7] flex items-center justify-center text-xs font-extrabold text-[#116E67]">
                    Герой
                  </div>
                )}
              </div>

              {/* Melee Slash Arc / Ranged Projectile FX */}
              {isAttacking && attackKind === 'melee' && (
                <svg
                  key={`slash-${attackAnimKey}`}
                  viewBox="0 0 80 80"
                  aria-hidden="true"
                  className="animate-hero-slash absolute left-28 bottom-7 w-20 h-20 pointer-events-none z-20"
                >
                  <path
                    d="M12 62 C 30 16, 62 12, 70 30 C 56 26, 36 36, 20 66 Z"
                    fill={char.gameplay?.meleeEffectColor || '#20B5A7'}
                    opacity="0.88"
                  />
                  <path
                    d="M22 58 C 36 28, 56 22, 64 31"
                    stroke="#FFFFFF"
                    strokeWidth="4"
                    strokeLinecap="round"
                    fill="none"
                  />
                </svg>
              )}

              {isAttacking && attackKind === 'ranged' && (
                <div
                  key={`proj-${attackAnimKey}`}
                  aria-hidden="true"
                  className="animate-hero-projectile absolute left-28 bottom-12 z-20 pointer-events-none flex items-center"
                >
                  {heroSprites.projectile ? (
                    <img
                      src={heroSprites.projectile}
                      alt=""
                      className="w-10 h-10 object-contain drop-shadow-md"
                    />
                  ) : (
                    <span
                      className="w-8 h-4 rounded-full shadow-md border-2 border-white"
                      style={{
                        backgroundColor:
                          char.gameplay?.projectileColor ||
                          char.gameplay?.meleeEffectColor ||
                          '#20B5A7',
                      }}
                    />
                  )}
                </div>
              )}

              {/* Target Dummy on the right */}
              <div className="relative z-10 ml-auto flex flex-col items-center">
                {isAttacking && (
                  <div
                    key={`burst-${attackAnimKey}`}
                    aria-hidden="true"
                    className="animate-hero-burst absolute -top-2 w-12 h-12 rounded-full border-4 border-[#F3C54A] bg-[#FFF9E8]/70 pointer-events-none"
                  />
                )}
                <div
                  className={`w-10 h-12 rounded-xl border-2 flex items-center justify-center text-base font-extrabold transition-transform ${
                    isAttacking
                      ? 'bg-[#FFF2EC] border-[#F28C69] scale-95'
                      : 'bg-white/90 border-[#B9CFCB]'
                  }`}
                  aria-hidden="true"
                >
                  🎯
                </div>
              </div>
            </button>

            <div className="flex flex-wrap gap-1.5">
              {SFX_ALTERNATIVES[attackEvent].map((opt) => {
                const selected = currentAttackPreset === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => applySfx(attackEvent, opt.id)}
                    className={`min-h-[34px] px-2.5 py-1 rounded-xl border text-xs font-bold cursor-pointer ${
                      selected
                        ? 'bg-[#EAF8F6] border-[#20B5A7] text-[#116E67]'
                        : 'bg-white border-[#DFE9E7] text-[#263D45] hover:border-[#20B5A7]/50'
                    }`}
                  >
                    {opt.title}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  studioAudio.updateConfig({ ...audio, enabled: true }, blobUrlsRef.current);
                  studioAudio.playSfx(attackEvent, currentAttackPreset);
                  triggerAttackPreview();
                }}
                className="min-h-[34px] px-3 py-1 rounded-xl bg-[#20B5A7] hover:bg-[#168E86] text-white text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer"
              >
                <Play className="w-3 h-3 fill-current" />
                <span>Прослушать</span>
              </button>
              <label className="min-h-[34px] px-3 py-1 rounded-xl border border-[#DFE9E7] bg-white hover:bg-[#EAF8F6] text-xs font-bold text-[#263D45] inline-flex items-center gap-1 cursor-pointer">
                {busySlot === `sfx-${attackEvent}` ? (
                  <Loader2 className="w-3 h-3 animate-spin" />
                ) : (
                  <Upload className="w-3 h-3" />
                )}
                <span>Свой файл</span>
                <input
                  type="file"
                  accept=".mp3,.wav,.ogg,.m4a,audio/*"
                  className="sr-only"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    e.target.value = '';
                    if (f) void handleUploadSfx(attackEvent, f);
                  }}
                />
              </label>
              {currentAttackPreset.startsWith('blob:') && (
                <button
                  type="button"
                  onClick={() =>
                    applySfx(attackEvent, attackKind === 'ranged' ? 'shoot-laser' : 'melee-slash')
                  }
                  className="min-h-[34px] px-2.5 py-1 rounded-xl border border-[#DFE9E7] bg-white text-[11px] font-bold text-[#667D82] inline-flex items-center gap-1 cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Сбросить</span>
                </button>
              )}
            </div>
          </div>

          {/* Effect 2: Player Damage */}
          <div className="rounded-2xl bg-[#F8FBFA] border border-[#DFE9E7] p-4 space-y-3">
            <div className="flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-[#D96B43]" />
              <span className="text-sm font-display font-extrabold text-[#263D45]">
                Звук получения урона
              </span>
            </div>

            {/* Live Hero Damage Preview Stage */}
            <button
              type="button"
              data-testid="lesson4-hero-damage-stage"
              onClick={() => {
                studioAudio.updateConfig({ ...audio, enabled: true }, blobUrlsRef.current);
                studioAudio.playSfx('player_damage', currentDamagePreset);
                triggerDamagePreview();
              }}
              title="Нажми, чтобы проверить реакцию героя на урон"
              className={`relative w-full h-36 rounded-2xl border overflow-hidden flex items-end justify-center pb-4 cursor-pointer transition-colors ${
                isDamaged
                  ? 'border-[#F28C69] bg-gradient-to-b from-[#FFE6DC] via-[#FFF4EE] to-[#FBD5C5]'
                  : 'border-[#ECD3C7] bg-gradient-to-b from-[#FFF7F3] via-[#FFFDFC] to-[#F4E3DB]'
              }`}
            >
              <div className="absolute inset-x-0 bottom-0 h-5 bg-[#E6C8BA]/65 border-t border-[#D9B4A3]" />
              <div className="absolute top-2.5 left-3 flex items-center gap-1.5 text-[11px] font-extrabold text-[#9B3B1E]">
                <span>{char.name || 'Твой герой'}</span>
                <span className="text-[#7E5B4E] font-semibold">
                  · {isDamaged ? 'Ой! Урон!' : 'нажми, чтобы проверить'}
                </span>
              </div>

              <div
                key={`damage-hero-${damageAnimKey}`}
                className={`relative z-10 flex items-end ${isDamaged ? 'animate-hero-damage' : ''}`}
              >
                {heroSprites.idle || heroSprites.hit ? (
                  <img
                    src={isDamaged ? heroSprites.hit || heroSprites.idle : heroSprites.idle || heroSprites.hit}
                    alt={char.name || 'Герой'}
                    className={`h-24 w-auto max-w-[112px] object-contain drop-shadow-md select-none pointer-events-none transition-[filter] ${
                      isDamaged ? 'brightness-110 saturate-150' : ''
                    }`}
                  />
                ) : (
                  <div className="w-16 h-20 rounded-2xl bg-[#F28C69]/20 border border-[#F28C69] flex items-center justify-center text-xs font-extrabold text-[#9B3B1E]">
                    Герой
                  </div>
                )}
              </div>

              {isDamaged && (
                <div
                  key={`dmg-burst-${damageAnimKey}`}
                  aria-hidden="true"
                  className="animate-hero-burst absolute bottom-14 w-16 h-16 rounded-full border-4 border-[#E1523D] bg-[#FFF0EC]/65 pointer-events-none"
                />
              )}
            </button>

            <div className="flex flex-wrap gap-1.5">
              {SFX_ALTERNATIVES.player_damage.map((opt) => {
                const selected = currentDamagePreset === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => applySfx('player_damage', opt.id)}
                    className={`min-h-[34px] px-2.5 py-1 rounded-xl border text-xs font-bold cursor-pointer ${
                      selected
                        ? 'bg-[#FFF2EC] border-[#F28C69] text-[#9B3B1E]'
                        : 'bg-white border-[#DFE9E7] text-[#263D45] hover:border-[#F28C69]/50'
                    }`}
                  >
                    {opt.title}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  studioAudio.updateConfig({ ...audio, enabled: true }, blobUrlsRef.current);
                  studioAudio.playSfx('player_damage', currentDamagePreset);
                  triggerDamagePreview();
                }}
                className="min-h-[34px] px-3 py-1 rounded-xl bg-[#F28C69] hover:bg-[#D97452] text-white text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer"
              >
                <Play className="w-3 h-3 fill-current" />
                <span>Прослушать</span>
              </button>
              <label className="min-h-[34px] px-3 py-1 rounded-xl border border-[#DFE9E7] bg-white hover:bg-[#FFF2EC] text-xs font-bold text-[#263D45] inline-flex items-center gap-1 cursor-pointer">
                {busySlot === 'sfx-player_damage' ? (
                  <Loader2 className="w-3 h-3 animate-spin" />
                ) : (
                  <Upload className="w-3 h-3" />
                )}
                <span>Свой файл</span>
                <input
                  type="file"
                  accept=".mp3,.wav,.ogg,.m4a,audio/*"
                  className="sr-only"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    e.target.value = '';
                    if (f) void handleUploadSfx('player_damage', f);
                  }}
                />
              </label>
              {currentDamagePreset.startsWith('blob:') && (
                <button
                  type="button"
                  onClick={() => applySfx('player_damage', 'damage-crunch')}
                  className="min-h-[34px] px-2.5 py-1 rounded-xl border border-[#DFE9E7] bg-white text-[11px] font-bold text-[#667D82] inline-flex items-center gap-1 cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Сбросить</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </section>
      </Lesson3SequentialStage>
    </div>
  );
}
