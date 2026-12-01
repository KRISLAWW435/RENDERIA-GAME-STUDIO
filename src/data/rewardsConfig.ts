export interface StageRewardConfig {
  id: string;
  amount: number;
  reason: string;
}

export const STAGE_REWARDS = {
  m1BriefMoodboard: {
    id: 'reward-m1-brief-moodboard',
    amount: 5,
    reason: 'Готов паспорт игры и мудборд (Урок 1)',
  },
  m1BackgroundChecked: {
    id: 'reward-m1-background-checked',
    amount: 5,
    reason: 'Фон стартовой заставки добавлен и прошёл проверку',
  },
  m1HeroChecked: {
    id: 'reward-m1-hero-checked',
    amount: 5,
    reason: 'Базовый герой добавлен и прошёл проверку',
  },
  m1ArtworkChecked: {
    id: 'reward-m1-artwork-checked',
    amount: 5,
    reason: 'Цельная стартовая иллюстрация с героем в мире готова',
  },
  m1StartScreenCheckpoint: {
    id: 'approve-mission-01-m1-s7-mentor',
    amount: 15,
    reason: 'Приёмка Урока 1: Игровой мир и стартовая заставка',
  },
} as const;
