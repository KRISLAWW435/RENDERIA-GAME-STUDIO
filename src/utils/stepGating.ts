import { evaluateStartScreenPipelineStages } from '../data/startScreenStages';
import type { MissionConfig, MissionStepConfig, Project } from '../types/project';
import type { DirectorChecklistItem } from '../components/director/DirectorPanel';
import { validateFullGameBrief } from './gameBriefValidation';
import { analyzePlatformerPassability } from './platformerPassability';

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
  if (runFrames.length < 2) {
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
    runFramesCount >= 2 &&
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
  const jumpMethod = methods.jump || metaMap.jump?.animationMethod || 'video';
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
    jumpFramesCount >= 2 &&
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
  const fallVideoReady =
    fallFramesCount >= 2 &&
    metaMap.fall?.confirmedInStage5 !== false &&
    wf?.fall?.status !== 'error';
  const fallBroken =
    wf?.fall?.status === 'error' ||
    wf?.fall?.status === 'needs_bg_removal' ||
    statusMap.fall === 'needs_fix';
  const fallReady = !fallBroken && (fallVideoReady || fallWorkflowReady);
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
      label: 'Ожидание (Idle)',
      status: idleStatus,
      ready: idleReady,
      frameCount: idleFramesCount || (poses.idle ? 1 : 0),
      method: methods.idle || 'manual-png',
      message: idleReady
        ? idleFramesCount > 1
          ? `Сохранён (${idleFramesCount} кадр.)`
          : char.lesson1HeroRef && poses.idle !== char.lesson1HeroRef
            ? 'Сохранён (новая поза)'
            : 'Сохранён (поза из Урока 1)'
        : idleHasAsset
          ? 'Подтверди позу из Урока 1 («Оставить» или «Изменить»)'
          : 'Нужен спокойный кадр героя из Урока 1 или PNG/видео',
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
        : 'Создай и сохрани анимацию бега (через видео или PNG)',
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
        : 'Создай и проверь движение прыжка (Jump)',
    },
    fall: {
      motion: 'fall',
      label: 'Падение (Fall)',
      status: fallStatus,
      ready: fallReady,
      frameCount: fallFramesCount || (poses.fall ? 1 : 0),
      method: fallMethod,
      message: fallReady
        ? `Готово (${fallFramesCount || 1} кадр.)`
        : 'Создай и проверь движение падения (Fall)',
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
    (character.jumpFrames?.length || 0) >= 2 &&
    character.motionVideoMeta?.jump?.confirmedInStage5 !== false;
  const fallVideoReady =
    (character.fallFrames?.length || 0) >= 2 &&
    character.motionVideoMeta?.fall?.confirmedInStage5 !== false;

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
          `${POSE_SLOT_TITLE[slot]}: создай через видео или загрузи проверенный PNG`,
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
  const introMethod =
    (mProg?.steps?.['m2-s1-intro']?.interactionData?.animationMethod as string | undefined) ||
    project.runnerGame.character.runVideoMeta?.animationMethod ||
    'video';
  const isManualMethod = introMethod === 'manual-png';
  const fourMotions = evaluateFourMotionsReadiness(project, stepState);

  if (step.id === 'm2-s1-intro') {
    const hasHero = Boolean(
      project.runnerGame.character.poses.idle ||
        project.runnerGame.character.presetId ||
        project.gameBrief.hero.trim().length >= 2,
    );
    const methodPicked = Boolean(
      mProg?.steps?.['m2-s1-intro']?.interactionData?.animationMethod || hasHero,
    );
    return {
      canAdvance: hasHero && methodPicked,
      missingItems: hasHero
        ? []
        : ['Подготовь героя из Урока 1 или выбери готового героя студии ниже'],
      checklistItems: [
        {
          id: 'm2-hero-present',
          label: 'Подключён герой из Урока 1 (или выбран совместимый герой)',
          done: hasHero,
        },
        {
          id: 'm2-method-picked',
          label: 'Выбран способ создания движений (видео или PNG)',
          done: methodPicked,
        },
      ],
    };
  }

  if (step.id === 'm2-s2-video-prompt') {
    if (isManualMethod) {
      const readiness = evaluateFourMotionsReadiness(project, stepState);
      const manualContinued = Boolean(stepState?.interactionData?.videoPromptReviewed);
      const done = readiness.allReady || manualContinued;
      return {
        canAdvance: done,
        missingItems: done
          ? []
          : ['Загрузи готовые кадры PNG или нажми «Продолжить к проверке»'],
        checklistItems: [
          {
            id: 'manual-frames-or-next',
            label: 'Подготовлены позы или выбран переход к следующему шагу',
            done,
          },
        ],
      };
    }

    const promptCopied = Boolean(stepState?.interactionData?.promptCopied);
    const promptReviewed = Boolean(stepState?.interactionData?.videoPromptReviewed);
    const hasVideoAsset = project.assets.some((a) => a.purpose === 'video');
    const done = promptCopied || promptReviewed || hasVideoAsset || fourMotions.motions.run.ready;
    return {
      canAdvance: done,
      missingItems: done
        ? []
        : ['Скопируй промпт для видео или нажми «Перейти к загрузке видео»'],
      checklistItems: [
        {
          id: 'm2-video-prompt-ready',
          label: 'Промпт для движений подготовлен / открыт генератор',
          done,
        },
      ],
    };
  }

  if (step.id === 'm2-s3-video-trim') {
    if (isManualMethod) {
      return {
        canAdvance: true,
        missingItems: [],
        checklistItems: [
          {
            id: 'm2-manual-trim-skip',
            label: 'Выбран режим готовых PNG-кадров (обрезка видео не требуется)',
            done: true,
          },
        ],
      };
    }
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
        : ['Загрузи видео, настрой границы обрезки и нажми «Подтвердить обрезку и извлечь кадры»'],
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
    if (isManualMethod && fourMotions.allReady) {
      return {
        canAdvance: true,
        missingItems: [],
        checklistItems: fourMotions.checklistItems,
      };
    }
    const deletedSlotsCount = Number(stepState?.interactionData?.deletedFrameSlotsCount ?? 0);
    const hasBlockedFrame = Boolean(stepState?.interactionData?.hasBlockedFrame);
    const framesReadyFlag = Boolean(stepState?.interactionData?.framesReady);
    const savedReady =
      fourMotions.motions.run.ready &&
      deletedSlotsCount === 0 &&
      !hasBlockedFrame;
    const done = ((framesReadyFlag || savedReady) && deletedSlotsCount === 0 && !hasBlockedFrame) || fourMotions.allReady;
    return {
      canAdvance: done,
      missingItems:
        deletedSlotsCount > 0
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

  if (step.id === 'm2-s6-level-build') {
    const lvl1 = project.runnerGame.levels[0];
    const tm = lvl1?.tilemap;
    const solidCount = (tm?.cells || []).filter(
      (c) => (c.kind ?? (c.category === 'decor' ? 'decor' : 'solid')) === 'solid',
    ).length;
    const hasPlatformsOrGround = Boolean(tm && solidCount >= 4 && tm.spawn && tm.portal);
    const testedOrEdited = Boolean(
      stepState?.interactionData?.level1Built ||
        stepState?.interactionData?.level1Tested ||
        manualChecked.includes('Основа уровня построена'),
    );
    const items: DirectorChecklistItem[] = [
      {
        id: 'm2-level-ground',
        label: 'На сетке нарисованы земля, платформы, Старт и Портал',
        done: hasPlatformsOrGround,
      },
      {
        id: 'm2-level-built-confirm',
        label: 'Проверен маршрут прыжков по платформам',
        done: testedOrEdited,
      },
    ];
    const missing = items.filter((i) => !i.done).map((i) => i.label);
    return {
      canAdvance: missing.length === 0,
      missingItems: missing,
      checklistItems: items,
    };
  }

  if (step.id === 'm2-s7-items-hazards') {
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
    const passability = lvl1?.tilemap ? analyzePlatformerPassability(lvl1.tilemap) : null;
    const portalReachable = passability ? passability.status !== 'unpassable' : true;
    const tested =
      Boolean(stepState?.interactionData?.level1Tested) ||
      manualChecked.includes('Путь до портала проходим и проверен в игре');
    const items: DirectorChecklistItem[] = [
      {
        id: 'На уровне есть хотя бы 1 преграда (опасность)',
        label: 'На уровне есть хотя бы 1 преграда (опасность)',
        done: hasObs,
      },
      {
        id: 'На уровне есть хотя бы 1 монета или кристалл',
        label: 'На уровне есть хотя бы 1 монета или кристалл',
        done: hasCol,
      },
      {
        id: 'Финишный портал достижим',
        label: 'Путь до финишного портала проходим',
        done: portalReachable,
      },
      {
        id: 'Путь до портала проходим и проверен в игре',
        label: 'Проверен тестовый забег по уровню в Play Preview',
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

  if (step.id === 'm2-s8-finish-play') {
    const approved = stepState?.status === 'approved';
    const lvl1 = project.runnerGame.levels[0];
    const difficultySet = Boolean(
      stepState?.interactionData?.difficultyConfigured || lvl1?.tilemap?.difficultyPreset,
    );
    const levelVictory = Boolean(stepState?.interactionData?.level1Victory);
    const items: DirectorChecklistItem[] = [
      {
        id: 'm2-s8-difficulty',
        label: 'Выбрана сложность уровня (Лёгкий / Средний / Сложный)',
        done: difficultySet || approved,
      },
      {
        id: 'm2-s8-victory',
        label: 'Уровень пройден героем от старта до финишного портала',
        done: levelVictory || approved,
      },
      {
        id: 'm2-s8-mentor',
        label: 'Получено одобрение наставника (CP03 и ZIP)',
        done: approved,
      },
    ];
    const missing = items.filter((i) => !i.done).map((i) => i.label);
    return {
      canAdvance: approved,
      missingItems: missing,
      checklistItems: items,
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
    const hasGoal = Boolean(primaryType);
    const customNote =
      rules?.primaryGoal?.type === 'custom'
        ? rules.primaryGoal.customNote
        : rules?.customGoalNote;
    const customOk = primaryType !== 'custom' || (customNote?.trim().length ?? 0) >= 2;
    const rulesConfirmed = Boolean(stepState?.interactionData?.rulesConfirmed);
    const items: DirectorChecklistItem[] = [
      { id: 'rules-goal', label: 'Выбрана главная цель прохождения уровня', done: hasGoal && customOk },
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
