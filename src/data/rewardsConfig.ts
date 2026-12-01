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
} as const;
