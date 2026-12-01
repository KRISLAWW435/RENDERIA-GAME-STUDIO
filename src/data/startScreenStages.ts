import type { DirectorChecklistItem } from '../components/director/DirectorPanel';
import { clampNormalizedPos } from '../engine/startScreenLayout';
import { createDefaultStartScreenPipeline } from '../storage/projectFactory';
import type {
  LayoutPresetId,
  MarkEmotion,
  Project,
  StartScreenPipelineState,
  StartScreenStageId,
} from '../types/project';
import { isStudioSplashCompatibleWithHero } from '../utils/heroPromptBuilder';

export interface StartScreenStageMetadata {
  id: StartScreenStageId;
  order: StartScreenStageId;
  shortLabel: string;
  title: string;
  shortDescription: string;
  directorTask: string;
  directorEmotion: MarkEmotion;
  getDirectorMessage: (layoutPreset: LayoutPresetId) => string;
  directorHint: string;
  checklistId: string;
  checklistLabel: string;
}

function getLayoutSpaceHint(layout: LayoutPresetId): string {
  if (layout === 'hero-right') {
    return 'герой стоит справа, поэтому слева должно оставаться свободное пространство для названия и кнопки';
  }
  if (layout === 'hero-left') {
    return 'герой стоит слева, поэтому справа должно оставаться свободное пространство для названия и кнопки';
  }
  if (layout === 'hero-center') {
    return 'герой в центре, поэтому верхняя треть и свободная зона под заголовком должны оставаться открытыми';
  }
  return 'герой внизу, поэтому верхняя область фона должна оставаться спокойной для текста и кнопки';
}

export const START_SCREEN_STAGES: readonly StartScreenStageMetadata[] = [
  {
    id: 1,
    order: 1,
    shortLabel: 'Композиция',
    title: 'Выбери композицию',
    shortDescription: 'Пойми, где будут стоять главный герой, название, подзаголовок и кнопка старта.',
    directorTask: 'Этап 1 · Выбери расположение героя, названия и кнопки',
    directorEmotion: 'explaining',
    getDirectorMessage: () =>
      'Сначала выбери схему экрана: так ты сразу увидишь, где будет герой и где удобно разместить название и кнопку старта!',
    directorHint: 'Выбери одну из 4 карточек сверху — большой макет сразу обновится. Затем ответь на 2 вопроса.',
    checklistId: 'pipe-stage-1-comp',
    checklistLabel: '1. Выбрана композиция и пройдены два вопроса',
  },
  {
    id: 2,
    order: 2,
    shortLabel: 'Фон мира',
    title: 'Подготовь фон игрового мира',
    shortDescription: 'Создай или выбери бесшовный фон 16:9 для игрового уровня (без героя и надписей).',
    directorTask: 'Этап 2 · Подготовь фон игрового мира',
    directorEmotion: 'speaking',
    getDirectorMessage: (layout) =>
      `Отличный выбор! Теперь подготовь фон игрового уровня — по нему побежит герой во время игры. Помни про схему: ${getLayoutSpaceHint(layout)}.`,
    directorHint: 'Скопируй промпт, сгенерируй фон 16:9 без персонажей и загрузи сюда (или выбери готовый фон студии).',
    checklistId: 'pipe-stage-2-bg',
    checklistLabel: '2. Фон игрового мира загружен и проверен',
  },
  {
    id: 3,
    order: 3,
    shortLabel: 'Герой PNG',
    title: 'Подготовь отдельного героя для игры',
    shortDescription: 'Используй образ героя из Game Brief, проверь промпт и загрузи прозрачный PNG.',
    directorTask: 'Этап 3 · Подготовь отдельного героя для игры',
    directorEmotion: 'interested',
    getDirectorMessage: () =>
      'Твой герой уже описан в Game Brief! Используй готовый промпт, создай картинку 3:4 на белом фоне, убери фон через PhotoRoom и загрузи прозрачный PNG.',
    directorHint: 'Если нужно поменять внешность героя, нажми «Изменить героя в паспорте игры» — Game Brief откроется на вкладке героя.',
    checklistId: 'pipe-stage-3-hero',
    checklistLabel: '3. Спрайт героя загружен (прозрачный PNG)',
  },
  {
    id: 4,
    order: 4,
    shortLabel: 'Цельная заставка',
    title: 'Покажи героя внутри его мира',
    shortDescription: 'Выбери на визуальных карточках действие, позу, взгляд, эмоцию и окружение — создай 16:9 сцену.',
    directorTask: 'Этап 4 · Покажи героя внутри его мира',
    directorEmotion: 'interested',
    getDirectorMessage: () =>
      'Создай цельную 16:9-сцену, где твой герой находится внутри игрового мира! Выбери действие, позу, взгляд, эмоцию и окружение на карточках.',
    directorHint: 'Прикрепи прозрачный PNG героя как референс в генераторе и загрузи горизонтальную иллюстрацию 16:9 без встроенного текста.',
    checklistId: 'pipe-stage-4-artwork',
    checklistLabel: '4. Создана и загружена цельная заставка (16:9)',
  },
  {
    id: 5,
    order: 5,
    shortLabel: 'Название и подзаголовок',
    title: 'Сделай название и подзаголовок читаемыми',
    shortDescription: 'Настрой шрифт, цвет, размер, эффект заголовка и независимо подбери вид подзаголовка.',
    directorTask: 'Этап 5 · Сделай название и подзаголовок читаемыми',
    directorEmotion: 'explaining',
    getDirectorMessage: () =>
      'Оформи название и подзаголовок! Подбери кириллический шрифт, эффект и отдельно настрой размер, цвет и отступ подзаголовка.',
    directorHint: 'Размер заголовка и подзаголовка меняются независимо друг от друга — проверь контраст на своей заставке.',
    checklistId: 'pipe-stage-5-typography',
    checklistLabel: '5. Оформлены название (от 2 букв) и подзаголовок',
  },
  {
    id: 6,
    order: 6,
    shortLabel: 'Кнопка старта',
    title: 'Настрой заметную кнопку старта',
    shortDescription: 'Настрой надпись, форму, цвет, размер, эффект и проверь нажатие прямо в редакторе.',
    directorTask: 'Этап 6 · Настрой заметную кнопку старта',
    directorEmotion: 'thinking',
    getDirectorMessage: () =>
      'Настрой заметную кнопку старта! Игрок должен сразу увидеть, куда нажимать. Проверь форму, эффект и состояние при нажатии.',
    directorHint: 'Нажми кнопку в предпросмотре нажатия прямо здесь — она покажет анимацию клика без запуска игры.',
    checklistId: 'pipe-stage-6-button',
    checklistLabel: '6. Настроена и проверена кнопка старта',
  },
  {
    id: 7,
    order: 7,
    shortLabel: 'Расстановка и эффекты',
    title: 'Расставь элементы на холсте и добавь эффекты',
    shortDescription: 'Перетащи заголовок, подзаголовок и кнопку по холсту 16:9 и при желании включи декоративные эффекты.',
    directorTask: 'Этап 7 · Расставь элементы на холсте и настрой эффекты',
    directorEmotion: 'speaking',
    getDirectorMessage: () =>
      'Расставь элементы на холсте! Перетаскивай название, подзаголовок и кнопку мышью, пальцем или стрелками. А ещё можешь по желанию добавить за героем искры, свечение портала или лучи!',
    directorHint: 'Эффекты рисуются строго за текстом и героем. Когда композиция готова, нажми «Подтвердить расположение».',
    checklistId: 'pipe-stage-7-layout',
    checklistLabel: '7. Расставлены и подтверждены элементы на холсте',
  },
  {
    id: 8,
    order: 8,
    shortLabel: 'Проверка и запуск',
    title: 'Проверь заставку и пройди тестовый уровень',
    shortDescription: 'Настрой 1 препятствие, землю и портал для первого уровня, собери проект у Миши и запусти игру во весь экран.',
    directorTask: 'Этап 8 · Проверь заставку и запусти тестовый уровень',
    directorEmotion: 'approved',
    getDirectorMessage: () =>
      'Финальный штрих! Выбери препятствие, поверхность земли и финишный портал для своего первого тестового уровня, нажми «Собрать игру с Мишей» и проверь запуск на полном экране.',
    directorHint: 'Запусти игру по кнопке старта на заставке или открой «Тестировать во весь экран», а затем пройди итоговое поздравление.',
    checklistId: 'pipe-stage-8-launch',
    checklistLabel: '8. Заставка проверена у Миши и игра запущена по кнопке',
  },
] as const;

export interface StartScreenStageEvalResult {
  stage: StartScreenStageMetadata;
  done: boolean;
  unlocked: boolean;
  needsReview: boolean;
}

export interface StartScreenPipelineEvaluation {
  stages: StartScreenStageEvalResult[];
  checklistItems: DirectorChecklistItem[];
  canAdvance: boolean;
  missingItems: string[];
  completedCount: number;
  totalCount: number;
  resolvedActiveStage: StartScreenStageId;
}

export function getStartScreenStageMeta(stageId: number): StartScreenStageMetadata {
  return (
    START_SCREEN_STAGES.find((s) => s.id === stageId) ||
    START_SCREEN_STAGES[0]
  );
}

function isPosInBounds(pos?: { x: number; y: number }): boolean {
  if (!pos) return true;
  if (!Number.isFinite(pos.x) || !Number.isFinite(pos.y)) return false;
  const clamped = clampNormalizedPos(pos);
  return Math.abs(pos.x - clamped.x) <= 0.15 && Math.abs(pos.y - clamped.y) <= 0.15;
}

export function computeStageCompletionMap(
  project: Project,
): Record<StartScreenStageId, boolean> {
  const p: StartScreenPipelineState =
    project.startScreenPipeline || createDefaultStartScreenPipeline();
  const sc = project.runnerGame.startScreen;

  const s1 = Boolean(p.compositionChosen && (p.compositionQuizPassed ?? false));
  const s2 = Boolean(p.backgroundReady && sc.backgroundRef);
  const s3 = Boolean(p.heroReady && project.runnerGame.character.poses.idle);

  const isStudioSplashValid =
    p.artworkMode !== 'studio-preset' || isStudioSplashCompatibleWithHero(project);
  const s4 = Boolean(p.artworkReady && sc.startScreenArtworkRef && isStudioSplashValid);

  const s5 = Boolean(p.titleEdited && sc.title.trim().length >= 2);
  const s6 = Boolean(p.buttonEdited && sc.buttonText.trim().length >= 1);
  const positionsOk =
    isPosInBounds(sc.titlePos) && isPosInBounds(sc.subtitlePos) && isPosInBounds(sc.buttonPos);
  const s7 = Boolean(p.placementReviewed && positionsOk);
  const s8 = Boolean(
    s1 &&
      s2 &&
      s3 &&
      s4 &&
      s5 &&
      s6 &&
      s7 &&
      p.mishaBuildDone &&
      p.previewTested &&
      sc.startScreenArtworkRef,
  );

  return {
    1: s1,
    2: s2,
    3: s3,
    4: s4,
    5: s5,
    6: s6,
    7: s7,
    8: s8,
  };
}

export function resolveDefaultActiveStage(project: Project): StartScreenStageId {
  const p = project.startScreenPipeline;
  const doneMap = computeStageCompletionMap(project);
  if (p?.activeStage && p.activeStage >= 1 && p.activeStage <= 8) {
    return p.activeStage;
  }
  for (const meta of START_SCREEN_STAGES) {
    if (!doneMap[meta.id]) return meta.id;
  }
  return 8;
}

export function evaluateStartScreenPipelineStages(
  project: Project,
): StartScreenPipelineEvaluation {
  const doneMap = computeStageCompletionMap(project);
  const migrated = Boolean(project.startScreenPipeline?.migratedFromSixStage);

  const stages: StartScreenStageEvalResult[] = [];
  let prevChainUnlocked = true;

  for (const meta of START_SCREEN_STAGES) {
    const done = doneMap[meta.id];
    const unlocked: boolean = meta.id === 1 ? true : prevChainUnlocked;
    const needsReview = migrated && (meta.id === 5 || meta.id === 6 || meta.id === 7) && !done;
    stages.push({ stage: meta, done, unlocked, needsReview });
    prevChainUnlocked = unlocked && done;
  }

  const checklistItems: DirectorChecklistItem[] = stages.map(({ stage, done }) => ({
    id: stage.checklistId,
    label: stage.checklistLabel,
    done,
  }));

  const missingItems = checklistItems.filter((item) => !item.done).map((item) => item.label);
  const completedCount = checklistItems.filter((item) => item.done).length;

  return {
    stages,
    checklistItems,
    canAdvance: missingItems.length === 0,
    missingItems,
    completedCount,
    totalCount: START_SCREEN_STAGES.length,
    resolvedActiveStage: resolveDefaultActiveStage(project),
  };
}
