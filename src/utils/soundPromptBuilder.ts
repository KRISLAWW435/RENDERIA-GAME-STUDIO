export interface MusicMoodOption {
  id: string;
  label: string;
  description: string;
  badge: string;
  accentHex: string;
  promptPhrase: string;
}

export const MUSIC_MOOD_OPTIONS: MusicMoodOption[] = [
  {
    id: 'magic',
    label: 'Волшебное',
    description: 'Магия, тайны и чудеса',
    badge: '✨',
    accentHex: '#9679DD',
    promptPhrase: 'волшебное, сказочное, с ощущением чудес',
  },
  {
    id: 'joyful',
    label: 'Весёлое',
    description: 'Лёгкая, радостная музыка',
    badge: '☀️',
    accentHex: '#F3C54A',
    promptPhrase: 'весёлое, светлое и дружелюбное',
  },
  {
    id: 'mysterious',
    label: 'Загадочное',
    description: 'Неизвестность и интрига',
    badge: '🔮',
    accentHex: '#6E52B8',
    promptPhrase: 'загадочное и любопытное, но не страшное',
  },
  {
    id: 'adventure',
    label: 'Приключенческое',
    description: 'Путешествия и открытия',
    badge: '🧭',
    accentHex: '#20B5A7',
    promptPhrase: 'приключенческое, с лёгким ощущением путешествия и открытия',
  },
  {
    id: 'retro',
    label: 'Ретро',
    description: 'Звучание старых игровых приставок',
    badge: '🕹️',
    accentHex: '#F28C69',
    promptPhrase: 'ностальгическое ретро-звучание в духе классических аркад',
  },
  {
    id: 'epic',
    label: 'Эпичное',
    description: 'Масштабное и захватывающее',
    badge: '🏆',
    accentHex: '#E06B47',
    promptPhrase: 'масштабное, героическое и вдохновляющее',
  },
  {
    id: 'mystic',
    label: 'Мистическое',
    description: 'Необычная, немного таинственная атмосфера',
    badge: '🌙',
    accentHex: '#4F6D9A',
    promptPhrase: 'необычное, мистическое и мечтательное',
  },
  {
    id: 'calm',
    label: 'Спокойное',
    description: 'Расслабляющая и мягкая музыка',
    badge: '🌿',
    accentHex: '#34A87F',
    promptPhrase: 'спокойное, мягкое и уютное',
  },
];

export const MUSIC_STYLE_OPTIONS = [
  { id: 'chiptune', label: 'Ретро 8-bit / Chiptune', promptPhrase: 'в стиле ретро 8-bit / Chiptune' },
  { id: 'orchestral', label: 'Оркестровая музыка', promptPhrase: 'в лёгком оркестровом звучании' },
  { id: 'electronic', label: 'Электронная музыка', promptPhrase: 'в стиле мелодичной электронной музыки' },
  { id: 'ambient', label: 'Ambient (атмосферная)', promptPhrase: 'в атмосферном стиле Ambient' },
  { id: 'adventure', label: 'Приключенческая', promptPhrase: 'в стиле приключенческого саундтрека 2D-игры' },
  { id: 'acoustic', label: 'Акустическая', promptPhrase: 'в тёплом акустическом звучании' },
  { id: 'fantasy', label: 'Фэнтези', promptPhrase: 'в сказочном фэнтези-стиле' },
  { id: 'synths', label: 'Синтезаторы', promptPhrase: 'на мягких мелодичных синтезаторах' },
  { id: 'custom', label: 'Свой вариант', promptPhrase: '' },
] as const;

export const MUSIC_INSTRUMENT_OPTIONS = [
  { id: 'piano', label: 'Пианино', promptPhrase: 'мягкое пианино' },
  { id: 'strings', label: 'Скрипки', promptPhrase: 'нежные скрипки и струнные' },
  { id: 'bells', label: 'Колокольчики', promptPhrase: 'нежные волшебные колокольчики' },
  { id: 'synths', label: 'Синтезаторы', promptPhrase: 'воздушные синтезаторы' },
  { id: 'guitar', label: 'Гитары', promptPhrase: 'лёгкая гитара' },
  { id: 'drums', label: 'Ударные', promptPhrase: 'аккуратный лёгкий ритм ударных' },
  { id: 'flute', label: 'Флейта', promptPhrase: 'мелодичная флейта' },
  { id: 'orchestra', label: 'Оркестровые инструменты', promptPhrase: 'оркестровые инструменты' },
  { id: 'magic-fx', label: 'Необычные магические звуки', promptPhrase: 'переливчатые магические оттенки' },
] as const;

export const MUSIC_TEMPO_OPTIONS = [
  { id: 'slow', label: 'Медленная и спокойная', promptPhrase: 'Медленный спокойный темп' },
  { id: 'medium', label: 'Средняя и плавная', promptPhrase: 'Средний темп и плавное развитие мелодии' },
  { id: 'fast', label: 'Быстрая и энергичная', promptPhrase: 'Бодрый энергичный темп и чёткий ритм' },
] as const;

export const MUSIC_NUANCE_OPTIONS = [
  { id: 'soft', label: 'Мягкая', promptPhrase: 'мягкое звучание без резких громких пиков' },
  { id: 'tense', label: 'Напряжённая', promptPhrase: 'лёгкое ощущение испытания и азарта' },
  { id: 'triumphant', label: 'Торжественная', promptPhrase: 'торжественный победный оттенок' },
  { id: 'cheerful', label: 'Весёлая', promptPhrase: 'игривое жизнерадостное звучание' },
  { id: 'mysterious', label: 'Загадочная', promptPhrase: 'лёгкая загадочная дымка' },
] as const;

export const MUSIC_TARGET_OPTIONS = [
  {
    id: 'menu' as const,
    label: 'Для главного меню',
    hint: 'Встречает игрока на первом экране перед стартом',
    promptPhrase: 'Музыка предназначена для стартового меню игры и спокойного знакомства с миром.',
  },
  {
    id: 'level' as const,
    label: 'Основная музыка уровня',
    hint: 'Звучит во время прохождения игровых уровней',
    promptPhrase: 'Музыка предназначена для постоянного фонового сопровождения игрового уровня.',
  },
  {
    id: 'both' as const,
    label: 'Оба варианта (для всей игры)',
    hint: 'Одна универсальная мелодия и для меню, и для всех уровней',
    promptPhrase: 'Универсальная игровая тема, которая подходит и для главного меню, и для фонового сопровождения уровней.',
  },
] as const;

const LEGACY_TARGET_PHRASES: Record<string, string> = {
  boss: 'Музыка предназначена для динамичного сражения с главным противником уровня.',
  finale: 'Музыка предназначена для торжественного финала приключения.',
};

export const CUSTOM_SFX_IDEA_EXAMPLES = [
  'Магический выстрел с переливом искр',
  'Смешной голос котёнка при прыжке',
  'Короткое рычание дракона при атаке',
  'Звук разрушения каменной платформы',
  'Звонкое открытие волшебного портала',
  'Короткий смешной писк маленького робота, когда он получает урон',
] as const;

export interface MusicPromptParams {
  primaryMood: string;
  customMood?: string;
  secondaryMood?: string;
  style: string;
  customStyle?: string;
  instruments: string[];
  customInstruments?: string;
  tempo: string;
  customTempo?: string;
  nuance?: string;
  customNuance?: string;
  target: 'menu' | 'level' | 'both' | 'boss' | 'finale' | 'custom';
  customTarget?: string;
  description: string;
  worldName?: string;
  variantSeed?: number;
}

function cleanHumanText(raw?: string): string {
  if (!raw) return '';
  return raw
    .replace(/[{}\[\]]/g, '')
    .replace(/\b(undefined|null|NaN)\b/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function buildMusicGenerationPrompt(params: MusicPromptParams): string {
  const variant = Math.abs(params.variantSeed || 0) % 3;
  const customMoodClean = cleanHumanText(params.customMood);
  const primary =
    MUSIC_MOOD_OPTIONS.find((m) => m.id === params.primaryMood) ?? MUSIC_MOOD_OPTIONS[3];
  const primaryMoodPhrase =
    params.primaryMood === 'custom' && customMoodClean
      ? customMoodClean
      : primary.promptPhrase;

  const secondary = params.secondaryMood
    ? MUSIC_MOOD_OPTIONS.find((m) => m.id === params.secondaryMood && m.id !== primary.id)
    : undefined;

  const styleObj = MUSIC_STYLE_OPTIONS.find((s) => s.id === params.style);
  const customStyleClean = cleanHumanText(params.customStyle);
  const stylePhrase =
    params.style === 'custom' && customStyleClean
      ? `в стиле ${customStyleClean}`
      : styleObj?.promptPhrase || 'для приключенческой 2D-игры';

  const selectedInstruments: string[] = params.instruments
    .map((id) => MUSIC_INSTRUMENT_OPTIONS.find((item) => item.id === id)?.promptPhrase)
    .filter((v): v is NonNullable<typeof v> => Boolean(v));
  const customInstrumentsClean = cleanHumanText(params.customInstruments);
  if (customInstrumentsClean) {
    selectedInstruments.push(customInstrumentsClean);
  }

  const instrumentsSentence =
    selectedInstruments.length > 0
      ? `Используй ${selectedInstruments.join(', ')}.`
      : 'Используй чистые мелодичные инструменты без перегруза.';

  const tempoObj =
    MUSIC_TEMPO_OPTIONS.find((t) => t.id === params.tempo) ?? MUSIC_TEMPO_OPTIONS[1];
  const customTempoClean = cleanHumanText(params.customTempo);
  const tempoPhrase =
    params.tempo === 'custom' && customTempoClean
      ? `Темп: ${customTempoClean}`
      : tempoObj.promptPhrase;

  const nuanceObj = params.nuance
    ? MUSIC_NUANCE_OPTIONS.find((n) => n.id === params.nuance)
    : undefined;
  const customNuanceClean = cleanHumanText(params.customNuance);
  const nuancePhrase =
    params.nuance === 'custom' && customNuanceClean
      ? customNuanceClean
      : nuanceObj?.promptPhrase;

  const targetObj = MUSIC_TARGET_OPTIONS.find((t) => t.id === params.target);
  const customTargetClean = cleanHumanText(params.customTarget);
  const targetPhrase =
    params.target === 'custom' && customTargetClean
      ? `Музыка предназначена для: ${customTargetClean}.`
      : targetObj?.promptPhrase ||
        LEGACY_TARGET_PHRASES[params.target] ||
        MUSIC_TARGET_OPTIONS[1].promptPhrase;

  const worldClean = cleanHumanText(params.worldName);
  const worldPhrase =
    worldClean && worldClean.length >= 2 ? ` для исследования мира «${worldClean}»` : '';

  const moodSentence =
    secondary && params.primaryMood !== 'custom'
      ? `Настроение: ${primaryMoodPhrase}, с оттенком — ${secondary.promptPhrase}.`
      : `Настроение: ${primaryMoodPhrase}.`;

  const tempoSentence = nuancePhrase
    ? `${tempoPhrase}, ${nuancePhrase}.`
    : `${tempoPhrase}.`;

  const descClean = cleanHumanText(params.description);
  const ideaSentence = descClean ? `Особое пожелание: ${descClean}.` : '';

  const introVariants = [
    `Создай оригинальную инструментальную музыку ${stylePhrase}${worldPhrase} для приключенческой 2D-игры.`,
    `Сочини атмосферный инструментальный саундтрек ${stylePhrase}${worldPhrase} для 2D-игры.`,
    `Сгенерируй цельную игровую мелодию ${stylePhrase}${worldPhrase} без резких переходов.`,
  ];

  const loopVariants = [
    'Без вокала и текста песни. Музыка не должна отвлекать от управления и должна иметь ровную структуру для плавного зацикливания без резкого обрыва.',
    'Только инструментальное исполнение, без голоса и слов. Сделай композицию подходящей для игрового фона, без внезапных остановок и с возможностью плавного повтора по кругу.',
    'Без вокала и пения. Мелодия должна звучать органично на фоне игры, не мешать звукам прыжков и атак и плавно повторяться по кругу.',
  ];

  const parts = [
    introVariants[variant],
    moodSentence,
    instrumentsSentence,
    tempoSentence,
    ideaSentence,
    targetPhrase,
    loopVariants[variant],
  ].filter(Boolean);

  return parts.join(' ');
}

export function buildCustomSfxPrompt(description: string): string {
  const clean = cleanHumanText(description) || 'короткий выразительный звук игрового действия';
  return `Короткий одиночный игровой звуковой эффект (SFX) длительностью до 2 секунд: ${clean}. Чистое звучание без фоновой музыки, без слов и без длинного эха, подходит для 2D-игры.`;
}
