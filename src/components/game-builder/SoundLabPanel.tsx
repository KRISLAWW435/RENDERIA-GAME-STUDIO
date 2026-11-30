import { useRef, useState } from 'react';
import { ExternalLink, Music, Play, Square, Upload, Volume2 } from 'lucide-react';
import {
  MUSIC_PRESETS,
  SFX_ALTERNATIVES,
  SFX_LABELS,
  studioAudio,
} from '../../audio/audioEngine';
import { saveAssetBlob } from '../../storage/indexeddb';
import { appendBuildEvent } from '../../storage/projectFactory';
import type { Project, SfxEvent } from '../../types/project';

interface SoundLabPanelProps {
  project: Project;
  onUpdateProject: (updater: (prev: Project) => Project) => void;
}

const SFX_ORDER: SfxEvent[] = [
  'ui_click',
  'game_start',
  'jump',
  'collect',
  'obstacle_hit',
  'life_lost',
  'level_complete',
  'victory',
  'game_over',
];

export function SoundLabPanel({ project, onUpdateProject }: SoundLabPanelProps) {
  const audio = project.runnerGame.audio;
  const musicUploadRef = useRef<HTMLInputElement>(null);
  const [previewingMusicId, setPreviewingMusicId] = useState<string | null>(null);
  const [uploadNote, setUploadNote] = useState<string | null>(null);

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
  };

  const handleUploadCustomTrack = async (file: File) => {
    const assetId = `audio-${Date.now()}`;
    await saveAssetBlob(project.projectId, assetId, file, file.name);
    const ref = `blob:${assetId}`;
    const url = URL.createObjectURL(file);
    studioAudio.updateConfig(audio, { [ref]: url });

    onUpdateProject((prev) => ({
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
        audio: {
          ...prev.runnerGame.audio,
          gameplayMusicId: ref,
          customAudioMeta: {
            ...(prev.runnerGame.audio.customAudioMeta || {}),
            [ref]: {
              fileName: file.name,
              sourceService: 'Загружено пользователем',
              createdAt: new Date().toISOString(),
            },
          },
        },
      },
      buildEvents: appendBuildEvent(
        prev.buildEvents,
        'Добавлен свой аудиотрек',
        `Файл «${file.name}» назначен на игровой процесс.`,
      ),
    }));
    setUploadNote(`Трек «${file.name}» добавлен и назначен на уровни!`);
  };

  return (
    <div className="space-y-5">
      {/* Global sound toggle & volume sliders */}
      <div className="p-4 rounded-2xl bg-[#F4F8F7] border border-[#DFE9E7] grid grid-cols-1 md:grid-cols-3 gap-4 items-center">
        <div className="flex items-center justify-between md:justify-start gap-3">
          <span className="text-xs font-bold text-[#263D45]">Звук в игре:</span>
          <button
            type="button"
            onClick={() => updateAudio({ enabled: !audio.enabled })}
            className={`min-h-[40px] px-4 py-1.5 rounded-xl text-xs font-bold cursor-pointer transition-colors ${
              audio.enabled
                ? 'bg-[#20B5A7] text-white'
                : 'bg-white border border-[#DFE9E7] text-[#667D82]'
            }`}
          >
            {audio.enabled ? 'Вкл.' : 'Выкл.'}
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
            <span>Эффекты (SFX)</span>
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
      </div>

      {/* Section A: Background Music */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-display font-extrabold text-base text-[#263D45] flex items-center gap-2">
            <Music className="w-4 h-4 text-[#20B5A7]" />
            <span>A. Фоновая музыка (выбери тему)</span>
          </h3>
          <div className="flex items-center gap-2">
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
      <div className="space-y-2.5">
        <h3 className="font-display font-extrabold text-base text-[#263D45] flex items-center gap-2">
          <Volume2 className="w-4 h-4 text-[#9679DD]" />
          <span>B. Звуковые эффекты (SFX)</span>
        </h3>

        <div className="divide-y divide-[#EDF3F2] rounded-2xl border border-[#DFE9E7] bg-white overflow-hidden">
          {SFX_ORDER.map((evt) => {
            const options = SFX_ALTERNATIVES[evt];
            const selected = audio.sfxPresets[evt];
            return (
              <div
                key={evt}
                className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
              >
                <span className="font-bold text-[#263D45] min-w-[170px]">
                  {SFX_LABELS[evt]}
                </span>
                <div className="flex items-center gap-2">
                  <select
                    value={selected}
                    onChange={(e) => {
                      const val = e.target.value;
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
    </div>
  );
}
