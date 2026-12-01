import { evaluateStartScreenPipelineStages } from '../data/startScreenStages';
import type { MissionConfig, MissionStepConfig, Project } from '../types/project';
import type { DirectorChecklistItem } from '../components/director/DirectorPanel';
import { validateFullGameBrief } from './gameBriefValidation';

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
    let ready = false;

    if (ref) {
      if (meta) {
        ready =
          meta.status === 'verified' &&
          (!ref.startsWith('blob:') || meta.technicalCheck?.passed !== false);
      } else if (ref.startsWith('blob:')) {
        ready = true;
      } else if (ref.startsWith('preset:char:')) {
        ready = posesConfirmed;
      }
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
          `${POSE_SLOT_TITLE[slot]}: создай или загрузи проверенный PNG (либо выбери готового героя студии)`,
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
    const isHeroPoseWorkshop =
      step.id === 'm2-s2-prompt' || step.content?.defaultTarget === 'character';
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
      const hasObs = Boolean(lvl1 && lvl1.obstacleRefs.length >= 1);
      const hasCol = Boolean(lvl1 && lvl1.collectibleRefs.length >= 1);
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
