import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  FolderOpen,
  Play,
  RotateCcw,
  Shuffle,
  Undo2,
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
import { syncSingleProjectAssetToLibrary } from '../../../storage/profileAssetLibrary';
import { ensureLesson3Level2FromLevel1 } from '../../../storage/projectFactory';
import type {
  GameIntroPanelContrast,
  GameIntroPanelPosition,
  GameIntroStoryConfig,
  GameIntroStoryThemeId,
  Lesson3ReviewReflectionRecord,
  Project,
} from '../../../types/project';
import {
  GAME_INTRO_THEME_PRESETS,
  normalizeIntroContrast,
  resolveDefaultIntroStoryTheme,
  resolveGameIntroVisualStyle,
} from '../../../utils/gameIntroTheme';
import { getGameUiThemePreset } from '../../../utils/gameUiThemes';
import {
  STORY_TONE_PRESETS,
  buildGameIntroStoryDraft,
  validateStoryIntroInputs,
  type GeneratedStoryIntro,
} from '../../../utils/lesson3Prompts';
import {
  isLesson3StepFeedbackComplete,
  recordQuizAttempt,
} from '../../../data/lesson3Pedagogy';
import { soundFx } from '../../../utils/soundFx';
import { AssetBlobImage, SpriteImage } from '../../common/SpriteImage';
import { GameIntroOverlay } from '../../game-builder/GameIntroOverlay';
import { UnifiedAssetLibraryModal } from '../../library/UnifiedAssetLibraryModal';
import { GoogleVidsVoiceSection } from './GoogleVidsVoiceSection';
import {
  Lesson3ReviewPage,
  type Lesson3Challenge2QuestionChoice,
  type Lesson3ReviewChallengesPatch,
} from './Lesson3ReviewPage';
import { Lesson3StepFeedbackBar } from './Lesson3StepFeedbackBar';

interface Lesson3IntroStepProps {
  project: Project;
  onUpdateProject: (updater: (prev: Project) => Project) => void;
  onStartLesson: () => void;
}

type WorkshopStage = 1 | 2;

const WORKSHOP_STAGES: Array<{ id: WorkshopStage; label: string }> = [
  { id: 1, label: 'История' },
  { id: 2, label: 'Оформление и результат' },
];

const CONTRAST_OPTIONS: Array<{
  id: 'medium' | 'strong';
  label: string;
  desc: string;
}> = [
  { id: 'medium', label: 'Средняя', desc: 'Виден фон заставки' },
  { id: 'strong', label: 'Плотная', desc: 'Максимум читаемости' },
];

const POSITION_OPTIONS: Array<{
  id: GameIntroPanelPosition;
  label: string;
  desc: string;
}> = [
  { id: 'center', label: 'По центру', desc: 'Широкая панель внизу' },
  { id: 'left', label: 'Слева', desc: 'Открывает правую часть фона' },
];

function resolveInitialDirection(raw?: string): string {
  if (raw === 'adventure') return 'explore';
  if (raw === 'mystery') return 'treasure';
  if (raw === 'challenge') return 'defend';
  if (raw && STORY_TONE_PRESETS.some((p) => p.id === raw)) return raw;
  return 'explore';
}

function StoryDirectionCardImage({
  imageSrc,
  spriteKey,
  alt,
}: {
  imageSrc: string;
  spriteKey: string;
  alt: string;
}) {
  const [failed, setFailed] = useState(false);
  if (!imageSrc || failed) {
    return (
      <SpriteImage
        spriteKey={spriteKey}
        alt={alt}
        className="w-full h-full object-cover"
      />
    );
  }
  return (
    <img
      src={imageSrc}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className="w-full h-full object-cover"
    />
  );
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
        alt="Фон заставки"
        className="w-full h-full object-cover"
      />
    );
  }
  if (presetUrl) {
    return (
      <img
        src={presetUrl}
        alt="Фон заставки"
        referrerPolicy="no-referrer"
        className="w-full h-full object-cover"
      />
    );
  }
  return <SpriteImage spriteKey="world-forest" alt="Фон заставки" className="w-full h-full object-cover" />;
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
  const [workshopStage, setWorkshopStage] = useState<WorkshopStage>(1);
  const [maxReachedStage, setMaxReachedStage] = useState<WorkshopStage>(1);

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
    return [0, 1, 2, 3, 4].some((idx) => {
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
  const [undoBackup, setUndoBackup] = useState<{
    title: string;
    text: string;
    presetId: string;
  } | null>(null);
  const [pendingProposal, setPendingProposal] = useState<
    (GeneratedStoryIntro & { variantIndex: number }) | null
  >(null);

  const [storyEnabled, setStoryEnabled] = useState<boolean>(
    savedIntro?.enabled ?? m3Lesson?.storyEnabled ?? true,
  );
  const [storyTitle, setStoryTitle] = useState<string>(
    savedTitle || initialDraft.title,
  );
  const [storyText, setStoryText] = useState<string>(
    savedText || initialDraft.text,
  );

  // Stage 2: Design controls (theme, background, contrast, panel position)
  const [storyThemeId, setStoryThemeId] = useState<GameIntroStoryThemeId>(
    savedIntro?.storyThemeId ||
      m3Lesson?.storyThemeId ||
      resolveDefaultIntroStoryTheme(project.runnerGame.uiConfig?.themeId),
  );
  const [storyBgRef, setStoryBgRef] = useState<string>(
    savedIntro?.backgroundAssetId || m3Lesson?.storyBackgroundAssetId || '',
  );
  const [panelContrast, setPanelContrast] = useState<'medium' | 'strong'>(
    normalizeIntroContrast(savedIntro?.panelContrast || m3Lesson?.storyPanelContrast),
  );
  const [panelPosition, setPanelPosition] = useState<GameIntroPanelPosition>(
    savedIntro?.panelPosition || m3Lesson?.storyPanelPosition || 'center',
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
  const [previewCompletedNotice, setPreviewCompletedNotice] = useState<boolean>(false);

  const [bgLibraryOpen, setBgLibraryOpen] = useState<boolean>(false);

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

  interface PersistOverrides {
    enabled?: boolean;
    title?: string;
    text?: string;
    preset?: string;
    bgRef?: string;
    panelContrast?: GameIntroPanelContrast;
    storyThemeId?: GameIntroStoryThemeId;
    panelPosition?: GameIntroPanelPosition;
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
    const nextThemeId = overrides.storyThemeId ?? storyThemeId;
    const nextPanelPos = overrides.panelPosition ?? panelPosition;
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
        storyThemeId: nextThemeId,
        panelPosition: nextPanelPos,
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
              storyThemeId: nextThemeId,
              storyPanelPosition: nextPanelPos,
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

  const goToWorkshopStage = (nextStage: WorkshopStage) => {
    if (nextStage !== 2) {
      introVoice.stop();
    }
    setPreviewCompletedNotice(false);
    setWorkshopStage(nextStage);
    setMaxReachedStage((prev) => (nextStage > prev ? nextStage : prev));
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

  const handleSelectDirection = (nextPresetId: string) => {
    soundFx.playClick();
    if (hasManualEdit && storyText.trim()) {
      setUndoBackup({
        title: storyTitle,
        text: storyText,
        presetId,
      });
    } else {
      setUndoBackup(null);
    }
    const draft = buildGameIntroStoryDraft({
      brief: project.gameBrief,
      runnerGame: project.runnerGame,
      presetId: nextPresetId,
      variantIndex: 0,
    });
    setPresetId(nextPresetId);
    setVariantIndex(0);
    setHasManualEdit(false);
    setPendingProposal(null);
    setStoryEnabled(true);
    setStoryTitle(draft.title);
    setStoryText(draft.text);
    persistStory({
      enabled: true,
      title: draft.title,
      text: draft.text,
      preset: nextPresetId,
    });
  };

  const handleUndoDirectionDraft = () => {
    if (!undoBackup) return;
    soundFx.playClick();
    setStoryTitle(undoBackup.title);
    setStoryText(undoBackup.text);
    setPresetId(undoBackup.presetId);
    setHasManualEdit(true);
    setUndoBackup(null);
    persistStory({
      title: undoBackup.title,
      text: undoBackup.text,
      preset: undoBackup.presetId,
    });
  };

  const handleProposeAnotherStory = () => {
    soundFx.playClick();
    const baseVariant = pendingProposal ? pendingProposal.variantIndex + 1 : variantIndex + 1;
    let nextVariant = baseVariant;
    let candidate = buildGameIntroStoryDraft({
      brief: project.gameBrief,
      runnerGame: project.runnerGame,
      presetId,
      variantIndex: nextVariant,
    });
    for (let step = 0; step < 5; step++) {
      const check = buildGameIntroStoryDraft({
        brief: project.gameBrief,
        runnerGame: project.runnerGame,
        presetId,
        variantIndex: nextVariant,
      });
      const currentText = storyText.trim();
      const prevProposedText = pendingProposal?.text.trim() ?? '';
      if (check.text !== currentText && check.text !== prevProposedText) {
        candidate = check;
        break;
      }
      nextVariant += 1;
    }
    setPendingProposal({
      ...candidate,
      variantIndex: nextVariant,
    });
  };

  const handleApplyProposal = () => {
    if (!pendingProposal) return;
    soundFx.playClick();
    setVariantIndex(pendingProposal.variantIndex);
    setHasManualEdit(false);
    setUndoBackup(null);
    setStoryEnabled(true);
    setStoryTitle(pendingProposal.title);
    setStoryText(pendingProposal.text);
    persistStory({
      enabled: true,
      title: pendingProposal.title,
      text: pendingProposal.text,
      preset: presetId,
    });
    setPendingProposal(null);
  };

  const handleExtractedVoiceAudio = async (result: ExtractedAudioResult) => {
    const newAssetId = `intro-voice-${Date.now()}`;
    const prevAssetId = audioAssetId.startsWith('blob:') ? audioAssetId.slice(5) : '';
    const updatedAt = new Date().toISOString();
    const textSnapshot = storyText.trim();

    await saveAssetBlob(project.projectId, newAssetId, result.blob, result.fileName);
    void syncSingleProjectAssetToLibrary({
      project,
      assetId: newAssetId,
      category: 'audio',
      title: `Озвучка вступления: ${result.fileName.replace(/\.[^.]+$/, '')}`,
      tags: ['озвучка', 'голос', 'урок 3'],
      purpose: 'audio',
      materialRole: 'audio',
      blob: result.blob,
      fileName: result.fileName,
      source: 'lesson3-wizard',
      audioSubcategory: 'voice',
      audioDurationSec: result.durationSec,
      audioTargetRole: 'Озвучка вступления',
    }).catch(() => {});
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
            storyThemeId,
            panelPosition,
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
              storyThemeId,
              storyPanelPosition: panelPosition,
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

  const effectiveBgRef =
    storyBgRef ||
    project.runnerGame.levels[0]?.backgroundRef ||
    project.runnerGame.startScreen.backgroundRef ||
    'preset:bg:forest';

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
          storyThemeId,
          panelPosition,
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
      storyThemeId,
      panelPosition,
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

  const previewAudioMap = useMemo<Record<string, string> | undefined>(() => {
    if (!audioAssetId || !audioObjectUrl) return undefined;
    return { [audioAssetId]: audioObjectUrl };
  }, [audioAssetId, audioObjectUrl]);

  const step1FeedbackComplete = isLesson3StepFeedbackComplete(project, 'm3-s0-intro');

  return (
    <div className="space-y-5" data-testid="lesson3-intro-step">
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
          termRecallQuiz={m3Lesson?.termRecallQuiz}
          onAnswerTermRecall={(questionId, selectedId, correctId) => {
            onUpdateProject((prev) => {
              const prevM3 = prev.missions['mission-03'] ?? {
                missionId: 'mission-03',
                status: 'in_progress' as const,
                steps: {},
              };
              const prevQuiz = prevM3.lesson3?.termRecallQuiz || {};
              return {
                ...prev,
                missions: {
                  ...prev.missions,
                  'mission-03': {
                    ...prevM3,
                    status: prevM3.status === 'completed' ? 'completed' : 'in_progress',
                    lesson3: {
                      ...(prevM3.lesson3 || {}),
                      termRecallQuiz: {
                        ...prevQuiz,
                        [questionId]: recordQuizAttempt(prevQuiz[questionId], selectedId, correctId),
                      },
                    },
                  },
                },
              };
            });
          }}
          onUpdateChallenges={handleUpdateChallenges}
          onUpdateReflection={handleUpdateReflection}
          onUpdateProject={onUpdateProject}
          onProceedToStory={() => switchInternalPage('story', true)}
        />
      ) : (
        /* PAGE 2: Sequential 3-Stage Creative Workshop */
        <div className="space-y-5" data-testid="lesson3-story-page">
          {/* Compact 3-Stage Indicator + Intro On/Off Toggle */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#DFE9E7] bg-[#F8FBFA] px-3.5 py-2.5">
            <nav
              aria-label="Этапы создания вступления"
              data-testid="lesson3-story-stage-indicator"
              className="flex flex-wrap items-center gap-1.5 sm:gap-2"
            >
              {WORKSHOP_STAGES.map((st, idx) => {
                const isCurrent = workshopStage === st.id;
                const isVisited = maxReachedStage > st.id || (st.id < workshopStage);
                return (
                  <div key={st.id} className="flex items-center gap-1.5 sm:gap-2">
                    {idx > 0 && (
                      <span className="text-[#9AB0B5] text-xs select-none" aria-hidden="true">
                        →
                      </span>
                    )}
                    <button
                      type="button"
                      data-testid={`workshop-stage-btn-${st.id}`}
                      onClick={() => {
                        soundFx.playClick();
                        goToWorkshopStage(st.id);
                      }}
                      className={`px-3 py-1.5 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                        isCurrent
                          ? 'bg-[#6E52B8] text-white shadow-xs'
                          : isVisited
                            ? 'bg-[#EAF8F6] text-[#116E67] border border-[#20B5A7]/40 hover:bg-[#DDF4F0]'
                            : 'bg-white text-[#4C656C] border border-[#DFE9E7] hover:border-[#9679DD]'
                      }`}
                    >
                      <span
                        className={`w-4 h-4 rounded-full text-[10px] flex items-center justify-center shrink-0 tabular-nums ${
                          isCurrent
                            ? 'bg-white/20 text-white'
                            : isVisited
                              ? 'bg-[#20B5A7] text-white'
                              : 'bg-[#EDF3F2] text-[#4C656C]'
                        }`}
                      >
                        {isVisited && !isCurrent ? <Check className="w-2.5 h-2.5" /> : st.id}
                      </span>
                      <span>
                        {st.id}. {st.label}
                      </span>
                    </button>
                  </div>
                );
              })}
            </nav>

            <button
              type="button"
              data-testid="toggle-game-intro-story-btn"
              onClick={() => {
                soundFx.playClick();
                const next = !storyEnabled;
                setStoryEnabled(next);
                if (!next) {
                  introVoice.stop();
                }
                persistStory({ enabled: next });
              }}
              className={`min-h-[32px] px-3 py-1 rounded-xl border text-[11px] font-extrabold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                storyEnabled
                  ? 'bg-[#EAF8F6] border-[#20B5A7]/50 text-[#116E67]'
                  : 'bg-white border-[#DFE9E7] text-[#667D82]'
              }`}
            >
              {storyEnabled ? 'Экран вступления: Вкл.' : 'Экран вступления: Выкл.'}
            </button>
          </div>

          {!storyEnabled ? (
            <div className="space-y-4">
              <div className="rounded-2xl border border-[#DFE9E7] bg-white p-5 text-sm text-[#4C656C]">
                Экран вступления сейчас отключён: после нажатия кнопки запуска сразу откроется первый игровой уровень. Ты можешь включить вступление обратно в любой момент.
              </div>
              <Lesson3StepFeedbackBar
                project={project}
                stepId="m3-s0-intro"
                onUpdateProject={onUpdateProject}
              />
              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <button
                  type="button"
                  data-testid="lesson3-back-to-review-btn"
                  onClick={() => {
                    soundFx.playClick();
                    switchInternalPage('review');
                  }}
                  className="btn-game btn-game-ghost min-h-[44px] px-4 py-2 text-xs sm:text-sm whitespace-nowrap shrink-0"
                >
                  <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                  <span>Назад к повторению</span>
                </button>
                <button
                  type="button"
                  data-testid="lesson3-intro-start-btn"
                  disabled={!step1FeedbackComplete}
                  onClick={handleBegin}
                  className="btn-game btn-game-primary min-h-[46px] px-6 py-2.5 text-sm whitespace-nowrap shrink-0 disabled:opacity-45 disabled:cursor-not-allowed"
                >
                  <span>Я готов перейти</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          ) : workshopStage === 1 ? (
            /* ЭТАП 1. Придумай историю */
            <div className="space-y-5" data-testid="workshop-stage-1">
              <section className="rounded-2xl border border-[#DFE9E7] bg-white p-4 sm:p-5 space-y-4">
                <h2 className="font-display font-extrabold text-base sm:text-lg text-[#263D45]">
                  О чём будет твоя история?
                </h2>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                  {STORY_TONE_PRESETS.map((tone) => {
                    const selected = presetId === tone.id;
                    return (
                      <button
                        key={tone.id}
                        type="button"
                        data-testid={`story-direction-${tone.id}`}
                        onClick={() => handleSelectDirection(tone.id)}
                        className={`rounded-2xl border-2 p-2.5 text-left flex flex-col gap-2.5 cursor-pointer transition-all ${
                          selected
                            ? 'bg-[#F5F2FC] border-[#6E52B8] shadow-sm'
                            : 'bg-white border-[#DFE9E7] hover:border-[#9679DD]'
                        }`}
                      >
                        <div className="relative w-full aspect-[4/3] rounded-xl overflow-hidden bg-[#1D3238]">
                          <StoryDirectionCardImage
                            imageSrc={tone.imageSrc}
                            spriteKey={tone.spriteKey}
                            alt={tone.label}
                          />
                          {selected && (
                            <span className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-[#6E52B8] text-white flex items-center justify-center shadow-sm">
                              <CheckCircle2 className="w-4 h-4" />
                            </span>
                          )}
                        </div>
                        <div className="space-y-1 px-0.5">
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

                {undoBackup && (
                  <div className="rounded-xl bg-[#F5F2FC] border border-[#9679DD]/35 px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 text-xs text-[#4B3687]">
                    <span>История обновлена под новое направление.</span>
                    <button
                      type="button"
                      onClick={handleUndoDirectionDraft}
                      className="inline-flex items-center gap-1 font-extrabold text-[#4B3687] hover:underline cursor-pointer"
                    >
                      <Undo2 className="w-3.5 h-3.5" />
                      <span>Вернуть мой прошлый текст</span>
                    </button>
                  </div>
                )}

                {/* Editable Story Fields */}
                <div className="space-y-3.5 pt-2 border-t border-[#EDF3F2]">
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
                        setUndoBackup(null);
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

                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label htmlFor="lesson3-story-textarea" className="text-xs font-bold text-[#263D45]">
                        Текст вступления
                      </label>
                      <span className="text-[11px] text-[#667D82] tabular-nums">
                        {validation.sentenceCount} предл. · {validation.charCount} / 350 симв. (рек. 150–250)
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
                        setUndoBackup(null);
                        setStoryText(val);
                        persistStory({ text: val });
                      }}
                      placeholder="2–4 предложения о том, с чего начинается приключение..."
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
                        onClick={handleProposeAnotherStory}
                        className="min-h-[38px] px-4 py-1.5 rounded-xl border border-[#9679DD]/55 bg-white hover:bg-[#F5F2FC] text-xs font-extrabold text-[#6E52B8] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <Shuffle className="w-3.5 h-3.5" />
                        <span>Предложить другую историю</span>
                      </button>
                    </div>

                    {/* New variant proposal card (keeps previous text untouched until user confirms) */}
                    {pendingProposal && (
                      <div
                        data-testid="story-proposal-card"
                        className="rounded-2xl border-2 border-[#9679DD]/45 bg-[#F8F5FE] p-4 space-y-2.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-extrabold text-[#4B3687]">
                            Новый вариант (твой текущий текст пока сохранён):
                          </span>
                        </div>
                        <div className="rounded-xl bg-white border border-[#E5DCFA] p-3 space-y-1">
                          <div className="font-display font-extrabold text-sm text-[#263D45]">
                            {pendingProposal.title}
                          </div>
                          <p className="text-xs sm:text-sm text-[#4C656C] leading-relaxed">
                            {pendingProposal.text}
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            data-testid="apply-story-proposal-btn"
                            onClick={handleApplyProposal}
                            className="min-h-[36px] px-3.5 py-1.5 rounded-xl bg-[#6E52B8] hover:bg-[#5B41A1] text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>Применить этот вариант</span>
                          </button>
                          <button
                            type="button"
                            data-testid="next-story-proposal-btn"
                            onClick={handleProposeAnotherStory}
                            className="min-h-[36px] px-3 py-1.5 rounded-xl border border-[#9679DD]/45 bg-white hover:bg-[#FAF8FE] text-xs font-bold text-[#4B3687] cursor-pointer"
                          >
                            Ещё вариант
                          </button>
                          <button
                            type="button"
                            data-testid="dismiss-story-proposal-btn"
                            onClick={() => {
                              soundFx.playClick();
                              setPendingProposal(null);
                            }}
                            className="min-h-[36px] px-3 py-1.5 rounded-xl border border-[#DFE9E7] bg-white hover:bg-[#F4F8F7] text-xs font-bold text-[#667D82] cursor-pointer"
                          >
                            Оставить текущий
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </section>

              {/* Optional Voiceover (Google Vids with Modal Guide) */}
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

              {/* Stage 1 Footer */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <button
                  type="button"
                  data-testid="lesson3-back-to-review-btn"
                  onClick={() => {
                    soundFx.playClick();
                    switchInternalPage('review');
                  }}
                  className="btn-game btn-game-ghost min-h-[44px] px-4 py-2 text-xs sm:text-sm whitespace-nowrap shrink-0"
                >
                  <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                  <span>Назад к повторению</span>
                </button>

                <button
                  type="button"
                  data-testid="lesson3-stage-next-btn"
                  onClick={() => {
                    soundFx.playClick();
                    goToWorkshopStage(2);
                  }}
                  className="btn-game btn-game-primary min-h-[46px] px-6 py-2.5 text-sm whitespace-nowrap shrink-0"
                >
                  <span>Далее: Оформление и результат</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          ) : (
            /* ЭТАП 2. Оформление и результат (единая страница с живым предпросмотром) */
            <div className="space-y-5" data-testid="workshop-stage-2">
              <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
                {/* Левая часть: Оформление */}
                <section className="xl:col-span-6 rounded-2xl border border-[#DFE9E7] bg-white p-4 sm:p-5 space-y-4">
                  <div className="space-y-1">
                    <h2 className="font-display font-extrabold text-base sm:text-lg text-[#263D45]">
                      Выбери стиль своей истории
                    </h2>
                    <p className="text-xs text-[#4C656C] leading-relaxed">
                      Все варианты подстроены под цвета твоего интерфейса (
                      {getGameUiThemePreset(project.runnerGame.uiConfig?.themeId).name}), но отличаются формой плашки, шрифтом, узором и декором.
                    </p>
                  </div>

                  {/* 6 Visual Theme Cards */}
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                    {GAME_INTRO_THEME_PRESETS.map((themePreset) => {
                      const selected = storyThemeId === themePreset.id;
                      const swatchVisual = resolveGameIntroVisualStyle(
                        project.runnerGame.uiConfig,
                        project.runnerGame.levels[0]?.themeId || project.runnerGame.themeId || 'forest',
                        panelContrast,
                        themePreset.id,
                        panelPosition,
                      );
                      const swatchClipPath =
                        swatchVisual.storyThemeId === 'scifi'
                          ? 'polygon(10px 0, calc(100% - 10px) 0, 100% 10px, 100% calc(100% - 10px), calc(100% - 10px) 100%, 10px 100%, 0 calc(100% - 10px), 0 10px)'
                          : undefined;
                      return (
                        <button
                          key={themePreset.id}
                          type="button"
                          data-testid={`intro-theme-${themePreset.id}`}
                          onClick={() => {
                            soundFx.playClick();
                            setStoryThemeId(themePreset.id);
                            persistStory({ storyThemeId: themePreset.id });
                          }}
                          className={`rounded-2xl border-2 p-2.5 text-left flex flex-col gap-2 cursor-pointer transition-all ${
                            selected
                              ? 'bg-[#F5F2FC] border-[#6E52B8] shadow-sm'
                              : 'bg-white border-[#DFE9E7] hover:border-[#9679DD]'
                          }`}
                        >
                          {/* Theme Visual Swatch (live-matched to child's UI palette) */}
                          <div
                            className={`relative w-full h-[74px] flex flex-col justify-between overflow-hidden ${
                              swatchVisual.hasLeftSpineAccent ? 'py-2 pr-2 pl-4' : 'p-2'
                            }`}
                            style={{
                              background: swatchVisual.panelBgCss,
                              border: swatchVisual.panelBorderCss,
                              ...(swatchVisual.panelLeftBorderCss
                                ? { borderLeft: swatchVisual.panelLeftBorderCss }
                                : {}),
                              borderRadius:
                                swatchVisual.storyThemeId === 'magic'
                                  ? '16px'
                                  : swatchVisual.storyThemeId === 'cartoon'
                                    ? '18px'
                                    : swatchVisual.panelRadiusCss,
                              ...(swatchClipPath ? { clipPath: swatchClipPath } : {}),
                              fontFamily: swatchVisual.fontFamilyCss,
                            }}
                          >
                            {/* Surface pattern */}
                            <div
                              aria-hidden="true"
                              className="pointer-events-none absolute inset-0"
                              style={{
                                backgroundImage: swatchVisual.panelPatternCss,
                                backgroundSize: swatchVisual.panelPatternSizeCss,
                                borderRadius: 'inherit',
                              }}
                            />

                            {/* Inner border or spine */}
                            {!swatchClipPath && (
                              <div
                                aria-hidden="true"
                                className="pointer-events-none absolute inset-[3px]"
                                style={{
                                  border: swatchVisual.panelInnerBorderCss,
                                  borderRadius: 'inherit',
                                  opacity: 0.75,
                                }}
                              />
                            )}
                            {swatchVisual.hasLeftSpineAccent && (
                              <span
                                aria-hidden="true"
                                className="pointer-events-none absolute left-1.5 top-2 bottom-2 w-[3px] rounded-full"
                                style={{ backgroundColor: swatchVisual.accentColor }}
                              />
                            )}

                            {/* Corner ornaments */}
                            {swatchVisual.decorationKind === 'scifi' && (
                              <>
                                <svg aria-hidden="true" className="pointer-events-none absolute top-0 left-0" width="12" height="12" viewBox="0 0 12 12">
                                  <line x1="0" y1="10.5" x2="10.5" y2="0" stroke={swatchVisual.accentColor} strokeWidth="2.5" />
                                </svg>
                                <svg aria-hidden="true" className="pointer-events-none absolute top-0 right-0" width="12" height="12" viewBox="0 0 12 12">
                                  <line x1="1.5" y1="0" x2="12" y2="10.5" stroke={swatchVisual.accentColor} strokeWidth="2.5" />
                                </svg>
                                <svg aria-hidden="true" className="pointer-events-none absolute bottom-0 right-0" width="12" height="12" viewBox="0 0 12 12">
                                  <line x1="12" y1="1.5" x2="1.5" y2="12" stroke={swatchVisual.accentColor} strokeWidth="2.5" />
                                </svg>
                                <svg aria-hidden="true" className="pointer-events-none absolute bottom-0 left-0" width="12" height="12" viewBox="0 0 12 12">
                                  <line x1="0" y1="1.5" x2="10.5" y2="12" stroke={swatchVisual.accentColor} strokeWidth="2.5" />
                                </svg>
                              </>
                            )}
                            {swatchVisual.decorationKind === 'retro' && (
                              <>
                                <span
                                  aria-hidden="true"
                                  className="pointer-events-none absolute top-1 left-1 w-1 h-1"
                                  style={{ backgroundColor: swatchVisual.accentColor }}
                                />
                                <span
                                  aria-hidden="true"
                                  className="pointer-events-none absolute bottom-1 left-1 w-1 h-1"
                                  style={{ backgroundColor: swatchVisual.accentColor }}
                                />
                              </>
                            )}
                            {swatchVisual.decorationKind === 'cartoon' && (
                              <span
                                aria-hidden="true"
                                className="pointer-events-none absolute top-1 left-4 right-4 h-[2px] rounded-full opacity-40"
                                style={{
                                  backgroundColor: swatchVisual.isLightUi
                                    ? '#FFFFFF'
                                    : swatchVisual.accentColor,
                                }}
                              />
                            )}

                            <div className="relative flex items-center justify-between gap-1.5">
                              <span
                                className="text-[11px] font-extrabold truncate"
                                style={{
                                  color: swatchVisual.titleColor,
                                  fontFamily: swatchVisual.displayFontCss,
                                  letterSpacing: swatchVisual.titleLetterSpacingCss,
                                }}
                              >
                                {storyTitle.trim() || 'История'}
                              </span>
                              {selected ? (
                                <span className="w-4 h-4 rounded-full bg-[#6E52B8] text-white flex items-center justify-center shrink-0">
                                  <Check className="w-2.5 h-2.5" />
                                </span>
                              ) : swatchVisual.decorationKind === 'storybook' ||
                                swatchVisual.decorationKind === 'magic' ? (
                                <span
                                  aria-hidden="true"
                                  className="text-[9px] leading-none shrink-0"
                                  style={{ color: swatchVisual.accentColor }}
                                >
                                  {swatchVisual.decorationKind === 'magic' ? '✦✧' : '✦'}
                                </span>
                              ) : swatchVisual.decorationKind === 'mystery' ? (
                                <span
                                  aria-hidden="true"
                                  className="text-[8px] leading-none shrink-0"
                                  style={{ color: swatchVisual.accentColor }}
                                >
                                  ◆
                                </span>
                              ) : null}
                            </div>

                            <div className="relative flex items-center justify-between gap-1.5">
                              <span
                                className="h-[2px] w-9 rounded-full"
                                style={{ background: swatchVisual.dividerCss }}
                              />
                              <span
                                className="px-1.5 py-0.5 text-[9px] font-extrabold leading-none"
                                style={{
                                  background: swatchVisual.ctaBgCss,
                                  color: swatchVisual.ctaFgColor,
                                  border: swatchVisual.ctaBorderCss,
                                  borderRadius: swatchVisual.ctaRadiusCss,
                                }}
                              >
                                Старт
                              </span>
                            </div>
                          </div>

                          <div className="space-y-0.5 px-0.5">
                            <div className="font-display font-extrabold text-xs text-[#263D45] leading-tight">
                              {themePreset.label}
                            </div>
                            <p className="text-[10px] text-[#4C656C] leading-snug line-clamp-2">
                              {themePreset.moodLabel}
                            </p>
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {/* 3 Design Controls: Background, Contrast (2 options), Panel Position */}
                  <div className="space-y-3 pt-3 border-t border-[#EDF3F2]">
                    {/* 1. Фон */}
                    <div className="space-y-1.5">
                      <div className="text-xs font-bold text-[#263D45]">Фон</div>
                      <div className="rounded-2xl border border-[#DFE9E7] bg-[#F8FBFA] p-2.5 flex items-center gap-3">
                        <div className="w-20 aspect-video rounded-xl overflow-hidden border border-[#DFE9E7] bg-[#1D3238] shrink-0">
                          <IntroBackgroundThumb projectId={project.projectId} bgRef={effectiveBgRef} />
                        </div>
                        <div className="min-w-0 flex-1 flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-bold text-[#4C656C] truncate">
                            {storyBgRef ? 'Выбран свой фон' : 'Фон 1-го уровня'}
                          </span>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <button
                              type="button"
                              data-testid="intro-choose-bg-btn"
                              onClick={() => {
                                soundFx.playClick();
                                setBgLibraryOpen(true);
                              }}
                              className="min-h-[32px] px-2.5 py-1 rounded-lg border border-[#DFE9E7] bg-white hover:border-[#20B5A7] text-[11px] font-extrabold text-[#263D45] inline-flex items-center gap-1 cursor-pointer"
                            >
                              <FolderOpen className="w-3 h-3 text-[#168E86]" />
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
                                className="min-h-[32px] px-2 py-1 rounded-lg border border-[#DFE9E7] bg-white hover:bg-[#F4F8F7] text-[11px] font-bold text-[#667D82] cursor-pointer"
                              >
                                Сбросить
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {/* 2. Контрастность (только Средняя и Плотная) */}
                      <div className="space-y-1.5">
                        <div className="text-xs font-bold text-[#263D45]">Контрастность текстовой панели</div>
                        <div className="grid grid-cols-2 gap-2">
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

                      {/* 3. Расположение текстовой панели */}
                      <div className="space-y-1.5">
                        <div className="text-xs font-bold text-[#263D45]">Расположение текстовой панели</div>
                        <div className="grid grid-cols-2 gap-2">
                          {POSITION_OPTIONS.map((opt) => {
                            const active = panelPosition === opt.id;
                            return (
                              <button
                                key={opt.id}
                                type="button"
                                data-testid={`intro-position-${opt.id}`}
                                onClick={() => {
                                  soundFx.playClick();
                                  setPanelPosition(opt.id);
                                  persistStory({ panelPosition: opt.id });
                                }}
                                className={`rounded-xl border-2 p-2 text-left cursor-pointer transition-colors ${
                                  active
                                    ? 'bg-[#F5F2FC] border-[#6E52B8] text-[#4B3687]'
                                    : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#263D45] hover:border-[#9679DD]'
                                }`}
                              >
                                <div className="flex items-center justify-between gap-1">
                                  <span className="text-xs font-extrabold leading-tight">{opt.label}</span>
                                  <span
                                    aria-hidden="true"
                                    className="relative w-6 h-3.5 rounded-sm border border-current/35 bg-white/70 shrink-0"
                                  >
                                    <span
                                      className={`absolute bottom-0.5 h-1 rounded-[1px] bg-current ${
                                        opt.id === 'left' ? 'left-0.5 w-3' : 'left-1 right-1'
                                      }`}
                                    />
                                  </span>
                                </div>
                                <div className="text-[10px] text-[#667D82] leading-snug mt-0.5">
                                  {opt.desc}
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  </div>
                </section>

                {/* Правая часть: Живой результат */}
                <section
                  data-testid="workshop-result-panel"
                  className="xl:col-span-6 xl:sticky xl:top-4 rounded-2xl border border-[#DFE9E7] bg-white p-4 sm:p-5 space-y-3.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h2 className="font-display font-extrabold text-base sm:text-lg text-[#263D45]">
                      Посмотри результат
                    </h2>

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

                  {/* Live Intro Screen Only (no Main Menu / Level 1 tabs) */}
                  <div
                    data-testid="game-intro-launch-preview"
                    className="relative w-full aspect-video rounded-2xl overflow-hidden border border-[#DFE9E7] bg-[#142329] shadow-md"
                  >
                    {!previewCompletedNotice ? (
                      <GameIntroOverlay
                        project={previewProject}
                        title={storyTitle.trim() || 'Начало приключения'}
                        text={storyText.trim()}
                        backgroundRef={effectiveBgRef}
                        audioUrlMap={previewAudioMap}
                        voicePreviewEnabled={previewWithVoice && voiceEnabled && Boolean(audioAssetId)}
                        onStartAdventure={() => {
                          soundFx.playClick();
                          setPreviewCompletedNotice(true);
                        }}
                        onSkip={() => {
                          soundFx.playClick();
                          setPreviewCompletedNotice(true);
                        }}
                      />
                    ) : (
                      <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center bg-[#142329] text-white">
                        <div className="w-11 h-11 rounded-2xl bg-[#20B5A7]/20 border border-[#20B5A7]/50 flex items-center justify-center text-[#7AE4D9]">
                          <Play className="w-5 h-5 fill-current" />
                        </div>
                        <div className="font-display font-extrabold text-base sm:text-lg">
                          Дальше в игре откроется первый уровень!
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            soundFx.playClick();
                            setPreviewCompletedNotice(false);
                          }}
                          className="min-h-[38px] px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/25 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>Показать заставку ещё раз</span>
                        </button>
                      </div>
                    )}
                  </div>
                </section>
              </div>

              {/* Stage 2 Step Feedback */}
              <Lesson3StepFeedbackBar
                project={project}
                stepId="m3-s0-intro"
                onUpdateProject={onUpdateProject}
              />

              {/* Stage 2 Footer */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <button
                  type="button"
                  data-testid="lesson3-stage-prev-btn"
                  onClick={() => {
                    soundFx.playClick();
                    goToWorkshopStage(1);
                  }}
                  className="btn-game btn-game-ghost min-h-[44px] px-4 py-2 text-xs sm:text-sm whitespace-nowrap shrink-0"
                >
                  <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                  <span>Назад к истории</span>
                </button>

                <button
                  type="button"
                  data-testid="lesson3-intro-start-btn"
                  disabled={!step1FeedbackComplete}
                  onClick={handleBegin}
                  className="btn-game btn-game-primary min-h-[48px] px-6 py-3 text-sm sm:text-base whitespace-nowrap shrink-0 disabled:opacity-45 disabled:cursor-not-allowed"
                >
                  <span>Я готов перейти</span>
                  <ArrowRight className="w-5 h-5" aria-hidden="true" />
                </button>
              </div>
            </div>
          )}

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
