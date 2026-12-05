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

export function hasSavedVideoRunAnimation(project: Project): boolean {
  const char = project.runnerGame.character;
  const runFrames = char.runFrames || [];
  if (runFrames.length < 2 || char.runVideoMeta?.source !== 'video') {
    return false;
  }
  const runAMeta = char.poseWorkflow?.runA;
  const runBMeta = char.poseWorkflow?.runB;
  const hasBadError = runAMeta?.status === 'error' || runBMeta?.status === 'error';
  return !hasBadError;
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

  if (videoRunReady) {
    return {
      canAdvance: true,
      readyCount: requiredSlots.length,
      requiredCount: requiredSlots.length,
      requiredSlots,
      slotReady: {
        idle: Boolean(poses.idle) || slotReady.idle || true,
        runA: true,
        runB: true,
        jump: slotReady.jump || true,
        fall: slotReady.fall,
      },
      missingItems: [],
      checklistItems: [
        {
          id: 'video-run-saved',
          label: `Анимация бега из видео сохранена (${character.runFrames?.length || 0} кадров)`,
          done: true,
        },
        {
          id: 'hero-idle-linked',
          label: 'Герой подключён к игровому движку',
          done: Boolean(poses.idle || character.runFrames?.[0]),
        },
      ],
    };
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
          label: 'Выбран способ оживления героя',
          done: methodPicked,
        },
      ],
    };
  }

  if (step.id === 'm2-s2-video-prompt') {
    if (isManualMethod) {
      const readiness = evaluateCharacterPosesReadiness(project, stepState);
      const manualContinued = Boolean(stepState?.interactionData?.videoPromptReviewed);
      const done = readiness.canAdvance || manualContinued;
      return {
        canAdvance: done,
        missingItems: done
          ? []
          : ['Загрузи готовые кадры PNG или нажми «Продолжить к проверке»'],
        checklistItems: [
          {
            id: 'manual-frames-or-next',
            label: 'Подготовлены кадры или выбран переход к следующему шагу',
            done,
          },
        ],
      };
    }

    const promptCopied = Boolean(stepState?.interactionData?.promptCopied);
    const promptReviewed = Boolean(stepState?.interactionData?.videoPromptReviewed);
    const hasVideoAsset = project.assets.some((a) => a.purpose === 'video');
    const done = promptCopied || promptReviewed || hasVideoAsset || hasSavedVideoRunAnimation(project);
    return {
      canAdvance: done,
      missingItems: done
        ? []
        : ['Скопируй промпт для видео или нажми «Перейти к загрузке видео»'],
      checklistItems: [
        {
          id: 'm2-video-prompt-ready',
          label: 'Промпт для видео бега подготовлен / открыт генератор',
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
            label: 'Выбран режим готовых PNG-кадров (шаг обрезки видео пропущен)',
            done: true,
          },
        ],
      };
    }
    const extracted = Boolean(stepState?.interactionData?.framesExtracted);
    const hasSavedVideo = hasSavedVideoRunAnimation(project);
    const done = extracted || hasSavedVideo;
    return {
      canAdvance: done,
      missingItems: done
        ? []
        : ['Загрузи видео, настрой границы обрезки и нажми «Извлечь кадры»'],
      checklistItems: [
        {
          id: 'm2-video-uploaded-extracted',
          label: 'Видео загружено, обрезано и извлечены кадры бега',
          done,
        },
      ],
    };
  }

  if (step.id === 'm2-s4-frames') {
    if (isManualMethod) {
      const readiness = evaluateCharacterPosesReadiness(project, stepState);
      return {
        canAdvance: readiness.canAdvance,
        missingItems: readiness.missingItems,
        checklistItems: readiness.checklistItems,
      };
    }
    const deletedSlotsCount = Number(stepState?.interactionData?.deletedFrameSlotsCount ?? 0);
    const hasBlockedFrame = Boolean(stepState?.interactionData?.hasBlockedFrame);
    const framesReadyFlag = Boolean(stepState?.interactionData?.framesReady);
    const savedReady =
      hasSavedVideoRunAnimation(project) &&
      (project.runnerGame.character.runFrames?.length ?? 0) >= 6 &&
      deletedSlotsCount === 0 &&
      !hasBlockedFrame;
    const done = (framesReadyFlag || savedReady) && deletedSlotsCount === 0 && !hasBlockedFrame;
    return {
      canAdvance: done,
      missingItems:
        deletedSlotsCount > 0
          ? [`Удалил кадр — выбери замену или нажми «Отменить удаление» (не хватает: ${deletedSlotsCount})`]
          : hasBlockedFrame
            ? ['Один из кадров повреждён или на непрозрачном фоне — замени его']
            : done
              ? []
              : ['Проверь все 6 чистых кадров бега (при необходимости замени или переизвлеки)'],
      checklistItems: [
        {
          id: 'm2-frames-six-clean',
          label: 'Все 6 кадров бега чистые, без фона и готовы к анимации',
          done,
        },
      ],
    };
  }

  if (step.id === 'm2-s5-motion-check') {
    const readiness = evaluateCharacterPosesReadiness(project, stepState);
    return {
      canAdvance: readiness.canAdvance,
      missingItems: readiness.canAdvance
        ? []
        : ['Нажми «Сохранить анимацию героя», чтобы подключить кадры бега к игре'],
      checklistItems: readiness.canAdvance
        ? readiness.checklistItems
        : [
            {
              id: 'm2-save-run-engine',
              label: 'Анимация проверена в плеере и сохранена в проект',
              done: false,
            },
          ],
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
