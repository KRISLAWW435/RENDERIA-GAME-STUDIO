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

// ============================================================
// Lesson 4 Simplified Music Director (2 distinct prompts)
// ============================================================

export const MUSIC_DIRECTOR_TARGET_OPTIONS = [
  {
    id: 'menu' as const,
    label: 'Главное меню',
    description: 'Атмосферная мелодия, которая встречает игрока на старте',
    badge: '🏠',
  },
  {
    id: 'level' as const,
    label: 'Игровой процесс',
    description: 'Живая музыка для прыжков, движения и прохождения уровней',
    badge: '🎮',
  },
  {
    id: 'both' as const,
    label: 'Оба экрана (2 трека)',
    description: 'Подготовить сразу два разных промпта: для меню и для игры',
    badge: '🎧',
  },
] as const;

interface DirectorMoodProfile {
  menuAtmosphere: string;
  menuSoundPalette: string;
  menuPacing: string;
  gameplayEnergy: string;
  gameplaySoundPalette: string;
  gameplayPacing: string;
}

const MOOD_DIRECTOR_PROFILES: Record<string, DirectorMoodProfile> = {
  magic: {
    menuAtmosphere: 'сказочная и мягкая, словно открывается книга чудес',
    menuSoundPalette: 'нежное пианино, воздушная арфа, тихие переливы колокольчиков и мягкие струнные',
    menuPacing: 'неспешное, мечтательное течение без резких переходов',
    gameplayEnergy: 'светлая, игривая и подвижная — чувствуется магия и радость движения',
    gameplaySoundPalette: 'звонкие колокольчики, лёгкие щипковые струнные, мелодичная флейта и аккуратная ритмичная перкуссия',
    gameplayPacing: 'уверенный, живой ритм, который поддерживает прыжки и сбор наград',
  },
  joyful: {
    menuAtmosphere: 'тёплая, улыбчивая и дружелюбная — сразу создаёт хорошее настроение',
    menuSoundPalette: 'акустическая гитара, светлое пианино, мягкий ксилофон и лёгкие аккорды',
    menuPacing: 'плавное, солнечное звучание, приятное для долгого прослушивания',
    gameplayEnergy: 'бодрая, весёлая и солнечная — зовёт бежать вперёд и исследовать уровень',
    gameplaySoundPalette: 'упругий бас, бодрая гитара, яркий ксилофон и лёгкие щёлкающие ударные',
    gameplayPacing: 'живой пружинистый ритм без хаоса и перегруза',
  },
  mysterious: {
    menuAtmosphere: 'интригующая и слегка таинственная, но не страшная — вызывает любопытство',
    menuSoundPalette: 'глубокое пианино, мягкие атмосферные переливы, редкие стеклянные ноты',
    menuPacing: 'размеренное, завораживающее дыхание с паузами и мягким развитием',
    gameplayEnergy: 'собранная, сосредоточенная и загадочная — будто идёшь по секретной тропе',
    gameplaySoundPalette: 'пульсирующие мягкие синтезаторы, тихие щипковые ноты и чёткий сдержанный ритм',
    gameplayPacing: 'равномерный шаг вперёд, который держит внимание и не отвлекает от управления',
  },
  adventure: {
    menuAtmosphere: 'вдохновляющая и просторная — чувствуется дух большого путешествия',
    menuSoundPalette: 'тёплые струнные, светлая флейта, мягкое пианино и далёкие колокольчики',
    menuPacing: 'плавное, раскрывающееся звучание, зовущее начать путешествие',
    gameplayEnergy: 'активная, приключенческая и воодушевляющая — помогает проходить препятствия',
    gameplaySoundPalette: 'динамичные струнные, яркая флейта, мягкий бас и чёткая лёгкая перкуссия',
    gameplayPacing: 'устойчивый бодрый ход, идеально подходящий для платформера',
  },
  retro: {
    menuAtmosphere: 'уютная ностальгическая в духе классических 8-bit/16-bit игр',
    menuSoundPalette: 'чистые мягкие чиптюн-аккорды, тёплые синтезаторные арпеджио и простая запоминающаяся тема',
    menuPacing: 'ровный, спокойный темп заставки без пронзительных высоких частот',
    gameplayEnergy: 'энергичная аркадная тема в духе любимых классических платформеров',
    gameplaySoundPalette: 'чёткий чиптюн-лид, прыгучий ретро-бас и аккуратные электронные ударные',
    gameplayPacing: 'ритмичный, заряжающий темп для активного управления персонажем',
  },
  epic: {
    menuAtmosphere: 'величественная и светлая — сразу понятно, что игрока ждёт большое дело',
    menuSoundPalette: 'широкие мягкие струнные, глубокое пианино, благородные духовые на заднем плане',
    menuPacing: 'торжественное, уверенное звучание без излишнего шума',
    gameplayEnergy: 'героическая и целеустремлённая — даёт ощущение смелости и движения к цели',
    gameplaySoundPalette: 'упругие струнные, выразительный ритм ударных и чистая ведущая мелодия',
    gameplayPacing: 'напористый, ровный драйв, не заглушающий звуки игры',
  },
  mystic: {
    menuAtmosphere: 'мечтательная, неземная и слегка космическая',
    menuSoundPalette: 'воздушные синтезаторные подложки, хрустальные колокольчики и мягкое эхо',
    menuPacing: 'невесомое, текучее развитие мелодии',
    gameplayEnergy: 'необычная, плавно-динамичная — будто исследуешь неизведанное измерение',
    gameplaySoundPalette: 'переливчатые арпеджио, мягкий пульсирующий бас и аккуратная электронная перкуссия',
    gameplayPacing: 'ровный гипнотический ритм, комфортный для концентрации',
  },
  calm: {
    menuAtmosphere: 'мирная, тёплая и очень уютная — хочется просто побыть в этом мире',
    menuSoundPalette: 'тихое пианино, тёплая акустическая гитара и мягкий фоновый воздух',
    menuPacing: 'медленное, очень ровное и бережное звучание',
    gameplayEnergy: 'спокойная, но живая — держит мягкий поток без спешки и стресса',
    gameplaySoundPalette: 'лёгкая акустическая гитара, мягкие клавиши и едва заметный тёплый ритм',
    gameplayPacing: 'неспешное, дружелюбное движение вперёд',
  },
};

const DEFAULT_DIRECTOR_PROFILE: DirectorMoodProfile = MOOD_DIRECTOR_PROFILES.adventure;

const THEME_WORLD_HINTS: Record<string, string> = {
  forest: 'атмосфера сказочного леса',
  space: 'ощущение далёкого космоса и звёзд',
  underwater: 'глубина и лёгкость подводного мира',
  desert: 'тёплый ветер пустыни и древние тропы',
  ice: 'прозрачный блеск льда и снежных вершин',
  cyber: 'неоновые огни и ритм будущего',
  clouds: 'невесомость облаков и высота неба',
};

function isGenericDirectorValue(raw: string, extras: string[] = []): boolean {
  const lower = raw.trim().toLowerCase();
  if (!lower || lower.length < 2) return true;
  if (
    lower === 'моя игра' ||
    lower === 'игровой мир' ||
    lower === 'таинственный мир' ||
    lower === 'неизвестный мир' ||
    lower === 'новый мир' ||
    lower === 'мир игры' ||
    /^уровень\s*\d+/i.test(lower)
  ) {
    return true;
  }
  return extras.includes(lower);
}

function summarizeStoryExcerpt(raw?: string): string {
  const clean = cleanHumanText(raw);
  if (!clean || clean.length < 12) return '';
  const firstSentence = clean.split(/[.!?…]+/)[0]?.trim() || clean;
  const shortened = firstSentence.length > 110 ? `${firstSentence.slice(0, 107).trim()}…` : firstSentence;
  return shortened;
}

export interface MusicDirectorContext {
  primaryMood: string;
  customMood?: string;
  description?: string;
  gameTitle?: string;
  worldName?: string;
  genre?: string;
  visualStyle?: string;
  storyTitle?: string;
  storyText?: string;
  goal?: string;
  themeId?: string;
}

export interface MusicDirectorPrompts {
  menuPrompt: string;
  gameplayPrompt: string;
  usedContextLabels: string[];
}

export function buildDirectorMusicPrompts(ctx: MusicDirectorContext): MusicDirectorPrompts {
  const customMoodClean = cleanHumanText(ctx.customMood);
  const moodOption =
    MUSIC_MOOD_OPTIONS.find((m) => m.id === ctx.primaryMood) ?? MUSIC_MOOD_OPTIONS[3];
  const isCustomMood = ctx.primaryMood === 'custom' && Boolean(customMoodClean);
  const moodLabel = isCustomMood ? customMoodClean : moodOption.promptPhrase;

  const profile: DirectorMoodProfile = isCustomMood
    ? {
        menuAtmosphere: `выразительная и располагающая, передающая настроение «${customMoodClean}»`,
        menuSoundPalette: 'мягкие атмосферные клавиши, лёгкие фоновые тембры и мелодичные акценты',
        menuPacing: 'неспешное, удобное для долгого прослушивания течение',
        gameplayEnergy: `живая и динамичная, сохраняющая характер «${customMoodClean}»`,
        gameplaySoundPalette: 'чистая ведущая мелодия, упругая ритм-секция и ненавязчивый бас',
        gameplayPacing: 'ровный, активный ход, который помогает концентрироваться на игре',
      }
    : MOOD_DIRECTOR_PROFILES[moodOption.id] || DEFAULT_DIRECTOR_PROFILE;

  const gameTitleClean = cleanHumanText(ctx.gameTitle);
  const worldClean = cleanHumanText(ctx.worldName);
  const genreClean = cleanHumanText(ctx.genre);
  const styleClean = cleanHumanText(ctx.visualStyle);
  const storyTitleClean = cleanHumanText(ctx.storyTitle);
  const storyExcerpt = summarizeStoryExcerpt(ctx.storyText);
  const goalClean = cleanHumanText(ctx.goal);
  const extraWish = cleanHumanText(ctx.description);
  const themeHint = ctx.themeId ? THEME_WORLD_HINTS[ctx.themeId] || '' : '';

  const hasGameTitle = !isGenericDirectorValue(gameTitleClean);
  const hasWorld = !isGenericDirectorValue(worldClean);
  const hasGenre = !isGenericDirectorValue(genreClean);
  const hasStyle = !isGenericDirectorValue(styleClean);
  const hasGoal = !isGenericDirectorValue(goalClean) && goalClean.length <= 80;
  const hasStory = Boolean(storyExcerpt) || !isGenericDirectorValue(storyTitleClean, ['начало приключения']);

  const usedContextLabels: string[] = [];
  if (hasGameTitle) usedContextLabels.push(`«${gameTitleClean}»`);
  if (hasWorld && worldClean.toLowerCase() !== gameTitleClean.toLowerCase()) {
    usedContextLabels.push(`мир «${worldClean}»`);
  }
  if (hasGenre) usedContextLabels.push(`жанр: ${genreClean}`);
  if (hasStyle) usedContextLabels.push(`стиль: ${styleClean}`);
  if (hasStory) usedContextLabels.push('сюжет вступления');
  if (hasGoal) usedContextLabels.push('цель игры');

  const gameSubject = hasGameTitle
    ? `2D-игры «${gameTitleClean}»`
    : 'авторской 2D-игры';
  const worldDetail = hasWorld
    ? `Игровой мир — «${worldClean}»${themeHint ? ` (${themeHint})` : ''}.`
    : themeHint
      ? `Ориентир по атмосфере: ${themeHint}.`
      : '';
  const genreAndStyle = [
    hasGenre ? `жанр: ${genreClean}` : '',
    hasStyle ? `визуальный стиль: ${styleClean}` : '',
  ]
    .filter(Boolean)
    .join(', ');
  const storyLine = storyExcerpt
    ? `Завязка истории: «${storyExcerpt}».`
    : !isGenericDirectorValue(storyTitleClean, ['начало приключения'])
      ? `Тема вступления: «${storyTitleClean}».`
      : '';
  const goalLine = hasGoal ? `Главная цель игрока — ${goalClean.charAt(0).toLowerCase()}${goalClean.slice(1)}.` : '';
  const wishLine = extraWish ? `Дополнительное пожелание автора: ${extraWish}.` : '';

  const menuParts = [
    `Создай оригинальную инструментальную тему для ГЛАВНОГО МЕНЮ ${gameSubject}.`,
    `Это первое музыкальное впечатление об игре: атмосфера ${profile.menuAtmosphere} (${moodLabel}).`,
    worldDetail,
    genreAndStyle ? `Учти характер игры — ${genreAndStyle}.` : '',
    storyLine,
    `Звучание: ${profile.menuSoundPalette}. Темп и развитие: ${profile.menuPacing}.`,
    wishLine,
    'Композиция должна звучать спокойно и мелодично, не утомлять при долгом нахождении в меню и легко зацикливаться без заметного стыка. Без вокала, слов и резких громких всплесков.',
  ].filter(Boolean);

  const gameplayParts = [
    `Сочини самостоятельную инструментальную музыку для ИГРОВОГО ПРОЦЕССА (прохождения уровней) ${gameSubject}.`,
    `Этот трек должен заметно отличаться от спокойного меню: он более собранный и активный — энергия ${profile.gameplayEnergy} (${moodLabel}).`,
    worldDetail,
    genreAndStyle ? `Поддержи динамику игры (${genreAndStyle}).` : '',
    goalLine,
    `Аранжировка: ${profile.gameplaySoundPalette}. Движение: ${profile.gameplayPacing}.`,
    wishLine,
    'Музыка должна помогать игроку сосредоточиться и чувствовать ритм управления, но оставлять место для звуков прыжков, атак и сбора предметов. Сделай ровный бесшовный цикл (loop) без вокала и без длинного вступления.',
  ].filter(Boolean);

  return {
    menuPrompt: menuParts.join(' '),
    gameplayPrompt: gameplayParts.join(' '),
    usedContextLabels,
  };
}
