import { useEffect, useRef, useState } from 'react';
import { CheckCircle2, ChevronDown, ExternalLink, Music, Play, Square, Trash2, Upload, Volume2 } from 'lucide-react';
import {
  ATMOSPHERE_PRESETS,
  MUSIC_PRESETS,
  SFX_ALTERNATIVES,
  SFX_LABELS,
  studioAudio,
} from '../../audio/audioEngine';
import { deleteAssetBlob, saveAssetBlob } from '../../storage/indexeddb';
import { appendBuildEvent } from '../../storage/projectFactory';
import type { Project, SfxEvent } from '../../types/project';
import { validateUploadedAudioFile } from '../../utils/audioValidation';
import { resolveEffectiveHeroConfig } from '../../utils/heroConfig';

interface SoundLabPanelProps {
  project: Project;
  onUpdateProject: (updater: (prev: Project) => Project) => void;
  onInteracted?: () => void;
  soundConfirmed?: boolean;
  focusEvents?: SfxEvent[];
}

const SFX_ORDER: SfxEvent[] = [
  'ui_click',
  'game_start',
  'jump',
  'shoot',
  'melee_attack',
  'collect',
  'coin_collect',
  'obstacle_hit',
  'player_damage',
  'life_lost',
  'bomb_warning',
  'bomb_explosion',
  'enemy_hit',
  'enemy_defeat',
  'portal_open',
  'level_complete',
  'victory',
  'game_over',
];

export function SoundLabPanel({
  project,
  onUpdateProject,
  onInteracted,
  soundConfirmed = false,
  focusEvents,
}: SoundLabPanelProps) {
  const audio = project.runnerGame.audio;
  const musicUploadRef = useRef<HTMLInputElement>(null);
  const uploadedBlobUrlsRef = useRef<Map<string, string>>(new Map());
  const [previewingMusicId, setPreviewingMusicId] = useState<string | null>(null);
  const [uploadNote, setUploadNote] = useState<string | null>(null);
  const [uploadTarget, setUploadTarget] = useState<'gameplay' | 'menu' | 'both'>('gameplay');
  const [showAllSfx, setShowAllSfx] = useState(false);
  const [pendingUploadFile, setPendingUploadFile] = useState<{
    file: File;
    conflicts: string[];
  } | null>(null);

  useEffect(() => {
    const urlMap = uploadedBlobUrlsRef.current;
    return () => {
      urlMap.forEach((url) => URL.revokeObjectURL(url));
      urlMap.clear();
    };
  }, []);

  const customAudioTracks = Object.entries(audio.customAudioMeta || {});

  const updateAudio = (patch: Partial<typeof audio>, eventDetail?: string) => {
    onUpdateProject((prev) => {
      const nextAudio = { ...prev.runnerGame.audio, ...patch };
      studioAudio.updateConfig(nextAudio);
      return {
        ...prev,
        runnerGame: {
          ...prev.runnerGame,
          audio: nextAudio,
        },
        buildEvents: eventDetail
          ? appendBuildEvent(prev.buildEvents, 'SOUND LAB обновлён', eventDetail)
          : prev.buildEvents,
      };
    });
    onInteracted?.();
  };

  const toggleMusicPreview = (musicId: string) => {
    if (previewingMusicId === musicId) {
      studioAudio.stopMusic();
      setPreviewingMusicId(null);
    } else {
      studioAudio.updateConfig(audio);
      studioAudio.startMusic(musicId);
      setPreviewingMusicId(musicId);
    }
    onInteracted?.();
  };

  const commitCustomTrackUpload = async (
    file: File,
    target: 'gameplay' | 'menu' | 'both',
  ) => {
    const assetId = `audio-${Date.now()}`;
    await saveAssetBlob(project.projectId, assetId, file, file.name);
    const ref = `blob:${assetId}`;
    const url = URL.createObjectURL(file);
    uploadedBlobUrlsRef.current.set(ref, url);

    onUpdateProject((prev) => {
      const nextAudio = {
        ...prev.runnerGame.audio,
        enabled: true,
        musicLoop:
          target === 'gameplay' || target === 'both' ? true : (prev.runnerGame.audio.musicLoop ?? true),
        menuMusicId: target === 'menu' || target === 'both' ? ref : prev.runnerGame.audio.menuMusicId,
        gameplayMusicId:
          target === 'gameplay' || target === 'both' ? ref : prev.runnerGame.audio.gameplayMusicId,
        customAudioMeta: {
          ...(prev.runnerGame.audio.customAudioMeta || {}),
          [ref]: {
            fileName: file.name,
            sourceService: 'Загружено пользователем',
            createdAt: new Date().toISOString(),
          },
        },
      };
      studioAudio.updateConfig(nextAudio, { [ref]: url });
      return {
        ...prev,
        assets: [
          {
            assetId,
            fileName: file.name,
            mimeType: file.type || 'audio/mpeg',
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
        buildEvents: appendBuildEvent(
          prev.buildEvents,
          'Добавлен свой аудиотрек',
          `Файл «${file.name}» назначен (${target === 'both' ? 'меню и уровни' : target === 'menu' ? 'музыка меню' : 'музыка уровней'}).`,
        ),
      };
    });
    onInteracted?.();
    const targetLabel =
      target === 'both'
        ? 'меню и уровни'
        : target === 'menu'
          ? 'стартовое меню'
          : 'игровые уровни';
    setUploadNote(`Трек «${file.name}» добавлен и назначен на: ${targetLabel}!`);
    setPendingUploadFile(null);
  };

  const handleUploadCustomTrack = async (file: File) => {
    const validated = await validateUploadedAudioFile(file);
    if (!validated.valid) {
      setUploadNote(validated.error || 'Не удалось проверить аудиофайл.');
      return;
    }
    const conflicts: string[] = [];
    if (
      (uploadTarget === 'menu' || uploadTarget === 'both') &&
      audio.menuMusicId.startsWith('blob:')
    ) {
      const name = audio.customAudioMeta?.[audio.menuMusicId]?.fileName || 'свой трек меню';
      conflicts.push(`меню (${name})`);
    }
    if (
      (uploadTarget === 'gameplay' || uploadTarget === 'both') &&
      audio.gameplayMusicId.startsWith('blob:')
    ) {
      const name = audio.customAudioMeta?.[audio.gameplayMusicId]?.fileName || 'свой трек уровней';
      conflicts.push(`уровни (${name})`);
    }
    if (conflicts.length > 0) {
      setPendingUploadFile({ file, conflicts });
      return;
    }
    await commitCustomTrackUpload(file, uploadTarget);
  };

  const handleDeleteCustomTrack = async (ref: string) => {
    const assetId = ref.startsWith('blob:') ? ref.slice(5) : ref;
    await deleteAssetBlob(project.projectId, assetId);
    const trackedUrl = uploadedBlobUrlsRef.current.get(ref);
    if (trackedUrl) {
      URL.revokeObjectURL(trackedUrl);
      uploadedBlobUrlsRef.current.delete(ref);
    }
    studioAudio.removeCustomUrl(ref);
    if (previewingMusicId === ref) {
      studioAudio.stopMusic();
      setPreviewingMusicId(null);
    }
    onUpdateProject((prev) => {
      const nextMeta = { ...(prev.runnerGame.audio.customAudioMeta || {}) };
      delete nextMeta[ref];
      const nextAudio = {
        ...prev.runnerGame.audio,
        menuMusicId: prev.runnerGame.audio.menuMusicId === ref ? 'calm' : prev.runnerGame.audio.menuMusicId,
        gameplayMusicId:
          prev.runnerGame.audio.gameplayMusicId === ref
            ? 'adventure'
            : prev.runnerGame.audio.gameplayMusicId,
        customAudioMeta: nextMeta,
      };
      studioAudio.updateConfig(nextAudio);
      return {
        ...prev,
        assets: prev.assets.filter((a) => a.assetId !== assetId),
        runnerGame: {
          ...prev.runnerGame,
          audio: nextAudio,
        },
      };
    });
  };

  return (
    <div className="space-y-5">
      {/* Global sound toggle & 3 volume sliders + loop toggle */}
      <div className="p-4 rounded-2xl bg-[#F4F8F7] border border-[#DFE9E7] space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-center">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => updateAudio({ enabled: !audio.enabled })}
              className={`min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-bold cursor-pointer transition-colors ${
                audio.enabled
                  ? 'bg-[#20B5A7] text-white'
                  : 'bg-white border border-[#DFE9E7] text-[#667D82]'
              }`}
            >
              {audio.enabled ? 'Звук: Вкл.' : 'Звук: Выкл.'}
            </button>
            <button
              type="button"
              onClick={() =>
                updateAudio({ musicLoop: audio.musicLoop === false })
              }
              className={`min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer transition-colors ${
                audio.musicLoop !== false
                  ? 'bg-[#EAF8F6] border border-[#20B5A7]/40 text-[#116E67]'
                  : 'bg-white border border-[#DFE9E7] text-[#667D82]'
              }`}
            >
              {audio.musicLoop !== false ? 'Повтор музыки: Вкл.' : 'Повтор: Выкл.'}
            </button>
          </div>

          <label className="space-y-1 text-xs">
            <div className="flex justify-between font-bold text-[#263D45] tabular-nums">
              <span>Музыка</span>
              <span>{Math.round(audio.musicVolume * 100)}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              value={Math.round(audio.musicVolume * 100)}
              onChange={(e) => updateAudio({ musicVolume: Number(e.target.value) / 100 })}
              className="w-full accent-[#20B5A7]"
            />
          </label>

          <label className="space-y-1 text-xs">
            <div className="flex justify-between font-bold text-[#263D45] tabular-nums">
              <span>Звуки действий</span>
              <span>{Math.round(audio.sfxVolume * 100)}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              value={Math.round(audio.sfxVolume * 100)}
              onChange={(e) => updateAudio({ sfxVolume: Number(e.target.value) / 100 })}
              className="w-full accent-[#9679DD]"
            />
          </label>

          <label className="space-y-1 text-xs">
            <div className="flex justify-between font-bold text-[#263D45] tabular-nums">
              <span>Атмосфера</span>
              <span>{Math.round((audio.atmosphereVolume ?? 0.35) * 100)}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              value={Math.round((audio.atmosphereVolume ?? 0.35) * 100)}
              onChange={(e) =>
                updateAudio({ atmosphereVolume: Number(e.target.value) / 100 })
              }
              className="w-full accent-[#D99B16]"
            />
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-[#E3ECEA] text-xs">
          <span className="font-bold text-[#263D45]">Атмосфера мира:</span>
          <select
            value={audio.atmosphereId || 'none'}
            onChange={(e) =>
              updateAudio({ atmosphereId: e.target.value }, 'Атмосфера мира обновлена')
            }
            className="min-h-[34px] px-2.5 py-1 rounded-lg border border-[#DFE9E7] bg-white text-xs font-semibold text-[#263D45]"
          >
            {ATMOSPHERE_PRESETS.map((atmo) => (
              <option key={atmo.id} value={atmo.id}>
                {atmo.title}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Section A: Background Music */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-display font-extrabold text-base text-[#263D45] flex items-center gap-2">
            <Music className="w-4 h-4 text-[#20B5A7]" />
            <span>A. Фоновая музыка (выбери тему или загрузи свою)</span>
          </h3>
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] p-0.5 text-[11px] font-bold">
              {(
                [
                  { id: 'menu', label: 'Меню' },
                  { id: 'gameplay', label: 'Уровни' },
                  { id: 'both', label: 'Обе зоны' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setUploadTarget(opt.id)}
                  className={`px-2.5 py-1 rounded-lg cursor-pointer ${
                    uploadTarget === opt.id
                      ? 'bg-[#20B5A7] text-white'
                      : 'text-[#667D82] hover:text-[#263D45]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            <input
              ref={musicUploadRef}
              type="file"
              accept="audio/mpeg,audio/ogg,audio/wav"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void handleUploadCustomTrack(f);
                e.target.value = '';
              }}
            />
            <button
              type="button"
              onClick={() => musicUploadRef.current?.click()}
              className="min-h-[38px] px-3 py-1.5 rounded-xl border border-[#DFE9E7] bg-white hover:border-[#20B5A7] text-xs font-bold text-[#263D45] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5 text-[#168E86]" />
              <span>Загрузить свой трек</span>
            </button>
          </div>
        </div>

        {pendingUploadFile && (
          <div className="p-3.5 rounded-2xl bg-[#FFF9E8] border border-[#F3C54A] text-xs space-y-2">
            <div className="font-extrabold text-[#5D4408]">
              Заменить уже назначенную музыку в зоне: {pendingUploadFile.conflicts.join(', ')}?
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => void commitCustomTrackUpload(pendingUploadFile.file, uploadTarget)}
                className="px-3 py-1.5 rounded-xl bg-[#20B5A7] text-white font-bold cursor-pointer"
              >
                Да, назначить «{pendingUploadFile.file.name}»
              </button>
              <button
                type="button"
                onClick={() => setPendingUploadFile(null)}
                className="px-3 py-1.5 rounded-xl bg-white border border-[#DFE9E7] text-[#667D82] font-bold cursor-pointer"
              >
                Отмена
              </button>
            </div>
          </div>
        )}

        {customAudioTracks.length > 0 && (
          <div className="space-y-2">
            <div className="text-xs font-extrabold text-[#6E52B8]">
              Загруженные тобой треки ({customAudioTracks.length}):
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {customAudioTracks.map(([ref, meta]) => {
                const isMenu = audio.menuMusicId === ref;
                const isGame = audio.gameplayMusicId === ref;
                const isPreview = previewingMusicId === ref;
                return (
                  <div
                    key={ref}
                    className={`p-3 rounded-2xl border space-y-2 ${
                      isMenu || isGame
                        ? 'bg-[#F8F5FD] border-[#9679DD]'
                        : 'bg-white border-[#DFE9E7]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-bold text-xs text-[#263D45] truncate">
                          {meta.fileName}
                        </div>
                        <div className="text-[10px] text-[#667D82]">
                          {meta.sourceService || 'Свой трек'}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => toggleMusicPreview(ref)}
                          className="w-8 h-8 rounded-lg bg-[#EAF8F6] text-[#168E86] flex items-center justify-center cursor-pointer"
                          aria-label={`Прослушать ${meta.fileName}`}
                        >
                          {isPreview ? <Square className="w-3.5 h-3.5 fill-current" /> : <Play className="w-3.5 h-3.5 fill-current" />}
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteCustomTrack(ref)}
                          className="w-8 h-8 rounded-lg bg-white border border-[#DFE9E7] text-[#B54325] flex items-center justify-center cursor-pointer"
                          aria-label={`Удалить ${meta.fileName}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          updateAudio({ menuMusicId: ref }, `Музыка меню: ${meta.fileName}`)
                        }
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                          isMenu
                            ? 'bg-[#9679DD] text-white'
                            : 'bg-white border border-[#DFE9E7] text-[#263D45]'
                        }`}
                      >
                        {isMenu ? '✓ Меню' : 'На меню'}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          updateAudio(
                            { gameplayMusicId: ref },
                            `Музыка уровней: ${meta.fileName}`,
                          )
                        }
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                          isGame
                            ? 'bg-[#20B5A7] text-white'
                            : 'bg-white border border-[#DFE9E7] text-[#263D45]'
                        }`}
                      >
                        {isGame ? '✓ Уровни' : 'На уровни'}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          updateAudio(
                            { menuMusicId: ref, gameplayMusicId: ref },
                            `Музыка меню и уровней: ${meta.fileName}`,
                          )
                        }
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                          isMenu && isGame
                            ? 'bg-[#263D45] text-white'
                            : 'bg-white border border-[#DFE9E7] text-[#667D82]'
                        }`}
                      >
                        На обе зоны
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {MUSIC_PRESETS.map((m) => {
            const isMenu = audio.menuMusicId === m.id;
            const isGame = audio.gameplayMusicId === m.id;
            const isPreview = previewingMusicId === m.id;
            return (
              <div
                key={m.id}
                className={`p-3.5 rounded-2xl border space-y-2.5 ${
                  isGame ? 'bg-[#F0FAF8] border-[#20B5A7]' : 'bg-white border-[#DFE9E7]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="font-bold text-sm text-[#263D45]">{m.title}</div>
                    <div className="text-[11px] text-[#667D82]">{m.mood}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => toggleMusicPreview(m.id)}
                    className="min-w-[38px] min-h-[38px] rounded-xl bg-[#EAF8F6] text-[#168E86] flex items-center justify-center cursor-pointer"
                    aria-label={`Прослушать ${m.title}`}
                  >
                    {isPreview ? <Square className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 fill-current" />}
                  </button>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      updateAudio({ menuMusicId: m.id }, `Музыка меню: ${m.title}`)
                    }
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                      isMenu
                        ? 'bg-[#9679DD] text-white'
                        : 'bg-[#F4F8F7] text-[#263D45] hover:bg-[#E7EFEF]'
                    }`}
                  >
                    {isMenu ? '✓ Меню' : 'На меню'}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      updateAudio(
                        { gameplayMusicId: m.id },
                        `Музыка уровней: ${m.title}`,
                      )
                    }
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                      isGame
                        ? 'bg-[#20B5A7] text-white'
                        : 'bg-[#F4F8F7] text-[#263D45] hover:bg-[#E7EFEF]'
                    }`}
                  >
                    {isGame ? '✓ Уровни' : 'На уровни'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {uploadNote && (
          <div className="text-xs font-bold text-[#168E86]">{uploadNote}</div>
        )}

        {/* Optional Flow Music card */}
        <div className="p-3.5 rounded-2xl bg-[#F8FBFA] border border-[#DFE9E7] flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="text-[#667D82]">
            <strong className="text-[#263D45]">Хотите сгенерировать свой трек?</strong> Наставник может открыть Flow Music на своём аккаунте и загрузить скачанный файл сюда.
          </div>
          <a
            href="https://www.flowmusic.app/session/4cbcf4f4-c012-4ebf-b75a-33e164321a3f?t=true"
            target="_blank"
            rel="noopener noreferrer"
            className="px-3 py-1.5 rounded-xl bg-white border border-[#DFE9E7] hover:border-[#20B5A7] font-bold text-[#168E86] inline-flex items-center gap-1.5 shrink-0"
          >
            <span>Flow Music (наставник)</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
      </div>

      {/* Section B: SFX Events */}
      {(() => {
        const hasFocus = Boolean(focusEvents && focusEvents.length > 0);
        const visibleEvents =
          hasFocus && !showAllSfx
            ? SFX_ORDER.filter((evt) => focusEvents!.includes(evt))
            : SFX_ORDER;
        const hiddenCount = SFX_ORDER.length - visibleEvents.length;

        return (
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-display font-extrabold text-base text-[#263D45] flex items-center gap-2">
                <Volume2 className="w-4 h-4 text-[#9679DD]" />
                <span>
                  {hasFocus
                    ? 'B. Звуковые эффекты этого урока'
                    : 'B. Звуковые эффекты (SFX)'}
                </span>
              </h3>
              {hasFocus && (
                <button
                  type="button"
                  onClick={() => setShowAllSfx((v) => !v)}
                  className="min-h-[32px] px-3 py-1 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] hover:border-[#9679DD] text-[11px] font-bold text-[#6E52B8] inline-flex items-center gap-1 cursor-pointer"
                >
                  <span>
                    {showAllSfx
                      ? 'Показать только звуки шага'
                      : `Дополнительные настройки: все звуки (+${hiddenCount})`}
                  </span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 transition-transform ${showAllSfx ? 'rotate-180' : ''}`}
                  />
                </button>
              )}
            </div>

            <div className="divide-y divide-[#EDF3F2] rounded-2xl border border-[#DFE9E7] bg-white overflow-hidden">
              {visibleEvents.map((evt) => {
                const options = SFX_ALTERNATIVES[evt];
                const selected = audio.sfxPresets[evt];
                const isFocused = Boolean(hasFocus && focusEvents?.includes(evt));
                return (
                  <div
                    key={evt}
                    className={`px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs ${
                      isFocused && showAllSfx ? 'bg-[#FBF9FE]' : ''
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-[170px]">
                      <span className="font-bold text-[#263D45]">
                        {SFX_LABELS[evt]}
                      </span>
                      {isFocused && hasFocus && (
                        <span className="px-1.5 py-0.5 rounded bg-[#EAF8F6] text-[#168E86] text-[10px] font-bold">
                          Фокус
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <select
                        value={selected}
                        onChange={(e) => {
                          const val = e.target.value;
                          if (evt === 'shoot' || evt === 'melee_attack') {
                            onUpdateProject((prev) => {
                              const nextAudio = {
                                ...prev.runnerGame.audio,
                                sfxPresets: { ...prev.runnerGame.audio.sfxPresets, [evt]: val },
                              };
                              studioAudio.updateConfig(nextAudio);
                              return {
                                ...prev,
                                runnerGame: {
                                  ...prev.runnerGame,
                                  audio: nextAudio,
                                  character: {
                                    ...prev.runnerGame.character,
                                    gameplay: {
                                      ...resolveEffectiveHeroConfig(prev.runnerGame, 0),
                                      ...(evt === 'shoot'
                                        ? { projectileSoundPreset: val }
                                        : { meleeSoundPreset: val }),
                                    },
                                  },
                                },
                                buildEvents: appendBuildEvent(
                                  prev.buildEvents,
                                  'SOUND LAB обновлён',
                                  `SFX «${SFX_LABELS[evt]}» изменён`,
                                ),
                              };
                            });
                            onInteracted?.();
                            return;
                          }
                          updateAudio(
                            {
                              sfxPresets: { ...audio.sfxPresets, [evt]: val },
                            },
                            `SFX «${SFX_LABELS[evt]}» изменён`,
                          );
                        }}
                        className="min-h-[36px] px-2.5 py-1 rounded-lg border border-[#DFE9E7] bg-[#F8FBFA] text-xs font-semibold text-[#263D45]"
                      >
                        {options.map((o) => (
                          <option key={o.id} value={o.id}>
                            {o.title}
                          </option>
                        ))}
                        {selected && !options.some((o) => o.id === selected) && (
                          <option value={selected}>
                            {audio.customAudioMeta?.[selected]?.fileName || 'Свой звук (MP3/WAV)'}
                          </option>
                        )}
                      </select>
                      <button
                        type="button"
                        onClick={() => {
                          studioAudio.updateConfig(audio);
                          studioAudio.playSfx(evt, selected);
                        }}
                        className="min-h-[36px] px-3 py-1 rounded-lg bg-[#EAF8F6] hover:bg-[#20B5A7] text-[#168E86] hover:text-white font-bold inline-flex items-center gap-1 cursor-pointer transition-colors"
                      >
                        <Play className="w-3 h-3 fill-current" />
                        <span>Тест</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        );
      })()}

      {onInteracted && (
        <div className="p-3.5 rounded-2xl bg-[#EAF8F6] border border-[#20B5A7]/40 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-semibold text-[#168E86]">
            Звук прослушан и настроен для стартового меню и уровней.
          </span>
          <button
            type="button"
            onClick={() => onInteracted()}
            className={`min-h-[38px] px-4 py-1.5 rounded-xl font-extrabold cursor-pointer inline-flex items-center gap-1.5 ${
              soundConfirmed
                ? 'bg-[#20B5A7] text-white'
                : 'bg-white border border-[#20B5A7] text-[#168E86] hover:bg-[#20B5A7] hover:text-white'
            }`}
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>{soundConfirmed ? 'Звуки подтверждены ✓' : 'Подтвердить настройки звука'}</span>
          </button>
        </div>
      )}
    </div>
  );
}
