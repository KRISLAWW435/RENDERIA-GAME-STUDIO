import { Fragment, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  CheckSquare,
  ChevronDown,
  Code2,
  Download,
  FileCode2,
  Gamepad2,
  HelpCircle,
  Image as ImageIcon,
  Layers,
  LayoutGrid,
  Lock,
  Music,
  Palette,
  SlidersHorizontal,
  Sparkles,
  Square,
  Star,
  User,
  Wrench,
  X,
} from 'lucide-react';
import { CHARACTER_PRESETS, THEME_PACKS, resolvePresetAssetDataUrlAsync } from '../../assets/starterLibrary';
import { getMissionById } from '../../data/missionsCatalog';
import { getAssetBlob, saveAssetBlob } from '../../storage/indexeddb';
import { syncSingleProjectAssetToLibrary } from '../../storage/profileAssetLibrary';
import {
  appendBuildEvent,
  buildDefaultLevelsForTheme,
  buildLesson1TestLevelForTheme,
  hasCustomizedLevels,
  isMissionUnlocked,
  unlockAchievementOnce,
} from '../../storage/projectFactory';
import type {
  BuilderSection,
  MissionStepConfig,
  MotionKey,
  PoseSlotMeta,
  Project,
  SaveStatus,
  SfxEvent,
  ThemeId,
} from '../../types/project';
import { isLesson2Completed, isMissionCompleted } from '../../utils/projectStatus';
import { soundFx } from '../../utils/soundFx';
import {
  evaluateFourMotionsReadiness,
  evaluateStepRequirements,
} from '../../utils/stepGating';
import { GENERATED_IMAGES } from '../../utils/spriteAssets';
import { removeWhiteBackgroundFromFile } from '../../utils/whiteBgRemover';
import { AssetBlobImage, SpriteImage } from '../common/SpriteImage';
import { CodeLabModal } from '../game-builder/CodeLabModal';
import { HtmlExportModal } from '../game-builder/HtmlExportModal';
import { PlayPreviewStage } from '../game-builder/PlayPreviewStage';
import { PosterBuilderModal } from '../game-builder/PosterBuilderModal';
import { SoundLabPanel } from '../game-builder/SoundLabPanel';
import { SpriteSheetCutterModal } from '../game-builder/SpriteSheetCutterModal';
import { CharacterPoseEditorPanel } from '../game-builder/panels/CharacterPoseEditorPanel';
import { GameUiStudioPanel } from '../game-builder/panels/GameUiStudioPanel';
import { LevelWorkspacePanel } from '../game-builder/panels/LevelWorkspacePanel';
import { MentorApprovalPanel } from '../mentor-approval/MentorApprovalPanel';
import { MoodboardModal, MoodboardSidebar } from '../studio/MoodboardPanel';
import { AssetLibraryStep } from './steps/AssetLibraryStep';
import { DesignDetectiveStep } from './steps/DesignDetectiveStep';
import { GameBriefBuilder } from './steps/GameBriefBuilder';
import { GameRulesStep } from './steps/GameRulesStep';
import { HeroPoseWorkshopStep } from './steps/HeroPoseWorkshopStep';
import { Lesson2FinishStep } from './steps/Lesson2FinishStep';
import { Lesson2GameSetupStep } from './steps/Lesson2GameSetupStep';
import {
  Lesson2VideoWorkshop,
  createInitialLesson2MotionSessions,
  createInitialLesson2VideoSession,
  type Lesson2MotionSessionsMap,
  type Lesson2VideoSessionState,
  type Lesson2WorkshopStage,
} from './steps/Lesson2VideoWorkshop';
import { PromptBuilder } from './steps/PromptBuilder';
import { RolesSortStep } from './steps/RolesSortStep';
import { StartScreenPipelineStep } from './steps/StartScreenPipelineStep';
import { Lesson3AttackStep } from './steps/Lesson3AttackStep';
import { Lesson3CompleteStep } from './steps/Lesson3CompleteStep';
import { Lesson3CraftAssetStep } from './steps/Lesson3CraftAssetStep';
import { Lesson3StepFeedbackBar } from './steps/Lesson3StepFeedbackBar';
import { Lesson3IntroStep } from './steps/Lesson3IntroStep';
import { Lesson3Level2Step } from './steps/Lesson3Level2Step';
import { Lesson3PanoramaStep } from './steps/Lesson3PanoramaStep';
import { Lesson3SoundStep } from './steps/Lesson3SoundStep';
import { Lesson4AdventureStep } from './steps/Lesson4AdventureStep';
import { Lesson4BossLevelStep } from './steps/Lesson4BossLevelStep';
import { Lesson4GrayboxStep } from './steps/Lesson4GrayboxStep';
import { Lesson4DesignerQuestionsStep } from './steps/Lesson4DesignerQuestionsStep';
import { Lesson4KnowledgeStep } from './steps/Lesson4KnowledgeStep';
import { Lesson4PeerPlaytestStep } from './steps/Lesson4PeerPlaytestStep';
import { Lesson4PlaytestStep } from './steps/Lesson4PlaytestStep';
import { Lesson4PosterStep } from './steps/Lesson4PosterStep';
import { Lesson4ReflectionStep } from './steps/Lesson4ReflectionStep';
import { Lesson4ReleaseStep } from './steps/Lesson4ReleaseStep';
import { Lesson4SoundStep } from './steps/Lesson4SoundStep';
import { isLesson3StepFeedbackComplete } from '../../data/lesson3Pedagogy';

type ContextualToolId =
  | 'start-screen'
  | 'character'
  | 'level1-objects'
  | 'rules'
  | 'ui-theme'
  | 'levels'
  | 'sound'
  | 'poster';

interface MissionRunnerProps {
  project: Project;
  saveStatus: SaveStatus;
  onSaveProjectNow?: () => Promise<void> | void;
  onUpdateProject: (updater: (prev: Project) => Project) => void;
  onExportZip: () => void;
  onBackToDashboard: () => void;
  onContinueCreating?: () => void;
  onPlayGame?: () => void;
  onOpenMission?: (missionId: string) => void;
}

export function MissionRunner({
  project,
  saveStatus,
  onSaveProjectNow,
  onUpdateProject,
  onExportZip,
  onBackToDashboard,
  onContinueCreating,
  onPlayGame,
  onOpenMission,
}: MissionRunnerProps) {
  const mission = getMissionById(project.activeMissionId);
  const steps = mission.steps;
  const activeIndex = Math.max(
    0,
    steps.findIndex((s) => s.id === project.activeStepId),
  );
  const currentStep: MissionStepConfig | undefined = steps[activeIndex] ?? steps[0];

  const [cutterOpen, setCutterOpen] = useState(false);
  const [posterOpen, setPosterOpen] = useState(false);
  const [codeLabOpen, setCodeLabOpen] = useState(false);
  const [htmlExportOpen, setHtmlExportOpen] = useState(false);
  const [moodboardOpen, setMoodboardOpen] = useState(false);
  const [toolsModalOpen, setToolsModalOpen] = useState(false);
  const [activeTool, setActiveTool] = useState<ContextualToolId | null>(null);
  const [activeLevelIdx, setActiveLevelIdx] = useState(0);
  const [sidebarOpenMobile, setSidebarOpenMobile] = useState(false);
  const [playtesterNote, setPlaytesterNote] = useState('');
  const [playtestSaved, setPlaytestSaved] = useState(false);
  const [introSlideIdx, setIntroSlideIdx] = useState(0);
  const [whyOpen, setWhyOpen] = useState(true);
  const [helpOpen, setHelpOpen] = useState(false);
  const [studioHeroPickerOpen, setStudioHeroPickerOpen] = useState(false);
  const [pendingHeroReplace, setPendingHeroReplace] = useState<
    | { kind: 'preset'; presetId: string }
    | { kind: 'file'; file: File }
    | null
  >(null);
  const [heroReplaceBusy, setHeroReplaceBusy] = useState(false);
  const stage1HeroFileInputRef = useRef<HTMLInputElement>(null);
  const [lesson2MotionSessions, setLesson2MotionSessions] = useState<Lesson2MotionSessionsMap>(
    createInitialLesson2MotionSessions,
  );
  const [activeLesson2Motion, setActiveLesson2Motion] = useState<MotionKey>(() => {
    const readiness = evaluateFourMotionsReadiness(project);
    return (
      (['idle', 'run', 'jump', 'fall'] as MotionKey[]).find((k) => !readiness.motions[k].ready) ??
      'idle'
    );
  });
  const [navWarning, setNavWarning] = useState<string | null>(null);
  const [pendingThemeConfirm, setPendingThemeConfirm] = useState<ThemeId | null>(null);
  const [briefInitialStep, setBriefInitialStep] = useState<0 | 1 | 2>(0);
  const [briefReturnTarget, setBriefReturnTarget] = useState<{
    missionId: string;
    stepId: string;
  } | null>(null);
  const stepHeadingRef = useRef<HTMLHeadingElement | null>(null);
  const lastScrolledStepRef = useRef<string | null>(null);
  const lastVideoUrlsRef = useRef<Record<MotionKey, string | null>>({
    idle: null,
    run: null,
    jump: null,
    fall: null,
  });

  useEffect(() => {
    const keys: MotionKey[] = ['idle', 'run', 'jump', 'fall'];
    for (const key of keys) {
      const prevUrl = lastVideoUrlsRef.current[key];
      const nextUrl = lesson2MotionSessions[key].sourceVideoUrl;
      if (prevUrl && prevUrl !== nextUrl) {
        URL.revokeObjectURL(prevUrl);
      }
      lastVideoUrlsRef.current[key] = nextUrl;
    }
  }, [lesson2MotionSessions]);

  useEffect(() => {
    return () => {
      const keys: MotionKey[] = ['idle', 'run', 'jump', 'fall'];
      for (const key of keys) {
        const u = lastVideoUrlsRef.current[key];
        if (u) {
          URL.revokeObjectURL(u);
          lastVideoUrlsRef.current[key] = null;
        }
      }
    };
  }, []);

  useEffect(() => {
    setLesson2MotionSessions((prev) => {
      const anyOtherProject = (['idle', 'run', 'jump', 'fall'] as MotionKey[]).some(
        (k) => prev[k].hydratedProjectId && prev[k].hydratedProjectId !== project.projectId,
      );
      return anyOtherProject ? createInitialLesson2MotionSessions() : prev;
    });
    const readiness = evaluateFourMotionsReadiness(project);
    const nextMotion =
      (['idle', 'run', 'jump', 'fall'] as MotionKey[]).find((k) => !readiness.motions[k].ready) ??
      'idle';
    setActiveLesson2Motion(nextMotion);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [project.projectId]);

  useEffect(() => {
    if (activeLevelIdx >= project.runnerGame.levels.length) {
      setActiveLevelIdx(Math.max(0, project.runnerGame.levels.length - 1));
    }
  }, [activeLevelIdx, project.runnerGame.levels.length]);

  useEffect(() => {
    if (!currentStep) return;
    setWhyOpen(true);
    setHelpOpen(false);
    const transitionKey = `${mission.id}:${currentStep.id}`;
    const isInitialMount = lastScrolledStepRef.current === null;
    const isDifferentStep = lastScrolledStepRef.current !== transitionKey;
    if (!isInitialMount && !isDifferentStep) return;

    lastScrolledStepRef.current = transitionKey;
    if (!isInitialMount) {
      setNavWarning(null);
    }

    if (typeof window === 'undefined') return;
    const reduced =
      isInitialMount ||
      Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);

    const scrollTopNow = (behavior: ScrollBehavior) => {
      window.scrollTo({ top: 0, left: 0, behavior });
      if (behavior === 'auto') {
        if (document.documentElement) document.documentElement.scrollTop = 0;
        if (document.body) document.body.scrollTop = 0;
      }
    };

    scrollTopNow(reduced ? 'auto' : 'smooth');
    const rafId = isInitialMount
      ? window.requestAnimationFrame(() => scrollTopNow('auto'))
      : 0;
    const focusTimer = window.setTimeout(() => {
      stepHeadingRef.current?.focus({ preventScroll: true });
    }, 60);

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.clearTimeout(focusTimer);
    };
  }, [currentStep?.id, mission.id]);

  if (!currentStep) {
    return (
      <div className="bg-white rounded-3xl border border-[#DFE9E7] p-8 text-center space-y-4">
        <h2 className="font-display font-extrabold text-xl text-[#263D45]">
          {mission.numberLabel}: {mission.childTitle}
        </h2>
        <button
          type="button"
          onClick={onBackToDashboard}
          className="min-h-[44px] px-5 py-2 rounded-xl bg-[#20B5A7] text-white font-bold text-sm cursor-pointer"
        >
          Вернуться в студию
        </button>
      </div>
    );
  }

  const missionProgress = project.missions[mission.id];
  const stepState = missionProgress?.steps?.[currentStep.id];
  const gating = evaluateStepRequirements(project, mission, currentStep);
  const isCurrentMissionCompleted =
    (mission.id === 'mission-02' && isLesson2Completed(project)) ||
    isMissionCompleted(project, mission.id);
  const isLesson3 = mission.id === 'mission-03';
  const isLesson4 = mission.id === 'mission-04';
  const lesson3FeedbackComplete =
    !isLesson3 ||
    isCurrentMissionCompleted ||
    currentStep.interactionType === 'lesson3-complete' ||
    isLesson3StepFeedbackComplete(project, currentStep.id);
  const canAdvanceStep = gating.canAdvance && lesson3FeedbackComplete;

  const goToStep = (targetStep: MissionStepConfig) => {
    soundFx.playClick();
    setIntroSlideIdx(0);
    setWhyOpen(true);
    setHelpOpen(false);
    onUpdateProject((prev) => {
      const mId = mission.id;
      const prevM = prev.missions[mId] ?? {
        missionId: mId,
        status: 'in_progress',
        steps: {},
      };
      const existingStep = prevM.steps[targetStep.id];
      return {
        ...prev,
        activeMissionId: mId,
        activeStepId: targetStep.id,
        missions: {
          ...prev.missions,
          [mId]: {
            ...prevM,
            status: prevM.status === 'completed' ? 'completed' : 'in_progress',
            steps: {
              ...prevM.steps,
              [targetStep.id]: existingStep ?? {
                stepId: targetStep.id,
                status: 'in_progress',
                completedChecklist: [],
                updatedAt: new Date().toISOString(),
              },
            },
          },
        },
      };
    });
  };

  const handleNext = () => {
    if (
      !gating.canAdvance ||
      (isLesson3 &&
        !isCurrentMissionCompleted &&
        !isLesson3StepFeedbackComplete(project, currentStep.id))
    ) {
      soundFx.playError();
      return;
    }
    if (activeIndex < steps.length - 1) {
      if (!currentStep.requiresMentorApproval) {
        onUpdateProject((prev) => {
          const mId = mission.id;
          const prevM = prev.missions[mId] ?? {
            missionId: mId,
            status: 'in_progress',
            steps: {},
          };
          const prevS = prevM.steps[currentStep.id] ?? {
            stepId: currentStep.id,
            status: 'in_progress',
            completedChecklist: [],
            updatedAt: new Date().toISOString(),
          };
          const nextStatus =
            prevS.status === 'approved' ? 'approved' : 'self_checked';
          const nextTarget = steps[activeIndex + 1];
          const nextTargetExisting = prevM.steps[nextTarget.id];

          return {
            ...prev,
            activeStepId: nextTarget.id,
            missions: {
              ...prev.missions,
              [mId]: {
                ...prevM,
                steps: {
                  ...prevM.steps,
                  [currentStep.id]: {
                    ...prevS,
                    status: nextStatus,
                    updatedAt: new Date().toISOString(),
                  },
                  [nextTarget.id]: nextTargetExisting ?? {
                    stepId: nextTarget.id,
                    status: 'in_progress',
                    completedChecklist: [],
                    updatedAt: new Date().toISOString(),
                  },
                },
              },
            },
          };
        });
        soundFx.playClick();
      } else {
        goToStep(steps[activeIndex + 1]);
      }
    }
  };

  const handlePrev = () => {
    if (activeIndex > 0) {
      goToStep(steps[activeIndex - 1]);
    }
  };

  const toggleSelfChecklist = (item: string) => {
    const checklist = currentStep.checklist ?? [];
    soundFx.playClick();
    onUpdateProject((prev) => {
      const mId = mission.id;
      const prevM = prev.missions[mId] ?? {
        missionId: mId,
        status: 'in_progress',
        steps: {},
      };
      const prevS = prevM.steps[currentStep.id] ?? {
        stepId: currentStep.id,
        status: 'in_progress',
        completedChecklist: [],
        updatedAt: new Date().toISOString(),
      };
      const exists = prevS.completedChecklist.includes(item);
      const nextList = exists
        ? prevS.completedChecklist.filter((x) => x !== item)
        : [...prevS.completedChecklist, item];
      const allDone = checklist.every((c) => nextList.includes(c));
      return {
        ...prev,
        missions: {
          ...prev.missions,
          [mId]: {
            ...prevM,
            steps: {
              ...prevM.steps,
              [currentStep.id]: {
                ...prevS,
                completedChecklist: nextList,
                status:
                  prevS.status === 'approved'
                    ? 'approved'
                    : allDone
                      ? 'self_checked'
                      : 'in_progress',
                updatedAt: new Date().toISOString(),
              },
            },
          },
        },
      };
    });
  };

  const markStepData = (
    patch: Record<string, unknown>,
    targetStepId: string = currentStep.id,
  ) => {
    onUpdateProject((prev) => {
      const mId = mission.id;
      const prevM = prev.missions[mId] ?? {
        missionId: mId,
        status: 'in_progress' as const,
        steps: {},
      };
      const prevS = prevM.steps[targetStepId] ?? {
        stepId: targetStepId,
        status: 'in_progress' as const,
        completedChecklist: [],
        updatedAt: new Date().toISOString(),
      };
      return {
        ...prev,
        missions: {
          ...prev.missions,
          [mId]: {
            ...prevM,
            steps: {
              ...prevM.steps,
              [targetStepId]: {
                ...prevS,
                interactionData: {
                  ...(prevS.interactionData ?? {}),
                  ...patch,
                },
                updatedAt: new Date().toISOString(),
              },
            },
          },
        },
      };
    });
  };

  const markStepInteraction = (
    key: string,
    value: boolean | string | number = true,
  ) => {
    markStepData({ [key]: value }, currentStep.id);
  };

  const applyStudioHeroPreset = (presetId: string, resetAnimations: boolean) => {
    const preset = CHARACTER_PRESETS.find((c) => c.id === presetId) ?? CHARACTER_PRESETS[0];
    soundFx.playSuccess();
    const now = new Date().toISOString();
    const presetMeta: PoseSlotMeta = {
      status: 'verified',
      identityConfirmed: true,
      updatedAt: now,
      source: 'studio-preset',
    };
    onUpdateProject((prev) => {
      const char = prev.runnerGame.character;
      return {
        ...prev,
        gameBrief: {
          ...prev.gameBrief,
          hero: prev.gameBrief.hero?.trim() || preset.name,
        },
        runnerGame: {
          ...prev.runnerGame,
          character: {
            ...char,
            presetId: preset.id,
            name: char.name?.trim() || preset.name,
            lesson1HeroRef: preset.poses.idle,
            ...(resetAnimations
              ? {
                  singlePoseMode: true,
                  idleSidePoseConfirmed: false,
                  runCheckConfirmed: false,
                  idleFrames: [],
                  runFrames: [],
                  jumpFrames: [],
                  fallFrames: [],
                  motionStatuses: {},
                  motionVideoMeta: {},
                  runVideoMeta: undefined,
                  poses: { ...preset.poses },
                  poseWorkflow: {
                    idle: presetMeta,
                    runA: presetMeta,
                    runB: presetMeta,
                    jump: presetMeta,
                    fall: presetMeta,
                  },
                }
              : {}),
          },
        },
        buildEvents: appendBuildEvent(
          prev.buildEvents,
          `Выбран герой «${preset.name}»`,
          resetAnimations
            ? 'Новый герой выбран и готов к последовательному оживлению.'
            : 'Исходный референс героя обновлён без удаления созданных кадров.',
        ),
      };
    });
    setStudioHeroPickerOpen(false);
    setPendingHeroReplace(null);
  };

  const applyCustomHeroUpload = async (rawFile: File, resetAnimations: boolean) => {
    setHeroReplaceBusy(true);
    try {
      const cleaned = await removeWhiteBackgroundFromFile(rawFile, 36);
      URL.revokeObjectURL(cleaned.previewUrl);
      const assetId = `l1-hero-${Date.now()}`;
      await saveAssetBlob(project.projectId, assetId, cleaned.file, cleaned.file.name);
      const heroTitle =
        project.runnerGame?.character?.name?.trim() || project.gameBrief?.hero?.trim();
      void syncSingleProjectAssetToLibrary({
        project,
        assetId,
        category: 'characters',
        title: heroTitle ? `Герой: ${heroTitle}` : 'Референс героя (Урок 1)',
        tags: ['герой', 'персонаж', 'урок 1', ...(heroTitle ? [heroTitle] : [])],
        purpose: 'character',
        materialRole: 'character',
        blob: cleaned.file,
        fileName: cleaned.file.name,
        hasAlpha: true,
        source: 'user-upload',
      }).catch(() => {});
      const blobRef = `blob:${assetId}`;
      const now = new Date().toISOString();
      const slotMeta: PoseSlotMeta = {
        status: 'verified',
        identityConfirmed: true,
        updatedAt: now,
        source: 'single-pose',
      };
      onUpdateProject((prev) => {
        const char = prev.runnerGame.character;
        return {
          ...prev,
          assets: [
            {
              assetId,
              fileName: cleaned.file.name,
              mimeType: 'image/png',
              size: cleaned.file.size,
              hasAlpha: true,
              purpose: 'character',
              label: 'Референс героя (Урок 1)',
              createdAt: now,
            },
            ...prev.assets,
          ],
          runnerGame: {
            ...prev.runnerGame,
            character: {
              ...char,
              lesson1HeroRef: blobRef,
              ...(resetAnimations
                ? {
                    singlePoseMode: true,
                    idleSidePoseConfirmed: false,
                    runCheckConfirmed: false,
                    idleFrames: [],
                    runFrames: [],
                    jumpFrames: [],
                    fallFrames: [],
                    motionStatuses: {},
                    motionVideoMeta: {},
                    runVideoMeta: undefined,
                    poses: {
                      idle: blobRef,
                      runA: '',
                      runB: '',
                      jump: '',
                      fall: '',
                    },
                    poseWorkflow: { idle: slotMeta },
                  }
                : {}),
            },
          },
          buildEvents: appendBuildEvent(
            prev.buildEvents,
            'Загружен новый исходный герой',
            resetAnimations
              ? 'Новый герой сохранён, прошлые движения очищены.'
              : 'Референс героя обновлён, созданные ранее движения сохранены.',
          ),
        };
      });
      soundFx.playSuccess();
      setStudioHeroPickerOpen(false);
      setPendingHeroReplace(null);
    } catch {
      soundFx.playError();
    } finally {
      setHeroReplaceBusy(false);
    }
  };

  const hasExistingLesson2Animations = Boolean(
    project.runnerGame.character.idleSidePoseConfirmed ||
      (project.runnerGame.character.idleFrames?.length ?? 0) > 0 ||
      (project.runnerGame.character.runFrames?.length ?? 0) > 0 ||
      (project.runnerGame.character.jumpFrames?.length ?? 0) > 0 ||
      (project.runnerGame.character.fallFrames?.length ?? 0) > 0,
  );

  const handleSelectStudioHeroPreset = (presetId: string) => {
    if (hasExistingLesson2Animations) {
      soundFx.playClick();
      setPendingHeroReplace({ kind: 'preset', presetId });
      return;
    }
    applyStudioHeroPreset(presetId, false);
  };

  const handleUploadStage1HeroFile = (file: File) => {
    if (hasExistingLesson2Animations) {
      soundFx.playClick();
      setPendingHeroReplace({ kind: 'file', file });
      return;
    }
    void applyCustomHeroUpload(file, !hasExistingLesson2Animations);
  };

  const handleDownloadStage1Hero = async () => {
    const heroRef =
      project.runnerGame.character.lesson1HeroRef || project.runnerGame.character.poses.idle;
    if (!heroRef) return;
    soundFx.playClick();
    if (heroRef.startsWith('blob:')) {
      const stored = await getAssetBlob(project.projectId, heroRef.slice(5));
      if (!stored) return;
      const url = URL.createObjectURL(stored.blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = stored.fileName || 'hero_lesson1.png';
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      return;
    }
    if (heroRef.startsWith('preset:')) {
      const dataUrl = await resolvePresetAssetDataUrlAsync(heroRef);
      if (!dataUrl) return;
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = `${(project.runnerGame.character.name || 'hero').replace(/\s+/g, '_')}_lesson1.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
    }
  };

  const applyThemeInMission = (themeId: ThemeId, rebuildLevels: boolean) => {
    soundFx.playSuccess();
    const theme = THEME_PACKS.find((t) => t.id === themeId) ?? THEME_PACKS[0];
    const defaultLevels =
      mission.id === 'mission-01'
        ? buildLesson1TestLevelForTheme(themeId)
        : buildDefaultLevelsForTheme(themeId);

    onUpdateProject((prev) => {
      const mId = mission.id;
      const prevM = prev.missions[mId] ?? { missionId: mId, status: 'in_progress', steps: {} };
      const prevS = prevM.steps[currentStep.id] ?? {
        stepId: currentStep.id,
        status: 'in_progress',
        completedChecklist: [],
        updatedAt: new Date().toISOString(),
      };
      const nextLevels = rebuildLevels ? defaultLevels : prev.runnerGame.levels;
      return {
        ...prev,
        gameBrief: {
          ...prev.gameBrief,
          world: theme.title,
          isCustomWorld: false,
        },
        runnerGame: {
          ...prev.runnerGame,
          themeId,
          startScreen: {
            ...prev.runnerGame.startScreen,
            backgroundRef:
              prev.startScreenPipeline?.backgroundReady
                ? prev.runnerGame.startScreen.backgroundRef
                : (nextLevels[0]?.backgroundRef || defaultLevels[0].backgroundRef),
          },
          levels: nextLevels,
          poster: {
            ...prev.runnerGame.poster,
            accentColor: theme.accentHex,
          },
        },
        missions: {
          ...prev.missions,
          [mId]: {
            ...prevM,
            steps: {
              ...prevM.steps,
              [currentStep.id]: {
                ...prevS,
                status: 'self_checked',
                interactionData: { ...prevS.interactionData, worldPicked: true },
                updatedAt: new Date().toISOString(),
              },
            },
          },
        },
        buildEvents: appendBuildEvent(
          prev.buildEvents,
          `Выбран мир «${theme.title}»`,
          rebuildLevels
            ? mission.id === 'mission-01'
              ? 'Окружение и первый тестовый уровень подключены; героя ты настраиваешь отдельно.'
              : 'Окружение и 3 стартовых уровня подключены; героя ты настраиваешь отдельно.'
            : 'Обновлена тема и палитра мира без сброса твоих уровней и объектов.',
        ),
      };
    });
  };

  const handleSelectThemeInMission = (themeId: ThemeId) => {
    if (project.runnerGame.themeId !== themeId && hasCustomizedLevels(project.runnerGame)) {
      soundFx.playClick();
      setPendingThemeConfirm(themeId);
      return;
    }
    applyThemeInMission(themeId, !hasCustomizedLevels(project.runnerGame));
  };

  const handleSelectCustomWorld = (customWorldText: string) => {
    onUpdateProject((prev) => {
      const mId = mission.id;
      const prevM = prev.missions[mId] ?? { missionId: mId, status: 'in_progress', steps: {} };
      const prevS = prevM.steps[currentStep.id] ?? {
        stepId: currentStep.id,
        status: 'in_progress',
        completedChecklist: [],
        updatedAt: new Date().toISOString(),
      };
      const fallbackLevels =
        mission.id === 'mission-01'
          ? buildLesson1TestLevelForTheme(prev.runnerGame.themeId)
          : buildDefaultLevelsForTheme(prev.runnerGame.themeId);
      const safeLevels =
        prev.runnerGame.levels.length > 0
          ? prev.runnerGame.levels.map((lvl, idx) => {
              const fb = fallbackLevels[idx] ?? fallbackLevels[0];
              return {
                ...lvl,
                backgroundRef: lvl.backgroundRef || fb.backgroundRef,
                obstacleRefs: lvl.obstacleRefs.length > 0 ? lvl.obstacleRefs : fb.obstacleRefs,
                collectibleRefs: lvl.collectibleRefs.length > 0 ? lvl.collectibleRefs : fb.collectibleRefs,
              };
            })
          : fallbackLevels;

      return {
        ...prev,
        gameBrief: {
          ...prev.gameBrief,
          world: customWorldText,
          isCustomWorld: true,
        },
        runnerGame: {
          ...prev.runnerGame,
          levels: safeLevels,
        },
        missions: {
          ...prev.missions,
          [mId]: {
            ...prevM,
            steps: {
              ...prevM.steps,
              [currentStep.id]: {
                ...prevS,
                status: customWorldText.trim().length >= 2 ? 'self_checked' : 'in_progress',
                interactionData: {
                  ...prevS.interactionData,
                  worldPicked: customWorldText.trim().length >= 2,
                },
                updatedAt: new Date().toISOString(),
              },
            },
          },
        },
      };
    });
  };

  const handleSavePlaytestNote = (e: React.FormEvent) => {
    e.preventDefault();
    if (!playtesterNote.trim()) return;
    onUpdateProject((prev) => ({
      ...prev,
      reflections: [
        {
          id: `refl-test-${Date.now()}`,
          missionId: 'mission-04',
          likedMost: 'Отзыв после playtest в паре',
          hardestPart: '',
          playtesterNote: playtesterNote.trim(),
          createdAt: new Date().toISOString(),
        },
        ...prev.reflections,
      ],
      achievements: unlockAchievementOnce(prev.achievements, 'tester', 'mission-04'),
      buildEvents: appendBuildEvent(
        prev.buildEvents,
        'Записан отзыв тестировщика',
        playtesterNote.trim(),
      ),
    }));
    setPlaytesterNote('');
    setPlaytestSaved(true);
    soundFx.playReward();
    setTimeout(() => setPlaytestSaved(false), 3000);
  };

  const pct = isCurrentMissionCompleted
    ? 100
    : Math.round(((activeIndex + 1) / steps.length) * 100);
  const isStartScreenPipeline = currentStep.interactionType === 'start-screen-pipeline';
  const hideMoodboardSidebar = isStartScreenPipeline || isLesson3 || isLesson4;
  const lesson2Stage = currentStep.content.lesson2Stage as
    | 'intro-hero'
    | Lesson2WorkshopStage
    | 'game-setup'
    | 'level-build'
    | 'items-hazards'
    | 'finish-play'
    | undefined;
  const isLesson2CharacterWorkshop =
    mission.id === 'mission-02' &&
    (currentStep.id === 'm2-s1-intro' ||
      currentStep.id === 'm2-s2-video-prompt' ||
      currentStep.id === 'm2-s3-video-trim' ||
      currentStep.id === 'm2-s4-frames' ||
      currentStep.id === 'm2-s5-motion-check');
  const activeLesson2Session =
    lesson2MotionSessions[activeLesson2Motion] ?? createInitialLesson2VideoSession();
  const setActiveLesson2Session = (
    updater:
      | Lesson2VideoSessionState
      | ((prev: Lesson2VideoSessionState) => Lesson2VideoSessionState),
  ) => {
    setLesson2MotionSessions((prev) => {
      const cur = prev[activeLesson2Motion] ?? createInitialLesson2VideoSession();
      const next = typeof updater === 'function' ? updater(cur) : updater;
      return {
        ...prev,
        [activeLesson2Motion]: next,
      };
    });
  };
  const isLesson3Intro = currentStep.interactionType === 'lesson3-intro';
  const m3LessonState = project.missions?.['mission-03']?.lesson3;
  const hasLegacyL3Story = Boolean(
    project.runnerGame.introStory || m3LessonState?.storyText?.trim() || m3LessonState?.level2Created,
  );
  const lesson3IntroPage: 'review' | 'story' =
    m3LessonState?.introActivePage ?? (hasLegacyL3Story ? 'story' : 'review');

  const stepHelpItems = isLesson3Intro
    ? lesson3IntroPage === 'story'
      ? [
          'Этап 1: выбери направление сюжета, отредактируй текст и при желании добавь озвучку.',
          'Этап 2: подбери стиль, фон, контрастность и расположение панели — результат сразу виден рядом.',
          'Нажми «Сохранить и перейти к атаке героя», когда заставка будет готова.',
        ]
      : [
          'Посмотри на карточках, как твой герой и уровень уже работают в игре.',
          'Проверь живой пример смены кадров в блоке о спрайтах и анимации.',
          'Пройди 3 испытания на повторение Уроков 1 и 2, чтобы открыть создание вступления.',
        ]
    : currentStep.helpSteps && currentStep.helpSteps.length > 0
      ? currentStep.helpSteps
      : currentStep.hintText
        ? [currentStep.hintText]
        : [];

  return (
    <div className="space-y-4">
      {!hideMoodboardSidebar && (
        <div className="xl:hidden flex justify-end">
          <button
            type="button"
            onClick={() => {
              soundFx.playClick();
              setSidebarOpenMobile((v) => !v);
            }}
            className="min-h-[36px] px-3 py-1.5 rounded-xl border border-[#DFE9E7] bg-white text-xs font-bold text-[#168E86] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <LayoutGrid className="w-3.5 h-3.5" />
            <span>{sidebarOpenMobile ? 'Скрыть живой мудборд' : 'Показать живой мудборд (10 ячеек)'}</span>
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {!hideMoodboardSidebar && (
          <div
            className={`${
              sidebarOpenMobile ? 'block' : 'hidden'
            } xl:block xl:col-span-3 xl:sticky xl:top-20`}
          >
            <MoodboardSidebar
              project={project}
              onOpenFull={() => setMoodboardOpen(true)}
            />
          </div>
        )}

        <div className={`${hideMoodboardSidebar ? 'xl:col-span-12' : 'xl:col-span-9'} space-y-5`}>
      {/* Top Step Header & Progress */}
      <div className={`bg-white rounded-3xl border border-[#DFE9E7] ${isStartScreenPipeline ? 'px-4 py-3 space-y-2' : 'p-5 space-y-4'}`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                soundFx.playClick();
                onBackToDashboard();
              }}
              className="min-h-[38px] px-3 py-1.5 rounded-xl border border-[#DFE9E7] hover:bg-[#F4F8F7] text-xs font-bold text-[#263D45] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>К студии</span>
            </button>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-bold text-[#168E86]">
                  {mission.numberLabel} · {mission.childTitle}
                </span>
                {isCurrentMissionCompleted && (
                  <span
                    data-testid="mission-completed-badge"
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[#FFF3CC] border border-[#F3C54A] text-[11px] font-extrabold text-[#9A5B00]"
                  >
                    <Star className="w-3.5 h-3.5 fill-[#F3C54A] text-[#D97706] shrink-0" />
                    <span>
                      {mission.id === 'mission-02'
                        ? 'Урок завершён · Свободное строительство'
                        : 'Урок завершён'}
                    </span>
                  </span>
                )}
              </div>
              <div className="text-xs text-[#667D82] tabular-nums">
                Шаг {activeIndex + 1} из {steps.length} ·{' '}
                {saveStatus === 'saving' ? 'Сохраняем...' : 'Сохранено локально'}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                soundFx.playClick();
                setActiveTool(null);
                setToolsModalOpen(true);
              }}
              className="min-h-[34px] px-3 py-1 rounded-xl bg-[#EAF8F6] hover:bg-[#D5F2EE] border border-[#20B5A7]/40 text-[11px] font-extrabold text-[#168E86] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Wrench className="w-3.5 h-3.5" />
              <span>Мои инструменты</span>
            </button>

            {hideMoodboardSidebar && (
              <button
                type="button"
                onClick={() => {
                  soundFx.playClick();
                  setMoodboardOpen(true);
                }}
                className="min-h-[34px] px-3 py-1 rounded-xl bg-[#F5F2FC] hover:bg-[#EAE3FA] border border-[#9679DD]/35 text-[11px] font-bold text-[#6E52B8] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                <span>Мудборд</span>
              </button>
            )}
          </div>
        </div>

        {/* Progress Bar (hidden during Lesson 2 linear character stages, which have their own unified strip) */}
        {!isLesson2CharacterWorkshop && (
          <div className="space-y-2">
            <div className="w-full h-2 rounded-full bg-[#EAF1F0] overflow-hidden">
              <div
                className="h-full bg-[#20B5A7] transition-all duration-300"
                style={{ width: `${pct}%` }}
              />
            </div>
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
              {steps.map((s, idx) => {
                const st = missionProgress?.steps?.[s.id]?.status;
                const isCurrent = s.id === currentStep.id;
                const isDone =
                  st === 'approved' ||
                  st === 'self_checked' ||
                  (isCurrentMissionCompleted &&
                    (mission.id !== 'mission-02' || !s.requiresMentorApproval));
                const canJumpToStep =
                  isCurrentMissionCompleted ||
                  idx <= activeIndex ||
                  Boolean(missionProgress?.steps?.[s.id]);
                return (
                  <Fragment key={s.id}>
                    <button
                      type="button"
                      aria-disabled={!canJumpToStep}
                      onClick={() => {
                        if (canJumpToStep) {
                          setNavWarning(null);
                          goToStep(s);
                        } else {
                          soundFx.playError();
                          const reason =
                            gating.missingItems.length > 0
                              ? `Сначала выполни: ${gating.missingItems.join(', ')}`
                              : 'Сначала заверши текущий шаг и нажми «Далее»';
                          setNavWarning(`Шаг ${idx + 1} («${s.title}») пока закрыт. ${reason}.`);
                        }
                      }}
                      title={canJumpToStep ? s.title : 'Сначала заверши текущий шаг'}
                      className={`min-w-[36px] h-9 px-2.5 rounded-lg text-xs font-bold tabular-nums transition-all shrink-0 inline-flex items-center justify-center gap-1 ${
                        isCurrent
                          ? 'bg-[#20B5A7] text-white cursor-pointer'
                          : isDone
                            ? 'bg-[#EAF8F6] text-[#168E86] border border-[#20B5A7]/40 cursor-pointer'
                            : canJumpToStep
                              ? 'bg-[#F4F8F7] text-[#667D82] hover:bg-[#E7EFEF] cursor-pointer'
                              : isLesson4
                                ? 'bg-[#E9EFEF] text-[#7D9196] border border-dashed border-[#C2D1CF] opacity-50 grayscale cursor-not-allowed hover:opacity-70'
                                : 'bg-[#F4F8F7] text-[#9EB2B6] border border-dashed border-[#D3E0DE] hover:border-[#F3C54A] cursor-pointer'
                      }`}
                    >
                      {isLesson4 && !canJumpToStep && (
                        <Lock className="w-3 h-3 shrink-0" aria-hidden="true" />
                      )}
                      <span>{s.id === 'm4-s3-boss-level' ? `${idx + 1} · доп.` : idx + 1}</span>
                    </button>
                    {mission.id === 'mission-03' && s.id === 'm3-s2-platform' && (
                      <span
                        data-testid="lesson3-break-badge"
                        title="Примерно середина двухчасового урока — можно сделать 15-минутный перерыв"
                        className="h-9 px-2.5 rounded-lg border border-dashed border-[#CBD8D7] bg-[#F8FBFA] text-[11px] font-bold text-[#52616B] inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                      >
                        <span aria-hidden="true">⏸</span>
                        <span>Перерыв 15 мин</span>
                      </span>
                    )}
                  </Fragment>
                );
              })}
            </div>
            {navWarning && (
              <div
                role="status"
                className="px-3.5 py-2.5 rounded-xl bg-[#FFF9E8] border border-[#F3C54A] text-xs font-semibold text-[#6E5109] flex items-center justify-between gap-2"
              >
                <div className="flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-[#D99B16] shrink-0" />
                  <span>{navWarning}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setNavWarning(null)}
                  className="text-[11px] font-bold text-[#8A6108] underline cursor-pointer shrink-0"
                >
                  Понятно
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Active Step Workspace Card — Unified 6-Part Template */}
      <div className="bg-white rounded-3xl border border-[#DFE9E7] p-6 space-y-5 shadow-[0_8px_24px_rgba(38,61,69,0.04)]">
        {/* 1. Short Step Header + "Мне нужна помощь" + Collapsible "Почему это важно?" */}
        <div className="space-y-3 pb-4 border-b border-[#EDF3F2]">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <h1
                ref={stepHeadingRef}
                tabIndex={-1}
                className={`font-display font-extrabold focus:outline-none ${
                  isLesson3Intro ||
                  currentStep.id === 'm3-s3-bonus' ||
                  currentStep.id === 'm3-s4-decor' ||
                  currentStep.id === 'm3-s5-panorama'
                    ? 'text-[26px] sm:text-[28px] leading-tight text-[#1E2E35]'
                    : 'text-2xl text-[#263D45]'
                }`}
              >
                {isStartScreenPipeline
                  ? 'Собери стартовый экран'
                  : isLesson3Intro
                    ? lesson3IntroPage === 'story'
                      ? 'Придумай историю для своей игры'
                      : '1. Ты уже создал свою игру. Что дальше?'
                    : `${currentStep.order}. ${currentStep.title}`}
              </h1>
              <p
                className={
                  isLesson3Intro ||
                  currentStep.id === 'm3-s3-bonus' ||
                  currentStep.id === 'm3-s4-decor' ||
                  currentStep.id === 'm3-s5-panorama'
                    ? 'text-[15px] sm:text-base leading-relaxed text-[#384E57]'
                    : 'text-sm text-[#667D82]'
                }
              >
                {isStartScreenPipeline
                  ? 'Пройди 8 этапов: композиция, фон, герой PNG, цельная сцена, заголовок и подзаголовок, кнопка, расстановка и запуск.'
                  : isLesson3Intro
                    ? lesson3IntroPage === 'story'
                      ? 'Вступление перед первым уровнем сразу знакомит игрока с миром и завязкой приключения.'
                      : 'В прошлых уроках ты придумал игру, создал героя, научил его двигаться и построил первый уровень. Теперь сделаем твою игру ещё интереснее!'
                    : currentStep.goalSummary}
              </p>
            </div>

            {!isStartScreenPipeline && (
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {stepHelpItems.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      soundFx.playClick();
                      setHelpOpen((v) => !v);
                    }}
                    className={`min-h-[36px] px-3 py-1.5 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 ${
                      helpOpen
                        ? 'bg-[#FFF9E8] border-[#F3C54A] text-[#6E5109]'
                        : 'bg-[#F8FBFA] hover:bg-[#FFF9E8] border-[#DFE9E7] text-[#263D45]'
                    }`}
                  >
                    <HelpCircle className="w-3.5 h-3.5 text-[#D98B14]" />
                    <span>Мне нужна помощь</span>
                  </button>
                )}

                {!isLesson4 &&
                  !(isLesson3Intro && lesson3IntroPage === 'story') &&
                  currentStep.id !== 'm3-s3-bonus' &&
                  currentStep.id !== 'm3-s4-decor' &&
                  currentStep.id !== 'm3-s5-panorama' &&
                  currentStep.id !== 'm3-s5b-sound' &&
                  currentStep.id !== 'm3-s6-level2' && (
                  <button
                    type="button"
                    onClick={() => {
                      soundFx.playClick();
                      setWhyOpen((v) => !v);
                    }}
                    className="min-h-[36px] px-3 py-1.5 rounded-xl bg-[#F4F8F7] hover:bg-[#EAF8F6] border border-[#DFE9E7] text-xs font-bold text-[#168E86] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <span>Почему это важно?</span>
                    <ChevronDown
                      className={`w-3.5 h-3.5 transition-transform ${whyOpen ? 'rotate-180' : ''}`}
                    />
                  </button>
                )}
              </div>
            )}
          </div>

          {!isStartScreenPipeline && helpOpen && stepHelpItems.length > 0 && (
            <div className="p-4 rounded-2xl bg-[#FFFDF4] border border-[#F3C54A]/80 space-y-2 text-xs sm:text-sm text-[#4C3A0D]">
              <div className="font-display font-extrabold text-sm text-[#6E5109]">
                Простая подсказка по шагу:
              </div>
              <ol className="space-y-1.5 list-decimal pl-5">
                {stepHelpItems.map((line, i) => (
                  <li key={i} className="leading-relaxed">
                    {line}
                  </li>
                ))}
              </ol>
            </div>
          )}

          {!isStartScreenPipeline &&
            !isLesson4 &&
            whyOpen &&
            !(isLesson3Intro && lesson3IntroPage === 'story') &&
            currentStep.id !== 'm3-s3-bonus' &&
            currentStep.id !== 'm3-s4-decor' &&
            currentStep.id !== 'm3-s5-panorama' &&
            currentStep.id !== 'm3-s5b-sound' &&
            currentStep.id !== 'm3-s6-level2' && (
              <div className="p-3.5 rounded-2xl bg-[#EAF8F6] border border-[#20B5A7]/30 text-xs sm:text-sm text-[#263D45] leading-relaxed">
                {currentStep.whyNeeded}
              </div>
            )}
        </div>

        {/* 1. INTRO (Lesson 2 Stage 1 Hero Showcase & Method Selector OR Multi-Slide Tour OR Deliverables List) */}
        {currentStep.interactionType === 'intro' && (() => {
          if (currentStep.id === 'm2-s1-intro' || lesson2Stage === 'intro-hero') {
            const heroRef =
              project.runnerGame.character.lesson1HeroRef ||
              project.runnerGame.character.poses.idle;
            const hasHero = Boolean(heroRef);
            const heroName =
              project.runnerGame.character.name?.trim() ||
              project.gameBrief.hero?.trim() ||
              'Герой проекта';

            return (
              <div className="space-y-5">
                <input
                  ref={stage1HeroFileInputRef}
                  type="file"
                  accept="image/png,image/webp,image/jpeg"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    e.target.value = '';
                    if (f) handleUploadStage1HeroFile(f);
                  }}
                />

                {/* Mark Intro Quote */}
                <div className="p-4 rounded-2xl bg-[#EAF8F6] border border-[#20B5A7]/35 text-sm font-medium text-[#263D45] leading-relaxed">
                  «{currentStep.mentorText}»
                </div>

                {/* Stage 1 Hero Card ONLY (no Idle/Run/Jump/Fall cards, no method toggles) */}
                <div className="p-5 rounded-3xl bg-[#F8FBFA] border border-[#DFE9E7] grid grid-cols-1 md:grid-cols-[240px_1fr] gap-5 items-center">
                  <div className="h-56 rounded-2xl bg-[linear-gradient(45deg,#EAF0EF_25%,transparent_25%),linear-gradient(-45deg,#EAF0EF_25%,transparent_25%),linear-gradient(45deg,transparent_75%,#EAF0EF_75%),linear-gradient(-45deg,transparent_75%,#EAF0EF_75%)] bg-[length:16px_16px] bg-[position:0_0,0_8px,8px_-8px,-8px_0px] bg-white border border-[#DFE9E7] flex items-center justify-center p-4 overflow-hidden">
                    {hasHero ? (
                      heroRef.startsWith('blob:') ? (
                        <AssetBlobImage
                          projectId={project.projectId}
                          assetId={heroRef.slice(5)}
                          alt={heroName}
                          className="max-h-48 w-auto object-contain"
                        />
                      ) : (
                        <SpriteImage
                          spriteKey={heroRef.replace('preset:', '')}
                          alt={heroName}
                          className="max-h-48 w-auto object-contain"
                        />
                      )
                    ) : (
                      <div className="text-center space-y-2 px-3">
                        <div className="text-xs font-extrabold text-[#B54325]">
                          Герой пока не загружен
                        </div>
                        <p className="text-[11px] text-[#667D82]">
                          Загрузи картинку героя или выбери готового персонажа студии.
                        </p>
                      </div>
                    )}
                  </div>

                  <div className="space-y-3">
                    <div className="space-y-1">
                      <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#168E86]">
                        Этап 1. Подготовь героя (исходный референс)
                      </div>
                      <h2 className="font-display font-extrabold text-xl text-[#263D45]">
                        {heroName}
                      </h2>
                      <p className="text-xs sm:text-sm text-[#4C656C] leading-relaxed">
                        {project.gameBrief.hero?.trim() || 'Главный персонаж твоей игры'} · Мир:{' '}
                        {project.gameBrief.world || 'Не выбран'} ·{' '}
                        {project.gameBrief.visualStyle || 'Фирменный стиль проекта'}
                      </p>
                      <p className="text-xs text-[#667D82] leading-relaxed">
                        Этот рисунок останется твоим образцом внешности для всех следующих подсказок. Скачай его на компьютер, чтобы использовать как референс при создании поз.
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5 pt-1">
                      {hasHero && (
                        <button
                          type="button"
                          onClick={() => void handleDownloadStage1Hero()}
                          className="min-h-[42px] px-4 py-2 rounded-xl bg-white border border-[#DFE9E7] hover:border-[#20B5A7] text-xs sm:text-sm font-extrabold text-[#263D45] inline-flex items-center gap-2 cursor-pointer"
                        >
                          <Download className="w-4 h-4 text-[#168E86]" />
                          <span>Скачать картинку героя</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => {
                          soundFx.playClick();
                          setStudioHeroPickerOpen((v) => !v);
                        }}
                        className="min-h-[42px] px-4 py-2 rounded-xl bg-white border border-[#DFE9E7] hover:border-[#20B5A7] text-xs sm:text-sm font-bold text-[#4C656C] inline-flex items-center gap-2 cursor-pointer"
                      >
                        <ImageIcon className="w-4 h-4 text-[#6E52B8]" />
                        <span>Заменить героя</span>
                      </button>
                    </div>
                  </div>
                </div>

                {/* Confirmation modal/banner if replacing hero when Lesson 2 animations exist */}
                {pendingHeroReplace && (
                  <div className="p-4 rounded-2xl bg-[#FFF9E8] border border-[#F3C54A] space-y-3">
                    <div className="text-xs sm:text-sm font-semibold text-[#6E5109] leading-relaxed">
                      У тебя уже есть созданные движения персонажа. Если заменить исходного героя сейчас, ранее сделанные движения могут не совпадать с новым персонажем.
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={heroReplaceBusy}
                        onClick={() => {
                          if (pendingHeroReplace.kind === 'preset') {
                            applyStudioHeroPreset(pendingHeroReplace.presetId, false);
                          } else {
                            void applyCustomHeroUpload(pendingHeroReplace.file, false);
                          }
                        }}
                        className="min-h-[36px] px-3.5 py-1.5 rounded-xl bg-[#20B5A7] text-white text-xs font-extrabold cursor-pointer"
                      >
                        Заменить героя, сохранить движения
                      </button>
                      <button
                        type="button"
                        disabled={heroReplaceBusy}
                        onClick={() => {
                          if (pendingHeroReplace.kind === 'preset') {
                            applyStudioHeroPreset(pendingHeroReplace.presetId, true);
                          } else {
                            void applyCustomHeroUpload(pendingHeroReplace.file, true);
                          }
                        }}
                        className="min-h-[36px] px-3.5 py-1.5 rounded-xl bg-[#E06B47] text-white text-xs font-extrabold cursor-pointer"
                      >
                        Заменить и сбросить прошлые движения
                      </button>
                      <button
                        type="button"
                        onClick={() => setPendingHeroReplace(null)}
                        className="min-h-[36px] px-3.5 py-1.5 rounded-xl bg-white border border-[#DFE9E7] text-xs font-bold text-[#4C656C] cursor-pointer"
                      >
                        Отмена
                      </button>
                    </div>
                  </div>
                )}

                {/* Inline Replace Hero Options (Custom PNG Upload OR Studio Variants) */}
                {studioHeroPickerOpen && (
                  <div className="p-4 rounded-2xl bg-[#F5F2FC] border border-[#9679DD]/40 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="font-display font-extrabold text-sm text-[#263D45]">
                        Выбери другого героя или загрузи свой PNG
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={heroReplaceBusy}
                          onClick={() => stage1HeroFileInputRef.current?.click()}
                          className="min-h-[34px] px-3 py-1 rounded-xl bg-[#6E52B8] text-white text-xs font-extrabold cursor-pointer"
                        >
                          Загрузить свой PNG
                        </button>
                        <button
                          type="button"
                          onClick={() => setStudioHeroPickerOpen(false)}
                          className="text-xs font-bold text-[#667D82] cursor-pointer"
                        >
                          Закрыть
                        </button>
                      </div>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      {CHARACTER_PRESETS.map((preset) => (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => handleSelectStudioHeroPreset(preset.id)}
                          className={`p-3 rounded-xl border text-left flex items-center gap-2.5 cursor-pointer transition-colors ${
                            project.runnerGame.character.presetId === preset.id
                              ? 'bg-[#EAF8F6] border-[#20B5A7]'
                              : 'bg-white border-[#DFE9E7] hover:border-[#20B5A7]'
                          }`}
                        >
                          <SpriteImage
                            spriteKey={preset.poses.idle.replace('preset:', '')}
                            alt={preset.name}
                            className="w-12 h-12 object-contain shrink-0"
                          />
                          <div className="min-w-0">
                            <div className="text-xs font-extrabold text-[#263D45] truncate">
                              {preset.name}
                            </div>
                            <div className="text-[10px] text-[#667D82] line-clamp-2">
                              {preset.description}
                            </div>
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <button
                  type="button"
                  disabled={!hasHero}
                  onClick={() => {
                    soundFx.playSuccess();
                    onUpdateProject((prev) => {
                      const prevM = prev.missions['mission-02'] ?? {
                        missionId: 'mission-02',
                        status: 'in_progress' as const,
                        steps: {},
                      };
                      const prevIntro = prevM.steps['m2-s1-intro'] ?? {
                        stepId: 'm2-s1-intro',
                        status: 'in_progress' as const,
                        completedChecklist: [],
                        updatedAt: new Date().toISOString(),
                      };
                      const preservedL1 =
                        prev.runnerGame.character.lesson1HeroRef ||
                        prev.runnerGame.character.poses.idle ||
                        undefined;
                      const rawNextStage =
                        prev.runnerGame.character.lesson2Stage &&
                        prev.runnerGame.character.lesson2Stage !== 'hero' &&
                        prev.runnerGame.character.lesson2Stage !== 'completed'
                          ? prev.runnerGame.character.lesson2Stage
                          : 'idle';
                      const nextStage =
                        rawNextStage === 'jump-prompt' ||
                        rawNextStage === 'jump-trim' ||
                        rawNextStage === 'jump-photoroom'
                          ? 'jump-pose'
                          : rawNextStage;
                      const nextStepId =
                        nextStage === 'run-photoroom'
                          ? 'm2-s4-frames'
                          : nextStage === 'run-trim'
                            ? 'm2-s3-video-trim'
                            : nextStage === 'run-check' || nextStage === 'final-check'
                              ? 'm2-s5-motion-check'
                              : 'm2-s2-video-prompt';
                      return {
                        ...prev,
                        activeStepId: nextStepId,
                        runnerGame: {
                          ...prev.runnerGame,
                          character: {
                            ...prev.runnerGame.character,
                            ...(preservedL1 ? { lesson1HeroRef: preservedL1 } : {}),
                            lesson2Stage: nextStage,
                          },
                        },
                        missions: {
                          ...prev.missions,
                          'mission-02': {
                            ...prevM,
                            steps: {
                              ...prevM.steps,
                              'm2-s1-intro': {
                                ...prevIntro,
                                status: 'self_checked',
                                updatedAt: new Date().toISOString(),
                              },
                              [nextStepId]: prevM.steps[nextStepId] ?? {
                                stepId: nextStepId,
                                status: 'in_progress',
                                completedChecklist: [],
                                updatedAt: new Date().toISOString(),
                              },
                            },
                          },
                        },
                      };
                    });
                  }}
                  className="btn-game btn-game-primary min-h-[48px] px-6 py-3 text-base disabled:opacity-45 disabled:cursor-not-allowed"
                >
                  <span>Начать оживление героя</span>
                  <ArrowRight className="w-5 h-5" />
                </button>
              </div>
            );
          }

          const slides = currentStep.content.slides as
            | Array<{ badge: string; title: string; text: string; spriteKey: string }>
            | undefined;

          if (slides && slides.length > 0) {
            const safeIdx = Math.min(introSlideIdx, slides.length - 1);
            const activeSlide = slides[safeIdx];
            const isLastSlide = safeIdx === slides.length - 1;

            return (
              <div className="space-y-4">
                {/* Interactive visual slide */}
                <div className="relative rounded-3xl overflow-hidden border border-[#DFE9E7] bg-[#1A3138] min-h-[240px] flex flex-col justify-end p-5 sm:p-6">
                  {activeSlide.spriteKey === 'game-splash-scene' ? (
                    <img
                      src={GENERATED_IMAGES.gameSplashScene}
                      alt={activeSlide.title}
                      referrerPolicy="no-referrer"
                      className="absolute inset-0 w-full h-full object-cover"
                    />
                  ) : (
                    <SpriteImage
                      spriteKey={activeSlide.spriteKey}
                      alt={activeSlide.title}
                      className="absolute inset-0 w-full h-full object-cover"
                    />
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-[#162B31]/92 via-[#162B31]/45 to-transparent" />
                  <div className="relative z-10 text-white space-y-1.5 max-w-xl">
                    <div className="text-xs font-extrabold uppercase tracking-wider text-[#7AE4D9]">
                      {activeSlide.badge}
                    </div>
                    <h2 className="font-display font-extrabold text-xl sm:text-2xl leading-tight">
                      {activeSlide.title}
                    </h2>
                    <p className="text-sm text-[#E2F3F1] leading-relaxed">
                      {activeSlide.text}
                    </p>
                  </div>
                </div>

                {/* Slide selector pills + single CTA */}
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    {slides.map((sl, idx) => (
                      <button
                        key={sl.title}
                        type="button"
                        onClick={() => {
                          soundFx.playClick();
                          setIntroSlideIdx(idx);
                        }}
                        className={`h-9 px-3 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                          idx === safeIdx
                            ? 'bg-[#20B5A7] text-white'
                            : 'bg-[#F4F8F7] text-[#667D82] hover:text-[#263D45]'
                        }`}
                      >
                        {idx + 1}
                      </button>
                    ))}
                  </div>

                  {!isLastSlide ? (
                    <button
                      type="button"
                      onClick={() => {
                        soundFx.playClick();
                        setIntroSlideIdx((i) => Math.min(slides.length - 1, i + 1));
                      }}
                      className="btn-game btn-game-accent min-h-[48px] px-5 py-2.5 text-sm"
                    >
                      <span>Дальше по плану</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={handleNext}
                      className="btn-game btn-game-primary min-h-[50px] px-6 py-3 text-base"
                    >
                      <span>{(currentStep.content.ctaLabel as string) || 'Принять первый заказ'}</span>
                      <ArrowRight className="w-5 h-5" />
                    </button>
                  )}
                </div>
              </div>
            );
          }

          return (
            <div className="space-y-4">
              <div className="p-5 rounded-2xl bg-[#F4F8F7] border border-[#DFE9E7] space-y-3">
                <div className="font-display font-extrabold text-base text-[#263D45]">
                  Что ты создашь на этом уроке:
                </div>
                <ul className="space-y-2 text-sm text-[#263D45]">
                  {((currentStep.content.deliverables as string[]) ?? []).map((item) => (
                    <li key={item} className="flex items-center gap-2.5">
                      <CheckCircle2 className="w-4 h-4 text-[#20B5A7] shrink-0" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <button
                type="button"
                onClick={handleNext}
                className="btn-game btn-game-primary min-h-[48px] px-6 py-3 text-base"
              >
                <span>{(currentStep.content.ctaLabel as string) || 'Начать урок'}</span>
                <ArrowRight className="w-5 h-5" />
              </button>
            </div>
          );
        })()}

        {/* 2. SORT */}
        {currentStep.interactionType === 'sort' && (
          <RolesSortStep
            cards={
              (currentStep.content.cards as Array<{
                id: string;
                text: string;
                correctRole: 'designer' | 'developer' | 'both';
                explanation: string;
              }>) ?? []
            }
            stepId={currentStep.id}
            project={project}
            onUpdateProject={onUpdateProject}
          />
        )}

        {/* 3. QUIZ */}
        {currentStep.interactionType === 'quiz' && (
          <DesignDetectiveStep
            questions={
              (currentStep.content.questions as Array<{
                id: string;
                prompt: string;
                options: Array<{ id: string; label: string; isCorrect: boolean }>;
                feedbackCorrect: string;
                feedbackWrong: string;
              }>) ?? []
            }
            stepId={currentStep.id}
            project={project}
            showScreenComparison={mission.id === 'mission-01'}
            onUpdateProject={onUpdateProject}
          />
        )}

        {/* 4. VISUAL THEME PICKER (7 Clean Worlds WITHOUT Hero Badges + Custom World) */}
        {currentStep.interactionType === 'visual-theme-pick' && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {THEME_PACKS.map((theme) => {
                const selected = !project.gameBrief.isCustomWorld && project.runnerGame.themeId === theme.id;
                return (
                  <button
                    key={theme.id}
                    type="button"
                    onClick={() => handleSelectThemeInMission(theme.id)}
                    className={`rounded-3xl border-2 overflow-hidden text-left transition-all cursor-pointer flex flex-col hover:-translate-y-0.5 ${
                      selected
                        ? 'border-[#20B5A7] ring-2 ring-[#20B5A7]/30 bg-[#EAF8F6] shadow-md'
                        : 'border-[#DFE9E7] bg-white hover:border-[#20B5A7] shadow-sm'
                    }`}
                  >
                    <div className="relative aspect-video bg-[#1E2F36] overflow-hidden">
                      <SpriteImage
                        spriteKey={theme.worldSpriteKey}
                        alt={theme.title}
                        className="w-full h-full object-cover"
                      />
                      {selected && (
                        <div className="absolute top-2.5 left-2.5 px-2.5 py-1 rounded-xl bg-[#20B5A7] text-white text-[11px] font-extrabold inline-flex items-center gap-1 shadow">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Выбран</span>
                        </div>
                      )}
                    </div>
                    <div className="p-4 space-y-2 flex-1 flex flex-col justify-between">
                      <div>
                        <h3 className="font-display font-extrabold text-base text-[#263D45]">
                          {theme.title}
                        </h3>
                        <p className="text-xs text-[#667D82] leading-relaxed mt-0.5">
                          {theme.subtitle}
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-1 pt-1">
                        {theme.markers.map((marker) => (
                          <span
                            key={marker}
                            className="px-2 py-0.5 rounded-lg bg-[#F4F8F7] border border-[#DFE9E7] text-[10px] font-bold text-[#263D45]"
                          >
                            {marker}
                          </span>
                        ))}
                      </div>
                    </div>
                  </button>
                );
              })}

              {/* 8th Card: Custom World Option */}
              <button
                type="button"
                onClick={() => {
                  soundFx.playClick();
                  handleSelectCustomWorld(
                    project.gameBrief.isCustomWorld ? project.gameBrief.world : '',
                  );
                }}
                className={`rounded-3xl border-2 overflow-hidden text-left transition-all cursor-pointer flex flex-col hover:-translate-y-0.5 ${
                  project.gameBrief.isCustomWorld
                    ? 'border-[#9679DD] ring-2 ring-[#9679DD]/30 bg-[#F8F5FD] shadow-md'
                    : 'border-dashed border-[#9679DD]/60 bg-white hover:border-[#9679DD] shadow-sm'
                }`}
              >
                <div className="aspect-video bg-gradient-to-br from-[#F5F2FC] via-[#EAF8F6] to-[#FFF9E8] flex flex-col items-center justify-center p-4 text-center relative">
                  <Sparkles className="w-8 h-8 text-[#9679DD] mb-1.5" />
                  <span className="font-display font-extrabold text-sm text-[#263D45]">
                    Свой вариант мира
                  </span>
                  {project.gameBrief.isCustomWorld && (
                    <div className="absolute top-2.5 left-2.5 px-2.5 py-1 rounded-xl bg-[#9679DD] text-white text-[11px] font-extrabold inline-flex items-center gap-1 shadow">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Выбран</span>
                    </div>
                  )}
                </div>
                <div className="p-4 space-y-1">
                  <h3 className="font-display font-extrabold text-base text-[#263D45]">
                    Придумать свой мир
                  </h3>
                  <p className="text-xs text-[#667D82] leading-relaxed">
                    Впиши любую локацию: например, «Шоколадная планета» или «Город динозавров».
                  </p>
                </div>
              </button>
            </div>

            {project.gameBrief.isCustomWorld && (
              <div className="p-4 rounded-2xl bg-[#F8F5FD] border border-[#9679DD]/40 space-y-2">
                <label className="block text-xs font-extrabold text-[#263D45]">
                  Опиши свой игровой мир:
                </label>
                <input
                  type="text"
                  value={project.gameBrief.world}
                  onChange={(e) => handleSelectCustomWorld(e.target.value)}
                  placeholder="Например: летающая библиотека среди облаков"
                  className="w-full min-h-[44px] px-4 py-2 rounded-xl border border-[#9679DD]/50 bg-white text-sm font-semibold text-[#263D45]"
                />
              </div>
            )}
          </div>
        )}

        {/* 5. BRIEF FORM */}
        {currentStep.interactionType === 'brief-form' && (
          <GameBriefBuilder
            project={project}
            onUpdateProject={onUpdateProject}
            initialWizardStep={briefInitialStep}
            onCompleteBrief={handleNext}
            onExitBack={activeIndex > 0 ? handlePrev : undefined}
            returnActionLabel={
              briefReturnTarget?.missionId === 'mission-02'
                ? 'Вернуться к позам героя (Урок 2)'
                : undefined
            }
            onReturnToStartScreen={
              briefReturnTarget
                ? () => {
                    const target = briefReturnTarget;
                    setBriefReturnTarget(null);
                    setBriefInitialStep(0);
                    if (
                      target.missionId === 'mission-01' &&
                      target.stepId === 'm1-s6-start-screen'
                    ) {
                      onUpdateProject((prev) => ({
                        ...prev,
                        activeMissionId: target.missionId,
                        activeStepId: target.stepId,
                        startScreenPipeline: {
                          ...(prev.startScreenPipeline || {
                            compositionChosen: true,
                            backgroundPromptCopied: true,
                            backgroundReady: true,
                            heroPromptCopied: false,
                            heroReady: false,
                            titleEdited: false,
                            buttonEdited: false,
                            previewTested: false,
                          }),
                          activeStage: 3,
                        },
                      }));
                    } else {
                      onUpdateProject((prev) => ({
                        ...prev,
                        activeMissionId: target.missionId,
                        activeStepId: target.stepId,
                      }));
                    }
                  }
                : undefined
            }
          />
        )}

        {/* 5B. EMBEDDED START SCREEN PIPELINE */}
        {currentStep.interactionType === 'start-screen-pipeline' && (
          <StartScreenPipelineStep
            project={project}
            onUpdateProject={onUpdateProject}
            onOpenMoodboard={() => setMoodboardOpen(true)}
            onOpenGameBriefHero={() => {
              const briefStep = steps.find((s) => s.interactionType === 'brief-form');
              if (briefStep) {
                setBriefInitialStep(1);
                setBriefReturnTarget({ missionId: mission.id, stepId: currentStep.id });
                goToStep(briefStep);
              }
            }}
          />
        )}

        {/* 5C. GAME RULES / LESSON 2 STEP 6 GAME SETUP */}
        {currentStep.interactionType === 'game-rules' &&
          (lesson2Stage === 'game-setup' || currentStep.id === 'm2-s6-game-setup' ? (
            <Lesson2GameSetupStep
              project={project}
              onUpdateProject={onUpdateProject}
              onProceedToLevelBuild={() => setActiveLevelIdx(0)}
            />
          ) : (
            <GameRulesStep
              project={project}
              onUpdateProject={onUpdateProject}
              rulesConfirmed={Boolean(stepState?.interactionData?.rulesConfirmed)}
              onConfirmInteraction={() => markStepInteraction('rulesConfirmed', true)}
            />
          ))}

        {/* 6. LESSON 2 LINEAR CHARACTER WORKSHOP (Stages 2..9) OR GENERIC PROMPT BUILDER */}
        {currentStep.interactionType === 'prompt-builder' &&
          (lesson2Stage === 'video-prompt' || lesson2Stage === 'video-trim' ? (
            <Lesson2VideoWorkshop
              stage={lesson2Stage}
              project={project}
              missionId={mission.id}
              session={activeLesson2Session}
              setSession={setActiveLesson2Session}
              motionSessions={lesson2MotionSessions}
              setMotionSessions={setLesson2MotionSessions}
              activeMotion={activeLesson2Motion}
              onActiveMotionChange={setActiveLesson2Motion}
              onUpdateProject={onUpdateProject}
              onStepSignal={(patch, targetStepId) => markStepData(patch, targetStepId)}
              onGoToStep={(targetId) => {
                const target = steps.find((s) => s.id === targetId);
                if (target) goToStep(target);
              }}
              onOpenSpriteCutter={() => setCutterOpen(true)}
              onEditHeroInBrief={() => {
                setBriefInitialStep(1);
                setBriefReturnTarget({ missionId: mission.id, stepId: currentStep.id });
                soundFx.playClick();
                onUpdateProject((prev) => ({
                  ...prev,
                  activeMissionId: 'mission-01',
                  activeStepId: 'm1-s5-brief',
                }));
              }}
            />
          ) : currentStep.content.defaultTarget === 'character' ? (
            <HeroPoseWorkshopStep
              project={project}
              missionId={mission.id}
              onUpdateProject={onUpdateProject}
              onOpenSpriteCutter={() => setCutterOpen(true)}
              onPosesReadyConfirmed={() => markStepInteraction('posesConfirmed', true)}
              onEditHeroInBrief={() => {
                setBriefInitialStep(1);
                setBriefReturnTarget({ missionId: mission.id, stepId: currentStep.id });
                soundFx.playClick();
                onUpdateProject((prev) => ({
                  ...prev,
                  activeMissionId: 'mission-01',
                  activeStepId: 'm1-s5-brief',
                }));
              }}
            />
          ) : (
            <PromptBuilder
              project={project}
              missionId={mission.id}
              defaultTarget={
                (currentStep.content.defaultTarget as 'background' | 'character' | 'object') ??
                'background'
              }
              availableTargets={
                (currentStep.content.availableTargets as Array<
                  'background' | 'character' | 'object'
                >) ?? ['background', 'object']
              }
              onUpdateProject={onUpdateProject}
              promptSkipped={Boolean(stepState?.interactionData?.promptSkipped)}
              onMarkCopied={() => markStepInteraction('promptCopied', true)}
              onMarkSkipped={() => markStepInteraction('promptSkipped', true)}
            />
          ))}

        {/* 7. LESSON 2 FRAMES / MOTION CHECK (Stages 2..9) OR LEGACY POSE EDITOR */}
        {currentStep.interactionType === 'character-pose-step' &&
          (lesson2Stage === 'frames-editor' || lesson2Stage === 'motion-check' ? (
            <Lesson2VideoWorkshop
              stage={lesson2Stage}
              project={project}
              missionId={mission.id}
              session={activeLesson2Session}
              setSession={setActiveLesson2Session}
              motionSessions={lesson2MotionSessions}
              setMotionSessions={setLesson2MotionSessions}
              activeMotion={activeLesson2Motion}
              onActiveMotionChange={setActiveLesson2Motion}
              onUpdateProject={onUpdateProject}
              onStepSignal={(patch, targetStepId) => markStepData(patch, targetStepId)}
              onGoToStep={(targetId) => {
                const target = steps.find((s) => s.id === targetId);
                if (target) goToStep(target);
              }}
              onOpenSpriteCutter={() => setCutterOpen(true)}
              onEditHeroInBrief={() => {
                setBriefInitialStep(1);
                setBriefReturnTarget({ missionId: mission.id, stepId: currentStep.id });
                soundFx.playClick();
                onUpdateProject((prev) => ({
                  ...prev,
                  activeMissionId: 'mission-01',
                  activeStepId: 'm1-s5-brief',
                }));
              }}
            />
          ) : (
            <div className="space-y-5">
              <CharacterPoseEditorPanel
                project={project}
                onUpdateProject={onUpdateProject}
                onOpenSpriteCutter={() => setCutterOpen(true)}
                posesConfirmed={Boolean(stepState?.interactionData?.posesConfirmed)}
                onPosesConfirmed={() => markStepInteraction('posesConfirmed', true)}
                compact
              />

              <div className="pt-4 border-t border-[#EDF3F2] space-y-2.5">
                <div className="text-xs font-extrabold text-[#263D45]">
                  Живой Play Preview: нажми «Играть», чтобы увидеть анимацию героя в движении
                </div>
                <PlayPreviewStage
                  project={project}
                  activeLevelIndex={0}
                  previewTarget="level"
                  allowDebugToggles={false}
                  defaultShowSafeZones={false}
                  onPlayTested={() => markStepInteraction('posesConfirmed', true)}
                />
              </div>
            </div>
          ))}

        {/* 8. ASSET UPLOAD */}
        {currentStep.interactionType === 'asset-upload' && (
          <AssetLibraryStep project={project} onUpdateProject={onUpdateProject} />
        )}

        {/* 9. EMBEDDED BUILDER STEPS (Lesson 2 Guarded Mode / Lesson 3 Full Studio) */}
        {currentStep.interactionType === 'builder-action' && (() => {
          const builderSection = currentStep.content.builderSection as BuilderSection | undefined;
          const isLesson3Levels = builderSection === 'levels';
          const previewLevelIdx = isLesson3Levels ? activeLevelIdx : 0;
          const previewLevel = project.runnerGame.levels[previewLevelIdx];
          const isAutoRunnerLegacy = previewLevel?.gameplayMode === 'auto-runner';

          return (
            <div className="space-y-5">
              <LevelWorkspacePanel
                project={project}
                saveStatus={saveStatus}
                onSaveProjectNow={onSaveProjectNow}
                onUpdateProject={onUpdateProject}
                mode={isLesson3Levels ? 'lesson3-full' : 'lesson2-basic'}
                lesson2Stage={
                  lesson2Stage === 'level-build' || lesson2Stage === 'items-hazards'
                    ? lesson2Stage
                    : undefined
                }
                activeLevelIdx={previewLevelIdx}
                onActiveLevelChange={setActiveLevelIdx}
                onOpenSpriteCutter={() => setCutterOpen(true)}
                onContinueCreating={onContinueCreating}
                onGoToStudio={onBackToDashboard}
                onLesson2CompletedGoToStep8={() => {
                  onUpdateProject((prev) => {
                    const mId = 'mission-02';
                    const prevM = prev.missions[mId] ?? {
                      missionId: mId,
                      status: 'completed' as const,
                      steps: {},
                    };
                    const prevS7 = prevM.steps['m2-s7-level-build'] ?? {
                      stepId: 'm2-s7-level-build',
                      status: 'self_checked' as const,
                      completedChecklist: [],
                      updatedAt: new Date().toISOString(),
                    };
                    const prevS8 = prevM.steps['m2-s8-finish-play'] ?? {
                      stepId: 'm2-s8-finish-play',
                      status: 'self_checked' as const,
                      completedChecklist: [],
                      updatedAt: new Date().toISOString(),
                    };
                    const now = new Date().toISOString();
                    return {
                      ...prev,
                      activeMissionId: mId,
                      activeStepId: 'm2-s8-finish-play',
                      achievements: unlockAchievementOnce(prev.achievements, 'first-jump', mId),
                      missions: {
                        ...prev.missions,
                        [mId]: {
                          ...prevM,
                          status: 'completed',
                          completedAt: prevM.completedAt || now,
                          steps: {
                            ...prevM.steps,
                            'm2-s7-level-build': {
                              ...prevS7,
                              status: 'self_checked',
                              interactionData: {
                                ...(prevS7.interactionData ?? {}),
                                level1Built: true,
                                level1Edited: true,
                                level1Tested: true,
                                level1Victory: true,
                              },
                              updatedAt: now,
                            },
                            'm2-s8-finish-play': {
                              ...prevS8,
                              status: 'self_checked',
                              interactionData: {
                                ...(prevS8.interactionData ?? {}),
                                level1Tested: true,
                                level1Victory: true,
                              },
                              updatedAt: now,
                            },
                          },
                        },
                      },
                    };
                  });
                }}
                onLevelEdited={() =>
                  markStepData(
                    isLesson3Levels
                      ? { levelsConfigured: true }
                      : currentStep.id === 'm2-s7-level-build'
                        ? { level1Built: true, level1Edited: true }
                        : { level1Edited: true },
                  )
                }
                onPlayTested={() =>
                  markStepData(
                    isLesson3Levels
                      ? { levelsConfigured: true }
                      : currentStep.id === 'm2-s7-level-build'
                        ? { level1Tested: true, level1Built: true }
                        : { level1Tested: true },
                  )
                }
                onLevelCompleted={() => {
                  if (!isLesson3Levels) {
                    markStepData(
                      { level1Victory: true, level1Tested: true, level1Built: true },
                      'm2-s7-level-build',
                    );
                  }
                }}
              />

              {isAutoRunnerLegacy && (
                <div className="pt-4 border-t border-[#EDF3F2] space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs font-extrabold text-[#263D45]">
                      Play Preview · {previewLevel?.name || 'Уровень 1'}
                    </div>
                    <span className="text-[11px] text-[#667D82]">
                      Пробел / клик по окну — прыжок через препятствие
                    </span>
                  </div>
                  <PlayPreviewStage
                    project={project}
                    activeLevelIndex={previewLevelIdx}
                    previewTarget="level"
                    allowDebugToggles={isLesson3Levels}
                    defaultShowSafeZones={false}
                    onPlayTested={() =>
                      markStepData(
                        isLesson3Levels
                          ? { levelsConfigured: true }
                          : currentStep.id === 'm2-s7-level-build'
                            ? { level1Tested: true, level1Built: true }
                            : { level1Tested: true },
                      )
                    }
                    onLevelCompleted={() => {
                      if (!isLesson3Levels) {
                        markStepData(
                          { level1Victory: true, level1Tested: true, level1Built: true },
                          'm2-s7-level-build',
                        );
                      }
                    }}
                  />
                </div>
              )}
            </div>
          );
        })()}

        {/* 10. SOUND SETUP */}
        {currentStep.interactionType === 'sound-setup' && (
          <SoundLabPanel
            project={project}
            onUpdateProject={onUpdateProject}
            soundConfirmed={Boolean(stepState?.interactionData?.soundConfigured)}
            onInteracted={() => markStepInteraction('soundConfigured', true)}
            focusEvents={currentStep.content.focusEvents as SfxEvent[] | undefined}
          />
        )}

        {/* 11. POSTER STEP */}
        {currentStep.interactionType === 'poster-step' && (
          <div className="space-y-4">
            <div className="p-5 rounded-2xl bg-[#FFFDF4] border border-[#F3C54A]/60 flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-1 max-w-lg">
                <div className="font-display font-extrabold text-base text-[#263D45]">
                  Конструктор афиши (Poster Builder)
                </div>
                <p className="text-xs text-[#667D82] leading-relaxed">
                  Создай яркий постер PNG 720×960 со своим героем, фоном и слоганом — он попадёт в портфолио и ZIP.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPosterOpen(true)}
                className="min-h-[46px] px-5 py-2.5 rounded-xl bg-[#F3C54A] hover:bg-[#F7D166] text-[#263D45] font-display font-extrabold text-sm inline-flex items-center gap-2 cursor-pointer"
              >
                <ImageIcon className="w-4 h-4" />
                <span>
                  {project.runnerGame.poster.savedAssetId ? 'Изменить афишу PNG' : 'Создать афишу PNG'}
                </span>
              </button>
            </div>

            {project.runnerGame.poster.savedAssetId && (
              <div className="p-4 rounded-2xl border border-[#DFE9E7] bg-[#F8FBFA] flex flex-col items-center gap-2">
                <span className="text-xs font-extrabold text-[#168E86]">
                  Афиша сохранена в проект ✓
                </span>
                <AssetBlobImage
                  projectId={project.projectId}
                  assetId={project.runnerGame.poster.savedAssetId}
                  alt="Сохранённая афиша игры"
                  className="max-h-72 w-auto rounded-2xl border border-[#DFE9E7] shadow-md object-contain"
                />
              </div>
            )}
          </div>
        )}

        {/* 12. CODE LAB STEP */}
        {currentStep.interactionType === 'code-lab-step' && (
          <div className="p-5 rounded-2xl bg-[#F8F5FD] border border-[#9679DD]/50 flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1 max-w-lg">
              <div className="font-display font-extrabold text-base text-[#263D45]">
                Под капотом: как код запускает твой дизайн
              </div>
              <p className="text-xs text-[#43346D] leading-relaxed">
                Режим только для чтения: посмотри реальные функции игрового цикла и JSON-параметры своей игры.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                markStepInteraction('codeLabVisited', true);
                setCodeLabOpen(true);
              }}
              className="min-h-[46px] px-5 py-2.5 rounded-xl bg-[#9679DD] hover:bg-[#7D60C5] text-white font-display font-bold text-sm inline-flex items-center gap-2 cursor-pointer"
            >
              <Code2 className="w-4 h-4" />
              <span>Открыть Code Lab</span>
            </button>
          </div>
        )}

        {/* 13. SAVE / EXPORT CHECKPOINT (HTML + ZIP) */}
        {currentStep.interactionType === 'save-checkpoint' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="p-5 rounded-2xl bg-[#EAF8F6] border border-[#20B5A7] space-y-3">
              <div className="font-display font-extrabold text-base text-[#263D45]">
                1. Выпустить автономную HTML-игру
              </div>
              <p className="text-xs text-[#263D45] leading-relaxed">
                Один файл .html со всеми картинками, звуками и уровнями — запускается в Chrome/Edge и на телефоне без интернета.
              </p>
              <button
                type="button"
                onClick={() => setHtmlExportOpen(true)}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-[#20B5A7] hover:bg-[#168E86] text-white font-bold text-xs inline-flex items-center gap-2 cursor-pointer"
              >
                <FileCode2 className="w-4 h-4" />
                <span>Скачать HTML и инструкцию</span>
              </button>
            </div>

            <div className="p-5 rounded-2xl bg-[#F8FBFA] border border-[#DFE9E7] space-y-3">
              <div className="font-display font-extrabold text-base text-[#263D45]">
                2. Скачать исходный проект ZIP
              </div>
              <p className="text-xs text-[#667D82] leading-relaxed">
                Архив содержит весь проект, уровни, ассеты и афишу, чтобы перенести и открыть проект на другом компьютере.
              </p>
              <button
                type="button"
                onClick={onExportZip}
                className="min-h-[44px] px-4 py-2 rounded-xl border border-[#20B5A7] bg-white text-[#168E86] font-bold text-xs inline-flex items-center gap-2 cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>Скачать финальный ZIP</span>
              </button>
            </div>
          </div>
        )}

        {/* 14. SELF-CHECK (with inline PlayPreview for Lesson 3 playthrough & Lesson 4 playtest) */}
        {currentStep.interactionType === 'self-check' && (
          <div className="space-y-4">
            {currentStep.content.mode === 'playtest-feedback' && (
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-extrabold text-[#263D45]">
                  <span>Экран тестирования (Playtest) для друга или наставника:</span>
                  <span className="text-[11px] font-semibold text-[#667D82]">
                    Можно включить «На весь экран»
                  </span>
                </div>
                <PlayPreviewStage
                  project={project}
                  activeLevelIndex={0}
                  previewTarget="menu"
                  allowDebugToggles={false}
                  defaultShowSafeZones={false}
                />
              </div>
            )}

            {currentStep.content.mode === 'playtest-feedback' && (() => {
              const savedNotes = project.reflections.filter((r) => Boolean(r.playtesterNote?.trim()));
              return (
              <form
                onSubmit={handleSavePlaytestNote}
                className="p-4 rounded-2xl bg-[#FFFDF4] border border-[#F3C54A]/60 space-y-2.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="block text-xs font-bold text-[#263D45]">
                    Что сказал друг после прохождения твоей игры?
                  </label>
                  {savedNotes.length > 0 && (
                    <span className="text-[11px] font-bold text-[#168E86]">
                      Сохранено отзывов: {savedNotes.length} ✓
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {[
                    'Весело и понятно!',
                    'Нужно чуть снизить скорость',
                    'Уровни интересные и разные',
                    'Всё сбалансировано, можно выпускать',
                  ].map((chip) => (
                    <button
                      key={chip}
                      type="button"
                      onClick={() => {
                        soundFx.playClick();
                        setPlaytesterNote(chip);
                      }}
                      className="px-2.5 py-1 rounded-lg border border-[#F3C54A]/60 bg-white hover:bg-[#FFF9E8] text-[11px] font-semibold text-[#6E5109] cursor-pointer"
                    >
                      {chip}
                    </button>
                  ))}
                </div>
                <div className="flex flex-wrap gap-2">
                  <input
                    type="text"
                    value={playtesterNote}
                    onChange={(e) => setPlaytesterNote(e.target.value)}
                    placeholder="Например: Уровень 2 весёлый, но я уменьшил плотность преград"
                    className="flex-1 min-w-[220px] min-h-[42px] px-3.5 py-2 rounded-xl border border-[#DFE9E7] bg-white text-sm"
                  />
                  <button
                    type="submit"
                    className="min-h-[42px] px-4 py-2 rounded-xl bg-[#F3C54A] hover:bg-[#F7D166] text-[#263D45] font-bold text-xs cursor-pointer"
                  >
                    Сохранить отзыв
                  </button>
                </div>
                {playtestSaved && (
                  <div className="text-xs font-bold text-[#168E86]">
                    Отзыв сохранён · открыт значок «Тестировщик»!
                  </div>
                )}
              </form>
              );
            })()}

            <div className="space-y-2">
              {(currentStep.checklist ?? []).map((item) => {
                const checked = stepState?.completedChecklist.includes(item) ?? false;
                return (
                  <button
                    key={item}
                    type="button"
                    onClick={() => toggleSelfChecklist(item)}
                    className={`w-full min-h-[46px] px-4 py-3 rounded-xl border text-left text-sm font-medium flex items-center gap-3 cursor-pointer transition-colors ${
                      checked
                        ? 'bg-[#EAF8F6] border-[#20B5A7] text-[#168E86]'
                        : 'bg-[#F8FBFA] border-[#DFE9E7] text-[#263D45] hover:border-[#20B5A7]'
                    }`}
                  >
                    {checked ? (
                      <CheckSquare className="w-5 h-5 shrink-0 text-[#20B5A7]" />
                    ) : (
                      <Square className="w-5 h-5 shrink-0 text-[#9AAEB2]" />
                    )}
                    <span>{item}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* 15. LESSON 2 STEP 8 COMPLETION SCREEN */}
        {currentStep.interactionType === 'reward' && (
          <Lesson2FinishStep
            project={project}
            onPlayGame={() => {
              if (onPlayGame) {
                onPlayGame();
              } else {
                onContinueCreating?.();
              }
            }}
            onContinueEditing={() => {
              if (onContinueCreating) {
                onContinueCreating();
              } else {
                const buildStep = steps.find((s) => s.id === 'm2-s7-level-build');
                if (buildStep) goToStep(buildStep);
              }
            }}
            onGoToStudio={onBackToDashboard}
            onStartLesson3={onOpenMission ? () => onOpenMission('mission-03') : undefined}
          />
        )}

        {/* 16. MENTOR REVIEW */}
        {currentStep.interactionType === 'mentor-review' && (
          <div className="space-y-5">
            <MentorApprovalPanel
              project={project}
              step={currentStep}
              onUpdateProject={onUpdateProject}
              onExportZip={onExportZip}
              onContinueCreating={onContinueCreating}
              onGoToStudio={onBackToDashboard}
            />
          </div>
        )}

        {/* 17. LESSON 3 SEQUENTIAL WORLD-BUILDING STAGES */}
        {currentStep.interactionType === 'lesson3-intro' && (
          <Lesson3IntroStep
            project={project}
            onUpdateProject={onUpdateProject}
            onStartLesson={handleNext}
          />
        )}

        {currentStep.interactionType === 'lesson3-attack' && (
          <Lesson3AttackStep
            project={project}
            onUpdateProject={onUpdateProject}
            onOpenHeroWorkshop={() => {
              setActiveTool('character');
              setToolsModalOpen(true);
            }}
          />
        )}

        {currentStep.interactionType === 'lesson3-asset-craft' && (() => {
          const craftKind =
            (currentStep.content.craftKind as 'platform' | 'bonus' | 'decor') || 'platform';
          return (
            <Lesson3CraftAssetStep
              key={craftKind}
              project={project}
              craftKind={craftKind}
              onUpdateProject={onUpdateProject}
            />
          );
        })()}

        {currentStep.interactionType === 'lesson3-panorama' && (
          <Lesson3PanoramaStep
            project={project}
            onUpdateProject={onUpdateProject}
          />
        )}

        {currentStep.interactionType === 'lesson3-sound' && (
          <Lesson3SoundStep
            project={project}
            onUpdateProject={onUpdateProject}
          />
        )}

        {currentStep.interactionType === 'lesson3-level2' && (
          <Lesson3Level2Step
            project={project}
            saveStatus={saveStatus}
            onSaveProjectNow={onSaveProjectNow}
            onUpdateProject={onUpdateProject}
          />
        )}

        {currentStep.interactionType === 'lesson3-complete' && (
          <Lesson3CompleteStep
            project={project}
            onUpdateProject={onUpdateProject}
            onPlayFullGame={onPlayGame}
            onStartLesson4={onOpenMission ? () => onOpenMission('mission-04') : undefined}
            onContinueEditing={() => {
              if (onContinueCreating) {
                onContinueCreating();
              } else {
                const buildStep = steps.find((s) => s.id === 'm3-s6-level2');
                if (buildStep) goToStep(buildStep);
              }
            }}
            onGoToStudio={onBackToDashboard}
          />
        )}

        {currentStep.interactionType === 'lesson4-adventure' && (
          <Lesson4AdventureStep
            project={project}
            onUpdateProject={onUpdateProject}
            onGoToStepId={(stepId) => {
              const target = steps.find((s) => s.id === stepId);
              if (target) goToStep(target);
            }}
          />
        )}

        {currentStep.interactionType === 'lesson4-graybox' && (
          <Lesson4GrayboxStep
            project={project}
            onUpdateProject={onUpdateProject}
          />
        )}

        {currentStep.interactionType === 'lesson4-playtest' && (
          <Lesson4PlaytestStep
            project={project}
            saveStatus={saveStatus}
            onSaveProjectNow={onSaveProjectNow}
            onUpdateProject={onUpdateProject}
            onGoToStepId={(stepId) => {
              const target = steps.find((s) => s.id === stepId);
              if (target) goToStep(target);
            }}
            onOpenStartScreenEditor={() => {
              setActiveTool('start-screen');
              setToolsModalOpen(true);
            }}
          />
        )}

        {currentStep.interactionType === 'lesson4-boss-level' && (
          <Lesson4BossLevelStep
            project={project}
            saveStatus={saveStatus}
            onSaveProjectNow={onSaveProjectNow}
            onUpdateProject={onUpdateProject}
            onGoToStepId={(stepId) => {
              const target = steps.find((s) => s.id === stepId);
              if (target) goToStep(target);
            }}
          />
        )}

        {currentStep.interactionType === 'lesson4-sound' && (
          <Lesson4SoundStep
            project={project}
            onUpdateProject={onUpdateProject}
          />
        )}

        {currentStep.interactionType === 'lesson4-poster' && (
          <Lesson4PosterStep
            project={project}
            onUpdateProject={onUpdateProject}
          />
        )}

        {currentStep.interactionType === 'lesson4-designer-questions' && (
          <Lesson4DesignerQuestionsStep
            project={project}
            onUpdateProject={onUpdateProject}
          />
        )}

        {currentStep.interactionType === 'lesson4-peer-playtest' && (
          <Lesson4PeerPlaytestStep
            project={project}
            onUpdateProject={onUpdateProject}
          />
        )}

        {currentStep.interactionType === 'lesson4-knowledge' && (
          <Lesson4KnowledgeStep
            project={project}
            onUpdateProject={onUpdateProject}
          />
        )}

        {currentStep.interactionType === 'lesson4-release' && (
          <Lesson4ReleaseStep
            project={project}
            onUpdateProject={onUpdateProject}
            onGoToStepId={(stepId) => {
              const target = steps.find((s) => s.id === stepId);
              if (target) goToStep(target);
            }}
            onOpenHtmlExport={() => setHtmlExportOpen(true)}
            onExportZip={onExportZip}
            onOpenPoster={() => setPosterOpen(true)}
            onOpenCodeLab={() => setCodeLabOpen(true)}
            onPlayGame={onPlayGame}
            onBackToDashboard={onBackToDashboard}
          />
        )}

        {currentStep.interactionType === 'lesson4-reflection' && (
          <Lesson4ReflectionStep
            project={project}
            onUpdateProject={onUpdateProject}
            onGoToStepId={(stepId) => {
              const target = steps.find((s) => s.id === stepId);
              if (target) goToStep(target);
            }}
            onPlayGame={onPlayGame}
            onBackToDashboard={onBackToDashboard}
          />
        )}

        {/* Bonus Challenge (visible ONLY after mandatory step completion) */}
        {(stepState?.status === 'self_checked' || stepState?.status === 'approved') &&
          currentStep.fastFinisherTask && (
            <div className="rounded-2xl bg-[#F5F2FC] border border-[#9679DD]/35 p-4 flex items-start gap-3">
              <Sparkles className="w-4 h-4 text-[#6E52B8] shrink-0 mt-0.5" />
              <div className="text-xs text-[#43346D] leading-relaxed">
                <strong className="text-[#6E52B8]">Бонус для быстрых:</strong>{' '}
                {currentStep.fastFinisherTask}
              </div>
            </div>
          )}

        {/* Per-Step Mood / Difficulty Feedback Bar (Lesson 3 Steps 2–9; Step 1 renders above its own CTA) */}
        {isLesson3 &&
          currentStep.id.startsWith('m3-') &&
          currentStep.interactionType !== 'lesson3-intro' && (
            <Lesson3StepFeedbackBar
              project={project}
              stepId={currentStep.id}
              onUpdateProject={onUpdateProject}
              locked={!isCurrentMissionCompleted && !gating.canAdvance}
              lockHint="Сначала выполни задания этого шага выше — потом выбери настроение и сложность."
            />
          )}

        {/* Strict Step Gating Feedback (Custom Step 5 status card + generic gating feedback for other steps) */}
        {currentStep.interactionType === 'lesson4-playtest' ? (
          gating.canAdvance ? (
            <div
              data-testid="lesson4-playtest-ready-banner"
              className="rounded-2xl bg-[#EAF8F6] border border-[#20B5A7] p-4 space-y-1"
            >
              <div className="flex items-center gap-2 text-sm font-display font-extrabold text-[#116E67]">
                <CheckCircle2 className="w-4 h-4 text-[#20B5A7] shrink-0" />
                <span>Отличная работа!</span>
              </div>
              <p className="text-xs sm:text-sm text-[#263D45] leading-relaxed">
                Ты проверил свою игру как настоящий тестировщик. Теперь можно переходить к финальной подготовке и выпуску проекта!
              </p>
            </div>
          ) : (
            <div
              data-testid="lesson4-playtest-pending-banner"
              className="rounded-2xl bg-[#FFF9E8] border border-[#F3C54A]/70 p-4 space-y-2"
            >
              <div className="space-y-0.5">
                <div className="flex items-center gap-1.5 text-sm font-display font-extrabold text-[#6E5109]">
                  <AlertCircle className="w-4 h-4 text-[#D99B16] shrink-0" />
                  <span>Твоя игра почти готова!</span>
                </div>
                <p className="text-xs text-[#4C3A0D]">
                  Осталось проверить, что приключение работает на разных экранах и оба уровня можно пройти до конца
                </p>
              </div>
              {gating.missingItems.length > 0 && (
                <ul className="space-y-1 text-xs text-[#4C3A0D] pl-5 list-disc">
                  {gating.missingItems.map((m) => (
                    <li key={m}>{m}</li>
                  ))}
                </ul>
              )}
            </div>
          )
        ) : (
          !isCurrentMissionCompleted &&
          !gating.canAdvance &&
          gating.missingItems.length > 0 &&
          currentStep.interactionType !== 'intro' &&
          currentStep.interactionType !== 'lesson3-intro' &&
          currentStep.interactionType !== 'lesson3-complete' &&
          currentStep.interactionType !== 'brief-form' &&
          currentStep.id !== 'm2-s6-game-setup' &&
          currentStep.interactionType !== 'reward' &&
          !isLesson2CharacterWorkshop && (
            <div className="rounded-2xl bg-[#FFF9E8] border border-[#F3C54A]/70 p-4 space-y-1.5">
              <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#6E5109]">
                <AlertCircle className="w-4 h-4 text-[#D99B16]" />
                <span>Чтобы перейти дальше, осталось выполнить:</span>
              </div>
              <ul className="space-y-1 text-xs text-[#4C3A0D] pl-5 list-disc">
                {gating.missingItems.map((m) => (
                  <li key={m}>{m}</li>
                ))}
              </ul>
            </div>
          )
        )}

        {isLesson3 &&
          !isCurrentMissionCompleted &&
          gating.canAdvance &&
          !lesson3FeedbackComplete &&
          currentStep.interactionType !== 'lesson3-intro' &&
          currentStep.interactionType !== 'lesson3-complete' && (
            <div className="rounded-2xl bg-[#FFF9E8] border border-[#F3C54A]/70 p-3.5 flex items-center gap-2 text-xs font-bold text-[#6E5109]">
              <AlertCircle className="w-4 h-4 text-[#D99B16] shrink-0" />
              <span>Выбери настроение и сложность шага выше, чтобы кнопка «Я готов перейти» открылась.</span>
            </div>
          )}

        {/* Footer Back / Next */}
        {currentStep.interactionType !== 'brief-form' &&
          currentStep.interactionType !== 'reward' &&
          currentStep.interactionType !== 'lesson3-intro' &&
          currentStep.interactionType !== 'lesson3-complete' &&
          currentStep.interactionType !== 'lesson4-adventure' &&
          currentStep.interactionType !== 'lesson4-reflection' &&
          !isLesson2CharacterWorkshop && (
            <div className="pt-4 border-t border-[#EDF3F2] flex items-center justify-between gap-3">
              <button
                type="button"
                disabled={activeIndex === 0}
                onClick={handlePrev}
                className="btn-game btn-game-ghost min-h-[46px] px-4 py-2 text-sm"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Назад</span>
              </button>

              {currentStep.id === 'm2-s6-game-setup' ? (
                <span className="text-xs text-[#667D82]">
                  Настрой правила и нажми «Всё готово! Перейти к созданию уровня» выше
                </span>
              ) : currentStep.interactionType === 'intro' ? (
                <span className="text-xs text-[#667D82]">
                  Используй кнопку выше, чтобы принять заказ
                </span>
              ) : activeIndex < steps.length - 1 ? (
                <button
                  type="button"
                  disabled={!canAdvanceStep}
                  onClick={handleNext}
                  className="btn-game btn-game-primary min-h-[46px] px-5 py-2 text-sm disabled:opacity-45 disabled:cursor-not-allowed"
                >
                  <span>
                    {currentStep.interactionType === 'lesson4-boss-level'
                      ? 'Пропустить / Далее'
                      : isLesson3
                        ? 'Я готов перейти'
                        : 'Далее'}
                  </span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              ) : (
                <button
                  type="button"
                  disabled={!gating.canAdvance}
                  onClick={onBackToDashboard}
                  className="btn-game btn-game-ghost min-h-[46px] px-5 py-2 text-sm disabled:opacity-45 disabled:cursor-not-allowed"
                >
                  На главную студии
                </button>
              )}
            </div>
          )}
      </div>
        </div>
      </div>

      {moodboardOpen && (
        <MoodboardModal project={project} onClose={() => setMoodboardOpen(false)} />
      )}

      {/* Contextual "Мои инструменты" Modal (progress-gated, single project state, returns to current step) */}
      {toolsModalOpen && (() => {
        const m2Unlocked = isMissionUnlocked(project, 'mission-02');
        const m3Unlocked = isMissionUnlocked(project, 'mission-03');
        const m4Unlocked = isMissionUnlocked(project, 'mission-04');

        const toolCatalog: Array<{
          id: ContextualToolId;
          label: string;
          desc: string;
          unlocked: boolean;
          unlockHint: string;
          icon: typeof LayoutGrid;
        }> = [
          {
            id: 'start-screen',
            label: 'Стартовый экран',
            desc: 'Название, заставка, кнопка старта и тестовый уровень 1',
            unlocked: true,
            unlockHint: 'Доступно с Урока 1',
            icon: Gamepad2,
          },
          {
            id: 'character',
            label: 'Герой и 5 поз',
            desc: 'Спрайты бега, прыжка, нарезка листа 2×2 и масштаб',
            unlocked: m2Unlocked,
            unlockHint: 'Откроется в Уроке 2',
            icon: User,
          },
          {
            id: 'level1-objects',
            label: 'Предметы и преграды (Ур. 1)',
            desc: 'Сокровища, препятствия, скорость и прыжок первого уровня',
            unlocked: m2Unlocked,
            unlockHint: 'Откроется в Уроке 2',
            icon: SlidersHorizontal,
          },
          {
            id: 'rules',
            label: 'Цели и правила игры',
            desc: 'Главная цель, таймер и бонусные задания уровня',
            unlocked: m2Unlocked,
            unlockHint: 'Откроется в Уроке 2',
            icon: Sparkles,
          },
          {
            id: 'ui-theme',
            label: 'Интерфейс игры',
            desc: 'Выбор стиля HUD, сердечек, монет, паузы и экрана победы',
            unlocked: true,
            unlockHint: 'Доступно всегда',
            icon: Palette,
          },
          {
            id: 'sound',
            label: 'Звук (Sound Lab)',
            desc: 'Музыка меню и уровней, звуковые эффекты и свои треки',
            unlocked: m2Unlocked,
            unlockHint: 'Откроется в Уроке 2',
            icon: Music,
          },
          {
            id: 'levels',
            label: 'Уровни 1–3, враги и баланс',
            desc: 'Менеджер уровней, разные фоны, враги и баланс сложности',
            unlocked: m3Unlocked,
            unlockHint: 'Откроется в Уроке 3',
            icon: Layers,
          },
          {
            id: 'poster',
            label: 'Афиша, Code Lab и HTML',
            desc: 'Постер PNG, просмотр кода и экспорт автономной игры',
            unlocked: m4Unlocked,
            unlockHint: 'Откроется в Уроке 4',
            icon: ImageIcon,
          },
        ];

        return (
          <div
            className="fixed inset-0 z-50 bg-[#1B2E35]/65 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5"
            role="dialog"
            aria-modal="true"
            onClick={() => setToolsModalOpen(false)}
          >
            <div
              className="w-full max-w-5xl max-h-[92vh] bg-white rounded-3xl border border-[#DFE9E7] shadow-2xl flex flex-col overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-5 py-3.5 bg-[#F8FBFA] border-b border-[#DFE9E7] flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  {activeTool && (
                    <button
                      type="button"
                      onClick={() => setActiveTool(null)}
                      className="min-h-[34px] px-3 py-1 rounded-xl border border-[#DFE9E7] bg-white hover:border-[#20B5A7] text-xs font-bold text-[#263D45] inline-flex items-center gap-1 cursor-pointer"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      <span>Все инструменты</span>
                    </button>
                  )}
                  <div className="w-8 h-8 rounded-xl bg-[#EAF8F6] text-[#168E86] flex items-center justify-center">
                    <Wrench className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="font-display font-extrabold text-sm sm:text-base text-[#263D45]">
                      {activeTool
                        ? toolCatalog.find((t) => t.id === activeTool)?.label
                        : 'Мои инструменты проекта'}
                    </h3>
                    <p className="text-[11px] text-[#667D82]">
                      Изменения сразу сохраняются в проект и видны на текущем шаге урока.
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setToolsModalOpen(false)}
                  className="min-h-[36px] px-3.5 py-1.5 rounded-xl bg-[#20B5A7] hover:bg-[#168E86] text-white font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>Вернуться к шагу урока</span>
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-5 space-y-4">
                {!activeTool ? (
                  <div className="space-y-4">
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setToolsModalOpen(false);
                          setMoodboardOpen(true);
                        }}
                        className="min-h-[40px] px-4 py-2 rounded-xl bg-[#F5F2FC] border border-[#9679DD]/40 text-xs font-extrabold text-[#6E52B8] inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <LayoutGrid className="w-4 h-4" />
                        <span>Открыть Мудборд проекта (10 ячеек)</span>
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                      {toolCatalog.map((tool) => {
                        const Icon = tool.icon;
                        return (
                          <button
                            key={tool.id}
                            type="button"
                            disabled={!tool.unlocked}
                            onClick={() => {
                              if (!tool.unlocked) return;
                              soundFx.playClick();
                              setActiveTool(tool.id);
                            }}
                            className={`p-4 rounded-2xl border text-left space-y-2 transition-all ${
                              tool.unlocked
                                ? 'bg-[#F8FBFA] border-[#DFE9E7] hover:border-[#20B5A7] hover:bg-[#EAF8F6]/50 cursor-pointer'
                                : 'bg-[#F4F8F7] border-[#E6EEEE] opacity-60 cursor-not-allowed'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="w-9 h-9 rounded-xl bg-white border border-[#DFE9E7] flex items-center justify-center text-[#168E86]">
                                {tool.unlocked ? (
                                  <Icon className="w-4 h-4" />
                                ) : (
                                  <Lock className="w-4 h-4 text-[#9EB2B6]" />
                                )}
                              </div>
                              <span className="text-[10px] font-bold text-[#667D82]">
                                {tool.unlocked ? 'Доступно' : tool.unlockHint}
                              </span>
                            </div>
                            <div className="font-display font-extrabold text-sm text-[#263D45]">
                              {tool.label}
                            </div>
                            <p className="text-xs text-[#667D82] leading-snug">{tool.desc}</p>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {activeTool === 'start-screen' && (
                      <StartScreenPipelineStep
                        project={project}
                        onUpdateProject={onUpdateProject}
                        onOpenMoodboard={() => {
                          setToolsModalOpen(false);
                          setMoodboardOpen(true);
                        }}
                      />
                    )}
                    {activeTool === 'character' && (
                      <CharacterPoseEditorPanel
                        project={project}
                        onUpdateProject={onUpdateProject}
                        onOpenSpriteCutter={() => setCutterOpen(true)}
                      />
                    )}
                    {activeTool === 'level1-objects' && (
                      <LevelWorkspacePanel
                        project={project}
                        saveStatus={saveStatus}
                        onSaveProjectNow={onSaveProjectNow}
                        onUpdateProject={onUpdateProject}
                        mode="lesson2-basic"
                        activeLevelIdx={0}
                        onActiveLevelChange={setActiveLevelIdx}
                      />
                    )}
                    {activeTool === 'rules' && (
                      <GameRulesStep project={project} onUpdateProject={onUpdateProject} />
                    )}
                    {activeTool === 'ui-theme' && (
                      <GameUiStudioPanel
                        project={project}
                        activeLevelIdx={activeLevelIdx}
                        onUpdateProject={onUpdateProject}
                      />
                    )}
                    {activeTool === 'sound' && (
                      <SoundLabPanel project={project} onUpdateProject={onUpdateProject} />
                    )}
                    {activeTool === 'levels' && (
                      <LevelWorkspacePanel
                        project={project}
                        saveStatus={saveStatus}
                        onSaveProjectNow={onSaveProjectNow}
                        onUpdateProject={onUpdateProject}
                        mode="lesson3-full"
                        activeLevelIdx={activeLevelIdx}
                        onActiveLevelChange={setActiveLevelIdx}
                        includeRulesInLesson3={false}
                      />
                    )}
                    {activeTool === 'poster' && (
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <button
                          type="button"
                          onClick={() => {
                            setToolsModalOpen(false);
                            setPosterOpen(true);
                          }}
                          className="p-4 rounded-2xl border border-[#F3C54A] bg-[#FFFDF4] text-left space-y-1.5 cursor-pointer"
                        >
                          <ImageIcon className="w-5 h-5 text-[#B47D10]" />
                          <div className="font-display font-extrabold text-sm text-[#263D45]">
                            Афиша PNG
                          </div>
                          <p className="text-xs text-[#667D82]">Открыть Poster Builder</p>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setToolsModalOpen(false);
                            setCodeLabOpen(true);
                          }}
                          className="p-4 rounded-2xl border border-[#9679DD]/50 bg-[#F8F5FD] text-left space-y-1.5 cursor-pointer"
                        >
                          <Code2 className="w-5 h-5 text-[#6E52B8]" />
                          <div className="font-display font-extrabold text-sm text-[#263D45]">
                            Code Lab
                          </div>
                          <p className="text-xs text-[#667D82]">Посмотреть код и JSON</p>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setToolsModalOpen(false);
                            setHtmlExportOpen(true);
                          }}
                          className="p-4 rounded-2xl border border-[#20B5A7] bg-[#EAF8F6] text-left space-y-1.5 cursor-pointer"
                        >
                          <FileCode2 className="w-5 h-5 text-[#168E86]" />
                          <div className="font-display font-extrabold text-sm text-[#263D45]">
                            Скачать HTML
                          </div>
                          <p className="text-xs text-[#667D82]">Автономный файл игры</p>
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        );
      })()}
      {pendingThemeConfirm && (() => {
        const chosenTheme = THEME_PACKS.find((t) => t.id === pendingThemeConfirm);
        return (
          <div
            className="fixed inset-0 z-50 bg-[#1B2E35]/60 backdrop-blur-xs flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            onClick={() => setPendingThemeConfirm(null)}
          >
            <div
              className="w-full max-w-lg bg-white rounded-3xl border border-[#DFE9E7] p-6 space-y-4 shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <h3 className="font-display font-extrabold text-lg text-[#263D45]">
                Переключить мир на «{chosenTheme?.title || pendingThemeConfirm}»?
              </h3>
              <p className="text-xs sm:text-sm text-[#667D82] leading-relaxed">
                В проекте уже есть настроенные уровни, объекты или собственные изображения. Выбери, что сделать при смене мира:
              </p>
              <div className="space-y-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    const target = pendingThemeConfirm;
                    setPendingThemeConfirm(null);
                    applyThemeInMission(target, false);
                  }}
                  className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-[#20B5A7] hover:bg-[#168E86] text-white font-bold text-xs sm:text-sm text-left cursor-pointer"
                >
                  Обновить только тему оформления (сохранить все уровни и объекты)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const target = pendingThemeConfirm;
                    setPendingThemeConfirm(null);
                    applyThemeInMission(target, true);
                  }}
                  className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-[#FFF3EF] border border-[#F28C69] text-[#B54325] font-bold text-xs sm:text-sm text-left cursor-pointer"
                >
                  Сбросить и собрать стандартные уровни для нового мира
                </button>
                <button
                  type="button"
                  onClick={() => setPendingThemeConfirm(null)}
                  className="w-full min-h-[40px] px-4 py-2 rounded-xl border border-[#DFE9E7] bg-[#F8FBFA] text-[#263D45] font-bold text-xs sm:text-sm cursor-pointer"
                >
                  Отмена
                </button>
              </div>
            </div>
          </div>
        );
      })()}
      <SpriteSheetCutterModal
        isOpen={cutterOpen}
        project={project}
        onClose={() => setCutterOpen(false)}
        onUpdateProject={onUpdateProject}
        onPosesApplied={() => markStepInteraction('posesConfirmed', true)}
      />
      <PosterBuilderModal
        isOpen={posterOpen}
        project={project}
        onClose={() => setPosterOpen(false)}
        onUpdateProject={onUpdateProject}
      />
      <CodeLabModal
        isOpen={codeLabOpen}
        project={project}
        onClose={() => setCodeLabOpen(false)}
        onUpdateProject={onUpdateProject}
      />
      <HtmlExportModal
        isOpen={htmlExportOpen}
        project={project}
        onClose={() => setHtmlExportOpen(false)}
        onUpdateProject={onUpdateProject}
      />
    </div>
  );
}
