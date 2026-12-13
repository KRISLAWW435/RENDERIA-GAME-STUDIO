import type {
  DesignerReflectionEntry,
  DesignerReflectionFormat,
  DesignerReflectionTrigger,
} from '../types/project';

export interface DesignerReflectionOption {
  id: string;
  label: string;
}

export interface DesignerReflectionPrompt {
  id: string;
  trigger: DesignerReflectionTrigger;
  format: DesignerReflectionFormat;
  badge: string;
  question: string;
  placeholder?: string;
  whyPlaceholder?: string;
  options?: DesignerReflectionOption[];
}

export const LESSON3_DESIGNER_PROMPTS: Record<
  DesignerReflectionTrigger,
  DesignerReflectionPrompt
> = {
  mission_configured: {
    id: 'l3-ref-mission-configured',
    trigger: 'mission_configured',
    format: 'single-choice',
    badge: 'Мысль геймдизайнера · Цель миссии',
    question: 'Почему для этого уровня ты выбрал именно такую миссию?',
    options: [
      { id: 'explore', label: 'Хочу, чтобы игрок исследовал весь уровень' },
      { id: 'action', label: 'Хочу больше сражений с врагами и риска' },
      { id: 'speed', label: 'Хочу азарта и гонки со временем' },
      { id: 'balance', label: 'Хочу гармонично объединить несколько задач' },
    ],
  },
  objects_placed: {
    id: 'l3-ref-objects-placed',
    trigger: 'objects_placed',
    format: 'choice-with-why',
    badge: 'Мысль геймдизайнера · Расстановка',
    question: 'Как игроку лучше находить важные предметы или врагов для твоей миссии?',
    whyPlaceholder: 'Почему ты так думаешь? Напиши пару слов...',
    options: [
      { id: 'main_path', label: 'Прямо на основном пути, чтобы не потеряться' },
      { id: 'side_platforms', label: 'На верхних или тайных платформах как награда' },
      { id: 'near_checkpoints', label: 'Чередовать риск и отдых возле чекпоинтов' },
    ],
  },
  first_playtest: {
    id: 'l3-ref-first-playtest',
    trigger: 'first_playtest',
    format: 'single-choice',
    badge: 'Мысль геймдизайнера · Тест игры',
    question: 'Что было самым понятным или сложным при первом прохождении твоего уровня?',
    options: [
      { id: 'clear_goal', label: 'Сразу понятно, что нужно делать для победы' },
      { id: 'hard_jumps', label: 'Прыжки или враги оказались сложнее, чем казалось' },
      { id: 'missing_hints', label: 'Игроку не хватает подсказок на длинном пути' },
      { id: 'need_balance', label: 'Хочется подправить число предметов или врагов' },
    ],
  },
  level_completed: {
    id: 'l3-ref-level-completed',
    trigger: 'level_completed',
    format: 'short-text',
    badge: 'Мысль геймдизайнера · Итог уровня',
    question:
      'Если бы твой друг впервые открыл этот уровень, какая одна фишка запомнится ему больше всего?',
    placeholder: 'Например: бой с боссом у самого портала или поиск ключа на высокой платформе...',
  },
};

export function generateMarkReflectionFeedback(params: {
  trigger: DesignerReflectionTrigger;
  selectedOptionId?: string;
  selectedOptionLabel?: string;
  answerText?: string;
  missionSummary?: string;
}): string {
  const { trigger, selectedOptionId, answerText = '', missionSummary = '' } = params;
  const trimmed = answerText.trim();
  const lower = trimmed.toLowerCase();

  if (trigger === 'mission_configured') {
    if (selectedOptionId === 'explore') {
      return 'Классная дизайнерская мысль! Когда цель ведёт игрока через всю карту, даже дальние платформы получают смысл — главное, не забудь поставить туда ориентиры или декор.';
    }
    if (selectedOptionId === 'action') {
      return 'Крутой подход! Боевые задания делают уровень напряжённым — во время теста проверь, чтобы у героя всегда было место для разгона и уворота.';
    }
    if (selectedOptionId === 'speed') {
      return 'Отличное решение! Таймер сразу добавляет драйва — обязательно пройди уровень сам и проверь, что времени хватает с небольшим запасом.';
    }
    return `Здорово! Комбинированная миссия${missionSummary ? ` («${missionSummary}»)` : ''} делает уровень по-настоящему авторским — игроку будет интересно следить сразу за несколькими задачами.`;
  }

  if (trigger === 'objects_placed') {
    const whySuffix =
      trimmed.length >= 4
        ? lower.includes('скуч') || lower.includes('интерес') || lower.includes('наград')
          ? ' И твой аргумент про интерес игрока попадает точно в цель!'
          : lower.includes('чест') || lower.includes('понят') || lower.includes('видн')
            ? ' То, что ты думаешь о честности и понятности для игрока — знак настоящего геймдизайнера!'
            : ` Отличное пояснение: «${trimmed}» — именно так рождается продуманный левел-дизайн.`
        : '';

    if (selectedOptionId === 'main_path') {
      return `Отличный выбор для понятного старта: игрок сразу считывает главную задачу и не путается.${whySuffix}`;
    }
    if (selectedOptionId === 'side_platforms') {
      return `Супер! Размещать ключевые находки на высоких платформах — классный способ поощрить тех, кто любит прыгать и исследовать.${whySuffix}`;
    }
    return `Очень мудрое решение! Чекпоинты после трудных участков дают игроку чувство безопасности и желание пробовать дальше.${whySuffix}`;
  }

  if (trigger === 'first_playtest') {
    if (selectedOptionId === 'clear_goal') {
      return 'Это одна из лучших похвал игре! Если после первых секунд теста сразу ясно, что делать — экран миссии и HUD сработали на 100%.';
    }
    if (selectedOptionId === 'hard_jumps') {
      return 'Заметить сложность на собственном тесте — суперполезно! Часто достаточно сдвинуть одну платформу на клетку ближе или добавить чекпоинт.';
    }
    if (selectedOptionId === 'missing_hints') {
      return 'Точное наблюдение! Попробуй добавить указатель, монетки-подсказки вдоль прыжка или расставить ориентиры к цели.';
    }
    return 'Настройка баланса — любимый этап всех разработчиков. Маленькая правка количества врагов или предметов часто делает уровень вдвое приятнее!';
  }

  // level_completed (short-text)
  if (lower.includes('босс')) {
    return `Супер! Финальная схватка с боссом — это яркая кульминация уровня, которую игроки запоминают надолго. («${trimmed}»)`;
  }
  if (lower.includes('ключ') || lower.includes('портал') || lower.includes('тайм') || lower.includes('секрет')) {
    return `Отличная изюминка! Особое условие открытия портала превращает финал в настоящее приключение. («${trimmed}»)`;
  }
  if (lower.includes('враг') || lower.includes('монстр') || lower.includes('битв')) {
    return `Круто! Динамичные схватки с врагами дают игроку настоящий азарт и ощущение победы. («${trimmed}»)`;
  }
  if (lower.includes('платформ') || lower.includes('прыж') || lower.includes('путь') || lower.includes('чекпоинт')) {
    return `Здорово, что ты выделил именно ритм маршрута и платформ — хороший платформинг держится именно на нём! («${trimmed}»)`;
  }
  return `Классная авторская идея! То, что ты сам видишь главную фишку своего уровня («${trimmed}»), поможет тебе делать следующие игры ещё круче.`;
}

export function upsertDesignerReflection(
  existing: DesignerReflectionEntry[] | undefined,
  nextEntry: DesignerReflectionEntry,
): DesignerReflectionEntry[] {
  const list = Array.isArray(existing) ? existing : [];
  const idx = list.findIndex((item) => item.trigger === nextEntry.trigger);
  if (idx >= 0) {
    const copy = [...list];
    copy[idx] = nextEntry;
    return copy;
  }
  return [...list, nextEntry];
}
