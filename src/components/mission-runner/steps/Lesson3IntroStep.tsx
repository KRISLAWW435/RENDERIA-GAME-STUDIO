import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Eye,
  FolderOpen,
  Music,
  Palette,
  RefreshCw,
  RotateCcw,
  Shuffle,
  Swords,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { introVoice } from '../../../audio/introVoiceEngine';
import type { ExtractedAudioResult } from '../../../audio/mp4AudioExtractor';
import { deleteAssetBlob, getAllProjectBlobs, saveAssetBlob } from '../../../storage/indexeddb';
import { ensureLesson3Level2FromLevel1 } from '../../../storage/projectFactory';
import type { GameIntroStoryConfig, Project } from '../../../types/project';
import {
  STORY_TONE_PRESETS,
  buildGameIntroStoryDraft,
  validateStoryIntroInputs,
} from '../../../utils/lesson3Prompts';
import { soundFx } from '../../../utils/soundFx';
import { SpriteImage } from '../../common/SpriteImage';
import { PlayPreviewStage } from '../../game-builder/PlayPreviewStage';
import { UnifiedAssetLibraryModal } from '../../library/UnifiedAssetLibraryModal';
import { GoogleVidsVoiceSection } from './GoogleVidsVoiceSection';

interface Lesson3IntroStepProps {
  project: Project;
  onUpdateProject: (updater: (prev: Project) => Project) => void;
  onStartLesson: () => void;
}

interface DeliverablePreviewCard {
  id: string;
  stepNum: number;
  title: string;
  desc: string;
  renderPreview: () => React.ReactNode;
}

const DELIVERABLE_CARDS: DeliverablePreviewCard[] = [
  {
    id: 'attack',
    stepNum: 1,
    title: 'Атака героя',
    desc: 'Научим героя бить вблизи или стрелять, чтобы давать отпор врагам.',
    renderPreview: () => (
      <div className="relative w-full h-24 rounded-xl bg-gradient-to-br from-[#FFF4F0] to-[#FFE8DF] border border-[#F28C69]/35 flex items-center justify-center gap-2.5 overflow-hidden px-3">
        <SpriteImage
          spriteKey="backup-hero"
          alt="Атака героя"
          className="h-16 w-16 object-contain shrink-0"
        />
        <Swords className="w-6 h-6 text-[#D95D39] shrink-0" aria-hidden="true" />
        <SpriteImage
          spriteKey="obj-enemy-slime"
          alt="Тренировочная цель"
          className="h-10 w-10 object-contain shrink-0 opacity-90"
        />
      </div>
    ),
  },
  {
    id: 'platform',
    stepNum: 2,
    title: 'Своя платформа',
    desc: 'Сделаем блок, по которому удобно бегать и прыгать на уровне.',
    renderPreview: () => (
      <div className="w-full h-24 rounded-xl bg-gradient-to-b from-[#EBF7F8] to-[#F7FCFC] border border-[#20B5A7]/30 flex flex-col items-center justify-center px-3">
        <div className="flex items-center justify-center">
          {[0, 1, 2].map((i) => (
            <div key={i} className="w-11 h-11 overflow-hidden">
              <SpriteImage
                spriteKey="tile-grass"
                alt="Блок платформы"
                className="w-full h-full object-cover"
              />
            </div>
          ))}
        </div>
      </div>
    ),
  },
  {
    id: 'bonus',
    stepNum: 3,
    title: 'Свой бонус',
    desc: 'Придумаем награду: очки, сердце, ускорение или ключ от портала.',
    renderPreview: () => (
      <div className="w-full h-24 rounded-xl bg-gradient-to-br from-[#FFFBEB] to-[#FFF4D4] border border-[#F3C54A]/45 flex items-center justify-center gap-3 px-3">
        <SpriteImage
          spriteKey="obj-star-gold"
          alt="Золотая звезда"
          className="w-12 h-12 object-contain"
        />
        <SpriteImage
          spriteKey="obj-heart-gem"
          alt="Сердце бонус"
          className="w-10 h-10 object-contain"
        />
        <SpriteImage
          spriteKey="obj-key-gold"
          alt="Ключ от портала"
          className="w-10 h-10 object-contain"
        />
      </div>
    ),
  },
  {
    id: 'decor',
    stepNum: 4,
    title: 'Свой декор',
    desc: 'Украсим уровень цветами, кристаллами или фонарями без помех для бега.',
    renderPreview: () => (
      <div className="w-full h-24 rounded-xl bg-gradient-to-b from-[#EEF8F5] to-[#E2F2EC] border border-[#20B5A7]/30 flex items-end justify-center gap-3 px-3 pb-2">
        <SpriteImage
          spriteKey="decor-plant"
          alt="Растение декора"
          className="w-12 h-12 object-contain"
        />
        <SpriteImage
          spriteKey="decor-crystals"
          alt="Кристаллы декора"
          className="w-12 h-12 object-contain"
        />
        <SpriteImage
          spriteKey="decor-lantern"
          alt="Фонарь декора"
          className="w-12 h-12 object-contain"
        />
      </div>
    ),
  },
  {
    id: 'panorama',
    stepNum: 5,
    title: 'Новый фон',
    desc: 'Создадим широкую панораму, которая плавно движется за героем.',
    renderPreview: () => (
      <div className="relative w-full h-24 rounded-xl border border-[#9679DD]/35 overflow-hidden bg-[#1D3238]">
        <SpriteImage
          spriteKey="world-forest"
          alt="Широкий панорамный фон"
          className="w-full h-full object-cover"
        />
        <div className="absolute inset-x-0 bottom-0 h-5 bg-gradient-to-t from-black/45 to-transparent" />
      </div>
    ),
  },
  {
    id: 'sound',
    stepNum: 6,
    title: 'Звуковой мир',
    desc: 'Придумаем музыку через Google Flow Music, подберём эффекты и проверим в игре.',
    renderPreview: () => (
      <div className="w-full h-24 rounded-xl bg-gradient-to-br from-[#F3EEFF] to-[#E6F8F5] border border-[#9679DD]/35 flex flex-col items-center justify-center gap-1.5 px-3">
        <div className="w-10 h-10 rounded-full bg-white border border-[#9679DD]/30 flex items-center justify-center">
          <Music className="w-5 h-5 text-[#6E52B8]" />
        </div>
        <span className="text-[11px] font-extrabold text-[#43346D]">
          Музыка + Эффекты
        </span>
      </div>
    ),
  },
  {
    id: 'level2',
    stepNum: 7,
    title: 'Второй уровень',
    desc: 'Соберём новую локацию с твоей платформой, бонусом, декором, звуком и панорамой.',
    renderPreview: () => (
      <div className="relative w-full h-24 rounded-xl border border-[#2B6CB0]/30 overflow-hidden bg-[#EAF4FF] flex items-end justify-between px-3 pb-2">
        <SpriteImage
          spriteKey="world-clouds"
          alt="Сцена нового уровня"
          className="absolute inset-0 w-full h-full object-cover opacity-55"
        />
        <div className="relative z-10 flex items-end justify-between w-full">
          <SpriteImage
            spriteKey="backup-hero"
            alt="Герой на старте"
            className="w-12 h-12 object-contain"
          />
          <SpriteImage
            spriteKey="obj-crystal-green"
            alt="Бонус на уровне"
            className="w-8 h-8 object-contain mb-2"
          />
          <SpriteImage
            spriteKey="portal-forest"
            alt="Портал выхода"
            className="w-12 h-14 object-contain"
          />
        </div>
      </div>
    ),
  },
];

function resolveInitialDirection(raw?: string): string {
  if (raw === 'adventure') return 'explore';
  if (raw === 'mystery') return 'treasure';
  if (raw === 'challenge') return 'defend';
  if (raw && STORY_TONE_PRESETS.some((p) => p.id === raw)) return raw;
  return 'explore';
}

export function Lesson3IntroStep({
  project,
  onUpdateProject,
  onStartLesson,
}: Lesson3IntroStepProps) {
  const m3Lesson = project.missions?.['mission-03']?.lesson3;
  const savedIntro = project.runnerGame.introStory;

  const initialPreset = resolveInitialDirection(
    savedIntro?.storyDirection || m3Lesson?.storyPresetId,
  );
  const initialDraft = buildGameIntroStoryDraft({
    brief: project.gameBrief,
    runnerGame: project.runnerGame,
    presetId: initialPreset,
    variantIndex: 0,
  });

  const savedText = (savedIntro?.text || m3Lesson?.storyText || '').trim();
  const savedTitle = (savedIntro?.title || m3Lesson?.storyTitle || '').trim();
  const matchesKnownDraft = useMemo(() => {
    if (!savedText) return false;
    return [0, 1, 2, 3].some((idx) => {
      const candidate = buildGameIntroStoryDraft({
        brief: project.gameBrief,
        runnerGame: project.runnerGame,
        presetId: initialPreset,
        variantIndex: idx,
      });
      return candidate.text === savedText;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const [presetId, setPresetId] = useState<string>(initialPreset);
  const [variantIndex, setVariantIndex] = useState<number>(0);
  const [hasManualEdit, setHasManualEdit] = useState<boolean>(
    Boolean(savedText) && !matchesKnownDraft,
  );
  const [directionKeptNotice, setDirectionKeptNotice] = useState<boolean>(false);
  const [storyEnabled, setStoryEnabled] = useState<boolean>(
    savedIntro?.enabled ?? m3Lesson?.storyEnabled ?? true,
  );
  const [storyTitle, setStoryTitle] = useState<string>(
    savedTitle || initialDraft.title,
  );
  const [storyText, setStoryText] = useState<string>(
    savedText || initialDraft.text,
  );
  const [storyBgRef, setStoryBgRef] = useState<string>(
    savedIntro?.backgroundAssetId || m3Lesson?.storyBackgroundAssetId || '',
  );

  // Voice narration state (Google Vids extracted audio or text-only fallback)
  const [voiceEnabled, setVoiceEnabled] = useState<boolean>(
    savedIntro?.voiceEnabled ?? m3Lesson?.storyVoiceEnabled ?? true,
  );
  const [audioAssetId, setAudioAssetId] = useState<string>(
    savedIntro?.audioAssetId || m3Lesson?.storyAudioAssetId || '',
  );
  const [audioFileName, setAudioFileName] = useState<string>(
    savedIntro?.audioFileName || m3Lesson?.storyAudioFileName || '',
  );
  const [audioDurationSec, setAudioDurationSec] = useState<number | undefined>(
    savedIntro?.audioDurationSec ?? m3Lesson?.storyAudioDurationSec,
  );
  const [audioSizeBytes, setAudioSizeBytes] = useState<number | undefined>(
    savedIntro?.audioSizeBytes ?? m3Lesson?.storyAudioSizeBytes,
  );
  const [audioMimeType, setAudioMimeType] = useState<string>(
    savedIntro?.audioMimeType || m3Lesson?.storyAudioMimeType || '',
  );
  const [audioUpdatedAt, setAudioUpdatedAt] = useState<string>(
    savedIntro?.audioUpdatedAt || m3Lesson?.storyAudioUpdatedAt || '',
  );
  const [audioStoryTextSnapshot, setAudioStoryTextSnapshot] = useState<string | undefined>(
    savedIntro?.audioStoryTextSnapshot ?? m3Lesson?.storyAudioTextSnapshot,
  );
  const [audioObjectUrl, setAudioObjectUrl] = useState<string>('');
  const [previewWithVoice, setPreviewWithVoice] = useState<boolean>(true);

  const [bgLibraryOpen, setBgLibraryOpen] = useState<boolean>(false);

  const [launchPhase, setLaunchPhase] = useState<'menu' | 'intro' | 'level'>('menu');
  const [phaseCmd, setPhaseCmd] = useState<{
    phase: 'menu' | 'intro' | 'level';
    nonce: number;
  } | null>(null);

  useEffect(() => {
    return () => {
      introVoice.stop();
    };
  }, []);

  // Load saved intro audio blob URL from IndexedDB if configured
  useEffect(() => {
    if (!audioAssetId || !audioAssetId.startsWith('blob:')) {
      setAudioObjectUrl('');
      return;
    }
    let active = true;
    let createdUrl = '';
    const targetId = audioAssetId.slice(5);
    getAllProjectBlobs(project.projectId)
      .then((records) => {
        if (!active) return;
        const found = records.find((r) => r.assetId === targetId);
        if (found) {
          createdUrl = URL.createObjectURL(found.blob);
          setAudioObjectUrl(createdUrl);
        } else {
          setAudioObjectUrl('');
        }
      })
      .catch(() => {
        if (active) setAudioObjectUrl('');
      });

    return () => {
      active = false;
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [project.projectId, audioAssetId]);

  const sendPreviewPhase = (phase: 'menu' | 'intro' | 'level') => {
    if (phase !== 'intro') {
      introVoice.stop();
    }
    setLaunchPhase(phase);
    setPhaseCmd((prev) => ({ phase, nonce: (prev?.nonce ?? 0) + 1 }));
  };

  interface PersistOverrides {
    enabled?: boolean;
    title?: string;
    text?: string;
    preset?: string;
    bgRef?: string;
    voiceEnabled?: boolean;
    audioAssetId?: string;
    audioFileName?: string;
    audioDurationSec?: number;
    audioSizeBytes?: number;
    audioMimeType?: string;
    audioUpdatedAt?: string;
    audioStoryTextSnapshot?: string;
  }

  const persistStory = (overrides: PersistOverrides = {}) => {
    const nextEnabled = overrides.enabled ?? storyEnabled;
    const nextTitle = overrides.title ?? storyTitle;
    const nextText = overrides.text ?? storyText;
    const nextPreset = overrides.preset ?? presetId;
    const nextBgRef = overrides.bgRef ?? storyBgRef;
    const nextVoiceEnabled = overrides.voiceEnabled ?? voiceEnabled;
    const nextAudioAssetId = overrides.audioAssetId ?? audioAssetId;
    const nextAudioFileName = overrides.audioFileName ?? audioFileName;
    const nextAudioDurationSec =
      'audioDurationSec' in overrides ? overrides.audioDurationSec : audioDurationSec;
    const nextAudioSizeBytes =
      'audioSizeBytes' in overrides ? overrides.audioSizeBytes : audioSizeBytes;
    const nextAudioMimeType = overrides.audioMimeType ?? audioMimeType;
    const nextAudioUpdatedAt = overrides.audioUpdatedAt ?? audioUpdatedAt;
    const nextAudioSnapshot =
      'audioStoryTextSnapshot' in overrides
        ? overrides.audioStoryTextSnapshot
        : audioStoryTextSnapshot;

    onUpdateProject((prev) => {
      const prevM3 = prev.missions['mission-03'] ?? {
        missionId: 'mission-03',
        status: 'in_progress' as const,
        steps: {},
      };
      const introPayload: GameIntroStoryConfig = {
        enabled: nextEnabled,
        title: nextTitle.trim() || 'Начало приключения',
        text: nextText.trim(),
        ...(nextBgRef ? { backgroundAssetId: nextBgRef } : {}),
        storyDirection: nextPreset,
        voiceEnabled: nextVoiceEnabled,
        ...(nextAudioAssetId ? { voiceSource: 'audio' as const } : {}),
        ...(nextAudioAssetId ? { audioAssetId: nextAudioAssetId } : {}),
        ...(nextAudioFileName ? { audioFileName: nextAudioFileName } : {}),
        ...(typeof nextAudioDurationSec === 'number'
          ? { audioDurationSec: nextAudioDurationSec }
          : {}),
        ...(typeof nextAudioSizeBytes === 'number'
          ? { audioSizeBytes: nextAudioSizeBytes }
          : {}),
        ...(nextAudioMimeType ? { audioMimeType: nextAudioMimeType } : {}),
        ...(nextAudioUpdatedAt ? { audioUpdatedAt: nextAudioUpdatedAt } : {}),
        ...(nextAudioSnapshot !== undefined
          ? { audioStoryTextSnapshot: nextAudioSnapshot }
          : {}),
      };
      return {
        ...prev,
        runnerGame: {
          ...prev.runnerGame,
          introStory: introPayload,
        },
        missions: {
          ...prev.missions,
          'mission-03': {
            ...prevM3,
            status: prevM3.status === 'completed' ? 'completed' : 'in_progress',
            lesson3: {
              ...(prevM3.lesson3 || {}),
              storyEnabled: nextEnabled,
              storyTitle: nextTitle,
              storyText: nextText,
              storyPresetId: nextPreset,
              storyBackgroundAssetId: nextBgRef || undefined,
              storyVoiceEnabled: nextVoiceEnabled,
              storyVoiceSource: nextAudioAssetId ? 'audio' : undefined,
              storyAudioAssetId: nextAudioAssetId || undefined,
              storyAudioFileName: nextAudioFileName || undefined,
              storyAudioDurationSec: nextAudioDurationSec,
              storyAudioSizeBytes: nextAudioSizeBytes,
              storyAudioMimeType: nextAudioMimeType || undefined,
              storyAudioUpdatedAt: nextAudioUpdatedAt || undefined,
              storyAudioTextSnapshot: nextAudioSnapshot,
            },
          },
        },
      };
    });
  };

  const applyDraft = (nextPresetId: string, nextVariant: number, nextEnabled = true) => {
    const draft = buildGameIntroStoryDraft({
      brief: project.gameBrief,
      runnerGame: project.runnerGame,
      presetId: nextPresetId,
      variantIndex: nextVariant,
    });
    setPresetId(nextPresetId);
    setVariantIndex(nextVariant);
    setHasManualEdit(false);
    setDirectionKeptNotice(false);
    setStoryEnabled(nextEnabled);
    setStoryTitle(draft.title);
    setStoryText(draft.text);
    persistStory({
      enabled: nextEnabled,
      title: draft.title,
      text: draft.text,
      preset: nextPresetId,
    });
  };

  const handleSelectDirection = (nextPresetId: string) => {
    soundFx.playClick();
    if (hasManualEdit) {
      // Preserve child's manually edited story when switching direction
      setPresetId(nextPresetId);
      setStoryEnabled(true);
      setDirectionKeptNotice(true);
      persistStory({ enabled: true, preset: nextPresetId });
      return;
    }
    applyDraft(nextPresetId, 0, true);
  };

  const handleAnotherStory = () => {
    soundFx.playClick();
    let nextVariant = variantIndex + 1;
    // Guarantee an actually different formulation from current text
    for (let step = 0; step < 4; step++) {
      const candidate = buildGameIntroStoryDraft({
        brief: project.gameBrief,
        runnerGame: project.runnerGame,
        presetId,
        variantIndex: nextVariant,
      });
      if (candidate.text !== storyText.trim()) break;
      nextVariant += 1;
    }
    applyDraft(presetId, nextVariant, storyEnabled);
  };

  const handleComposeFromGame = () => {
    soundFx.playClick();
    applyDraft(presetId, 0, storyEnabled);
  };

  const handleExtractedVoiceAudio = async (result: ExtractedAudioResult) => {
    const newAssetId = `intro-voice-${Date.now()}`;
    const prevAssetId = audioAssetId.startsWith('blob:') ? audioAssetId.slice(5) : '';
    const updatedAt = new Date().toISOString();
    const textSnapshot = storyText.trim();

    await saveAssetBlob(project.projectId, newAssetId, result.blob, result.fileName);
    if (prevAssetId) {
      await deleteAssetBlob(project.projectId, prevAssetId).catch(() => {});
    }
    const ref = `blob:${newAssetId}`;
    setAudioAssetId(ref);
    setAudioFileName(result.fileName);
    setAudioDurationSec(result.durationSec);
    setAudioSizeBytes(result.sizeBytes);
    setAudioMimeType(result.mimeType);
    setAudioUpdatedAt(updatedAt);
    setAudioStoryTextSnapshot(textSnapshot);
    setVoiceEnabled(true);
    setPreviewWithVoice(true);

    onUpdateProject((prev) => {
      const cleanedAssets = prevAssetId
        ? prev.assets.filter((a) => a.assetId !== prevAssetId)
        : prev.assets;
      return {
        ...prev,
        assets: [
          {
            assetId: newAssetId,
            fileName: result.fileName,
            mimeType: result.mimeType,
            size: result.sizeBytes,
            purpose: 'audio',
            label: `Озвучка вступления: ${result.fileName}`,
            createdAt: updatedAt,
          },
          ...cleanedAssets,
        ],
      };
    });
    persistStory({
      voiceEnabled: true,
      audioAssetId: ref,
      audioFileName: result.fileName,
      audioDurationSec: result.durationSec,
      audioSizeBytes: result.sizeBytes,
      audioMimeType: result.mimeType,
      audioUpdatedAt: updatedAt,
      audioStoryTextSnapshot: textSnapshot,
    });
  };

  const handleRemoveVoiceAudio = async () => {
    introVoice.stop();
    const oldId = audioAssetId.startsWith('blob:') ? audioAssetId.slice(5) : '';
    if (oldId) {
      await deleteAssetBlob(project.projectId, oldId).catch(() => {});
    }
    setAudioAssetId('');
    setAudioFileName('');
    setAudioDurationSec(undefined);
    setAudioSizeBytes(undefined);
    setAudioMimeType('');
    setAudioUpdatedAt('');
    setAudioStoryTextSnapshot(undefined);
    setAudioObjectUrl('');
    onUpdateProject((prev) => ({
      ...prev,
      assets: oldId ? prev.assets.filter((a) => a.assetId !== oldId) : prev.assets,
    }));
    persistStory({
      audioAssetId: '',
      audioFileName: '',
      audioDurationSec: undefined,
      audioSizeBytes: undefined,
      audioMimeType: '',
      audioUpdatedAt: '',
      audioStoryTextSnapshot: undefined,
    });
  };

  const handleChooseTextOnly = () => {
    introVoice.stop();
    setVoiceEnabled(false);
    persistStory({ voiceEnabled: false });
  };

  const handleChooseGoogleVids = () => {
    setVoiceEnabled(true);
    persistStory({ voiceEnabled: true });
  };

  const handleConfirmKeepOldAudio = () => {
    const snap = storyText.trim();
    setAudioStoryTextSnapshot(snap);
    persistStory({ audioStoryTextSnapshot: snap });
  };

  const handleBegin = () => {
    introVoice.stop();
    soundFx.playSuccess();
    const fallbackDraft = buildGameIntroStoryDraft({
      brief: project.gameBrief,
      runnerGame: project.runnerGame,
      presetId,
      variantIndex,
    });
    const cleanTitle = storyTitle.trim() || fallbackDraft.title;
    const cleanText = storyText.trim() || fallbackDraft.text;
    onUpdateProject((prev) => {
      const prevM3 = prev.missions['mission-03'] ?? {
        missionId: 'mission-03',
        status: 'in_progress' as const,
        steps: {},
      };
      const ensuredLevels = ensureLesson3Level2FromLevel1(prev.runnerGame);
      return {
        ...prev,
        runnerGame: {
          ...prev.runnerGame,
          levels: ensuredLevels,
          introStory: {
            enabled: storyEnabled,
            title: cleanTitle,
            text: cleanText,
            ...(storyBgRef ? { backgroundAssetId: storyBgRef } : {}),
            storyDirection: presetId,
            voiceEnabled,
            ...(audioAssetId ? { voiceSource: 'audio' as const } : {}),
            ...(audioAssetId ? { audioAssetId } : {}),
            ...(audioFileName ? { audioFileName } : {}),
            ...(typeof audioDurationSec === 'number' ? { audioDurationSec } : {}),
            ...(typeof audioSizeBytes === 'number' ? { audioSizeBytes } : {}),
            ...(audioMimeType ? { audioMimeType } : {}),
            ...(audioUpdatedAt ? { audioUpdatedAt } : {}),
            ...(audioStoryTextSnapshot !== undefined ? { audioStoryTextSnapshot } : {}),
          },
        },
        missions: {
          ...prev.missions,
          'mission-03': {
            ...prevM3,
            status: prevM3.status === 'completed' ? 'completed' : 'in_progress',
            lesson3: {
              ...(prevM3.lesson3 || {}),
              storyEnabled,
              storyTitle: cleanTitle,
              storyText: cleanText,
              storyPresetId: presetId,
              storyBackgroundAssetId: storyBgRef || undefined,
              storyVoiceEnabled: voiceEnabled,
              storyVoiceSource: audioAssetId ? 'audio' : undefined,
              storyAudioAssetId: audioAssetId || undefined,
              storyAudioFileName: audioFileName || undefined,
              storyAudioDurationSec: audioDurationSec,
              storyAudioSizeBytes: audioSizeBytes,
              storyAudioMimeType: audioMimeType || undefined,
              storyAudioUpdatedAt: audioUpdatedAt || undefined,
              storyAudioTextSnapshot: audioStoryTextSnapshot,
              level2Created: true,
            },
          },
        },
      };
    });
    onStartLesson();
  };

  const validation = useMemo(
    () => validateStoryIntroInputs(storyTitle, storyText),
    [storyTitle, storyText],
  );

  const previewProject = useMemo<Project>(
    () => ({
      ...project,
      runnerGame: {
        ...project.runnerGame,
        introStory: {
          enabled: storyEnabled,
          title: storyTitle.trim() || 'Начало приключения',
          text: storyText.trim(),
          ...(storyBgRef ? { backgroundAssetId: storyBgRef } : {}),
          storyDirection: presetId,
          voiceEnabled: voiceEnabled && Boolean(audioAssetId),
          ...(audioAssetId ? { voiceSource: 'audio' as const } : {}),
          ...(audioAssetId ? { audioAssetId } : {}),
          ...(audioFileName ? { audioFileName } : {}),
          ...(typeof audioDurationSec === 'number' ? { audioDurationSec } : {}),
          ...(typeof audioSizeBytes === 'number' ? { audioSizeBytes } : {}),
          ...(audioMimeType ? { audioMimeType } : {}),
          ...(audioUpdatedAt ? { audioUpdatedAt } : {}),
        },
      },
    }),
    [
      project,
      storyEnabled,
      storyTitle,
      storyText,
      storyBgRef,
      presetId,
      voiceEnabled,
      audioAssetId,
      audioFileName,
      audioDurationSec,
      audioSizeBytes,
      audioMimeType,
      audioUpdatedAt,
    ],
  );

  return (
    <div className="space-y-6" data-testid="lesson3-intro-step">
      {/* 6 Visual Deliverable Cards with Distinct Game Previews */}
      <div className="space-y-2.5">
        <div className="text-sm font-display font-extrabold text-[#263D45]">
          Что появится в твоей игре:
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {DELIVERABLE_CARDS.map((card) => (
            <div
              key={card.id}
              className="rounded-2xl border border-[#DFE9E7] bg-white p-3.5 flex flex-col gap-2.5 shadow-[0_2px_8px_rgba(38,61,69,0.03)]"
            >
              {card.renderPreview()}
              <div className="space-y-1 px-0.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-display font-extrabold text-sm text-[#263D45]">
                    {card.title}
                  </span>
                  <span className="text-[11px] font-bold text-[#667D82] tabular-nums shrink-0">
                    Шаг {card.stepNum}
                  </span>
                </div>
                <p className="text-xs text-[#4C656C] leading-snug">{card.desc}</p>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Story Builder & Preview (Organized into 3 Clear Blocks) */}
      <div className="rounded-3xl border border-[#DFE9E7] bg-[#F8FBFA] p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 font-display font-extrabold text-base text-[#263D45]">
            <BookOpen className="w-4 h-4 text-[#6E52B8] shrink-0" />
            <span>Вступление перед началом игры</span>
          </div>

          <button
            type="button"
            data-testid="toggle-game-intro-story-btn"
            onClick={() => {
              soundFx.playClick();
              const next = !storyEnabled;
              setStoryEnabled(next);
              if (!next) {
                introVoice.stop();
                if (launchPhase === 'intro') sendPreviewPhase('menu');
              }
              persistStory({ enabled: next });
            }}
            className={`min-h-[40px] px-3.5 py-1.5 rounded-xl border text-xs font-extrabold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
              storyEnabled
                ? 'bg-[#EAF8F6] border-[#20B5A7] text-[#116E67]'
                : 'bg-white border-[#DFE9E7] text-[#667D82]'
            }`}
          >
            {storyEnabled
              ? 'Показывать вступление перед началом игры: Вкл.'
              : 'Показывать вступление перед началом игры: Выкл.'}
          </button>
        </div>

        {storyEnabled ? (
          <div className="space-y-5">
            {/* BLOCK 1: Придумай историю */}
            <section className="rounded-2xl border border-[#DFE9E7] bg-white p-4 space-y-4">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h4 className="font-display font-extrabold text-sm text-[#263D45]">
                  1. Придумай историю
                </h4>
                <span className="text-[11px] font-semibold text-[#667D82]">
                  Направление сюжета и 2–4 коротких предложения
                </span>
              </div>

              {/* 5 Illustrated Story Direction Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                {STORY_TONE_PRESETS.map((tone) => {
                  const selected = presetId === tone.id;
                  return (
                    <button
                      key={tone.id}
                      type="button"
                      data-testid={`story-direction-${tone.id}`}
                      onClick={() => handleSelectDirection(tone.id)}
                      className={`rounded-2xl border-2 p-2.5 text-left flex flex-col gap-2 cursor-pointer transition-colors ${
                        selected
                          ? 'bg-[#F5F2FC] border-[#6E52B8] shadow-xs'
                          : 'bg-white border-[#DFE9E7] hover:border-[#9679DD]'
                      }`}
                    >
                      <div className="relative w-full aspect-[16/10] rounded-xl overflow-hidden bg-[#1D3238]">
                        <SpriteImage
                          spriteKey={tone.spriteKey}
                          alt={tone.label}
                          className="w-full h-full object-cover"
                        />
                        {selected && (
                          <span className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-[#6E52B8] text-white flex items-center justify-center shadow-sm">
                            <CheckCircle2 className="w-4 h-4" />
                          </span>
                        )}
                      </div>
                      <div className="space-y-0.5 px-0.5">
                        <div className="font-display font-extrabold text-xs text-[#263D45] leading-snug">
                          {tone.label}
                        </div>
                        <p className="text-[11px] text-[#4C656C] leading-snug">
                          {tone.hint}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>

              {directionKeptNotice && (
                <div className="rounded-xl bg-[#F5F2FC] border border-[#9679DD]/35 px-3 py-2 text-xs text-[#4B3687] flex flex-wrap items-center justify-between gap-2">
                  <span>
                    Направление обновлено, а твой текст сохранён. Если хочешь новый текст под это направление, нажми «Составить историю по моей игре».
                  </span>
                </div>
              )}

              {/* Story Body Textarea + Warnings + Generator Buttons */}
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label htmlFor="lesson3-story-textarea" className="text-xs font-bold text-[#263D45]">
                    Текст вступления
                  </label>
                  <span className="text-[11px] text-[#667D82] tabular-nums">
                    {validation.sentenceCount} предл. · {validation.charCount} симв.
                  </span>
                </div>
                <textarea
                  id="lesson3-story-textarea"
                  data-testid="lesson3-story-textarea"
                  rows={3}
                  value={storyText}
                  onChange={(e) => {
                    const val = e.target.value;
                    setHasManualEdit(true);
                    setDirectionKeptNotice(false);
                    setStoryText(val);
                    persistStory({ text: val });
                  }}
                  placeholder="Напиши 2–4 коротких предложения о мире, герое и начале приключения..."
                  className="w-full px-3.5 py-2.5 rounded-2xl border border-[#DFE9E7] bg-[#F8FBFA] focus:bg-white text-sm text-[#263D45] leading-relaxed focus:outline-hidden focus:border-[#20B5A7]"
                />

                {validation.textWarning && (
                  <div
                    data-testid="story-length-warning"
                    className="rounded-xl bg-[#FFF8EB] border border-[#F3C54A]/60 px-3 py-2 text-xs text-[#7D570A] flex items-start gap-2"
                  >
                    <AlertCircle className="w-4 h-4 text-[#D99B16] shrink-0 mt-0.5" />
                    <span>{validation.textWarning}</span>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2 pt-0.5">
                  <button
                    type="button"
                    data-testid="another-story-btn"
                    onClick={handleAnotherStory}
                    className="min-h-[38px] px-3.5 py-1.5 rounded-xl border border-[#9679DD]/50 bg-white hover:bg-[#F5F2FC] text-xs font-bold text-[#6E52B8] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Shuffle className="w-3.5 h-3.5" />
                    <span>Предложить другую историю</span>
                  </button>

                  <button
                    type="button"
                    data-testid="compose-from-game-btn"
                    onClick={handleComposeFromGame}
                    className="min-h-[38px] px-3.5 py-1.5 rounded-xl border border-[#DFE9E7] bg-white hover:border-[#20B5A7] text-xs font-bold text-[#168E86] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Составить историю по моей игре</span>
                  </button>
                </div>
              </div>
            </section>

            {/* BLOCKS 2 + 3: Оформи вступление (left) + Посмотри результат (right) */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              {/* BLOCK 2: Оформи вступление */}
              <section className="lg:col-span-5 rounded-2xl border border-[#DFE9E7] bg-white p-4 space-y-4">
                <div className="flex items-center gap-2">
                  <Palette className="w-4 h-4 text-[#168E86] shrink-0" />
                  <h4 className="font-display font-extrabold text-sm text-[#263D45]">
                    2. Оформи вступление
                  </h4>
                </div>

                {/* Title */}
                <label className="block space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#263D45]">Название истории</span>
                    <span className="text-[11px] text-[#667D82] tabular-nums">
                      {validation.titleCharCount} / 45
                    </span>
                  </div>
                  <input
                    type="text"
                    data-testid="lesson3-story-title-input"
                    value={storyTitle}
                    onChange={(e) => {
                      const val = e.target.value;
                      setHasManualEdit(true);
                      setStoryTitle(val);
                      persistStory({ title: val });
                    }}
                    placeholder="Например: Тайны Острова облаков"
                    className="w-full min-h-[40px] px-3.5 py-2 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] focus:bg-white text-sm font-bold text-[#263D45] focus:outline-hidden focus:border-[#20B5A7]"
                  />
                  {validation.titleWarning && (
                    <p className="text-[11px] text-[#9A6A08] leading-snug pt-0.5">
                      {validation.titleWarning}
                    </p>
                  )}
                </label>

                {/* Backdrop Option */}
                <div className="space-y-1.5 pt-1 border-t border-[#EDF3F2]">
                  <div className="text-xs font-bold text-[#263D45]">Фон вступления</div>
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="text-[#4C656C]">
                      Сейчас:{' '}
                      <strong className="text-[#263D45]">
                        {storyBgRef ? 'Выбранный фон из библиотеки' : 'Фон первого уровня'}
                      </strong>
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        soundFx.playClick();
                        setBgLibraryOpen(true);
                      }}
                      className="min-h-[34px] px-3 py-1 rounded-lg border border-[#DFE9E7] bg-[#F8FBFA] hover:border-[#20B5A7] text-[11px] font-bold text-[#263D45] inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <FolderOpen className="w-3.5 h-3.5 text-[#168E86]" />
                      <span>Выбрать фон</span>
                    </button>
                    {storyBgRef && (
                      <button
                        type="button"
                        onClick={() => {
                          soundFx.playClick();
                          setStoryBgRef('');
                          persistStory({ bgRef: '' });
                        }}
                        className="min-h-[34px] px-2.5 py-1 rounded-lg border border-[#DFE9E7] bg-white hover:bg-[#F4F8F7] text-[11px] font-bold text-[#667D82] cursor-pointer"
                      >
                        Сбросить
                      </button>
                    )}
                  </div>
                </div>
              </section>

              {/* BLOCK 3: Посмотри результат */}
              <section className="lg:col-span-7 rounded-2xl border border-[#DFE9E7] bg-white p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <Eye className="w-4 h-4 text-[#168E86] shrink-0" />
                    <h4 className="font-display font-extrabold text-sm text-[#263D45]">
                      3. Посмотри результат
                    </h4>
                  </div>

                  {/* Preview Voice Mode Toggle when audio track exists */}
                  {audioAssetId && voiceEnabled && (
                    <div className="inline-flex items-center rounded-xl bg-[#F4F8F7] border border-[#DFE9E7] p-0.5">
                      <button
                        type="button"
                        data-testid="preview-silent-mode-btn"
                        onClick={() => {
                          soundFx.playClick();
                          introVoice.stop();
                          setPreviewWithVoice(false);
                        }}
                        className={`min-h-[28px] px-2.5 py-1 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap ${
                          !previewWithVoice
                            ? 'bg-white text-[#263D45] shadow-xs'
                            : 'text-[#667D82] hover:text-[#263D45]'
                        }`}
                      >
                        <VolumeX className="w-3 h-3" />
                        <span>Без озвучки</span>
                      </button>
                      <button
                        type="button"
                        data-testid="preview-voiced-mode-btn"
                        onClick={() => {
                          soundFx.playClick();
                          setPreviewWithVoice(true);
                        }}
                        className={`min-h-[28px] px-2.5 py-1 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap ${
                          previewWithVoice
                            ? 'bg-white text-[#5B3EA6] shadow-xs'
                            : 'text-[#667D82] hover:text-[#263D45]'
                        }`}
                      >
                        <Volume2 className="w-3 h-3" />
                        <span>С озвучкой</span>
                      </button>
                    </div>
                  )}
                </div>

                {/* Phase Switcher */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    data-testid="intro-preview-tab-menu"
                    onClick={() => {
                      soundFx.playClick();
                      sendPreviewPhase('menu');
                    }}
                    className={`min-h-[30px] px-2.5 py-1 rounded-lg text-[11px] font-extrabold border cursor-pointer transition-colors ${
                      launchPhase === 'menu'
                        ? 'bg-[#263D45] border-[#263D45] text-white'
                        : 'bg-white border-[#DFE9E7] text-[#4C656C] hover:border-[#20B5A7]'
                    }`}
                  >
                    1. Главное меню
                  </button>
                  <button
                    type="button"
                    data-testid="intro-preview-tab-intro"
                    onClick={() => {
                      soundFx.playClick();
                      sendPreviewPhase('intro');
                    }}
                    className={`min-h-[30px] px-2.5 py-1 rounded-lg text-[11px] font-extrabold border cursor-pointer transition-colors ${
                      launchPhase === 'intro'
                        ? 'bg-[#6E52B8] border-[#6E52B8] text-white'
                        : 'bg-white border-[#DFE9E7] text-[#4C656C] hover:border-[#6E52B8]'
                    }`}
                  >
                    2. Предисловие
                  </button>
                  <button
                    type="button"
                    data-testid="intro-preview-tab-level"
                    onClick={() => {
                      soundFx.playClick();
                      sendPreviewPhase('level');
                    }}
                    className={`min-h-[30px] px-2.5 py-1 rounded-lg text-[11px] font-extrabold border cursor-pointer transition-colors ${
                      launchPhase === 'level'
                        ? 'bg-[#20B5A7] border-[#20B5A7] text-white'
                        : 'bg-white border-[#DFE9E7] text-[#4C656C] hover:border-[#20B5A7]'
                    }`}
                  >
                    3. Первый уровень
                  </button>
                </div>

                <div
                  data-testid="game-intro-launch-preview"
                  className="space-y-2"
                >
                  <PlayPreviewStage
                    project={previewProject}
                    activeLevelIndex={0}
                    previewTarget="menu"
                    allowDebugToggles={false}
                    defaultShowSafeZones={false}
                    hideToolbarControls
                    previewPhaseCommand={phaseCmd}
                    introVoicePreviewEnabled={previewWithVoice && voiceEnabled && Boolean(audioAssetId)}
                    onLaunchPhaseChange={setLaunchPhase}
                  />
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#4C656C] px-0.5">
                    <span>
                      Нажми кнопку запуска на стартовом экране — откроется вступление, а затем первый уровень.
                    </span>
                    {launchPhase !== 'menu' && (
                      <button
                        type="button"
                        onClick={() => {
                          soundFx.playClick();
                          sendPreviewPhase('menu');
                        }}
                        className="inline-flex items-center gap-1 font-bold text-[#168E86] hover:underline cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>Повторить с главного меню</span>
                      </button>
                    )}
                  </div>
                </div>
              </section>
            </div>

            {/* GOOGLE VIDS VOICE SECTION (Full width for 1280x720 / 1366x768 legibility) */}
            <GoogleVidsVoiceSection
              storyTitle={storyTitle}
              storyText={storyText}
              voiceEnabled={voiceEnabled}
              audioAssetId={audioAssetId}
              audioFileName={audioFileName}
              audioDurationSec={audioDurationSec}
              audioSizeBytes={audioSizeBytes}
              audioStoryTextSnapshot={audioStoryTextSnapshot}
              audioObjectUrl={audioObjectUrl}
              onAudioExtracted={handleExtractedVoiceAudio}
              onRemoveAudio={handleRemoveVoiceAudio}
              onChooseTextOnly={handleChooseTextOnly}
              onChooseGoogleVids={handleChooseGoogleVids}
              onConfirmKeepOldAudio={handleConfirmKeepOldAudio}
            />
          </div>
        ) : (
          <div className="rounded-2xl border border-[#DFE9E7] bg-white p-4 text-xs text-[#4C656C]">
            Вступление отключено: после нажатия кнопки запуска на главном экране сразу откроется первый игровой уровень.
          </div>
        )}
      </div>

      {/* Primary Action */}
      <div className="flex justify-end">
        <button
          type="button"
          data-testid="lesson3-intro-start-btn"
          onClick={handleBegin}
          className="btn-game btn-game-primary min-h-[48px] px-6 py-3 text-sm sm:text-base whitespace-nowrap shrink-0"
        >
          <span>Начать создание мира</span>
          <ArrowRight className="w-5 h-5" />
        </button>
      </div>

      <UnifiedAssetLibraryModal
        isOpen={bgLibraryOpen}
        project={project}
        initialCategory="backgrounds"
        selectionMode
        selectionButtonLabel="Выбрать фон для вступления"
        onClose={() => setBgLibraryOpen(false)}
        onSelectEntry={({ ref, assetRecord }) => {
          setBgLibraryOpen(false);
          setStoryBgRef(ref);
          if (assetRecord) {
            onUpdateProject((prev) => ({
              ...prev,
              assets: [...prev.assets.filter((a) => a.assetId !== assetRecord.assetId), assetRecord],
            }));
          }
          persistStory({ bgRef: ref });
        }}
      />
    </div>
  );
}
