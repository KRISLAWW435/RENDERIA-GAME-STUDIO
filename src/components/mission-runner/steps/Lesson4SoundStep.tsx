import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  Check,
  Copy,
  ExternalLink,
  Loader2,
  Mic,
  MoreHorizontal,
  Music,
  Play,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Square,
  Swords,
  Upload,
  Volume2,
} from 'lucide-react';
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
  saveAssetBlob,
} from '../../../storage/indexeddb';
import type {
  AssetRecord,
  Lesson3MusicIdeaState,
  Project,
} from '../../../types/project';
import { validateUploadedAudioFile } from '../../../utils/audioValidation';
import {
  MUSIC_INSTRUMENT_OPTIONS,
  MUSIC_MOOD_OPTIONS,
  MUSIC_NUANCE_OPTIONS,
  MUSIC_STYLE_OPTIONS,
  MUSIC_TARGET_OPTIONS,
  MUSIC_TEMPO_OPTIONS,
  buildMusicGenerationPrompt,
} from '../../../utils/soundPromptBuilder';
import { soundFx } from '../../../utils/soundFx';
import { getMarkSpriteKey } from '../../../utils/spriteAssets';
import { SpriteImage } from '../../common/SpriteImage';
import { GoogleVidsVoiceSection } from './GoogleVidsVoiceSection';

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
  const flowScreenshotSrc = `${import.meta.env.BASE_URL}${FLOW_MUSIC_DOWNLOAD_SCREENSHOT}`;

  const [blobUrls, setBlobUrls] = useState<Record<string, string>>({});
  const blobUrlsRef = useRef<Record<string, string>>({});
  const [playingMusicSlot, setPlayingMusicSlot] = useState<'menu' | 'gameplay' | null>(null);
  const [busySlot, setBusySlot] = useState<string | null>(null);
  const [dragMusicSlot, setDragMusicSlot] = useState<'menu' | 'gameplay' | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [storyEditorOpen, setStoryEditorOpen] = useState(false);
  const [promptCopied, setPromptCopied] = useState(false);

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
    return {
      ...base,
      generatedPrompt: buildMusicGenerationPrompt({
        ...base,
        worldName: project.gameBrief?.world,
      }),
    };
  }, [l4.soundMusicIdea, project.missions, project.gameBrief?.world]);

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

  const generatedMusicPrompt = useMemo(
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
        worldName: project.gameBrief?.world,
        variantSeed: musicIdea.variantSeed,
      }),
    [musicIdea, project.gameBrief?.world],
  );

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
      Object.values(blobUrlsRef.current).forEach((u) => URL.revokeObjectURL(u));
      blobUrlsRef.current = {};
    };
  }, []);

  const registerBlobUrl = useCallback((ref: string, blob: Blob): string => {
    const prevUrl = blobUrlsRef.current[ref];
    if (prevUrl) URL.revokeObjectURL(prevUrl);
    const url = URL.createObjectURL(blob);
    blobUrlsRef.current = { ...blobUrlsRef.current, [ref]: url };
    setBlobUrls({ ...blobUrlsRef.current });
    return url;
  }, []);

  const commitMusicIdea = (
    patch: Partial<Lesson3MusicIdeaState>,
    incrementVariant = false,
  ) => {
    const nextVariantSeed = incrementVariant
      ? (musicIdea.variantSeed ?? 0) + 1
      : (patch.variantSeed ?? musicIdea.variantSeed ?? 0);
    const merged: Lesson3MusicIdeaState = {
      ...musicIdea,
      ...patch,
      variantSeed: nextVariantSeed,
    };
    const nextPrompt = buildMusicGenerationPrompt({
      primaryMood: merged.primaryMood,
      secondaryMood: merged.secondaryMood,
      style: merged.style,
      customStyle: merged.customStyle,
      instruments: merged.instruments,
      tempo: merged.tempo,
      nuance: merged.nuance,
      target: merged.target,
      description: merged.description,
      worldName: project.gameBrief?.world,
      variantSeed: merged.variantSeed,
    });
    const nextIdea: Lesson3MusicIdeaState = { ...merged, generatedPrompt: nextPrompt };
    setMusicIdea(nextIdea);
    setPromptCopied(false);
    onUpdateProject((prev) => withLesson4State(prev, { soundMusicIdea: nextIdea }));
  };

  const toggleInstrument = (instrumentId: string) => {
    soundFx.playClick();
    const exists = musicIdea.instruments.includes(instrumentId);
    const nextList = exists
      ? musicIdea.instruments.filter((id) => id !== instrumentId)
      : [...musicIdea.instruments, instrumentId];
    commitMusicIdea({ instruments: nextList });
  };

  const handleCopyMusicPrompt = async () => {
    const ok = await copyTextSafe(generatedMusicPrompt);
    if (ok) {
      soundFx.playSuccess();
      setPromptCopied(true);
      window.setTimeout(() => setPromptCopied(false), 2600);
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
      if (mode === 'single') {
        const chosen = next.runnerGame.audio.menuMusicId || 'adventure';
        return {
          ...next,
          runnerGame: {
            ...next.runnerGame,
            audio: {
              ...next.runnerGame.audio,
              enabled: true,
              menuMusicId: chosen,
              gameplayMusicId: chosen,
            },
          },
        };
      }
      return next;
    });
  };

  const applyMusicRef = (slot: 'menu' | 'gameplay', ref: string) => {
    studioAudio.stopMusic();
    setPlayingMusicSlot(null);
    onUpdateProject((prev) => {
      const prevAudio = prev.runnerGame.audio;
      const nextAudio =
        musicMode === 'single'
          ? { ...prevAudio, enabled: true, menuMusicId: ref, gameplayMusicId: ref }
          : slot === 'menu'
            ? { ...prevAudio, enabled: true, menuMusicId: ref }
            : { ...prevAudio, enabled: true, gameplayMusicId: ref };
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
      onUpdateProject((prev) => {
        const prevAudio = prev.runnerGame.audio;
        const nextAudio =
          musicMode === 'single'
            ? { ...prevAudio, enabled: true, menuMusicId: ref, gameplayMusicId: ref }
            : slot === 'menu'
              ? { ...prevAudio, enabled: true, menuMusicId: ref }
              : { ...prevAudio, enabled: true, gameplayMusicId: ref };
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
    const activeRef = slot === 'menu' ? audio.menuMusicId || 'adventure' : audio.gameplayMusicId || 'adventure';
    const isCustom = activeRef.startsWith('blob:');
    const isPlaying = playingMusicSlot === slot;
    const isDragging = dragMusicSlot === slot;
    return (
      <div
        data-testid={`lesson4-music-slot-${slot}`}
        className="rounded-2xl bg-[#F8FBFA] border border-[#DFE9E7] p-4 space-y-3.5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-sm font-display font-extrabold text-[#263D45]">{title}</div>
            <div className="text-[11px] text-[#5B737B]">{subtitle}</div>
          </div>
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
              <button
                type="button"
                onClick={() => applyMusicRef(slot, 'adventure')}
                className="min-h-[38px] px-3 py-1.5 rounded-xl border border-[#DFE9E7] bg-white hover:bg-[#FFF2EC] text-xs font-bold text-[#667D82] inline-flex items-center gap-1 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Вернуть стандартный</span>
              </button>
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
  const savedStoryText = intro?.text || '';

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
                Собери промпт и создай трек на flowmusic.app
              </h4>
              <p className="text-xs sm:text-sm text-[#4C656C] leading-relaxed">
                Выбери жанр, настроение, инструменты и атмосферу ниже. Промпт соберётся сам — останется скопировать его, вставить в Google Flow Music и скачать MP3.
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

          {/* Simple Interactive Prompt Constructor */}
          <div data-testid="lesson4-music-prompt-builder" className="space-y-4">
            {/* 1. Mood */}
            <div className="space-y-2">
              <div className="text-xs font-extrabold text-[#263D45]">
                Шаг 1. Выбери настроение музыки:
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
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
                      className={`rounded-xl border p-2.5 text-left transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#EAF8F6] border-[#20B5A7] text-[#116E67] shadow-xs'
                          : 'bg-white border-[#DFE9E7] text-[#263D45] hover:border-[#20B5A7]/50'
                      }`}
                    >
                      <div className="text-xs font-extrabold flex items-center gap-1.5">
                        <span aria-hidden="true">{mood.badge}</span>
                        <span className="truncate">{mood.label}</span>
                      </div>
                      <div className="text-[10px] opacity-80 leading-snug mt-0.5 line-clamp-1">
                        {mood.description}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 2. Genre / Style */}
            <div className="space-y-2">
              <div className="text-xs font-extrabold text-[#263D45]">
                Шаг 2. Выбери жанр и звучание:
              </div>
              <div className="flex flex-wrap gap-2">
                {MUSIC_STYLE_OPTIONS.map((styleOpt) => {
                  const active = musicIdea.style === styleOpt.id;
                  return (
                    <button
                      key={styleOpt.id}
                      type="button"
                      data-testid={`l4-music-style-${styleOpt.id}`}
                      onClick={() => {
                        soundFx.playClick();
                        commitMusicIdea({ style: styleOpt.id });
                      }}
                      className={`min-h-[36px] px-3 py-1.5 rounded-xl border text-xs font-bold cursor-pointer transition-colors ${
                        active
                          ? 'bg-[#20B5A7] border-[#20B5A7] text-white'
                          : 'bg-white border-[#DFE9E7] text-[#263D45] hover:border-[#20B5A7]/60'
                      }`}
                    >
                      {styleOpt.label}
                    </button>
                  );
                })}
              </div>
              {musicIdea.style === 'custom' && (
                <input
                  type="text"
                  value={musicIdea.customStyle || ''}
                  onChange={(e) => commitMusicIdea({ customStyle: e.target.value })}
                  placeholder="Напиши свой жанр, например: лёгкий джаз или космический синтвейв"
                  className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-[#20B5A7]/50 bg-white text-xs text-[#263D45]"
                />
              )}
            </div>

            {/* 3. Atmosphere / Nuance + Tempo */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="space-y-2">
                <div className="text-xs font-extrabold text-[#263D45]">
                  Шаг 3. Атмосфера и оттенок:
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {MUSIC_NUANCE_OPTIONS.map((nuance) => {
                    const active = musicIdea.nuance === nuance.id;
                    return (
                      <button
                        key={nuance.id}
                        type="button"
                        onClick={() => {
                          soundFx.playClick();
                          commitMusicIdea({ nuance: active ? undefined : nuance.id });
                        }}
                        className={`min-h-[34px] px-3 py-1 rounded-xl border text-xs font-bold cursor-pointer ${
                          active
                            ? 'bg-[#EFEAFB] border-[#6E52B8] text-[#4B3687]'
                            : 'bg-white border-[#DFE9E7] text-[#263D45] hover:border-[#9679DD]'
                        }`}
                      >
                        {nuance.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2">
                <div className="text-xs font-extrabold text-[#263D45]">
                  Шаг 4. Темп (скорость музыки):
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {MUSIC_TEMPO_OPTIONS.map((tempo) => {
                    const active = musicIdea.tempo === tempo.id;
                    return (
                      <button
                        key={tempo.id}
                        type="button"
                        onClick={() => {
                          soundFx.playClick();
                          commitMusicIdea({ tempo: tempo.id });
                        }}
                        className={`min-h-[34px] px-3 py-1 rounded-xl border text-xs font-bold cursor-pointer ${
                          active
                            ? 'bg-[#FFF9E8] border-[#D99B16] text-[#7D5700]'
                            : 'bg-white border-[#DFE9E7] text-[#263D45] hover:border-[#F3C54A]'
                        }`}
                      >
                        {tempo.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* 4. Instruments */}
            <div className="space-y-2">
              <div className="text-xs font-extrabold text-[#263D45]">
                Шаг 5. Выбери инструменты (можно несколько):
              </div>
              <div className="flex flex-wrap gap-1.5">
                {MUSIC_INSTRUMENT_OPTIONS.map((inst) => {
                  const active = musicIdea.instruments.includes(inst.id);
                  return (
                    <button
                      key={inst.id}
                      type="button"
                      onClick={() => toggleInstrument(inst.id)}
                      className={`min-h-[34px] px-3 py-1 rounded-xl border text-xs font-bold cursor-pointer ${
                        active
                          ? 'bg-[#EAF8F6] border-[#20B5A7] text-[#116E67]'
                          : 'bg-white border-[#DFE9E7] text-[#263D45] hover:border-[#20B5A7]/60'
                      }`}
                    >
                      {active ? '✓ ' : ''}
                      {inst.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 5. Target & Custom Wish */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="space-y-2">
                <div className="text-xs font-extrabold text-[#263D45]">
                  Шаг 6. Где будет звучать этот трек?
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {MUSIC_TARGET_OPTIONS.map((opt) => {
                    const active = musicIdea.target === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          soundFx.playClick();
                          commitMusicIdea({ target: opt.id });
                          if (opt.id === 'both' && musicMode !== 'single') setMode('single');
                          if (opt.id !== 'both' && musicMode !== 'dual') setMode('dual');
                        }}
                        className={`rounded-xl border p-2 text-left cursor-pointer ${
                          active
                            ? 'bg-[#EAF8F6] border-[#20B5A7] text-[#116E67]'
                            : 'bg-white border-[#DFE9E7] text-[#263D45] hover:border-[#20B5A7]/60'
                        }`}
                      >
                        <div className="text-[11px] font-extrabold leading-snug">{opt.label}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <label className="block space-y-2">
                <span className="text-xs font-extrabold text-[#263D45]">
                  Своя деталь (необязательно):
                </span>
                <input
                  type="text"
                  value={musicIdea.description}
                  onChange={(e) => commitMusicIdea({ description: e.target.value })}
                  placeholder="Например: звуки зимнего ветра или космические искорки"
                  className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-[#DFE9E7] bg-white text-xs text-[#263D45] focus:outline-hidden focus:border-[#20B5A7]"
                />
              </label>
            </div>

            {/* Generated Prompt Preview & Copy */}
            <div className="rounded-2xl bg-white border-2 border-[#20B5A7]/45 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-extrabold text-[#116E67]">
                  Твой готовый промпт — скопируй его и вставь в Google Flow Music:
                </div>
                <button
                  type="button"
                  onClick={() => {
                    soundFx.playClick();
                    commitMusicIdea({}, true);
                  }}
                  className="text-xs font-bold text-[#5B737B] hover:text-[#116E67] inline-flex items-center gap-1 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Другой вариант</span>
                </button>
              </div>
              <div
                data-testid="lesson4-music-prompt-text"
                className="rounded-xl bg-[#F4F8F7] border border-[#DFE9E7] p-3 text-xs sm:text-sm text-[#263D45] leading-relaxed select-all"
              >
                {generatedMusicPrompt}
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  data-testid="lesson4-copy-music-prompt-btn"
                  onClick={() => void handleCopyMusicPrompt()}
                  className="min-h-[46px] px-5 py-2.5 rounded-xl bg-[#263D45] hover:bg-[#1B2C32] text-white text-xs sm:text-sm font-extrabold inline-flex items-center gap-2 cursor-pointer"
                >
                  {promptCopied ? (
                    <>
                      <Check className="w-4 h-4 text-[#4AE0D2]" />
                      <span>Промпт скопирован!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-4 h-4" />
                      <span>Скопировать промпт</span>
                    </>
                  )}
                </button>
                <a
                  href={FLOW_MUSIC_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => soundFx.playClick()}
                  className="min-h-[46px] px-5 py-2.5 rounded-xl bg-[#20B5A7] hover:bg-[#168E86] text-white text-xs sm:text-sm font-extrabold inline-flex items-center gap-2"
                >
                  <span>Открыть flowmusic.app</span>
                  <ExternalLink className="w-4 h-4" />
                </a>
              </div>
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
            'Звучит в главном меню, вступлении и на всех уровнях',
          )
        ) : (
          <div className="space-y-3">
            {renderMusicSlot(
              'menu',
              'Музыка меню и вступления (сюда загружаем MP3)',
              'Встречает игрока на стартовом экране',
            )}
            {renderMusicSlot(
              'gameplay',
              'Музыка во время игры (сюда загружаем MP3)',
              'Включается на всех уровнях',
            )}
          </div>
        )}
      </section>

      {/* SECTION 2: Google Vids Voiceover (Moved prominently from Lesson 3) */}
      <section className="rounded-3xl bg-white border border-[#DFE9E7] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Mic className="w-5 h-5 text-[#6E52B8]" />
            <h3 className="font-display font-extrabold text-base sm:text-lg text-[#263D45]">
              2. Голосовая озвучка вступления
            </h3>
            <span className="px-2 py-0.5 rounded-lg bg-[#EFEAFB] text-[#4B3687] text-[10px] font-extrabold uppercase">
              Необязательно
            </span>
          </div>
          <button
            type="button"
            onClick={() => setStoryEditorOpen((v) => !v)}
            className="text-xs font-bold text-[#6E52B8] hover:underline cursor-pointer"
          >
            {storyEditorOpen ? 'Скрыть редактор текста' : 'Изменить текст истории'}
          </button>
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

      {/* SECTION 3: Only 2 Game Sound Effects */}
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
                  onClick={() => setAttackKind('melee')}
                  className={`px-2 py-1 rounded-md text-[11px] font-bold cursor-pointer ${
                    attackKind === 'melee' ? 'bg-[#EAF8F6] text-[#116E67]' : 'text-[#5B737B]'
                  }`}
                >
                  Ближняя
                </button>
                <button
                  type="button"
                  onClick={() => setAttackKind('ranged')}
                  className={`px-2 py-1 rounded-md text-[11px] font-bold cursor-pointer ${
                    attackKind === 'ranged' ? 'bg-[#EAF8F6] text-[#116E67]' : 'text-[#5B737B]'
                  }`}
                >
                  Дальняя
                </button>
              </div>
            </div>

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
    </div>
  );
}
