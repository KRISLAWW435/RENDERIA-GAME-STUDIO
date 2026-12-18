export interface StageRewardConfig {
  id: string;
  amount: number;
  reason: string;
}

export const STAGE_REWARDS = {
  m1BriefMoodboard: {
    id: 'reward-m1-brief-moodboard',
    amount: 5,
    reason: 'Идея готова: паспорт игры и мудборд (Урок 1)',
  },
  m1BackgroundChecked: {
    id: 'reward-m1-background-checked',
    amount: 0,
    reason: 'Фон стартовой заставки добавлен и прошёл проверку',
  },
  m1HeroChecked: {
    id: 'reward-m1-hero-checked',
    amount: 5,
    reason: 'Мой герой: персонаж добавлен и прошёл проверку (Урок 1)',
  },
  m1ArtworkChecked: {
    id: 'reward-m1-artwork-checked',
    amount: 0,
    reason: 'Цельная стартовая иллюстрация с героем в мире готова',
  },
  m1StartScreenCheckpoint: {
    id: 'approve-mission-01-m1-s7-mentor',
    amount: 5,
    reason: 'Первый дизайн: приёмка Урока 1 (стартовый экран)',
  },
  m2HeroMotions: {
    id: 'reward-m2-hero-motions',
    amount: 5,
    reason: 'Герой ожил: настроены покой, бег, прыжок и падение (Урок 2)',
  },
  m2QuestRoute: {
    id: 'reward-m2-quest-route',
    amount: 2,
    reason: 'Задание Марка 1: построена проходимая тропинка (Урок 2)',
  },
  m2QuestPlatforms: {
    id: 'reward-m2-quest-platforms',
    amount: 1,
    reason: 'Задание Марка 2: добавлены платформы для прыжков (Урок 2)',
  },
  m2QuestObstacle: {
    id: 'reward-m2-quest-obstacle',
    amount: 1,
    reason: 'Задание Марка 4: добавлено препятствие на маршрут (Урок 2)',
  },
  m2QuestDecor: {
    id: 'reward-m2-quest-decor',
    amount: 1,
    reason: 'Задание Марка 3: уровень украшен декором (Урок 2)',
  },
  m2QuestCollectible: {
    id: 'reward-m2-quest-collectible',
    amount: 2,
    reason: 'Задание Марка 5: добавлены сокровища на маршрут (Урок 2)',
  },
  m2QuestEnemy: {
    id: 'reward-m2-quest-enemy',
    amount: 1,
    reason: 'Задание Марка 6: добавлен первый противник (Урок 2)',
  },
  m2QuestGoal: {
    id: 'reward-m2-quest-goal',
    amount: 1,
    reason: 'Задание Марка: выбрана цель уровня (Урок 2)',
  },
  m2QuestPlaytest: {
    id: 'reward-m2-quest-playtest',
    amount: 2,
    reason: 'Задание Марка 7: уровень пройден до победы в тесте (Урок 2)',
  },
} as const;

export const LESSON2_MAX_COINS = 15;
export const LESSON3_MAX_COINS = 15;

export const LESSON3_STAGE_REWARDS = {
  goalParams: {
    id: 'lesson3-goal-params-reward',
    amount: 3,
    reason: 'Урок 3: выбраны цель и длина Уровня 2',
  },
  level2Save: {
    id: 'lesson3-level2-save-reward',
    amount: 7,
    reason: 'Урок 3: собственный Уровень 2 собран и сохранён',
  },
  playtestComplete: {
    id: 'lesson3-playtest-reward',
    amount: 5,
    reason: 'Урок 3: Уровень 2 проверен в игре',
  },
} as const;
export const LESSON4_MAX_COINS = 20;

export const LESSON4_REWARD: StageRewardConfig = {
  id: 'reward-m4-lesson-complete',
  amount: 15,
  reason: 'Урок 4 завершён: игра проверена, собрана и выпущена!',
} as const;

export const LESSON4_LEVEL3_BONUS_REWARD: StageRewardConfig = {
  id: 'reward-m4-level3-boss-bonus',
  amount: 5,
  reason: 'Бонус: создан и пройден Уровень 3 с боссом (Урок 4)',
} as const;
