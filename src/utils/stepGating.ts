import { createDefaultStartScreenPipeline } from '../storage/projectFactory';
import type { MissionConfig, MissionStepConfig, Project } from '../types/project';
import type { DirectorChecklistItem } from '../components/director/DirectorPanel';

export interface StepRequirementEvaluation {
  canAdvance: boolean;
  missingItems: string[];
  checklistItems: DirectorChecklistItem[];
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
    const b = project.gameBrief;
    const hasMood =
      (b.moodPalette || '').trim().length >= 2 || (b.genre || '').trim().length >= 2;
    const items: DirectorChecklistItem[] = [
      {
        id: 'brief-style',
        label: 'Выбран стиль и атмосфера игры',
        done: b.visualStyle.trim().length >= 2 && hasMood,
      },
      {
        id: 'brief-hero',
        label: 'Описан главный герой',
        done:
          b.hero.trim().length >= 2 ||
          Boolean(b.heroAppearance?.creatureType?.trim()),
      },
      {
        id: 'brief-title',
        label: 'Придумано название, цель и сокровища',
        done: b.title.trim().length >= 2 && b.goal.trim().length >= 2 && b.item.trim().length >= 2,
      },
    ];
    const missing = items.filter((i) => !i.done).map((i) => i.label);
    return {
      canAdvance: missing.length === 0,
      missingItems: missing,
      checklistItems: items,
    };
  }

  if (step.interactionType === 'start-screen-pipeline') {
    const p = project.startScreenPipeline || createDefaultStartScreenPipeline();
    const items: DirectorChecklistItem[] = [
      {
        id: 'pipe-comp',
        label: '1. Изучен урок композиции и выбрана схема экрана',
        done: Boolean(p.compositionChosen && (p.compositionQuizPassed ?? false)),
      },
      { id: 'pipe-bg', label: '2. Фон добавлен и технически проверен', done: p.backgroundReady },
      { id: 'pipe-hero', label: '3. Герой добавлен (прозрачный PNG)', done: p.heroReady },
      { id: 'pipe-text', label: '4–5. Настроены заголовок и кнопка старта', done: p.titleEdited && p.buttonEdited },
      {
        id: 'pipe-play',
        label: '6. Игра собрана с Мишей и запущена по кнопке',
        done: Boolean(p.mishaBuildDone && p.previewTested),
      },
    ];
    const missing = items.filter((i) => !i.done).map((i) => i.label);
    return {
      canAdvance: missing.length === 0,
      missingItems: missing,
      checklistItems: items,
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
    const items: DirectorChecklistItem[] = [
      { id: 'rules-goal', label: 'Выбрана главная цель прохождения уровня', done: hasGoal && customOk },
      { id: 'rules-bonus', label: 'Настроены бонусы или таймер уровня', done: Boolean(rules) },
    ];
    const missing = items.filter((i) => !i.done).map((i) => i.label);
    return {
      canAdvance: missing.length === 0,
      missingItems: missing,
      checklistItems: items,
    };
  }

  if (step.interactionType === 'builder-action' || step.interactionType === 'self-check') {
    const cl = step.checklist ?? (step.content.checklist as string[] | undefined) ?? [];
    if (cl.length > 0) {
      const items: DirectorChecklistItem[] = cl.map((label) => ({
        id: label,
        label,
        done: manualChecked.includes(label),
        manual: true,
      }));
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
