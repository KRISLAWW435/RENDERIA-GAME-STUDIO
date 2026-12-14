import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Eye,
  FolderOpen,
  Palette,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Shuffle,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  resolvePresetAssetDataUrl,
  resolvePresetAssetDataUrlAsync,
} from '../../../assets/starterLibrary';
import { introVoice } from '../../../audio/introVoiceEngine';
import type { ExtractedAudioResult } from '../../../audio/mp4AudioExtractor';
import { deleteAssetBlob, getAllProjectBlobs, saveAssetBlob } from '../../../storage/indexeddb';
import { ensureLesson3Level2FromLevel1 } from '../../../storage/projectFactory';
import type {
  GameIntroPanelContrast,
  GameIntroStoryConfig,
  Lesson3ReviewReflectionRecord,
  Project,
} from '../../../types/project';
import {
  STORY_TONE_PRESETS,
  buildGameIntroStoryDraft,
  validateStoryIntroInputs,
} from '../../../utils/lesson3Prompts';
import { soundFx } from '../../../utils/soundFx';
import { AssetBlobImage, SpriteImage } from '../../common/SpriteImage';
import { PlayPreviewStage } from '../../game-builder/PlayPreviewStage';
import { UnifiedAssetLibraryModal } from '../../library/UnifiedAssetLibraryModal';
import { GoogleVidsVoiceSection } from './GoogleVidsVoiceSection';
import {
  Lesson3ReviewPage,
  type Lesson3Challenge2QuestionChoice,
  type Lesson3ReviewChallengesPatch,
} from './Lesson3ReviewPage';

interface Lesson3IntroStepProps {
  project: Project;
  onUpdateProject: (updater: (prev: Project) => Project) => void;
  onStartLesson: () => void;
}

const CONTRAST_OPTIONS: Array<{
  id: GameIntroPanelContrast;
  label: string;
  desc: string;
}> = [
  { id: 'soft', label: 'Лёгкая', desc: 'Больше видно фон' },
  { id: 'medium', label: 'Средняя', desc: 'Баланс фона и текста' },
  { id: 'strong', label: 'Плотная', desc: 'Максимум читаемости' },
];

function resolveInitialDirection(raw?: string): string {
  if (raw === 'adventure') return 'explore';
  if (raw === 'mystery') return 'treasure';
  if (raw === 'challenge') return 'defend';
  if (raw && STORY_TONE_PRESETS.some((p) => p.id === raw)) return raw;
  return 'explore';
}

function IntroBackgroundThumb({
  projectId,
  bgRef,
}: {
  projectId: string;
  bgRef: string;
}) {
  const [presetUrl, setPresetUrl] = useState<string>(() =>
    bgRef.startsWith('preset:') ? resolvePresetAssetDataUrl(bgRef) : '',
  );

  useEffect(() => {
    let active = true;
    if (!bgRef.startsWith('preset:')) {
      setPresetUrl('');
      return;
    }
    void resolvePresetAssetDataUrlAsync(bgRef)
      .then((url) => {
        if (active && url) setPresetUrl(url);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [bgRef]);

  if (bgRef.startsWith('blob:')) {
    return (
      <AssetBlobImage
        projectId={projectId}
        assetId={bgRef.slice(5)}
        alt="Фон вступления"
        className="w-full h-full object-cover"
      />
    );
  }
  if (presetUrl) {
    return (
      <img
        src={presetUrl}
        alt="Фон вступления"
        referrerPolicy="no-referrer"
        className="w-full h-full object-cover"
      />
    );
  }
  return <SpriteImage spriteKey="world-forest" alt="Фон вступления" className="w-full h-full object-cover" />;
}

export function Lesson3IntroStep({
  project,
  onUpdateProject,
  onStartLesson,
}: Lesson3IntroStepProps) {
  const m3Lesson = project.missions?.['mission-03']?.lesson3;
  const savedIntro = project.runnerGame.introStory;

  const hasLegacyStory = Boolean(
    savedIntro || m3Lesson?.storyText?.trim() || m3Lesson?.level2Created,
  );
  const initialPage: 'review' | 'story' =
    m3Lesson?.introActivePage ?? (hasLegacyStory ? 'story' : 'review');

  const [activePage, setActivePage] = useState<'review' | 'story'>(initialPage);
  const legacyReviewSolved = Boolean(
    m3Lesson?.reviewQuizSolved || m3Lesson?.reviewCompleted || hasLegacyStory,
  );
  const [challenge1Done, setChallenge1Done] = useState<boolean>(
    Boolean(m3Lesson?.reviewChallenge1Done || legacyReviewSolved),
  );
  const [challenge1Matches, setChallenge1Matches] = useState<Record<string, string>>(
    m3Lesson?.reviewChallenge1Matches || {},
  );
  const [challenge2Done, setChallenge2Done] = useState<boolean>(
    Boolean(m3Lesson?.reviewChallenge2Done || legacyReviewSolved),
  );
  const [challenge2Matches, setChallenge2Matches] = useState<Record<string, string>>(
    m3Lesson?.reviewChallenge2Matches || {},
  );
  const [challenge2QuestionAnswer, setChallenge2QuestionAnswer] = useState<
    Lesson3Challenge2QuestionChoice | undefined
  >(m3Lesson?.reviewChallenge2QuestionAnswer);
  const [challenge3Done, setChallenge3Done] = useState<boolean>(
    Boolean(m3Lesson?.reviewChallenge3Done || legacyReviewSolved),
  );
  const [challenge3Answers, setChallenge3Answers] = useState<string[]>(
    m3Lesson?.reviewChallenge3Answers || [],
  );
  const allChallengesDone = Boolean(
    (challenge1Done && challenge2Done && challenge3Done) || legacyReviewSolved,
  );
  const [reviewReflection, setReviewReflection] = useState<Lesson3ReviewReflectionRecord>(
    () =>
      project.lesson3ReviewReflection ?? {
        abilities: [],
      },
  );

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
  const [panelContrast, setPanelContrast] = useState<GameIntroPanelContrast>(
    savedIntro?.panelContrast || m3Lesson?.storyPanelContrast || 'medium',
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
    panelContrast?: GameIntroPanelContrast;
    voiceEnabled?: boolean;
    audioAssetId?: string;
    audioFileName?: string;
    audioDurationSec?: number;
    audioSizeBytes?: number;
    audioMimeType?: string;
    audioUpdatedAt?: string;
    audioStoryTextSnapshot?: string;
    introActivePage?: 'review' | 'story';
    reviewCompleted?: boolean;
  }

  const persistStory = (overrides: PersistOverrides = {}) => {
    const nextEnabled = overrides.enabled ?? storyEnabled;
    const nextTitle = overrides.title ?? storyTitle;
    const nextText = overrides.text ?? storyText;
    const nextPreset = overrides.preset ?? presetId;
    const nextBgRef = overrides.bgRef ?? storyBgRef;
    const nextContrast = overrides.panelContrast ?? panelContrast;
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
    const nextActivePage = overrides.introActivePage ?? activePage;
    const nextReviewDone = overrides.reviewCompleted ?? allChallengesDone;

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
        panelContrast: nextContrast,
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
              introActivePage: nextActivePage,
              reviewCompleted: nextReviewDone || prevM3.lesson3?.reviewCompleted,
              storyEnabled: nextEnabled,
              storyTitle: nextTitle,
              storyText: nextText,
              storyPresetId: nextPreset,
              storyBackgroundAssetId: nextBgRef || undefined,
              storyPanelContrast: nextContrast,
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

  const switchInternalPage = (nextPage: 'review' | 'story', markReviewDone = false) => {
    if (nextPage === 'review') {
      introVoice.stop();
    }
    setActivePage(nextPage);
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
            status: prevM3.status === 'completed' ? 'completed' : 'in_progress',
            lesson3: {
              ...(prevM3.lesson3 || {}),
              introActivePage: nextPage,
              ...(markReviewDone ? { reviewCompleted: true } : {}),
            },
          },
        },
      };
    });
    if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleUpdateChallenges = (patch: Lesson3ReviewChallengesPatch) => {
    const nextC1Done = patch.reviewChallenge1Done ?? challenge1Done;
    const nextC1Matches = patch.reviewChallenge1Matches ?? challenge1Matches;
    const nextC2Done = patch.reviewChallenge2Done ?? challenge2Done;
    const nextC2Matches = patch.reviewChallenge2Matches ?? challenge2Matches;
    const nextC2Question =
      'reviewChallenge2QuestionAnswer' in patch
        ? patch.reviewChallenge2QuestionAnswer
        : challenge2QuestionAnswer;
    const nextC3Done = patch.reviewChallenge3Done ?? challenge3Done;
    const nextC3Answers = patch.reviewChallenge3Answers ?? challenge3Answers;
    const allSolvedNow = Boolean(nextC1Done && nextC2Done && nextC3Done);

    setChallenge1Done(nextC1Done);
    setChallenge1Matches(nextC1Matches);
    setChallenge2Done(nextC2Done);
    setChallenge2Matches(nextC2Matches);
    setChallenge2QuestionAnswer(nextC2Question);
    setChallenge3Done(nextC3Done);
    setChallenge3Answers(nextC3Answers);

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
            status: prevM3.status === 'completed' ? 'completed' : 'in_progress',
            lesson3: {
              ...(prevM3.lesson3 || {}),
              reviewChallenge1Done: nextC1Done,
              reviewChallenge1Matches: nextC1Matches,
              reviewChallenge2Done: nextC2Done,
              reviewChallenge2Matches: nextC2Matches,
              reviewChallenge2QuestionAnswer: nextC2Question,
              reviewChallenge3Done: nextC3Done,
              reviewChallenge3Answers: nextC3Answers,
              reviewCompleted:
                allSolvedNow || Boolean(prevM3.lesson3?.reviewCompleted),
            },
          },
        },
      };
    });
  };

  const handleUpdateReflection = (nextReflection: Lesson3ReviewReflectionRecord) => {
    setReviewReflection(nextReflection);
    onUpdateProject((prev) => ({
      ...prev,
      lesson3ReviewReflection: nextReflection,
    }));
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
            panelContrast,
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
              introActivePage: 'story',
              reviewCompleted: true,
              storyEnabled,
              storyTitle: cleanTitle,
              storyText: cleanText,
              storyPresetId: presetId,
              storyBackgroundAssetId: storyBgRef || undefined,
              storyPanelContrast: panelContrast,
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

  const selectedDirectionObj = useMemo(
    () => STORY_TONE_PRESETS.find((t) => t.id === presetId) ?? STORY_TONE_PRESETS[0],
    [presetId],
  );

  const effectiveBgRef =
    storyBgRef ||
    project.runnerGame.levels[0]?.backgroundRef ||
    project.runnerGame.startScreen.backgroundRef ||
    'preset:bg:forest';

  const readabilitySummary = useMemo(() => {
    const titleOk = Boolean(storyTitle.trim()) && !validation.titleWarning;
    const textOk = Boolean(storyText.trim()) && !validation.textWarning;
    const contrastOk = panelContrast !== 'soft';
    if (titleOk && textOk && contrastOk) {
      return {
        tone: 'good' as const,
        message: 'Отличная читаемость: заголовок и текст помещаются аккуратно, панель хорошо отделяется от фона.',
      };
    }
    if (!titleOk || !textOk) {
      return {
        tone: 'warn' as const,
        message: 'Проверь длину текста: лучше до 45 символов в заголовке и 2–4 коротких предложения в истории.',
      };
    }
    return {
      tone: 'warn' as const,
      message: 'Выбрана лёгкая прозрачность панели. Проверь в предпросмотре, хорошо ли читаются буквы на фоне.',
    };
  }, [storyTitle, storyText, validation.titleWarning, validation.textWarning, panelContrast]);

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
          panelContrast,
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
      panelContrast,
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
      {/* Subtle 2-Page Progress Bar inside Stage 1 */}
      <div className="rounded-2xl border border-[#CBD8D7] bg-[#F8FBFA] px-4 py-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <button
            type="button"
            data-testid="lesson3-intro-nav-review"
            onClick={() => {
              soundFx.playClick();
              switchInternalPage('review');
            }}
            className={`min-h-[38px] px-3.5 py-1.5 rounded-xl font-extrabold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
              activePage === 'review'
                ? 'bg-[#20B5A7] text-white'
                : 'bg-white border border-[#CBD8D7] text-[#263746] hover:border-[#20B5A7]'
            }`}
          >
            {allChallengesDone && activePage !== 'review' && (
              <CheckCircle2 className="w-4 h-4 text-[#147D76]" aria-hidden="true" />
            )}
            <span>1. Повторение и план урока</span>
          </button>

          <ArrowRight className="w-4 h-4 text-[#52616B] shrink-0" aria-hidden="true" />

          <button
            type="button"
            data-testid="lesson3-intro-nav-story"
            disabled={!allChallengesDone}
            onClick={() => {
              soundFx.playClick();
              switchInternalPage('story', true);
            }}
            className={`min-h-[38px] px-3.5 py-1.5 rounded-xl font-extrabold inline-flex items-center gap-1.5 transition-colors ${
              activePage === 'story'
                ? 'bg-[#6E52B8] text-white cursor-pointer'
                : allChallengesDone
                  ? 'bg-white border border-[#CBD8D7] text-[#263746] hover:border-[#6E52B8] cursor-pointer'
                  : 'bg-[#F1F5F4] border border-[#CBD8D7] text-[#7A8B93] cursor-not-allowed'
            }`}
          >
            <span>2. Вступление и озвучка</span>
          </button>
        </div>

        <span className="text-sm font-bold text-[#52616B]">
          {activePage === 'review' ? 'Страница 1 из 2' : 'Страница 2 из 2'}
        </span>
      </div>

      {/* PAGE 1: Review & Lesson 3 Overview */}
      {activePage === 'review' ? (
        <Lesson3ReviewPage
          project={project}
          challenge1Done={challenge1Done}
          challenge1Matches={challenge1Matches}
          challenge2Done={challenge2Done}
          challenge2Matches={challenge2Matches}
          challenge2QuestionAnswer={challenge2QuestionAnswer}
          challenge3Done={challenge3Done}
          challenge3Answers={challenge3Answers}
          allChallengesDone={allChallengesDone}
          reflection={reviewReflection}
          onUpdateChallenges={handleUpdateChallenges}
          onUpdateReflection={handleUpdateReflection}
          onProceedToStory={() => switchInternalPage('story', true)}
        />
      ) : (
        /* PAGE 2: Story Builder, Contrast, Preview & Optional Voiceover */
        <div className="space-y-6" data-testid="lesson3-story-page">
          {/* Зачем нужно вступление? + Flow Diagram */}
          <section className="rounded-3xl border border-[#DFE9E7] bg-[#F8FBFA] p-5 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1 max-w-2xl">
                <div className="flex items-center gap-2 font-display font-extrabold text-base text-[#263D45]">
                  <BookOpen className="w-4 h-4 text-[#6E52B8] shrink-0" aria-hidden="true" />
                  <span>Зачем нужно вступление?</span>
                </div>
                <p className="text-xs sm:text-sm text-[#4C656C] leading-relaxed">
                  Вступление знакомит игрока с миром и целью героя прямо после нажатия кнопки запуска. Так игра сразу превращается в увлекательное приключение!
                </p>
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
                  ? 'Показывать вступление перед игрой: Вкл.'
                  : 'Показывать вступление перед игрой: Выкл.'}
              </button>
            </div>

            {/* Simple 3-step Flow Diagram */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div className="rounded-2xl border border-[#DFE9E7] bg-white px-3.5 py-2.5 flex items-center gap-2.5">
                <span className="w-7 h-7 rounded-xl bg-[#263D45] text-white text-xs font-extrabold flex items-center justify-center shrink-0">
                  1
                </span>
                <div>
                  <div className="font-display font-extrabold text-xs text-[#263D45]">Главное меню</div>
                  <div className="text-[11px] text-[#667D82]">Игрок нажимает PLAY</div>
                </div>
              </div>
              <div className="rounded-2xl border border-[#9679DD]/45 bg-[#F5F2FC] px-3.5 py-2.5 flex items-center gap-2.5">
                <span className="w-7 h-7 rounded-xl bg-[#6E52B8] text-white text-xs font-extrabold flex items-center justify-center shrink-0">
                  2
                </span>
                <div>
                  <div className="font-display font-extrabold text-xs text-[#43346D]">История</div>
                  <div className="text-[11px] text-[#5B4894]">Заголовок, текст и голос</div>
                </div>
              </div>
              <div className="rounded-2xl border border-[#20B5A7]/45 bg-[#EAF8F6] px-3.5 py-2.5 flex items-center gap-2.5">
                <span className="w-7 h-7 rounded-xl bg-[#20B5A7] text-white text-xs font-extrabold flex items-center justify-center shrink-0">
                  3
                </span>
                <div>
                  <div className="font-display font-extrabold text-xs text-[#116E67]">Первый уровень</div>
                  <div className="text-[11px] text-[#168E86]">Начинается приключение</div>
                </div>
              </div>
            </div>
          </section>

          {storyEnabled ? (
            <div className="space-y-6">
              {/* Этап А. О чём будет твоя история? */}
              <section className="rounded-2xl border border-[#DFE9E7] bg-white p-4 sm:p-5 space-y-4">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h3 className="font-display font-extrabold text-sm sm:text-base text-[#263D45]">
                    Этап А. О чём будет твоя история?
                  </h3>
                  <span className="text-[11px] font-semibold text-[#667D82]">
                    Выбери одно из 5 направлений сюжета
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                  {STORY_TONE_PRESETS.map((tone) => {
                    const selected = presetId === tone.id;
                    return (
                      <button
                        key={tone.id}
                        type="button"
                        data-testid={`story-direction-${tone.id}`}
                        onClick={() => handleSelectDirection(tone.id)}
                        className={`rounded-2xl border-2 p-3 text-left flex flex-col gap-2.5 cursor-pointer transition-colors ${
                          selected
                            ? 'bg-[#F5F2FC] border-[#6E52B8] shadow-xs'
                            : 'bg-white border-[#DFE9E7] hover:border-[#9679DD]'
                        }`}
                      >
                        <div className="relative w-full aspect-[4/3] rounded-xl overflow-hidden bg-[#1D3238]">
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
                          <div className="font-display font-extrabold text-xs sm:text-sm text-[#263D45] leading-snug">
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

                <div className="rounded-xl bg-[#F5F2FC]/65 border border-[#9679DD]/25 px-3.5 py-2 text-xs text-[#43346D]">
                  <strong>Выбрано направление «{selectedDirectionObj.label}»:</strong>{' '}
                  {selectedDirectionObj.hint}
                </div>

                {directionKeptNotice && (
                  <div className="rounded-xl bg-[#F5F2FC] border border-[#9679DD]/35 px-3 py-2 text-xs text-[#4B3687]">
                    Направление обновлено, а твой текст сохранён. Если хочешь новый черновик под это направление, нажми «Составить историю по моей игре».
                  </div>
                )}
              </section>

              {/* Этап Б. Расскажи, с чего начнётся приключение */}
              <section className="rounded-2xl border border-[#DFE9E7] bg-white p-4 sm:p-5 space-y-4">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h3 className="font-display font-extrabold text-sm sm:text-base text-[#263D45]">
                    Этап Б. Расскажи, с чего начнётся приключение
                  </h3>
                  <span className="text-[11px] font-semibold text-[#667D82]">
                    Коротко и понятно: 2–4 предложения, до 350 символов
                  </span>
                </div>

                {/* Title Input */}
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
                    className="w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] focus:bg-white text-sm font-bold text-[#263D45] focus:outline-hidden focus:border-[#20B5A7]"
                  />
                  {validation.titleWarning && (
                    <p className="text-[11px] text-[#9A6A08] leading-snug pt-0.5">
                      {validation.titleWarning}
                    </p>
                  )}
                </label>

                {/* Story Body */}
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label htmlFor="lesson3-story-textarea" className="text-xs font-bold text-[#263D45]">
                      Текст вступления
                    </label>
                    <span className="text-[11px] text-[#667D82] tabular-nums">
                      {validation.sentenceCount} предл. · {validation.charCount} / 350 симв.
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

              {/* Этап В + Этап Г: Оформление + Живой предпросмотр */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                {/* Этап В: Выбери, как будет выглядеть история */}
                <section className="lg:col-span-5 rounded-2xl border border-[#DFE9E7] bg-white p-4 space-y-4">
                  <div className="flex items-center gap-2">
                    <Palette className="w-4 h-4 text-[#168E86] shrink-0" aria-hidden="true" />
                    <h3 className="font-display font-extrabold text-sm sm:text-base text-[#263D45]">
                      Этап В. Выбери, как будет выглядеть история
                    </h3>
                  </div>

                  {/* Background Picker */}
                  <div className="space-y-2">
                    <div className="text-xs font-bold text-[#263D45]">Фон для экрана истории</div>
                    <div className="flex items-center gap-3 rounded-2xl border border-[#DFE9E7] bg-[#F8FBFA] p-2.5">
                      <div className="w-24 aspect-video rounded-xl overflow-hidden border border-[#DFE9E7] bg-[#1D3238] shrink-0">
                        <IntroBackgroundThumb projectId={project.projectId} bgRef={effectiveBgRef} />
                      </div>
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="text-xs font-bold text-[#263D45]">
                          {storyBgRef ? 'Выбран свой фон' : 'Фон первого уровня'}
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              soundFx.playClick();
                              setBgLibraryOpen(true);
                            }}
                            className="min-h-[32px] px-2.5 py-1 rounded-lg border border-[#DFE9E7] bg-white hover:border-[#20B5A7] text-[11px] font-bold text-[#263D45] inline-flex items-center gap-1.5 cursor-pointer"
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
                              className="min-h-[32px] px-2.5 py-1 rounded-lg border border-[#DFE9E7] bg-white hover:bg-[#F4F8F7] text-[11px] font-bold text-[#667D82] cursor-pointer"
                            >
                              Фон 1-го уровня
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Panel Contrast Control */}
                  <div className="space-y-2 pt-2 border-t border-[#EDF3F2]">
                    <div className="text-xs font-bold text-[#263D45]">
                      Контрастность текстовой панели
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      {CONTRAST_OPTIONS.map((opt) => {
                        const active = panelContrast === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            data-testid={`intro-contrast-${opt.id}`}
                            onClick={() => {
                              soundFx.playClick();
                              setPanelContrast(opt.id);
                              persistStory({ panelContrast: opt.id });
                            }}
                            className={`rounded-xl border-2 p-2 text-left cursor-pointer transition-colors ${
                              active
                                ? 'bg-[#EAF8F6] border-[#20B5A7] text-[#116E67]'
                                : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#263D45] hover:border-[#20B5A7]/60'
                            }`}
                          >
                            <div className="text-xs font-extrabold leading-tight">{opt.label}</div>
                            <div className="text-[10px] text-[#667D82] leading-snug mt-0.5">
                              {opt.desc}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Readability Check */}
                  <div
                    data-testid="intro-readability-check"
                    className={`rounded-2xl border p-3 flex items-start gap-2 text-xs leading-snug ${
                      readabilitySummary.tone === 'good'
                        ? 'bg-[#EAF8F6] border-[#20B5A7]/40 text-[#116E67]'
                        : 'bg-[#FFF8EB] border-[#F3C54A]/65 text-[#7D570A]'
                    }`}
                  >
                    <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                    <div>
                      <div className="font-extrabold">Проверка читаемости</div>
                      <p className="mt-0.5">{readabilitySummary.message}</p>
                    </div>
                  </div>
                </section>

                {/* Этап Г: Посмотри результат */}
                <section className="lg:col-span-7 rounded-2xl border border-[#DFE9E7] bg-white p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <Eye className="w-4 h-4 text-[#168E86] shrink-0" aria-hidden="true" />
                      <h3 className="font-display font-extrabold text-sm sm:text-base text-[#263D45]">
                        Этап Г. Посмотри результат
                      </h3>
                    </div>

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

                  <div data-testid="game-intro-launch-preview" className="space-y-2">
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
                        Нажми PLAY в окне выше — сначала откроется история, а затем первый уровень.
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

              {/* Часть 3. Озвучка истории (Google Vids, необязательно) */}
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
            <div className="rounded-2xl border border-[#DFE9E7] bg-white p-4 text-xs sm:text-sm text-[#4C656C]">
              Вступление отключено: после нажатия кнопки запуска на главном экране сразу откроется первый игровой уровень. Ты можешь снова включить вступление в любой момент.
            </div>
          )}

          {/* Завершение Шага 1 */}
          <section className="rounded-3xl border-2 border-[#20B5A7]/40 bg-[#F4FBF9] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1 max-w-2xl">
              <h3 className="font-display font-extrabold text-base sm:text-lg text-[#263D45]">
                Твоё вступление готово!
              </h3>
              <p className="text-xs sm:text-sm text-[#4C656C] leading-relaxed">
                Игрок сможет прочитать его перед началом приключения и при желании услышать твою озвучку. Теперь перейдём к новой способности героя!
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <button
                type="button"
                data-testid="lesson3-back-to-review-btn"
                onClick={() => {
                  soundFx.playClick();
                  switchInternalPage('review');
                }}
                className="btn-game btn-game-ghost min-h-[46px] px-4 py-2.5 text-xs sm:text-sm whitespace-nowrap shrink-0"
              >
                <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                <span>Назад к повторению</span>
              </button>

              <button
                type="button"
                data-testid="lesson3-intro-start-btn"
                onClick={handleBegin}
                className="btn-game btn-game-primary min-h-[48px] px-6 py-3 text-sm sm:text-base whitespace-nowrap shrink-0"
              >
                <span>Сохранить и перейти к атаке героя</span>
                <ArrowRight className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>
          </section>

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
      )}
    </div>
  );
}
