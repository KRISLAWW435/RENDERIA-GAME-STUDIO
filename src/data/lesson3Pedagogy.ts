import type { Lesson3QuizAnswerRecord, Lesson3StepFeedbackRecord, Project } from '../types/project';

export interface Lesson3QuizOption {
  id: 'a' | 'b' | 'c';
  label: string;
}

export interface Lesson3TheoryQuestion {
  id: string;
  topicLabel: string;
  lessonRef: string;
  question: string;
  options: Lesson3QuizOption[];
  correctId: 'a' | 'b' | 'c';
  markSuccessText: string;
  markHintText: string;
}

/**
 * Точные теоретические вопросы Шага 1 (проверка по памяти после свёрнутой шпаргалки).
 */
export const LESSON3_TERM_RECALL_QUESTIONS: Lesson3TheoryQuestion[] = [
  {
    id: 'recall_sprite',
    topicLabel: 'Спрайт',
    lessonRef: 'Урок 2 · Повторение',
    question: 'Что такое спрайт в компьютерной игре?',
    options: [
      { id: 'a', label: 'Отдельная картинка героя, предмета или врага без фона' },
      { id: 'b', label: 'Музыкальная дорожка для главного меню' },
      { id: 'c', label: 'Длинная текстовая инструкция к игре' },
    ],
    correctId: 'a',
    markSuccessText:
      'Точно! Спрайт — это готовая картинка объекта или героя без лишнего фона, которую движок ставит в сцену.',
    markHintText:
      'Не совсем так. Подумай о картинке без белого прямоугольника, из которой состоит герой или монетка — это и есть спрайт!',
  },
  {
    id: 'recall_frame',
    topicLabel: 'Кадр анимации',
    lessonRef: 'Урок 2 · Повторение',
    question: 'Что называют кадром анимации?',
    options: [
      { id: 'a', label: 'Название игры на стартовом экране' },
      { id: 'b', label: 'Одну конкретную позу движения: шаг, замах, прыжок или стойку' },
      { id: 'c', label: 'Кнопку паузы в углу экрана' },
    ],
    correctId: 'b',
    markSuccessText:
      'Верно! Каждый кадр анимации — это отдельная поза движения. Чем точнее позы, тем плавнее бег и атака!',
    markHintText:
      'Подсказка от Марка: когда герой шагает или прыгает, мы рисуем каждую его позу отдельно — одна поза = один кадр.',
  },
  {
    id: 'recall_animation',
    topicLabel: 'Анимация',
    lessonRef: 'Урок 2 · Повторение',
    question: 'Как в игре появляется живая анимация персонажа?',
    options: [
      { id: 'a', label: 'Игра меняет цвет фона каждые 10 секунд' },
      { id: 'b', label: 'Герой просто двигается вправо с одной застывшей картинкой' },
      { id: 'c', label: 'Игра очень быстро переключает кадры-позы один за другим' },
    ],
    correctId: 'c',
    markSuccessText:
      'Молодец! Быстрая смена кадров один за другим создаёт иллюзию живого движения — это и есть анимация.',
    markHintText:
      'Одна картинка может двигаться как фигурка на доске, но «оживает» герой только тогда, когда быстро сменяются разные кадры!',
  },
  {
    id: 'recall_hud_interface',
    topicLabel: 'Интерфейс игры',
    lessonRef: 'Уроки 1 и 2 · Интерфейс',
    question: 'Для чего в игре нужен игровой интерфейс (сердечки, очки, таймер) и где он находится?',
    options: [
      {
        id: 'a',
        label: 'По краям экрана — чтобы показывать жизни, счёт и время, не закрывая дорогу герою',
      },
      {
        id: 'b',
        label: 'Посередине экрана вместо платформ и врагов',
      },
      {
        id: 'c',
        label: 'Это только название файла музыки для главного меню',
      },
    ],
    correctId: 'a',
    markSuccessText:
      'Точно! Игровой интерфейс (HUD) всегда держится по краям экрана: игрок видит жизни и очки, а сцена остаётся свободной.',
    markHintText:
      'Подсказка от Марка: посмотри на края игрового экрана — там живут сердечки, монетки и таймер, чтобы подсказывать игроку всё важное!',
  },
];

/**
 * Мини-проверка формата PNG прямо внутри Шага 2 (рядом с инструкцией по удалению фона).
 */
export const LESSON3_PNG_CHECK_QUESTION: Lesson3TheoryQuestion = {
  id: 'png_transparent_check',
  topicLabel: 'Прозрачный PNG',
  lessonRef: 'Шаг 2 · Удаление фона',
  question: 'Какой формат картинки нужно выбрать после удаления фона, чтобы вокруг героя не было белого квадрата?',
  options: [
    { id: 'a', label: 'PNG — он сохраняет прозрачный фон (клеточку)' },
    { id: 'b', label: 'JPG — он всегда оставляет белый прямоугольник' },
    { id: 'c', label: 'MP3 — это формат только для картинок' },
  ],
  correctId: 'a',
  markSuccessText:
    'Верно! Именно формат PNG сохраняет прозрачность вокруг спрайта, поэтому сквозь клеточку виден твой игровой мир.',
  markHintText:
    'Посмотри на примеры выше: JPG закрывает небо белым квадратом, а прозрачную клеточку хранит формат PNG!',
};

/**
 * Разминка геймдизайнера (шаги 2–8): мягкие вопросы между практическими задачами,
 * связывающие Уроки 1 и 2 с новым шагом Урока 3.
 */
export const LESSON3_STEP_WARMUPS: Record<string, Lesson3TheoryQuestion> = {
  'm3-s1-attack': {
    id: 'warmup_attack_ai_png',
    topicLabel: 'Роль геймдизайнера и ИИ',
    lessonRef: 'Уроки 1–3',
    question: 'Когда нейросеть рисует новую позу или снаряд, кто решает, подходит ли картинка игре?',
    options: [
      { id: 'a', label: 'Сама нейросеть — картинку можно загружать даже не глядя' },
      { id: 'b', label: 'Геймдизайнер: ты проверяешь позу, направление, фон и убираешь всё лишнее' },
      { id: 'c', label: 'Звуковой движок игры' },
    ],
    correctId: 'b',
    markSuccessText:
      'Золотое правило разработчика! ИИ — помощник, а главный режиссёр игры — ты. Всегда проверяй результат и прозрачность PNG.',
    markHintText:
      'ИИ может ошибиться с позой или добавить лишний фон. Главный в студии — геймдизайнер, то есть ты!',
  },
  'm3-s2-platform': {
    id: 'warmup_hud_ui',
    topicLabel: 'Интерфейс игры (HUD)',
    lessonRef: 'Из Уроков 1 и 2',
    question: 'Для чего в игре нужен интерфейс (сердечки, очки, таймер) и где он должен находиться?',
    options: [
      { id: 'a', label: 'В центре экрана, чтобы закрывать персонажа' },
      { id: 'b', label: 'По краям экрана — чтобы подсказывать игроку жизни, счёт и время, не мешая игре' },
      { id: 'c', label: 'Только в текстовом блокноте разработчика' },
    ],
    correctId: 'b',
    markSuccessText:
      'Супер! Игровой интерфейс (HUD) держится по краям экрана: игрок сразу видит жизни и очки, а путь по платформам остаётся свободным.',
    markHintText:
      'Подумай: если сердечки и цифры окажутся посередине, игрок не увидит ямы и врагов! Интерфейс всегда живёт по краям.',
  },
  'm3-s3-bonus': {
    id: 'warmup_bonus_readability',
    topicLabel: 'Читаемость бонусов',
    lessonRef: 'Из Урока 1 · Дизайн-детектив',
    question: 'Как игрок сразу понимает на экране, что этот предмет — полезный бонус, а не опасный шип?',
    options: [
      { id: 'a', label: 'По яркому силуэту, понятной форме (звезда, ключ, сердце) и заметному контрасту с фоном' },
      { id: 'b', label: 'Бонус должен быть прозрачным и сливаться с небом' },
      { id: 'c', label: 'Нужно написать рядом целую страницу правил' },
    ],
    correctId: 'a',
    markSuccessText:
      'Точно! Хороший игровой бонус считывается за долю секунды благодаря форме и контрасту с фоном.',
    markHintText:
      'Вспомни Урок 1: важный предмет должен выделяться формой и цветом, чтобы игрок сразу захотел его подобрать.',
  },
  'm3-s4-decor': {
    id: 'warmup_decor_vs_platform',
    topicLabel: 'Слой декора и столкновения',
    lessonRef: 'Уроки 2 и 3',
    question: 'Чем декор отличается от платформы или препятствия в устройстве уровня?',
    options: [
      { id: 'a', label: 'По декору нельзя ходить и он не бьёт героя — он создаёт атмосферу за спиной' },
      { id: 'b', label: 'На декор обязательно нужно напрыгивать, иначе проиграешь' },
      { id: 'c', label: 'Декор заменяет стартовую кнопку PLAY' },
    ],
    correctId: 'a',
    markSuccessText:
      'Именно так! Платформы держат героя, шипы отнимают жизнь, а декор украшает мир на отдельном слое без столкновений.',
    markHintText:
      'Если бы каждая веточка или фонарь останавливали героя, играть было бы неудобно. Декор — для красоты и настроения!',
  },
  'm3-s5-panorama': {
    id: 'warmup_fg_bg_contrast',
    topicLabel: 'Контраст фона и героя',
    lessonRef: 'Из Урока 1',
    question: 'Почему задний фон (панорама) не должен быть слишком пестрым и таким же ярким, как герой и враги?',
    options: [
      { id: 'a', label: 'Иначе герой, бонусы и опасные враги потеряются в деталях фона' },
      { id: 'b', label: 'Чтобы музыка играла громче' },
      { id: 'c', label: 'Потому что компьютер умеет показывать только один цвет' },
    ],
    correctId: 'a',
    markSuccessText:
      'Верно! Спокойная, чуть мягкая панорама выводит на первый план героя, платформы и награды.',
    markHintText:
      'Представь пёстрый ковёр и маленькую фигурку на нём — её трудно заметить! Фон поддерживает атмосферу, не перебивая героя.',
  },
  'm3-s5b-sound': {
    id: 'warmup_sound_feedback',
    topicLabel: 'Звуковая обратная связь',
    lessonRef: 'Урок 3 · Аудиодизайн',
    question: 'Зачем игре короткие звуковые эффекты (прыжок, сбор бонуса, удар) кроме фоновой музыки?',
    options: [
      { id: 'a', label: 'Чтобы сразу подтвердить игроку действие и сделать управление живым и отзывчивым' },
      { id: 'b', label: 'Чтобы уровень загружался без платформ' },
      { id: 'c', label: 'Чтобы спрятать стартовый экран' },
    ],
    correctId: 'a',
    markSuccessText:
      'Да! Короткий звук сразу сообщает игроку: «прыжок сработал», «бонус собран», «удар попал в цель».',
    markHintText:
      'Попробуй представить, что ты нажимаешь кнопку, а в ответ тишина — сразу кажется, что ничего не сработало! Эффекты дают отклик.',
  },
  'm3-s6-level2': {
    id: 'warmup_level_passability',
    topicLabel: 'Проходимость уровня',
    lessonRef: 'Из Урока 2 · Дизайн уровней',
    question: 'Что обязательно нужно проверить тестированием на новом втором уровне до его публикации?',
    options: [
      { id: 'a', label: 'Только цвет рамки кнопки меню' },
      { id: 'b', label: 'Что все прыжки дотягиваются, цель достижима и уровень честно проходится до портала' },
      { id: 'c', label: 'Что на уровне нет ни одной платформы' },
    ],
    correctId: 'b',
    markSuccessText:
      'Отлично! Настоящий геймдизайнер всегда сам проходит уровень от старта до финиша, чтобы убедиться: игра честная и интересная.',
    markHintText:
      'Вспомни Испытание 3 в начале урока: даже красивый уровень не работает, если пропасть шире прыжка героя!',
  },
};

/**
 * Итоговый блиц-квиз на 5 точных вопросов в конце Урока 3 (Шаг 9).
 */
export const LESSON3_FINAL_BLITZ_QUESTIONS: Lesson3TheoryQuestion[] = [
  {
    id: 'blitz_sprite_frame',
    topicLabel: 'Спрайт и кадр',
    lessonRef: 'Повторение',
    question: '1. Чем «спрайт» отличается от «анимации»?',
    options: [
      { id: 'a', label: 'Спрайт — отдельная картинка без фона, а анимация — быстрая смена нескольких кадров-поз' },
      { id: 'b', label: 'Спрайт — это звук удара, а анимация — фоновая музыка' },
      { id: 'c', label: 'Ничем, это одинаковые названия для кнопки PLAY' },
    ],
    correctId: 'a',
    markSuccessText: 'Точно! Одно изображение — спрайт/кадр, а быстрая смена кадров даёт анимацию.',
    markHintText: 'Подсказка: в кадре одна поза, а когда кадры бегут друг за другом — получается анимация.',
  },
  {
    id: 'blitz_png_alpha',
    topicLabel: 'Прозрачный PNG',
    lessonRef: 'Графика',
    question: '2. Как понять в PhotoRoom, что фон у картинки действительно стал прозрачным?',
    options: [
      { id: 'a', label: 'Вокруг объекта появляется серо-белая клеточка и файл сохраняется в PNG' },
      { id: 'b', label: 'Вокруг объекта появляется толстая чёрная рамка и формат JPG' },
      { id: 'c', label: 'Картинка становится чёрно-белой' },
    ],
    correctId: 'a',
    markSuccessText: 'Верно! Клеточка = прозрачность, а PNG бережно её сохраняет.',
    markHintText: 'Помни про клеточку! Она означает, что заднего квадрата больше нет.',
  },
  {
    id: 'blitz_hud_role',
    topicLabel: 'Интерфейс игры',
    lessonRef: 'Уроки 1–2',
    question: '3. Зачем игре нужен интерфейс (HUD) в углах экрана?',
    options: [
      { id: 'a', label: 'Чтобы игрок видел жизни, очки, таймер и цель, не закрывая центр сцены' },
      { id: 'b', label: 'Чтобы заменить все платформы на уровне' },
      { id: 'c', label: 'Чтобы отключить звук атаки' },
    ],
    correctId: 'a',
    markSuccessText: 'Да! Интерфейс — главный помощник игрока прямо во время забега.',
    markHintText: 'Вспомни сердечки и счётчик звёзд на экране — они всегда подсказывают игроку статус игры.',
  },
  {
    id: 'blitz_decor_vs_platform',
    topicLabel: 'Декор и платформы',
    lessonRef: 'Урок 3 · Слои мира',
    question: '4. В чём главное правило размещения декора на уровне?',
    options: [
      { id: 'a', label: 'Декор украшает мир и не мешает герою бегать, в отличие от твёрдых платформ' },
      { id: 'b', label: 'Декор должен полностью перекрывать финишный портал' },
      { id: 'c', label: 'Декор обязателен только вместо героя' },
    ],
    correctId: 'a',
    markSuccessText: 'Отлично! Декор создаёт настроение мира и оставляет путь свободным.',
    markHintText: 'У платформы есть столкновение (опора), а декор нужен для красоты и глубины сцены.',
  },
  {
    id: 'blitz_ai_control',
    topicLabel: 'Работа с ИИ',
    lessonRef: 'Промпты и контроль качества',
    question: '5. Что важно сделать перед тем, как скопировать промпт и загрузить картинку от нейросети в игру?',
    options: [
      { id: 'a', label: 'Прочитать промпт, проверить детали после генерации и убрать фон до чистого PNG' },
      { id: 'b', label: 'Копировать не читая и сразу загружать первый попавшийся JPG' },
      { id: 'c', label: 'Отключить проверку уровня в игре' },
    ],
    correctId: 'a',
    markSuccessText: 'Молодец! Настоящий создатель игр всегда проверяет и промпт, и готовый результат.',
    markHintText: 'Главный в игре — не ИИ, а ты! Сначала прочитай промпт, потом проверь картинку и прозрачный фон.',
  },
];

export const LESSON3_STEP_SHORT_TITLES: Record<string, string> = {
  'm3-s0-intro': '1. Повторение и вступление',
  'm3-s1-attack': '2. Атака героя и PNG',
  'm3-s2-platform': '3. Своя платформа',
  'm3-s3-bonus': '4. Игровой бонус',
  'm3-s4-decor': '5. Декор мира',
  'm3-s5-panorama': '6. Широкий фон',
  'm3-s5b-sound': 'Звук и музыка (перенесено в Урок 4)',
  'm3-s6-level2': '7. Второй уровень',
  'm3-s7-complete': '8. Итоги и переход к Уроку 4',
};

export const LESSON3_ORDERED_STEP_IDS = [
  'm3-s0-intro',
  'm3-s1-attack',
  'm3-s2-platform',
  'm3-s3-bonus',
  'm3-s4-decor',
  'm3-s5-panorama',
  'm3-s6-level2',
  'm3-s7-complete',
] as const;

export const LESSON3_FEEDBACK_MOODS: Array<{
  id: Lesson3StepFeedbackRecord['mood'];
  emoji: string;
  label: string;
}> = [
  { id: 'great', emoji: '😄', label: 'Супер' },
  { id: 'ok', emoji: '🙂', label: 'Нормально' },
  { id: 'tired', emoji: '😮‍💨', label: 'Устал(а)' },
];

export const LESSON3_FEEDBACK_DIFFICULTIES: Array<{
  id: Lesson3StepFeedbackRecord['difficulty'];
  label: string;
}> = [
  { id: 'easy', label: 'Легко' },
  { id: 'normal', label: 'Средне' },
  { id: 'hard', label: 'Было сложно' },
];

export const LESSON3_FEEDBACK_ISSUE_TAGS = [
  'Понять задание',
  'Промпт и ИИ',
  'Убрать фон (PNG)',
  'Загрузка файла',
  'Редактор / проверка',
] as const;

export function recordQuizAttempt(
  prevRecord: Lesson3QuizAnswerRecord | undefined,
  selectedId: string,
  correctId: string,
): Lesson3QuizAnswerRecord {
  const isCorrect = selectedId === correctId;
  const attempts = (prevRecord?.attempts ?? 0) + 1;
  const correctOnFirstTry =
    prevRecord?.correctOnFirstTry !== undefined
      ? prevRecord.correctOnFirstTry
      : attempts === 1 && isCorrect;
  return {
    selectedId,
    attempts,
    correctOnFirstTry,
    solved: Boolean(prevRecord?.solved || isCorrect),
    updatedAt: new Date().toISOString(),
  };
}

export function isLesson3StepFeedbackComplete(project: Project, stepId: string): boolean {
  const rec = project.missions?.['mission-03']?.lesson3?.stepFeedback?.[stepId];
  return Boolean(rec?.mood && rec?.difficulty);
}

export interface Lesson3TeacherSummary {
  recallTotal: number;
  recallSolved: number;
  recallFirstTry: number;
  warmupTotal: number;
  warmupSolved: number;
  warmupFirstTry: number;
  blitzTotal: number;
  blitzSolved: number;
  blitzFirstTry: number;
  totalQuestions: number;
  totalSolved: number;
  totalFirstTry: number;
  feedbackCount: number;
  hardSteps: Array<{
    stepId: string;
    stepTitle: string;
    topicTag?: string;
    note?: string;
    mood?: Lesson3StepFeedbackRecord['mood'];
  }>;
  tiredSteps: Array<{
    stepId: string;
    stepTitle: string;
  }>;
  stepFeedbackRows: Array<{
    stepId: string;
    stepTitle: string;
    record: Lesson3StepFeedbackRecord;
  }>;
  issueTagCounts: Array<{ tag: string; count: number }>;
  troubleTopics: string[];
}

export function buildLesson3TeacherSummary(project: Project): Lesson3TeacherSummary {
  const l3 = project.missions?.['mission-03']?.lesson3;
  const recallMap = l3?.termRecallQuiz || {};
  const warmupMap = l3?.warmupAnswers || {};
  const blitzMap = l3?.finalKnowledgeBlitz || {};
  const feedbackMap = l3?.stepFeedback || {};

  const troubleTopics: string[] = [];

  let recallSolved = 0;
  let recallFirstTry = 0;
  for (const q of LESSON3_TERM_RECALL_QUESTIONS) {
    const rec = recallMap[q.id];
    if (rec?.solved) recallSolved += 1;
    if (rec?.correctOnFirstTry) recallFirstTry += 1;
    else if (rec && !rec.correctOnFirstTry) {
      troubleTopics.push(`${q.topicLabel} (повторение)`);
    }
  }

  const pngCheckRec = l3?.pngMiniQuiz;
  if (pngCheckRec && !pngCheckRec.correctOnFirstTry) {
    troubleTopics.push(`${LESSON3_PNG_CHECK_QUESTION.topicLabel} (Шаг 2)`);
  }

  let warmupSolved = 0;
  let warmupFirstTry = 0;
  for (const [stepId, q] of Object.entries(LESSON3_STEP_WARMUPS)) {
    const rec = warmupMap[stepId] || warmupMap[q.id];
    if (rec?.solved) warmupSolved += 1;
    if (rec?.correctOnFirstTry) warmupFirstTry += 1;
    else if (rec && !rec.correctOnFirstTry) {
      troubleTopics.push(`${q.topicLabel} (разминка)`);
    }
  }

  let blitzSolved = 0;
  let blitzFirstTry = 0;
  for (const q of LESSON3_FINAL_BLITZ_QUESTIONS) {
    const rec = blitzMap[q.id];
    if (rec?.solved) blitzSolved += 1;
    if (rec?.correctOnFirstTry) blitzFirstTry += 1;
    else if (rec && !rec.correctOnFirstTry) {
      troubleTopics.push(`${q.topicLabel} (итоговый блиц)`);
    }
  }

  const hardSteps: Lesson3TeacherSummary['hardSteps'] = [];
  const tiredSteps: Lesson3TeacherSummary['tiredSteps'] = [];
  const stepFeedbackRows: Lesson3TeacherSummary['stepFeedbackRows'] = [];
  const tagMap: Record<string, number> = {};

  for (const stepId of LESSON3_ORDERED_STEP_IDS) {
    const rec = feedbackMap[stepId];
    if (!rec) continue;
    const stepTitle = LESSON3_STEP_SHORT_TITLES[stepId] || stepId;
    stepFeedbackRows.push({ stepId, stepTitle, record: rec });
    if (rec.difficulty === 'hard') {
      hardSteps.push({
        stepId,
        stepTitle,
        topicTag: rec.topicTag,
        note: rec.note,
        mood: rec.mood,
      });
    }
    if (rec.mood === 'tired') {
      tiredSteps.push({ stepId, stepTitle });
    }
    if (rec.topicTag) {
      tagMap[rec.topicTag] = (tagMap[rec.topicTag] || 0) + 1;
    }
  }

  const issueTagCounts = Object.entries(tagMap)
    .map(([tag, count]) => ({ tag, count }))
    .sort((a, b) => b.count - a.count);

  const recallTotal = LESSON3_TERM_RECALL_QUESTIONS.length;
  const warmupTotal = Object.keys(LESSON3_STEP_WARMUPS).length;
  const blitzTotal = LESSON3_FINAL_BLITZ_QUESTIONS.length;

  return {
    recallTotal,
    recallSolved,
    recallFirstTry,
    warmupTotal,
    warmupSolved,
    warmupFirstTry,
    blitzTotal,
    blitzSolved,
    blitzFirstTry,
    totalQuestions: recallTotal + warmupTotal + blitzTotal,
    totalSolved: recallSolved + warmupSolved + blitzSolved,
    totalFirstTry: recallFirstTry + warmupFirstTry + blitzFirstTry,
    feedbackCount: stepFeedbackRows.length,
    hardSteps,
    tiredSteps,
    stepFeedbackRows,
    issueTagCounts,
    troubleTopics: Array.from(new Set(troubleTopics)),
  };
}
