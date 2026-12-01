import type { DirectorChecklistItem } from '../components/director/DirectorPanel';
import { createDefaultStartScreenPipeline } from '../storage/projectFactory';
import type {
  LayoutPresetId,
  MarkEmotion,
  Project,
  StartScreenPipelineState,
  StartScreenStageId,
} from '../types/project';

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
    directorTask: 'Этап 1 · Выбери композицию',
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
    directorTask: 'Этап 2 · Фон игрового мира',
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
    title: 'Подготовь изображение героя',
    shortDescription: 'Используй образ героя из Game Brief, проверь промпт и загрузи прозрачный PNG.',
    directorTask: 'Этап 3 · Изображение героя',
    directorEmotion: 'interested',
    getDirectorMessage: () =>
      'Твой герой уже придуман в Game Brief! Используй готовый промпт, создай картинку 3:4 на белом фоне, убери фон через PhotoRoom и загрузи прозрачный PNG.',
    directorHint: 'Если нужно поменять внешность героя, нажми «Изменить внешность героя» — паспорт игры откроется сразу.',
    checklistId: 'pipe-stage-3-hero',
    checklistLabel: '3. Спрайт героя загружен (прозрачный PNG)',
  },
  {
    id: 4,
    order: 4,
    shortLabel: 'Сцена 16:9',
    title: 'Создай цельную сцену заставки',
    shortDescription: 'Визуально выбери действие, позу, взгляд, эмоцию и окружение — создай 16:9 сцену с героем.',
    directorTask: 'Этап 4 · Цельная сцена заставки',
    directorEmotion: 'interested',
    getDirectorMessage: () =>
      'Создай сцену, в которой твой герой находится внутри игрового мира! Выбери действие, позу и окружение на карточках и прикрепи героя как референс.',
    directorHint: 'Обязательно выбери или опиши свой вариант сюжета и загрузи горизонтальную иллюстрацию 16:9 без встроенного текста.',
    checklistId: 'pipe-stage-4-artwork',
    checklistLabel: '4. Создана и загружена цельная заставка (16:9)',
  },
  {
    id: 5,
    order: 5,
    shortLabel: 'Заголовок',
    title: 'Оформи название и подзаголовок',
    shortDescription: 'Настрой шрифт, цвет, размер, эффект заголовка и независимо подбери вид подзаголовка.',
    directorTask: 'Этап 5 · Оформи название и подзаголовок',
    directorEmotion: 'explaining',
    getDirectorMessage: () =>
      'Оформи название и подзаголовок! Подбери читаемый кириллический шрифт и отдельно настрой размер, цвет и отступ подзаголовка.',
    directorHint: 'Размер заголовка и подзаголовка меняются независимо друг от друга — следи за контрастом на фоне твоей сцены.',
    checklistId: 'pipe-stage-5-typography',
    checklistLabel: '5. Оформлены название (от 2 букв) и подзаголовок',
  },
  {
    id: 6,
    order: 6,
    shortLabel: 'Кнопка старта',
    title: 'Создай кнопку старта',
    shortDescription: 'Сделай заметную кнопку запуска: надпись, форма, цвет, эффект и проверка нажатия.',
    directorTask: 'Этап 6 · Создай заметную кнопку старта',
    directorEmotion: 'thinking',
    getDirectorMessage: () =>
      'Создай заметную кнопку старта! Игрок должен с первой секунды увидеть, куда нажимать, а кнопка не должна закрывать героя.',
    directorHint: 'Проверь форму, цвет, эффект и попробуй состояние нажатия прямо на превью.',
    checklistId: 'pipe-stage-6-button',
    checklistLabel: '6. Создана и оформлена кнопка старта',
  },
  {
    id: 7,
    order: 7,
    shortLabel: 'Расстановка',
    title: 'Расставь элементы на заставке',
    shortDescription: 'Свободно перетащи заголовок, подзаголовок и кнопку мышью или пальцем по холсту 16:9.',
    directorTask: 'Этап 7 · Расположи элементы на заставке',
    directorEmotion: 'speaking',
    getDirectorMessage: () =>
      'Расположи элементы на заставке! Перетаскивай название, подзаголовок и кнопку по холсту, опираясь на линии выравнивания и безопасную зону.',
    directorHint: 'Когда расположение готово и герой не перекрыт, нажми «Подтвердить расположение» или перейди к Мише.',
    checklistId: 'pipe-stage-7-layout',
    checklistLabel: '7. Проверено расположение заголовка, подзаголовка и кнопки',
  },
  {
    id: 8,
    order: 8,
    shortLabel: 'Сборка Миши',
    title: 'Передай проект Мише и проверь игру',
    shortDescription: 'Проверь реальное подключение заставки, собери проект у Миши и запусти игру.',
    directorTask: 'Этап 8 · Проверь заставку и запусти игру',
    directorEmotion: 'approved',
    getDirectorMessage: () =>
      'Проверь заставку и запусти игру! Миша проверит, что изображение заставки реально загрузилось, а после нажатия «Начать игру» откроется уровень с твоим героем.',
    directorHint: 'Нажми «Собрать игру с Мишей», убедись, что на стартовом меню видна твоя сцена, затем нажми «Запустить игру».',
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

export function computeStageCompletionMap(
  project: Project,
): Record<StartScreenStageId, boolean> {
  const p: StartScreenPipelineState =
    project.startScreenPipeline || createDefaultStartScreenPipeline();
  const sc = project.runnerGame.startScreen;

  const s1 = Boolean(p.compositionChosen && (p.compositionQuizPassed ?? false));
  const s2 = Boolean(p.backgroundReady && sc.backgroundRef);
  const s3 = Boolean(p.heroReady && project.runnerGame.character.poses.idle);
  const s4 = Boolean(p.artworkReady && sc.startScreenArtworkRef);
  const s5 = Boolean(p.titleEdited && sc.title.trim().length >= 2);
  const s6 = Boolean(p.buttonEdited && sc.buttonText.trim().length >= 1);
  const s7 = Boolean(p.placementReviewed);
  const s8 = Boolean(
    s4 && p.mishaBuildDone && p.previewTested && sc.startScreenArtworkRef,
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
    const unlocked = meta.id === 1 ? true : prevChainUnlocked;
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
