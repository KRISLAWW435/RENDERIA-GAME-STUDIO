export type Challenge1ItemId = 'bg' | 'title' | 'play' | 'hero';
export type Challenge2PoseId = 'idle' | 'run' | 'jump' | 'fall';
export type Lesson3Challenge2QuestionChoice = 'a' | 'b' | 'c';

export interface Challenge3Evaluation {
  solved: boolean;
  hasGapFix: boolean;
  hasObstacleFix: boolean;
  hasInvalidBgOption: boolean;
  status: 'empty' | 'invalid_bg' | 'partial_gap_only' | 'partial_obstacle_only' | 'solved';
}

export const CHALLENGE1_TARGETS: Array<{
  slotId: Challenge1ItemId;
  description: string;
}> = [
  { slotId: 'title', description: 'помогает узнать игру' },
  { slotId: 'play', description: 'запускает игровой процесс' },
  { slotId: 'bg', description: 'создаёт атмосферу игрового мира' },
  { slotId: 'hero', description: 'показывает, за кого будет играть пользователь' },
];

export const CHALLENGE1_LABELS: Record<Challenge1ItemId, string> = {
  bg: 'Фон',
  title: 'Название',
  play: 'Кнопка PLAY',
  hero: 'Герой',
};

export const CHALLENGE2_TARGETS: Array<{
  slotId: Challenge2PoseId;
  description: string;
}> = [
  { slotId: 'run', description: 'Герой передвигается по уровню.' },
  { slotId: 'fall', description: 'Герой опускается вниз к платформе.' },
  { slotId: 'idle', description: 'Герой спокойно стоит и ждёт действия.' },
  { slotId: 'jump', description: 'Герой отталкивается и поднимается вверх.' },
];

export const CHALLENGE2_STATE_BADGES: Record<Challenge2PoseId, string> = {
  idle: 'Idle',
  run: 'Run',
  jump: 'Jump',
  fall: 'Fall',
};

export const CHALLENGE2_QUESTION_OPTIONS: Array<{
  id: Lesson3Challenge2QuestionChoice;
  letter: string;
  label: string;
}> = [
  {
    id: 'a',
    letter: 'А',
    label: 'Да, герой сможет перемещаться, но его поза не будет меняться.',
  },
  {
    id: 'b',
    letter: 'Б',
    label: 'Игра автоматически нарисует все остальные движения.',
  },
  {
    id: 'c',
    letter: 'В',
    label: 'Герой сможет двигаться только после замены фона.',
  },
];

export const CHALLENGE3_OPTIONS: Array<{
  id: string;
  label: string;
}> = [
  {
    id: 'add_platform',
    label: 'Добавить промежуточную платформу над широкой пропастью.',
  },
  {
    id: 'fix_obstacle',
    label: 'Убрать или перенести шип с места приземления.',
  },
  {
    id: 'shorten_gap',
    label: 'Сблизить платформы или изменить маршрут так, чтобы прыжок был по силам.',
  },
  {
    id: 'change_bg',
    label: 'Заменить фон уровня на более светлую картинку.',
  },
];

export function evaluateChallenge1Matches(matches: Record<string, string>): boolean {
  return CHALLENGE1_TARGETS.every((t) => matches[t.slotId] === t.slotId);
}

export function evaluateChallenge2Matches(matches: Record<string, string>): boolean {
  return CHALLENGE2_TARGETS.every((t) => matches[t.slotId] === t.slotId);
}

export function evaluateChallenge3Selection(answers: string[]): Challenge3Evaluation {
  const unique = new Set(answers);
  const hasGapFix = unique.has('add_platform') || unique.has('shorten_gap');
  const hasObstacleFix = unique.has('fix_obstacle');
  const hasInvalidBgOption = unique.has('change_bg');

  if (unique.size === 0) {
    return {
      solved: false,
      hasGapFix: false,
      hasObstacleFix: false,
      hasInvalidBgOption: false,
      status: 'empty',
    };
  }

  if (hasInvalidBgOption) {
    return {
      solved: false,
      hasGapFix,
      hasObstacleFix,
      hasInvalidBgOption: true,
      status: 'invalid_bg',
    };
  }

  if (hasGapFix && hasObstacleFix) {
    return {
      solved: true,
      hasGapFix: true,
      hasObstacleFix: true,
      hasInvalidBgOption: false,
      status: 'solved',
    };
  }

  if (hasGapFix && !hasObstacleFix) {
    return {
      solved: false,
      hasGapFix: true,
      hasObstacleFix: false,
      hasInvalidBgOption: false,
      status: 'partial_gap_only',
    };
  }

  return {
    solved: false,
    hasGapFix: false,
    hasObstacleFix: true,
    hasInvalidBgOption: false,
    status: 'partial_obstacle_only',
  };
}
