import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  Loader2,
  Mic,
  Music,
  Play,
  RotateCcw,
  ShieldAlert,
  Square,
  Swords,
  Trash2,
  Upload,
  Volume2,
} from 'lucide-react';
import {
  MUSIC_PRESETS,
  SFX_ALTERNATIVES,
  studioAudio,
} from '../../../audio/audioEngine';
import { introVoice } from '../../../audio/introVoiceEngine';
import {
  extractAudioFromVideoFile,
  type ExtractedAudioResult,
} from '../../../audio/mp4AudioExtractor';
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
import type { AssetRecord, Project } from '../../../types/project';
import {
  formatAudioDuration,
  formatAudioSize,
  validateUploadedAudioFile,
} from '../../../utils/audioValidation';
import { soundFx } from '../../../utils/soundFx';
import { getMarkSpriteKey } from '../../../utils/spriteAssets';
import { SpriteImage } from '../../common/SpriteImage';
import { GoogleVidsVoiceSection } from './GoogleVidsVoiceSection';

interface Lesson4SoundStepProps {
  project: Project;
  onUpdateProject: (updater: (prev: Project) => Project) => void;
}

type AttackKind = 'melee' | 'ranged';

export function Lesson4SoundStep({
  project,
  onUpdateProject,
}: Lesson4SoundStepProps) {
  const l4 = getLesson4State(project);
  const audio = project.runnerGame.audio;
  const intro = project.runnerGame.introStory;

  const [blobUrls, setBlobUrls] = useState<Record<string, string>>({});
  const blobUrlsRef = useRef<Record<string, string>>({});
  const [playingMusicSlot, setPlayingMusicSlot] = useState<'menu' | 'gameplay' | null>(null);
  const [voicePlaying, setVoicePlaying] = useState(false);
  const [busySlot, setBusySlot] = useState<string | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [vidsGuideOpen, setVidsGuideOpen] = useState(false);
  const [storyEditorOpen, setStoryEditorOpen] = useState(false);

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
        if (rec.mimeType?.startsWith('audio/') || rec.assetId.startsWith('aud-') || rec.assetId.startsWith('voice-')) {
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
    setVoicePlaying(false);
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
        setStatusError(check.error || 'Не удалось загрузить аудиофайл. Поддерживаются MP3, WAV, OGG и M4A.');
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
      const ref = `blob:${assetId}`;
      await saveAssetBlob(project.projectId, assetId, result.blob, result.fileName);
      registerBlobUrl(ref, result.blob);
      const record: AssetRecord = {
        assetId,
        fileName: result.fileName,
        mimeType: result.mimeType,
        size: result.sizeBytes,
        purpose: 'audio',
        materialRole: 'audio',
        label: 'Голосовая озвучка вступления',
        createdAt: new Date().toISOString(),
      };
      const now = new Date().toISOString();
      onUpdateProject((prev) => {
        const prevIntro = prev.runnerGame.introStory;
        return {
          ...prev,
          assets: [record, ...prev.assets],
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
              audioStoryTextSnapshot: prevIntro?.text || '',
            },
          },
        };
      });
      soundFx.playSuccess();
    },
    [onUpdateProject, project.projectId, registerBlobUrl],
  );

  const handleUploadVoiceFile = async (file: File) => {
    setStatusError(null);
    setBusySlot('voice');
    try {
      const isVideo =
        file.type.startsWith('video/') || file.name.toLowerCase().endsWith('.mp4');
      if (isVideo) {
        const extracted = await extractAudioFromVideoFile(file);
        await handleSaveExtractedVoice(extracted);
      } else {
        const check = await validateUploadedAudioFile(file);
        if (!check.valid) {
          setStatusError(check.error || 'Поддерживаются MP3, WAV, OGG, M4A или видео MP4.');
          return;
        }
        await handleSaveExtractedVoice({
          blob: file,
          fileName: file.name,
          mimeType: check.mimeType || file.type || 'audio/mpeg',
          durationSec: check.durationSec,
          sizeBytes: file.size,
          extractionMode: 'copy',
        });
      }
    } catch (err) {
      setStatusError(
        err instanceof Error && err.message
          ? err.message
          : 'Не удалось обработать файл озвучки. Попробуй MP3, WAV или короткий MP4.',
      );
    } finally {
      setBusySlot(null);
    }
  };

  const handleRemoveVoice = async () => {
    introVoice.stop();
    setVoicePlaying(false);
    const prevRef = intro?.audioAssetId;
    if (prevRef?.startsWith('blob:')) {
      await deleteAssetBlob(project.projectId, prevRef.slice(5)).catch(() => {});
    }
    onUpdateProject((prev) => {
      const prevIntro = prev.runnerGame.introStory;
      if (!prevIntro) return prev;
      return {
        ...prev,
        runnerGame: {
          ...prev.runnerGame,
          introStory: {
            ...prevIntro,
            voiceEnabled: false,
            audioAssetId: undefined,
            audioFileName: undefined,
            audioDurationSec: undefined,
            audioSizeBytes: undefined,
            audioMimeType: undefined,
          },
        },
      };
    });
  };

  const togglePlayVoice = () => {
    const ref = intro?.audioAssetId;
    if (!ref) return;
    if (voicePlaying) {
      introVoice.stop();
      setVoicePlaying(false);
      return;
    }
    studioAudio.stopMusic();
    setPlayingMusicSlot(null);
    const url = blobUrls[ref];
    if (!url) {
      setStatusError('Файл озвучки ещё загружается или не найден.');
      return;
    }
    const res = introVoice.speak({
      text: intro?.text || 'Вступление',
      voiceSource: 'audio',
      audioUrl: url,
    });
    if (res.ok) {
      setVoicePlaying(true);
      const durMs = Math.max(1500, ((intro?.audioDurationSec ?? 5) + 0.5) * 1000);
      window.setTimeout(() => setVoicePlaying(false), durMs);
    }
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
    return (
      <div className="rounded-2xl bg-[#F8FBFA] border border-[#DFE9E7] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-sm font-display font-extrabold text-[#263D45]">{title}</div>
            <div className="text-[11px] text-[#5B737B]">{subtitle}</div>
          </div>
          <button
            type="button"
            onClick={() => togglePlayMusic(slot, activeRef)}
            className={`min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer ${
              isPlaying
                ? 'bg-[#263D45] text-white'
                : 'bg-[#20B5A7] hover:bg-[#168E86] text-white'
            }`}
          >
            {isPlaying ? <Square className="w-3.5 h-3.5 fill-current" /> : <Play className="w-3.5 h-3.5 fill-current" />}
            <span>{isPlaying ? 'Стоп' : 'Послушать'}</span>
          </button>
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

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <label className="min-h-[36px] px-3 py-1.5 rounded-xl border border-[#DFE9E7] bg-white hover:bg-[#EAF8F6] text-xs font-bold text-[#263D45] inline-flex items-center gap-1.5 cursor-pointer">
            {busySlot === `music-${slot}` ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin text-[#20B5A7]" />
            ) : (
              <Upload className="w-3.5 h-3.5 text-[#168E86]" />
            )}
            <span>{isCustom ? 'Заменить свой файл' : 'Загрузить свою музыку (MP3/WAV)'}</span>
            <input
              type="file"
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
            <div className="flex items-center gap-2 text-xs">
              <span className="text-[#116E67] font-bold truncate max-w-[200px]">
                Файл: {findAssetFileName(activeRef)}
              </span>
              <button
                type="button"
                onClick={() => applyMusicRef(slot, 'adventure')}
                className="min-h-[30px] px-2.5 py-1 rounded-lg border border-[#DFE9E7] bg-white hover:bg-[#FFF2EC] text-[11px] font-bold text-[#667D82] inline-flex items-center gap-1 cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Сбросить</span>
              </button>
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-5" data-testid="lesson4-sound-step">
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
            Загружать свои файлы не обязательно — стандартные звуки студии уже работают и готовы к выпуску.
          </p>
        </div>
      </div>

      {statusError && (
        <div className="rounded-2xl bg-[#FFF2EC] border border-[#F28C69] p-3 text-xs font-bold text-[#9B3B1E]">
          {statusError}
        </div>
      )}

      {/* 4.1 Music */}
      <section className="rounded-3xl bg-white border border-[#DFE9E7] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Music className="w-5 h-5 text-[#168E86]" />
            <h3 className="font-display font-extrabold text-base sm:text-lg text-[#263D45]">
              1. Фоновая музыка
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
              1 трек на всю игру (рекомендуем)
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

        {musicMode === 'single' ? (
          renderMusicSlot('menu', 'Общая музыка игры', 'Звучит в главном меню, вступлении и на всех уровнях')
        ) : (
          <div className="space-y-3">
            {renderMusicSlot('menu', 'Музыка меню и вступления', 'Встречает игрока на стартовом экране')}
            {renderMusicSlot('gameplay', 'Музыка во время игры (доп.)', 'Включается на всех уровнях')}
          </div>
        )}
      </section>

      {/* 4.2 Voiceover (Optional) */}
      <section className="rounded-3xl bg-white border border-[#DFE9E7] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Mic className="w-5 h-5 text-[#6E52B8]" />
            <h3 className="font-display font-extrabold text-base sm:text-lg text-[#263D45]">
              2. Голосовая озвучка вступления
            </h3>
            <span className="px-2 py-0.5 rounded-lg bg-[#EFEAFB] text-[#4B3687] text-[10px] font-extrabold uppercase">
              Дополнительно
            </span>
          </div>
          <button
            type="button"
            onClick={() => setStoryEditorOpen((v) => !v)}
            className="text-xs font-bold text-[#168E86] hover:underline cursor-pointer"
          >
            {storyEditorOpen ? 'Скрыть текст истории' : 'Проверить / изменить текст истории'}
          </button>
        </div>

        {storyEditorOpen && (
          <div className="rounded-2xl bg-[#F8FBFA] border border-[#DFE9E7] p-3.5 space-y-2.5">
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
            <textarea
              rows={3}
              value={intro?.text || ''}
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

        <div className="rounded-2xl bg-[#FAF9FE] border border-[#9679DD]/35 p-4 flex flex-wrap items-center justify-between gap-3">
          {intro?.audioAssetId && intro.voiceEnabled ? (
            <>
              <div className="space-y-0.5 min-w-0">
                <div className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#4B3687]">
                  <CheckCircle2 className="w-4 h-4 text-[#20B5A7]" />
                  <span className="truncate">{intro.audioFileName || 'Озвучка добавлена'}</span>
                </div>
                <div className="text-[11px] text-[#5B737B]">
                  {formatAudioDuration(intro.audioDurationSec)} · {formatAudioSize(intro.audioSizeBytes)}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={togglePlayVoice}
                  className="min-h-[36px] px-3 py-1.5 rounded-xl bg-[#6E52B8] hover:bg-[#583D9E] text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {voicePlaying ? <Square className="w-3.5 h-3.5 fill-current" /> : <Play className="w-3.5 h-3.5 fill-current" />}
                  <span>{voicePlaying ? 'Стоп' : 'Послушать'}</span>
                </button>
                <label className="min-h-[36px] px-3 py-1.5 rounded-xl border border-[#DFE9E7] bg-white text-xs font-bold text-[#263D45] inline-flex items-center gap-1.5 cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  <span>Заменить</span>
                  <input
                    type="file"
                    accept=".mp3,.wav,.ogg,.m4a,.mp4,audio/*,video/mp4"
                    className="sr-only"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      e.target.value = '';
                      if (f) void handleUploadVoiceFile(f);
                    }}
                  />
                </label>
                <button
                  type="button"
                  onClick={() => void handleRemoveVoice()}
                  className="min-h-[36px] px-3 py-1.5 rounded-xl border border-[#F28C69]/50 bg-white hover:bg-[#FFF2EC] text-xs font-bold text-[#9B3B1E] inline-flex items-center gap-1 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Удалить</span>
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="text-xs text-[#4C656C] max-w-md">
                Загрузи запись голоса (MP3, WAV, OGG, M4A) или короткое видео MP4 — мы сами достанем звук для вступления. Можно пропустить!
              </div>
              <label className="min-h-[40px] px-4 py-2 rounded-xl bg-[#6E52B8] hover:bg-[#583D9E] text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer">
                {busySlot === 'voice' ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Upload className="w-4 h-4" />
                )}
                <span>Загрузить озвучку (аудио или MP4)</span>
                <input
                  type="file"
                  accept=".mp3,.wav,.ogg,.m4a,.mp4,audio/*,video/mp4"
                  className="sr-only"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    e.target.value = '';
                    if (f) void handleUploadVoiceFile(f);
                  }}
                />
              </label>
            </>
          )}
        </div>

        {/* Collapsible Google Vids Guide */}
        <div>
          <button
            type="button"
            onClick={() => setVidsGuideOpen((v) => !v)}
            className="text-xs font-bold text-[#6E52B8] inline-flex items-center gap-1 cursor-pointer hover:underline"
          >
            <span>Как записать озвучку через Google Vids (пошаговая подсказка)</span>
            <ChevronDown className={`w-3.5 h-3.5 transition-transform ${vidsGuideOpen ? 'rotate-180' : ''}`} />
          </button>
          {vidsGuideOpen && (
            <div className="mt-3">
              <GoogleVidsVoiceSection
                storyTitle={intro?.title || 'Начало приключения'}
                storyText={intro?.text || ''}
                voiceEnabled={Boolean(intro?.voiceEnabled)}
                audioAssetId={intro?.audioAssetId || ''}
                audioFileName={intro?.audioFileName || ''}
                audioDurationSec={intro?.audioDurationSec}
                audioSizeBytes={intro?.audioSizeBytes}
                audioStoryTextSnapshot={intro?.audioStoryTextSnapshot}
                audioObjectUrl={intro?.audioAssetId ? blobUrls[intro.audioAssetId] || '' : ''}
                onAudioExtracted={handleSaveExtractedVoice}
                onRemoveAudio={handleRemoveVoice}
                onChooseTextOnly={() => {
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
                }}
                onChooseGoogleVids={() => {}}
                onConfirmKeepOldAudio={() => {}}
              />
            </div>
          )}
        </div>
      </section>

      {/* 4.3 Only 2 Game Sound Effects */}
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
