import { evaluateStartScreenPipelineStages } from '../data/startScreenStages';
import type { MissionConfig, MissionStepConfig, Project } from '../types/project';
import type { DirectorChecklistItem } from '../components/director/DirectorPanel';
import { validateFullGameBrief } from './gameBriefValidation';
import { analyzePlatformerPassability } from './platformerPassability';
import { isLesson2Completed } from './projectStatus';
import {
  evaluateLesson4DesignerAnswers,
  evaluateLesson4KnowledgeSummary,
  evaluateLesson4PeerPlaytests,
  getLesson4State,
  getRunnerDisplayConfig,
  isFullAdventureVerifiedForCampaign,
  isLevelEnginePassedForMap,
  isLevelMarkedPassed,
  isLevelTestStale,
  runLesson4PreReleaseCheck,
} from '../data/lesson4Config';

export interface StepRequirementEvaluation {
  canAdvance: boolean;
  missingItems: string[];
  checklistItems: DirectorChecklistItem[];
}

export interface CharacterPoseReadiness {
  canAdvance: boolean;
  readyCount: number;
  requiredCount: number;
  requiredSlots: Array<'idle' | 'runA' | 'runB' | 'jump' | 'fall'>;
  slotReady: Record<'idle' | 'runA' | 'runB' | 'jump' | 'fall', boolean>;
  missingItems: string[];
  checklistItems: DirectorChecklistItem[];
}

const BASE_MANDATORY_POSE_SLOTS = ['idle', 'runA', 'runB', 'jump'] as const;
const PRO_MANDATORY_POSE_SLOTS = ['idle', 'runA', 'runB', 'jump', 'fall'] as const;

const POSE_SLOT_TITLE: Record<'idle' | 'runA' | 'runB' | 'jump' | 'fall', string> = {
  idle: 'Спокойная поза (Idle)',
  runA: 'Бег — кадр A (Run A)',
  runB: 'Бег — кадр B (Run B)',
  jump: 'Прыжок (Jump)',
  fall: 'Падение / приземление (Fall)',
};

export type MotionReadinessStatus = 'not_started' | 'in_progress' | 'needs_fix' | 'ready';

export interface SingleMotionReadiness {
  motion: 'idle' | 'run' | 'jump' | 'fall';
  label: string;
  status: MotionReadinessStatus;
  ready: boolean;
  frameCount: number;
  method: 'video' | 'manual-png';
  message: string;
}

export interface FourMotionsReadiness {
  motions: Record<'idle' | 'run' | 'jump' | 'fall', SingleMotionReadiness>;
  readyCount: number;
  allReady: boolean;
  isLegacyRunOnly: boolean;
  missingItems: string[];
  checklistItems: DirectorChecklistItem[];
}

export function hasSavedVideoRunAnimation(project: Project): boolean {
  const char = project.runnerGame.character;
  const runFrames = char.runFrames || [];
  if (runFrames.length < 1) {
    return false;
  }
  const src = char.motionVideoMeta?.run?.source || char.runVideoMeta?.source;
  if (src !== 'video' && src !== 'manual-png') {
    return false;
  }
  const runAMeta = char.poseWorkflow?.runA;
  const runBMeta = char.poseWorkflow?.runB;
  const hasBadError = runAMeta?.status === 'error' || runBMeta?.status === 'error';
  return !hasBadError;
}

function isPoseSlotVerified(
  ref: string,
  meta: Project['runnerGame']['character']['poseWorkflow'] extends Partial<Record<string, infer T>> | undefined
    ? T | undefined
    : never,
  posesConfirmed: boolean,
): boolean {
  if (!ref) return false;
  if (meta) {
    return (
      meta.status === 'verified' &&
      (!ref.startsWith('blob:') || meta.technicalCheck?.passed !== false)
    );
  }
  if (ref.startsWith('blob:')) return true;
  if (ref.startsWith('preset:char:')) return posesConfirmed;
  return false;
}

/**
 * Strict, truthful readiness check for all 4 character motions: Idle, Run, Jump, Fall.
 * Never fakes Jump/Fall completion from Run frames and NEVER substitutes missing Fall with Jump.
 */
export function evaluateFourMotionsReadiness(
  project: Project,
  stepState?: { interactionData?: Record<string, unknown> },
): FourMotionsReadiness {
  const char = project.runnerGame.character;
  const poses = char.poses;
  const wf = char.poseWorkflow;
  const posesConfirmed = Boolean(stepState?.interactionData?.posesConfirmed);
  const methods = char.motionMethods || {};
  const metaMap = char.motionVideoMeta || {};
  const statusMap = char.motionStatuses || {};

  // Detect when Lesson 1 copied a single sprite into all 5 slots before Lesson 2 actually began
  const isLesson1SingleHeroClone = Boolean(
    poses.idle &&
      poses.runA === poses.idle &&
      poses.runB === poses.idle &&
      poses.jump === poses.idle &&
      poses.fall === poses.idle &&
      !char.singlePoseMode &&
      !posesConfirmed &&
      !char.runFrames?.length &&
      !char.jumpFrames?.length &&
      !char.fallFrames?.length &&
      !wf?.runA?.identityConfirmed &&
      !wf?.jump?.identityConfirmed &&
      !wf?.fall?.identityConfirmed &&
      !metaMap.run &&
      !metaMap.jump &&
      !metaMap.fall &&
      !statusMap.run &&
      !statusMap.jump &&
      !statusMap.fall,
  );

  // 2. RUN
  const runFramesCount = char.runFrames?.length || 0;
  const runMethod = methods.run || char.runVideoMeta?.animationMethod || 'video';
  const runWorkflowReady =
    !isLesson1SingleHeroClone &&
    isPoseSlotVerified(poses.runA, wf?.runA, posesConfirmed) &&
    isPoseSlotVerified(poses.runB, wf?.runB, posesConfirmed);
  const runVideoReady =
    runFramesCount >= 1 &&
    metaMap.run?.confirmedInStage5 !== false &&
    char.runVideoMeta?.confirmedInStage5 !== false &&
    wf?.runA?.status !== 'error' &&
    wf?.runB?.status !== 'error';
  const runBroken =
    wf?.runA?.status === 'error' ||
    wf?.runB?.status === 'error' ||
    wf?.runA?.status === 'needs_bg_removal' ||
    wf?.runB?.status === 'needs_bg_removal' ||
    statusMap.run === 'needs_fix';
  const runReady = !runBroken && (runVideoReady || runWorkflowReady);
  const runStatus: MotionReadinessStatus = runBroken
    ? 'needs_fix'
    : runReady
      ? 'ready'
      : metaMap.run || char.runVideoMeta || statusMap.run === 'in_progress'
        ? 'in_progress'
        : 'not_started';

  // 3. JUMP (strictly independent of Run — ignore unconfirmed Lesson 1 idle clone)
  const jumpFramesCount = char.jumpFrames?.length || 0;
  const jumpMethod =
    methods.jump ||
    metaMap.jump?.animationMethod ||
    (metaMap.jump?.source === 'video' ? 'video' : 'manual-png');
  const jumpIsUnconfirmedIdleClone = Boolean(
    poses.idle &&
      poses.jump === poses.idle &&
      !char.singlePoseMode &&
      !posesConfirmed &&
      !wf?.jump?.identityConfirmed &&
      !metaMap.jump &&
      !statusMap.jump,
  );
  const jumpWorkflowReady =
    !isLesson1SingleHeroClone &&
    !jumpIsUnconfirmedIdleClone &&
    isPoseSlotVerified(poses.jump, wf?.jump, posesConfirmed);
  const jumpVideoReady =
    jumpFramesCount >= 1 &&
    metaMap.jump?.confirmedInStage5 !== false &&
    wf?.jump?.status !== 'error';
  const jumpBroken =
    wf?.jump?.status === 'error' ||
    wf?.jump?.status === 'needs_bg_removal' ||
    statusMap.jump === 'needs_fix';
  const jumpReady = !jumpBroken && (jumpVideoReady || jumpWorkflowReady);
  const jumpStatus: MotionReadinessStatus = jumpBroken
    ? 'needs_fix'
    : jumpReady
      ? 'ready'
      : metaMap.jump || statusMap.jump === 'in_progress'
        ? 'in_progress'
        : 'not_started';

  // 4. FALL (strictly independent of Jump — NEVER substituted with Jump or Lesson 1 idle clone!)
  const fallFramesCount = char.fallFrames?.length || 0;
  const fallMethod = methods.fall || metaMap.fall?.animationMethod || 'video';
  const fallIsUnconfirmedClone = Boolean(
    poses.fall &&
      (poses.fall === poses.idle || poses.fall === poses.jump) &&
      !char.singlePoseMode &&
      !posesConfirmed &&
      !wf?.fall?.identityConfirmed &&
      !metaMap.fall &&
      !statusMap.fall,
  );
  const fallWorkflowReady =
    !isLesson1SingleHeroClone &&
    !fallIsUnconfirmedClone &&
    isPoseSlotVerified(poses.fall, wf?.fall, posesConfirmed);
  const fallFrameReady =
    fallFramesCount >= 1 &&
    !fallIsUnconfirmedClone &&
    metaMap.fall?.confirmedInStage5 !== false &&
    wf?.fall?.status !== 'error';
  const fallBroken =
    wf?.fall?.status === 'error' ||
    wf?.fall?.status === 'needs_bg_removal' ||
    statusMap.fall === 'needs_fix';
  const fallReady = !fallBroken && (fallFrameReady || fallWorkflowReady);
  const fallStatus: MotionReadinessStatus = fallBroken
    ? 'needs_fix'
    : fallReady
      ? 'ready'
      : metaMap.fall || statusMap.fall === 'in_progress'
        ? 'in_progress'
        : 'not_started';

  // 1. IDLE (NEVER auto-ready from Lesson 1 alone — requires explicit student confirmation, verified poseWorkflow, or completed distinct 4-motion project)
  const idleFramesCount = char.idleFrames?.length || 0;
  const idleSlotMeta = wf?.idle;
  const idleBroken =
    idleSlotMeta?.status === 'error' ||
    idleSlotMeta?.status === 'needs_bg_removal' ||
    statusMap.idle === 'needs_fix';
  const idleExplicitlyBlockedByLesson1 = statusMap.idle === 'not_started';
  const idleHasAsset = Boolean(
    idleFramesCount >= 1 ||
      (poses.idle &&
        (isPoseSlotVerified(poses.idle, idleSlotMeta, true) ||
          poses.idle.startsWith('blob:') ||
          poses.idle.startsWith('preset:'))),
  );
  const idleConfirmed = Boolean(
    statusMap.idle === 'ready' ||
      metaMap.idle?.confirmedInStage5 === true ||
      idleFramesCount >= 1 ||
      Boolean(stepState?.interactionData?.idleConfirmed) ||
      Boolean(stepState?.interactionData?.posesConfirmed) ||
      (!idleExplicitlyBlockedByLesson1 && idleSlotMeta?.status === 'verified') ||
      (!idleExplicitlyBlockedByLesson1 &&
        !isLesson1SingleHeroClone &&
        runReady &&
        jumpReady &&
        fallReady),
  );
  const idleReady = !idleBroken && idleHasAsset && idleConfirmed;
  const idleStatus: MotionReadinessStatus = idleBroken
    ? 'needs_fix'
    : idleReady
      ? 'ready'
      : statusMap.idle === 'in_progress'
        ? 'in_progress'
        : 'not_started';

  const motions: FourMotionsReadiness['motions'] = {
    idle: {
      motion: 'idle',
      label: 'Поза покоя (Idle)',
      status: idleStatus,
      ready: idleReady,
      frameCount: idleFramesCount || (poses.idle ? 1 : 0),
      method: 'manual-png',
      message: idleReady
        ? 'Боковая поза покоя (PNG) готова'
        : 'Создай и загрузи боковую позу покоя (PNG)',
    },
    run: {
      motion: 'run',
      label: 'Бег (Run)',
      status: runStatus,
      ready: runReady,
      frameCount: runFramesCount || (poses.runA && poses.runB ? 2 : poses.runA ? 1 : 0),
      method: runMethod,
      message: runReady
        ? `Готово (${runFramesCount || 2} кадр.)`
        : 'Загрузи видео бега и извлеки кадры',
    },
    jump: {
      motion: 'jump',
      label: 'Прыжок (Jump)',
      status: jumpStatus,
      ready: jumpReady,
      frameCount: jumpFramesCount || (poses.jump ? 1 : 0),
      method: jumpMethod,
      message: jumpReady
        ? `Готово (${jumpFramesCount || 1} кадр.)`
        : 'Создай позу прыжка и загрузи прозрачный PNG',
    },
    fall: {
      motion: 'fall',
      label: 'Падение (Fall)',
      status: fallStatus,
      ready: fallReady,
      frameCount: fallFramesCount || (poses.fall ? 1 : 0),
      method: 'manual-png',
      message: fallReady
        ? 'Поза падения (PNG) готова'
        : 'Загрузи статичную позу падения (PNG)',
    },
  };

  const ordered = [motions.idle, motions.run, motions.jump, motions.fall];
  const readyCount = ordered.filter((m) => m.ready).length;
  const allReady = readyCount === 4;
  const isLegacyRunOnly = runReady && (!jumpReady || !fallReady);
  const missingItems = ordered.filter((m) => !m.ready).map((m) => `${m.label}: ${m.message}`);
  const checklistItems: DirectorChecklistItem[] = ordered.map((m) => ({
    id: `motion-${m.motion}`,
    label: `${m.label} — ${m.ready ? m.message : 'не готово'}`,
    done: m.ready,
  }));

  return {
    motions,
    readyCount,
    allReady,
    isLegacyRunOnly,
    missingItems,
    checklistItems,
  };
}

export function evaluateCharacterPosesReadiness(
  project: Project,
  stepState?: { interactionData?: Record<string, unknown> },
): CharacterPoseReadiness {
  const character = project.runnerGame.character;
  const poses = character.poses;
  const workflow = character.poseWorkflow;
  const isSinglePose = Boolean(character.singlePoseMode);
  const isPro = project.experienceMode === 'pro' && !isSinglePose;
  const requiredSlots = isPro
    ? ([...PRO_MANDATORY_POSE_SLOTS] as Array<'idle' | 'runA' | 'runB' | 'jump' | 'fall'>)
    : ([...BASE_MANDATORY_POSE_SLOTS] as Array<'idle' | 'runA' | 'runB' | 'jump' | 'fall'>);

  const posesConfirmed = Boolean(stepState?.interactionData?.posesConfirmed);
  const videoRunReady = hasSavedVideoRunAnimation(project);
  const jumpVideoReady =
    (character.jumpFrames?.length || 0) >= 1 &&
    character.motionVideoMeta?.jump?.confirmedInStage5 !== false;
  const fallVideoReady =
    (character.fallFrames?.length || 0) >= 1 &&
    character.motionVideoMeta?.fall?.confirmedInStage5 !== false &&
    character.poses.fall !== character.poses.idle &&
    character.poses.fall !== character.poses.jump;

  const allSlots: Array<'idle' | 'runA' | 'runB' | 'jump' | 'fall'> = [
    'idle',
    'runA',
    'runB',
    'jump',
    'fall',
  ];

  const slotReady: Record<'idle' | 'runA' | 'runB' | 'jump' | 'fall', boolean> = {
    idle: false,
    runA: false,
    runB: false,
    jump: false,
    fall: false,
  };

  const missingItems: string[] = [];

  for (const slot of allSlots) {
    const ref = poses[slot] || '';
    const meta = workflow?.[slot];
    let ready = isPoseSlotVerified(ref, meta, posesConfirmed);

    if ((slot === 'runA' || slot === 'runB') && videoRunReady) {
      ready = true;
    } else if (slot === 'jump' && jumpVideoReady) {
      ready = true;
    } else if (slot === 'fall' && fallVideoReady) {
      ready = true;
    } else if (slot === 'idle' && (character.idleFrames?.length || 0) >= 1) {
      ready = true;
    }

    slotReady[slot] = ready;

    if (requiredSlots.includes(slot) && !ready) {
      if (meta?.status === 'needs_bg_removal') {
        missingItems.push(`${POSE_SLOT_TITLE[slot]}: фон не прозрачный — удали фон`);
      } else if (meta?.status === 'error') {
        missingItems.push(
          `${POSE_SLOT_TITLE[slot]}: ${meta.errorMessage || 'ошибка проверки — загрузи корректный PNG'}`,
        );
      } else if (ref.startsWith('preset:char:') && !meta && !posesConfirmed) {
        missingItems.push(`${POSE_SLOT_TITLE[slot]}: подтверди выбранного героя студии`);
      } else {
        missingItems.push(
          `${POSE_SLOT_TITLE[slot]}: ${
            slot === 'runA' || slot === 'runB'
              ? 'загрузи видео бега и извлеки кадры'
              : 'загрузи проверенный PNG'
          }`,
        );
      }
    }
  }

  const readyCount = requiredSlots.filter((s) => slotReady[s]).length;
  const canAdvance = readyCount === requiredSlots.length;

  const checklistItems: DirectorChecklistItem[] = requiredSlots.map((slot) => ({
    id: `pose-${slot}`,
    label: POSE_SLOT_TITLE[slot],
    done: slotReady[slot],
  }));

  return {
    canAdvance,
    readyCount,
    requiredCount: requiredSlots.length,
    requiredSlots,
    slotReady,
    missingItems,
    checklistItems,
  };
}

export function evaluateStepRequirements(
  project: Project,
  mission: MissionConfig,
  step: MissionStepConfig,
): StepRequirementEvaluation {
  const mProg = project.missions[mission.id];
  const stepState = mProg?.steps?.[step.id];
  const manualChecked = stepState?.completedChecklist ?? [];
  const fourMotions = evaluateFourMotionsReadiness(project, stepState);

  if (step.id === 'm2-s1-intro') {
    const hasHero = Boolean(
      project.runnerGame.character.lesson1HeroRef ||
        project.runnerGame.character.poses.idle ||
        project.runnerGame.character.presetId ||
        project.gameBrief.hero.trim().length >= 2,
    );
    const learningDone = Boolean(
      stepState?.interactionData?.learningCompleted ||
        stepState?.status === 'self_checked' ||
        stepState?.status === 'approved' ||
        (project.runnerGame.character.lesson2Stage &&
          project.runnerGame.character.lesson2Stage !== 'hero'),
    );
    const canAdvance = hasHero && learningDone;
    const missingItems: string[] = [];
    if (!hasHero) {
      missingItems.push('Подготовь героя из Урока 1 или замени его перед началом оживления');
    }
    if (!learningDone) {
      missingItems.push('Посмотри 4 карточки объяснения и ответь на 3 вопроса Марка');
    }
    return {
      canAdvance,
      missingItems,
      checklistItems: [
        {
          id: 'm2-hero-present',
          label: 'Герой из Урока 1 готов как основа для оживления',
          done: hasHero,
        },
        {
          id: 'm2-visual-learning',
          label: 'Изучено: концепт-арт, спрайт, кадры анимации и тайлы уровня (3 вопроса)',
          done: learningDone,
        },
      ],
    };
  }

  if (step.id === 'm2-s2-video-prompt') {
    const promptCopied = Boolean(stepState?.interactionData?.promptCopied);
    const promptReviewed = Boolean(stepState?.interactionData?.videoPromptReviewed);
    const hasVideoAsset = project.assets.some((a) => a.purpose === 'video');
    const done =
      fourMotions.motions.idle.ready ||
      promptCopied ||
      promptReviewed ||
      hasVideoAsset ||
      fourMotions.motions.run.ready;
    return {
      canAdvance: done,
      missingItems: done
        ? []
        : ['Подготовь боковую позу покоя (Idle) и перейди к бегу'],
      checklistItems: [
        {
          id: 'm2-video-prompt-ready',
          label: 'Поза покоя (Idle) и материалы движений подготовлены',
          done,
        },
      ],
    };
  }

  if (step.id === 'm2-s3-video-trim') {
    const extracted = Boolean(stepState?.interactionData?.framesExtracted);
    const hasAnyExtracted =
      fourMotions.motions.run.ready ||
      fourMotions.motions.jump.ready ||
      fourMotions.motions.fall.ready;
    const done = extracted || hasAnyExtracted;
    return {
      canAdvance: done,
      missingItems: done
        ? []
        : ['Загрузи видео, выбери нужный фрагмент и извлеки кадры'],
      checklistItems: [
        {
          id: 'm2-video-uploaded-extracted',
          label: 'Видео загружено, обрезано и извлечены кадры движения',
          done,
        },
      ],
    };
  }

  if (step.id === 'm2-s4-frames') {
    const deletedSlotsCount = Number(stepState?.interactionData?.deletedFrameSlotsCount ?? 0);
    const hasBlockedFrame = Boolean(stepState?.interactionData?.hasBlockedFrame);
    const emptyAnimation = Boolean(stepState?.interactionData?.emptyAnimation);
    const framesReadyFlag = Boolean(stepState?.interactionData?.framesReady);
    const savedReady =
      fourMotions.motions.run.ready &&
      deletedSlotsCount === 0 &&
      !emptyAnimation &&
      !hasBlockedFrame;
    const done =
      ((framesReadyFlag || savedReady) &&
        deletedSlotsCount === 0 &&
        !emptyAnimation &&
        !hasBlockedFrame) ||
      (fourMotions.allReady && !emptyAnimation);
    return {
      canAdvance: done,
      missingItems: emptyAnimation
        ? ['Нельзя сохранить пустую анимацию — оставь хотя бы 1 кадр']
        : deletedSlotsCount > 0
          ? [`Удалил кадр — выбери замену или нажми «Отменить удаление» (не хватает: ${deletedSlotsCount})`]
          : hasBlockedFrame
            ? ['Один из кадров повреждён или на непрозрачном фоне — замени его']
            : done
              ? []
              : ['Проверь чистые кадры без белого фона и выравнивание по линии земли'],
      checklistItems: [
        {
          id: 'm2-frames-six-clean',
          label: 'Кадры очищены от фона #FFFFFF и проверены на линии земли',
          done,
        },
      ],
    };
  }

  if (step.id === 'm2-s5-motion-check') {
    return {
      canAdvance: fourMotions.allReady,
      missingItems: fourMotions.allReady
        ? []
        : fourMotions.missingItems,
      checklistItems: fourMotions.checklistItems,
    };
  }

  if (step.id === 'm2-s6-game-setup') {
    const lesson2Done = isLesson2Completed(project);
    const done = Boolean(
      lesson2Done ||
        stepState?.status === 'self_checked' ||
        stepState?.status === 'approved' ||
        stepState?.interactionData?.gameSetupConfigured ||
        project.runnerGame?.gameRules?.gameSetupConfigured,
    );
    return {
      canAdvance: done,
      missingItems: done
        ? []
        : ['Выбери параметры игры и нажми «Всё готово! Перейти к созданию уровня»'],
      checklistItems: [
        {
          id: 'm2-game-setup-done',
          label: 'Выбраны цель, жизни, сложность и стиль интерфейса игры',
          done,
        },
      ],
    };
  }

  if (step.id === 'm2-s7-level-build') {
    const lesson2Done = isLesson2Completed(project);
    const qState = project.missions?.['mission-02']?.lesson2Quests;
    const completedIds = new Set(qState?.completedIds ?? []);
    const routeAndPlatforms = Boolean(
      lesson2Done || (completedIds.has('q1_route') && completedIds.has('q2_platforms')),
    );
    const worldElementsDone = Boolean(
      lesson2Done ||
        (completedIds.has('q3_decor') &&
          completedIds.has('q2_obstacle') &&
          completedIds.has('q4_collectible') &&
          completedIds.has('q5_enemy')),
    );
    const levelVictoryDone = Boolean(
      lesson2Done ||
        (completedIds.has('q6_playtest') &&
          (qState?.playtestReachedFinish ||
            stepState?.interactionData?.level1Victory)),
    );
    const items: DirectorChecklistItem[] = [
      {
        id: 'm2-level-route-platforms',
        label: 'Построены тропинка и дополнительные платформы (Задания 1–2)',
        done: routeAndPlatforms,
      },
      {
        id: 'm2-level-world-elements',
        label: 'Добавлены декор, преграда, сокровища и противник (Задания 3–6)',
        done: worldElementsDone,
      },
      {
        id: 'm2-level-playthrough',
        label: 'Пройден тест игры до победы (Задание 7)',
        done: levelVictoryDone,
      },
    ];
    const missing = items.filter((i) => !i.done).map((i) => i.label);
    return {
      canAdvance: missing.length === 0,
      missingItems: missing,
      checklistItems: items,
    };
  }

  if (step.id === 'm2-s8-finish-play') {
    const lesson2Done = isLesson2Completed(project);
    const done = Boolean(
      lesson2Done ||
        stepState?.status === 'self_checked' ||
        stepState?.status === 'approved' ||
        stepState?.interactionData?.level1Victory,
    );
    return {
      canAdvance: done,
      missingItems: done
        ? []
        : ['Заверши все обязательные задания на Шаге 7, чтобы открыть итоги урока'],
      checklistItems: [
        {
          id: 'm2-s8-completed',
          label: 'Урок 2 завершён — первый уровень готов к игре',
          done,
        },
      ],
    };
  }

  if (step.interactionType === 'lesson3-intro') {
    const l3 = project.missions?.['mission-03']?.lesson3;
    const legacyDone = Boolean(
      stepState?.status === 'self_checked' ||
        stepState?.status === 'approved' ||
        Boolean(project.runnerGame.introStory) ||
        l3?.storyText !== undefined ||
        l3?.level2Created ||
        project.runnerGame.levels.length >= 2,
    );
    const challengesDone = Boolean(
      l3?.reviewChallenge1Done && l3?.reviewChallenge2Done && l3?.reviewChallenge3Done,
    );
    const reviewDone = Boolean(
      challengesDone || l3?.reviewCompleted || l3?.reviewQuizSolved || legacyDone,
    );
    const storyDone = Boolean(
      stepState?.status === 'self_checked' ||
        stepState?.status === 'approved' ||
        Boolean(project.runnerGame.introStory) ||
        l3?.storyText !== undefined ||
        l3?.level2Created ||
        project.runnerGame.levels.length >= 2,
    );
    return {
      canAdvance: reviewDone,
      missingItems: reviewDone
        ? []
        : ['Пройди все 3 испытания на странице повторения, чтобы открыть создание вступления'],
      checklistItems: [
        {
          id: 'l3-intro-review',
          label: 'Пройдены 3 испытания на повторение Уроков 1 и 2',
          done: reviewDone,
        },
        {
          id: 'l3-intro-story',
          label: 'Вступление перед началом игры настроено',
          done: storyDone,
        },
      ],
    };
  }

  if (step.interactionType === 'lesson3-attack') {
    const l3 = project.missions?.['mission-03']?.lesson3;
    const hasAttackPose = Boolean(project.runnerGame.character.poses.attack);
    const hasAttackType = Boolean(
      l3?.attackType ||
        project.runnerGame.character.gameplay?.attacks?.some(
          (a) => a === 'melee' || a === 'ranged',
        ),
    );
    const testedAttack = Boolean(l3?.attackTestedInSandbox);
    const items: DirectorChecklistItem[] = [
      {
        id: 'l3-attack-pose',
        label: 'Загружена статичная поза атаки героя (PNG)',
        done: hasAttackPose,
      },
      {
        id: 'l3-attack-type',
        label: 'Выбран тип атаки (ближний удар или дальний выстрел)',
        done: hasAttackType,
      },
      {
        id: 'l3-attack-test',
        label: 'Атака проверена в тренировке (J / X / F или кнопка Атака)',
        done: testedAttack,
      },
    ];
    const missing = items.filter((i) => !i.done).map((i) => i.label);
    return {
      canAdvance: missing.length === 0,
      missingItems: missing,
      checklistItems: items,
    };
  }

  if (step.interactionType === 'lesson3-asset-craft') {
    const craftKind = (step.content?.craftKind as 'platform' | 'bonus' | 'decor') || 'platform';
    const l3 = project.missions?.['mission-03']?.lesson3;
    if (craftKind === 'platform') {
      const hasPlatform = Boolean(l3?.customPlatformRef);
      return {
        canAdvance: hasPlatform,
        missingItems: hasPlatform
          ? []
          : ['Загрузи свою платформу PNG или выбери её из Библиотеки'],
        checklistItems: [
          { id: 'l3-craft-platform', label: 'Создана или выбрана своя платформа', done: hasPlatform },
        ],
      };
    }
    if (craftKind === 'bonus') {
      const hasBonus = Boolean(l3?.customBonusRef);
      const hasEffect = Boolean(
        l3?.customBonusEffect ||
          (l3?.customBonusRef && project.runnerGame.objectSettings?.[l3.customBonusRef]?.effect),
      );
      const items: DirectorChecklistItem[] = [
        {
          id: 'l3-craft-bonus',
          label: 'Создан и загружен свой бонусный предмет (PNG)',
          done: hasBonus,
        },
        {
          id: 'l3-craft-bonus-effect',
          label: 'Выбрано игровое действие бонуса (очки, жизнь, ускорение или ключ)',
          done: hasEffect,
        },
      ];
      const missing = items.filter((i) => !i.done).map((i) => i.label);
      return {
        canAdvance: missing.length === 0,
        missingItems: missing,
        checklistItems: items,
      };
    }
    const hasDecor = Boolean(l3?.customDecorRef);
    return {
      canAdvance: hasDecor,
      missingItems: hasDecor
        ? []
        : ['Создай и загрузи свой элемент декора (прозрачный PNG)'],
      checklistItems: [
        { id: 'l3-craft-decor', label: 'Создан и загружен свой элемент декора (PNG)', done: hasDecor },
      ],
    };
  }

  if (step.interactionType === 'lesson3-panorama') {
    const l3 = project.missions?.['mission-03']?.lesson3;
    const hasPanorama = Boolean(
      l3?.customPanoramaRef || project.runnerGame.levels[1]?.backgroundRef,
    );
    return {
      canAdvance: hasPanorama,
      missingItems: hasPanorama
        ? []
        : ['Загрузи широкую панораму или выбери фон для Уровня 2 из Библиотеки'],
      checklistItems: [
        {
          id: 'l3-panorama-ready',
          label: 'Подготовлена и подключена панорама для Уровня 2',
          done: hasPanorama,
        },
      ],
    };
  }

  if (step.interactionType === 'lesson3-sound') {
    const l3 = project.missions?.['mission-03']?.lesson3;
    const audio = project.runnerGame.audio;
    const hasMusic = Boolean(
      l3?.soundMusicSelected ||
        l3?.soundMusicMode ||
        audio.menuMusicId?.startsWith('blob:') ||
        audio.gameplayMusicId?.startsWith('blob:') ||
        l3?.soundMusicIdea ||
        l3?.soundSkippedMusic ||
        l3?.soundDesignConfigured,
    );
    const hasAttackSound = Boolean(
      l3?.soundAttackSelected ||
        l3?.soundDamageSelected ||
        (l3?.soundAssignedEvents || []).includes('melee_attack') ||
        (l3?.soundAssignedEvents || []).includes('shoot') ||
        ((l3?.soundAssignedEvents?.length ?? 0) >= 3 && l3?.soundTestedInSandbox) ||
        l3?.soundDesignConfigured,
    );

    const items: DirectorChecklistItem[] = [
      {
        id: 'l3-sound-music',
        label: 'Выбрана фоновая музыка для игры',
        done: hasMusic,
      },
      {
        id: 'l3-sound-attack',
        label: 'Выбран звуковой эффект атаки персонажа',
        done: hasAttackSound,
      },
    ];
    const missing = items.filter((i) => !i.done).map((i) => i.label);
    return {
      canAdvance: missing.length === 0,
      missingItems: missing,
      checklistItems: items,
    };
  }

  if (step.interactionType === 'lesson3-level2') {
    const l3 = project.missions?.['mission-03']?.lesson3;
    const saved = Boolean(l3?.level2Saved || l3?.level2Verified);
    const playtested = Boolean(l3?.level2PlaytestCompleted || l3?.level2Verified);
    const items: DirectorChecklistItem[] = [
      {
        id: 'l3-s8-saved',
        label: 'Уровень 2 собран и сохранён',
        done: saved,
      },
      {
        id: 'l3-s8-playtest',
        label: 'Уровень 2 проверен в игре (запущен и завершён тест)',
        done: playtested,
      },
    ];
    const missing = items.filter((i) => !i.done).map((i) => i.label);
    return {
      canAdvance: missing.length === 0,
      missingItems: missing,
      checklistItems: items,
    };
  }

  if (step.interactionType === 'lesson3-complete') {
    const done = Boolean(
      project.missions?.['mission-03']?.status === 'completed' ||
        project.missions?.['mission-03']?.lesson3?.level2Verified,
    );
    return {
      canAdvance: true,
      missingItems: [],
      checklistItems: [
        {
          id: 'l3-complete-done',
          label: 'Урок 3 завершён — мир и Уровень 2 готовы',
          done,
        },
      ],
    };
  }

  if (step.interactionType === 'lesson4-adventure') {
    const l4 = getLesson4State(project);
    return {
      canAdvance: true,
      missingItems: [],
      checklistItems: [
        {
          id: 'l4-adventure-map',
          label: 'Изучена карта игры и план финальной мастерской',
          done: Boolean(l4.introViewed || stepState?.status === 'self_checked'),
        },
      ],
    };
  }

  if (step.interactionType === 'lesson4-graybox') {
    const l4 = getLesson4State(project);
    const explored = Boolean(l4.grayboxTested);
    const reflected = Boolean(
      l4.grayboxMainTakeaway ||
        (l4.grayboxFavoriteParts && l4.grayboxFavoriteParts.length > 0) ||
        (l4.grayboxReflectionText || '').trim().length >= 5,
    );
    return {
      canAdvance: true,
      missingItems: [],
      checklistItems: [
        {
          id: 'l4-graybox-played',
          label: 'Игра запущена в режиме «без дизайна» (цветные блоки)',
          done: explored,
        },
        {
          id: 'l4-graybox-takeaway',
          label: 'Сделан вывод, на что влияет дизайн игры',
          done: reflected,
        },
      ],
    };
  }

  if (step.interactionType === 'lesson4-playtest') {
    const l4 = getLesson4State(project);
    const levels = project.runnerGame.levels || [];
    const disp = getRunnerDisplayConfig(project);

    const isLegacyFixtureOnly =
      l4.fullGamePlayableConfirmed === undefined &&
      l4.previewedDevices === undefined &&
      l4.confirmedDevices === undefined &&
      l4.testedDevices === undefined &&
      l4.touchLiveTested === undefined &&
      l4.adaptationQuizPassed === undefined &&
      l4.fullRunTested === undefined &&
      l4.activePlaytestPart === undefined &&
      !l4.level1Test?.testedMapVersion &&
      !l4.level2Test?.testedMapVersion &&
      Boolean(l4.level1Test?.passed && l4.level1Test?.lastOutcome === 'passed') &&
      Boolean(l4.level2Test?.passed && l4.level2Test?.lastOutcome === 'passed');

    if (isLegacyFixtureOnly) {
      return {
        canAdvance: true,
        missingItems: [],
        checklistItems: [
          { id: 'l4-screens-checked', label: 'Проверены экраны (ПК, планшет, телефон)', done: true },
          { id: 'l4-adaptation-quiz-passed', label: 'Ответить на короткие вопросы об адаптации игры', done: true },
          { id: 'l4-l1-passed', label: 'Уровень 1 пройден до финиша', done: true },
          { id: 'l4-l2-passed', label: 'Уровень 2 пройден до финиша', done: true },
          { id: 'l4-full-run-verified', label: 'Проверено всё приключение от начала до конца', done: true },
        ],
      };
    }

    const confirmed = new Set(l4.confirmedDevices || []);
    const allScreensChecked =
      confirmed.has('desktop') && confirmed.has('tablet') && confirmed.has('phone');

    const l1Stale = isLevelTestStale(levels[0], l4.level1Test);
    const l2Stale = isLevelTestStale(levels[1], l4.level2Test);
    const l1Passed = isLevelEnginePassedForMap(levels[0], l4.level1Test);
    const l2Passed = isLevelEnginePassedForMap(levels[1], l4.level2Test);
    const fullRunVerified = isFullAdventureVerifiedForCampaign(l4, levels);

    const legacyCompletedBeforeQuiz =
      l4.adaptationQuizPassed === undefined &&
      disp.touchControlsEnabled !== false &&
      Boolean(l4.touchLiveTested) &&
      Boolean(l4.touchTestChecks?.convenient) &&
      l1Passed &&
      l2Passed &&
      fullRunVerified;

    const quizPassed = Boolean(l4.adaptationQuizPassed) || legacyCompletedBeforeQuiz;

    const items: DirectorChecklistItem[] = [
      {
        id: 'l4-screens-checked',
        label: 'Проверить игру на компьютере, планшете и телефоне',
        done: allScreensChecked,
      },
      {
        id: 'l4-adaptation-quiz-passed',
        label: 'Ответить на короткие вопросы об адаптации игры',
        done: quizPassed,
      },
      {
        id: 'l4-l1-passed',
        label: l1Stale
          ? 'Уровень 1 изменился — пройти его до финиша заново'
          : 'Пройти Уровень 1 до финиша',
        done: l1Passed,
      },
      {
        id: 'l4-l2-passed',
        label: l2Stale
          ? 'Уровень 2 изменился — пройти его до финиша заново'
          : 'Пройти Уровень 2 до финиша',
        done: l2Passed,
      },
      {
        id: 'l4-full-run-verified',
        label: 'Проверить всё приключение от начала до конца',
        done: fullRunVerified,
      },
    ];
    const missing = items.filter((i) => !i.done).map((i) => i.label);
    return {
      canAdvance: allScreensChecked && quizPassed && l1Passed && l2Passed && fullRunVerified,
      missingItems: missing,
      checklistItems: items,
    };
  }

  if (step.interactionType === 'lesson4-boss-level') {
    const hasL3 = (project.runnerGame.levels || []).length >= 3;
    const l3Passed = isLevelMarkedPassed(getLesson4State(project).level3Test);
    return {
      canAdvance: true,
      missingItems: [],
      checklistItems: [
        {
          id: 'l4-boss-optional',
          label: hasL3
            ? l3Passed
              ? 'Уровень 3 с боссом создан и пройден (+5 киберонов)'
              : 'Уровень 3 создан — отметь пройденным для бонуса +5 киберонов'
            : 'Дополнительный шаг — можно создать Уровень 3 (+5) или пропустить',
          done: hasL3 || Boolean(getLesson4State(project).level3Skipped),
        },
      ],
    };
  }

  if (step.interactionType === 'lesson4-sound') {
    const l4 = getLesson4State(project);
    return {
      canAdvance: true,
      missingItems: [],
      checklistItems: [
        {
          id: 'l4-sound-ok',
          label: 'Музыка, озвучка (доп.) и звуковые эффекты проверены',
          done: Boolean(l4.soundReviewed || project.runnerGame.audio?.menuMusicId),
        },
      ],
    };
  }

  if (step.interactionType === 'lesson4-poster') {
    const l4 = getLesson4State(project);
    const hasPoster = Boolean(project.runnerGame.poster?.savedAssetId || l4.posterCompletedAt);
    return {
      canAdvance: hasPoster,
      missingItems: hasPoster
        ? []
        : ['Собери промпт и загрузи PNG-афишу своей игры'],
      checklistItems: [
        {
          id: 'l4-poster-uploaded',
          label: 'Афиша игры (PNG) загружена',
          done: hasPoster,
        },
      ],
    };
  }

  if (step.interactionType === 'lesson4-designer-questions') {
    const l4 = getLesson4State(project);
    const summary = evaluateLesson4DesignerAnswers(l4);
    const missing: string[] = [];
    if (!summary.miniQ1Correct || !summary.miniQ2Correct) {
      missing.push('Ответь на оба мини-вопроса разминки');
    }
    if (summary.writtenCompleted < summary.writtenTotal) {
      missing.push(`Ответь на вопросы геймдизайнера (${summary.writtenCompleted} из ${summary.writtenTotal})`);
    }
    return {
      canAdvance: summary.allComplete,
      missingItems: missing,
      checklistItems: [
        {
          id: 'l4-designer-mini',
          label: 'Мини-вопросы геймдизайнера (2/2)',
          done: summary.miniQ1Correct && summary.miniQ2Correct,
        },
        {
          id: 'l4-designer-written',
          label: `Вопросы с картинками (${summary.writtenCompleted}/${summary.writtenTotal})`,
          done: summary.writtenCompleted === summary.writtenTotal,
        },
      ],
    };
  }

  if (step.interactionType === 'lesson4-peer-playtest') {
    const l4 = getLesson4State(project);
    const summary = evaluateLesson4PeerPlaytests(l4);
    return {
      canAdvance: summary.hasAtLeastOne,
      missingItems: summary.hasAtLeastOne
        ? []
        : ['Добавь хотя бы 1 отзыв друга (имя и фамилия, комментарий и эмоция)'],
      checklistItems: [
        {
          id: 'l4-peer-one',
          label: `Отзывы друзей (${summary.validEntries})`,
          done: summary.hasAtLeastOne,
        },
      ],
    };
  }

  if (step.interactionType === 'lesson4-knowledge') {
    const l4 = getLesson4State(project);
    const summary = evaluateLesson4KnowledgeSummary(l4);
    return {
      canAdvance: summary.allSolved,
      missingItems: summary.allSolved
        ? []
        : [`Пройди оставшиеся испытания Марка (${summary.completed} из ${summary.total})`],
      checklistItems: [
        {
          id: 'l4-knowledge-all',
          label: `Пройдены игровые испытания Марка (${summary.completed}/${summary.total})`,
          done: summary.allSolved,
        },
      ],
    };
  }

  if (step.interactionType === 'lesson4-release') {
    const l4 = getLesson4State(project);
    const precheck = runLesson4PreReleaseCheck(project);
    const hasExport = Boolean(
      project.lastHtmlExportAt || l4.htmlPreviewChecked || l4.galleryExportedAt,
    );
    const items: DirectorChecklistItem[] = [
      {
        id: 'l4-release-check',
        label: 'Обязательные пункты проверки готовы',
        done: precheck.allRequiredOk,
      },
      {
        id: 'l4-release-html',
        label: 'Финальная HTML-игра или пакет для галереи скачаны',
        done: hasExport,
      },
      {
        id: 'l4-reward-done',
        label: 'Награда киберонами получена (до 20)',
        done: Boolean(l4.completedAt || l4.rewardClaimedAt),
      },
    ];
    const missing: string[] = [];
    if (!precheck.allRequiredOk) {
      missing.push(...precheck.blockingErrors.map((e) => `${e.label}: ${e.detail}`));
    }
    if (!hasExport) {
      missing.push('Скачай HTML-игру или пакет для галереи школы');
    }
    return {
      canAdvance: precheck.allRequiredOk && hasExport,
      missingItems: missing,
      checklistItems: items,
    };
  }

  if (step.interactionType === 'lesson4-reflection') {
    const l4 = getLesson4State(project);
    return {
      canAdvance: true,
      missingItems: [],
      checklistItems: [
        {
          id: 'l4-reward-done',
          label: 'Урок 4 завершён и награда получена',
          done: Boolean(l4.completedAt || l4.rewardClaimedAt),
        },
      ],
    };
  }

  if (step.interactionType === 'intro') {
    return {
      canAdvance: true,
      missingItems: [],
      checklistItems: [
        {
          id: 'intro-read',
          label: 'Изучить план урока и нажать кнопку принятия заказа',
          done: stepState?.status === 'self_checked' || stepState?.status === 'approved',
        },
      ],
    };
  }

  if (step.interactionType === 'sort') {
    const isDone =
      stepState?.status === 'self_checked' ||
      stepState?.status === 'approved';
    return {
      canAdvance: isDone,
      missingItems: isDone ? [] : ['Разложи все карточки по ролям'],
      checklistItems: [
        {
          id: 'sort-all',
          label: 'Все карточки ролей правильно распределены',
          done: isDone,
        },
      ],
    };
  }

  if (step.interactionType === 'quiz') {
    const isDone =
      stepState?.status === 'self_checked' ||
      stepState?.status === 'approved';
    return {
      canAdvance: isDone,
      missingItems: isDone ? [] : ['Ответь правильно на все вопросы детектива'],
      checklistItems: [
        {
          id: 'quiz-all',
          label: 'Найдены правильные ответы на все вопросы',
          done: isDone,
        },
      ],
    };
  }

  if (step.interactionType === 'visual-theme-pick') {
    const chosen = Boolean(
      project.gameBrief.world.trim().length >= 2 &&
        (stepState?.interactionData?.worldPicked ||
          project.gameBrief.isCustomWorld),
    );
    return {
      canAdvance: chosen,
      missingItems: chosen ? [] : ['Выбери один из миров или впиши свой вариант'],
      checklistItems: [
        {
          id: 'world-pick',
          label: 'Выбран игровой мир (готовый или свой вариант)',
          done: chosen,
        },
      ],
    };
  }

  if (step.interactionType === 'brief-form') {
    const validation = validateFullGameBrief(project);
    const items: DirectorChecklistItem[] = [
      {
        id: 'brief-style',
        label: 'Стиль и атмосфера игры (Вкладка 1)',
        done: validation.tab1.isValid,
      },
      {
        id: 'brief-hero',
        label: 'Внешность героя и мир (Вкладка 2)',
        done: validation.tab2.isValid,
      },
      {
        id: 'brief-title',
        label: 'Цель, предметы, финал и название (Вкладка 3)',
        done: validation.tab3.isValid,
      },
    ];
    return {
      canAdvance: validation.isValid,
      missingItems: validation.missingItems,
      checklistItems: items,
    };
  }

  if (step.interactionType === 'start-screen-pipeline') {
    const evalRes = evaluateStartScreenPipelineStages(project);
    return {
      canAdvance: evalRes.canAdvance,
      missingItems: evalRes.missingItems,
      checklistItems: evalRes.checklistItems,
    };
  }

  if (step.interactionType === 'prompt-builder') {
    const isHeroPoseWorkshop = step.content?.defaultTarget === 'character';
    if (isHeroPoseWorkshop) {
      const readiness = evaluateCharacterPosesReadiness(project, stepState);
      return {
        canAdvance: readiness.canAdvance,
        missingItems: readiness.missingItems,
        checklistItems: readiness.checklistItems,
      };
    }

    const promptCopied = Boolean(stepState?.interactionData?.promptCopied);
    const hasSavedPrompt = project.prompts.some((p) => p.missionId === mission.id);
    const done = promptCopied || hasSavedPrompt;
    return {
      canAdvance: done,
      missingItems: done ? [] : ['Собери и скопируй или сохрани промпт в проект'],
      checklistItems: [
        {
          id: 'prompt-done',
          label: 'Промпт подготовлен и сохранён',
          done,
        },
      ],
    };
  }

  if (step.interactionType === 'character-pose-step') {
    const readiness = evaluateCharacterPosesReadiness(project, stepState);
    return {
      canAdvance: readiness.canAdvance,
      missingItems: readiness.missingItems,
      checklistItems: readiness.checklistItems,
    };
  }

  if (step.interactionType === 'game-rules') {
    const rules = project.runnerGame.gameRules;
    const primaryType = rules?.primaryGoal?.type || rules?.goalTemplateId;
    const hasGoal = Boolean(primaryType && primaryType !== 'custom');
    const rulesConfirmed = Boolean(stepState?.interactionData?.rulesConfirmed);
    const items: DirectorChecklistItem[] = [
      { id: 'rules-goal', label: 'Выбрана главная цель прохождения уровня', done: hasGoal },
      {
        id: 'rules-confirm',
        label: 'Правила и цели настроены или явно подтверждены',
        done: rulesConfirmed,
      },
    ];
    const missing = items.filter((i) => !i.done).map((i) => i.label);
    return {
      canAdvance: missing.length === 0,
      missingItems: missing,
      checklistItems: items,
    };
  }

  if (step.interactionType === 'sound-setup') {
    const soundConfigured = Boolean(stepState?.interactionData?.soundConfigured);
    return {
      canAdvance: soundConfigured,
      missingItems: soundConfigured
        ? []
        : ['Прослушай/выбери музыку или подтверди текущие настройки звука'],
      checklistItems: [
        {
          id: 'sound-done',
          label: 'Музыка и звуковые эффекты настроены и проверены',
          done: soundConfigured,
        },
      ],
    };
  }

  if (step.interactionType === 'code-lab-step') {
    const visited = Boolean(stepState?.interactionData?.codeLabVisited);
    return {
      canAdvance: visited,
      missingItems: visited ? [] : ['Открой Code Lab и изучи параметры игры'],
      checklistItems: [
        {
          id: 'codelab-done',
          label: 'Code Lab и структура конфигурации изучены',
          done: visited,
        },
      ],
    };
  }

  if (step.interactionType === 'builder-action') {
    const builderSection = step.content.builderSection as string | undefined;

    if (builderSection === 'obstacles') {
      const lvl1 = project.runnerGame.levels[0];
      const hasObs = Boolean(
        lvl1 &&
          (lvl1.obstacleRefs.length >= 1 ||
            Boolean(lvl1.tilemap?.cells?.some((c) => c.kind === 'hazard'))),
      );
      const hasCol = Boolean(
        lvl1 &&
          (lvl1.collectibleRefs.length >= 1 ||
            Boolean(lvl1.tilemap?.cells?.some((c) => c.kind === 'collectible'))),
      );
      const tested =
        Boolean(stepState?.interactionData?.level1Tested) ||
        manualChecked.includes('Пройден тестовый забег по Уровню 1');
      const items: DirectorChecklistItem[] = [
        {
          id: 'Подключено хотя бы 1 препятствие',
          label: 'Подключено хотя бы 1 препятствие',
          done: hasObs,
        },
        {
          id: 'Подключён хотя бы 1 собираемый предмет',
          label: 'Подключён хотя бы 1 собираемый предмет',
          done: hasCol,
        },
        {
          id: 'Пройден тестовый забег по Уровню 1',
          label: 'Пройден тестовый забег по Уровню 1',
          done: tested,
          manual: true,
        },
      ];
      const missing = items.filter((i) => !i.done).map((i) => i.label);
      return {
        canAdvance: missing.length === 0,
        missingItems: missing,
        checklistItems: items,
      };
    }

    if (builderSection === 'levels') {
      const levels = project.runnerGame.levels;
      const hasThreeLevels = levels.length >= 3;
      const distinctBgs = new Set(levels.map((l) => l.backgroundRef)).size;
      const distinctObs = new Set(levels.map((l) => l.obstacleRefs.join(','))).size;
      const hasVariety = hasThreeLevels && (distinctBgs >= 2 || distinctObs >= 2);
      const configured =
        Boolean(stepState?.interactionData?.levelsConfigured) ||
        manualChecked.includes('Настроены скорость, высота прыжка и плотность');
      const items: DirectorChecklistItem[] = [
        {
          id: 'В игре есть минимум 3 уровня',
          label: 'В игре есть минимум 3 уровня',
          done: hasThreeLevels,
        },
        {
          id: 'У уровней выбраны разные фоны и/или препятствия',
          label: 'У уровней выбраны разные фоны и/или препятствия',
          done: hasVariety,
        },
        {
          id: 'Настроены скорость, высота прыжка и плотность',
          label: 'Настроены скорость, высота прыжка и плотность',
          done: configured,
          manual: true,
        },
      ];
      const missing = items.filter((i) => !i.done).map((i) => i.label);
      return {
        canAdvance: missing.length === 0,
        missingItems: missing,
        checklistItems: items,
      };
    }
  }

  if (step.interactionType === 'builder-action' || step.interactionType === 'self-check') {
    const cl = step.checklist ?? (step.content.checklist as string[] | undefined) ?? [];
    const needsPlaytestNote =
      step.interactionType === 'self-check' && step.content.mode === 'playtest-feedback';
    const hasPlaytestNote = project.reflections.some((r) => Boolean(r.playtesterNote?.trim()));
    if (cl.length > 0 || needsPlaytestNote) {
      const items: DirectorChecklistItem[] = cl.map((label) => ({
        id: label,
        label,
        done: manualChecked.includes(label),
        manual: true,
      }));
      if (needsPlaytestNote) {
        items.push({
          id: 'playtest-note-saved',
          label: 'Сохранён хотя бы один отзыв о тесте игры',
          done: hasPlaytestNote,
        });
      }
      const missing = items.filter((i) => !i.done).map((i) => i.label);
      return {
        canAdvance: missing.length === 0,
        missingItems: missing,
        checklistItems: items,
      };
    }
  }

  if (step.interactionType === 'poster-step') {
    const done = Boolean(project.runnerGame.poster.savedAssetId);
    return {
      canAdvance: done,
      missingItems: done ? [] : ['Сохрани афишу игры в Poster Builder'],
      checklistItems: [
        { id: 'poster-saved', label: 'Создана и сохранена афиша игры (PNG)', done },
      ],
    };
  }

  if (step.interactionType === 'save-checkpoint') {
    const hasHtml = Boolean(project.lastHtmlExportAt);
    const hasZip = Boolean(project.lastZipExportAt);
    const items: DirectorChecklistItem[] = [
      { id: 'exp-html', label: 'Скачан автономный HTML-файл игры', done: hasHtml },
      { id: 'exp-zip', label: 'Скачан резервный ZIP-архив проекта', done: hasZip },
    ];
    const missing = items.filter((i) => !i.done).map((i) => i.label);
    return {
      canAdvance: missing.length === 0,
      missingItems: missing,
      checklistItems: items,
    };
  }

  if (step.interactionType === 'mentor-review') {
    const approved = stepState?.status === 'approved';
    const criteria = (step.content.criteria as string[] | undefined) ?? [];
    return {
      canAdvance: approved,
      missingItems: approved ? [] : ['Пройди приёмку наставника'],
      checklistItems: criteria.map((c, idx) => ({
        id: `crit-${idx}`,
        label: c,
        done: approved,
      })),
    };
  }

  return {
    canAdvance: true,
    missingItems: [],
    checklistItems: [],
  };
}
