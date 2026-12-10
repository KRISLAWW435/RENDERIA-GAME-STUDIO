import type {
  GameBrief,
  Lesson3QuestId,
  LocomotionProfile,
  RunnerLevelConfig,
} from '../types/project';

export interface LocomotionProfileOption {
  id: LocomotionProfile;
  title: string;
  shortDesc: string;
  anatomyRule: string;
  meleeIdeas: string[];
  rangedIdeas: string[];
}

export const LOCOMOTION_PROFILE_OPTIONS: LocomotionProfileOption[] = [
  {
    id: 'biped',
    title: 'На двух ногах',
    shortDesc: 'Человек, робот, рыцарь или герой с руками',
    anatomyRule: 'Герой стоит на двух ногах, использует руки или оружие без лишних конечностей.',
    meleeIdeas: [
      'Взмах рукой или инструментом вперёд',
      'Мощный толчок или выпад вперёд корпусом',
      'Атака лёгким мечом или посохом',
    ],
    rangedIdeas: [
      'Выброс световой искры с ладони вперёд',
      'Бросок энергетического шара вперёд',
    ],
  },
  {
    id: 'quadruped',
    title: 'На четырёх лапах',
    shortDesc: 'Лис, кот, волк, лев, дракончик на 4 лапах',
    anatomyRule:
      'Строго на 4 лапах! Нельзя превращать животное в двуногого человека и нельзя рисовать человеческие руки.',
    meleeIdeas: [
      'Стремительный рывок вперёд с оскалом или наклоном головы',
      'Размашистый удар передней лапой с когтями вперёд',
      'Толчок плечом или рогами в прыжке вперёд',
    ],
    rangedIdeas: [
      'Выброс светящегося заряда или искры из пасти вперёд',
      'Рык-волна энергии из головы вперёд',
    ],
  },
  {
    id: 'flying',
    title: 'Летающий',
    shortDesc: 'Птица, сова, бабочка, фея, крылатый герой',
    anatomyRule:
      'Сохраняются крылья и форма тела в воздухе; без добавления человеческих рук или лишних ног.',
    meleeIdeas: [
      'Пикирующий выпад клювом или крыльями вперёд',
      'Широкий взмах крыльев с воздушным порывом вперёд',
    ],
    rangedIdeas: [
      'Запуск светящегося пера или искры клювом/крылом вперёд',
      'Выстрел солнечной сферой вперёд по полёту',
    ],
  },
  {
    id: 'crawling',
    title: 'Ползающий',
    shortDesc: 'Жук, краб, черепаха, паучок, ящерица',
    anatomyRule:
      'Сохраняются лапки/панцирь/клешни и низкий силуэт у земли; без вертикальной человеческой стойки.',
    meleeIdeas: [
      'Резкий выпад клешнёй или передней частью тела вперёд',
      'Удар панцирем в коротком рывке вперёд',
    ],
    rangedIdeas: [
      'Выпуск светящегося сгустка энергии вперёд',
    ],
  },
  {
    id: 'serpentine',
    title: 'Змееподобный',
    shortDesc: 'Змея, червячок, длинный угорь или дракон без лап',
    anatomyRule:
      'Строго длинное гибкое тело без рук и ног! Атака выполняется изгибом корпуса, головой или хвостом.',
    meleeIdeas: [
      'Молниеносный выпад головой вперёд с S-образным изгибом тела',
      'Хлёсткий разворот и удар хвостом вперёд',
    ],
    rangedIdeas: [
      'Выброс энергетического импульса изо рта вперёд',
    ],
  },
  {
    id: 'hovering',
    title: 'Парящий',
    shortDesc: 'Призрак, дрон, магический дух, летающий кристалл',
    anatomyRule:
      'Парит над землёй без касания ногами; сохраняет свою форму (корпус/шар/плащ) без дорисованных ног.',
    meleeIdeas: [
      'Энергетический толчок корпусом вперёд в наклоне',
      'Вспышка свечения вокруг передней части силуэта',
    ],
    rangedIdeas: [
      'Выстрел энергетической сферой прямо из центра вперёд',
    ],
  },
  {
    id: 'custom',
    title: 'Свой тип',
    shortDesc: 'Необычное существо со своими правилами движения',
    anatomyRule: 'Точно сохраняет исходную анатомию и пропорции героя с базового изображения.',
    meleeIdeas: [
      'Направленный рывок или выпад вперёд в естественной для героя позе',
    ],
    rangedIdeas: [
      'Выпуск заряда энергии вперёд в направлении взгляда',
    ],
  },
];

export function inferLocomotionProfileFromHero(brief: Partial<GameBrief>): LocomotionProfile {
  const appearance = brief.heroAppearance;
  const raw = [
    appearance?.creatureType,
    appearance?.customCreatureType,
    brief.hero,
    appearance?.roleTrait,
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();

  if (!raw.trim()) return 'biped';
  if (/змея|удав|питон|черв|угорь|змейк|гусениц/.test(raw)) return 'serpentine';
  if (/птиц|сов|ор[ёе]л|ворон|чайк|летуч|фея|пчел|бабоч|дракон\s*крыл|пегас|грифон/.test(raw)) {
    return 'flying';
  }
  if (/лис|кот|кошк|собак|волк|тигр|лев|медвед|лошад|конь|олен|кролик|заяц|ёж|еж|хомяк|пес|пёс|щенок|звер/.test(raw)) {
    return 'quadruped';
  }
  if (/краб|жук|паук|улитк|черепах|ящер|скорпион|мурав/.test(raw)) {
    return 'crawling';
  }
  if (/призрак|привид|дрон|сфер|облач|огон[ёе]к|дух|парящ|голограмм/.test(raw)) {
    return 'hovering';
  }
  return 'biped';
}

export function getLocomotionOption(profile?: LocomotionProfile): LocomotionProfileOption {
  return (
    LOCOMOTION_PROFILE_OPTIONS.find((p) => p.id === (profile || 'biped')) ??
    LOCOMOTION_PROFILE_OPTIONS[0]
  );
}

export function buildLesson3AttackPosePrompt(params: {
  heroName: string;
  brief: Partial<GameBrief>;
  locomotionProfile: LocomotionProfile;
  customLocomotionLabel?: string;
  attackType: 'melee' | 'ranged';
  attackActionIdea: string;
}): string {
  const opt = getLocomotionOption(params.locomotionProfile);
  const heroDesc =
    [params.heroName, params.brief.hero].filter(Boolean).join(' — ') ||
    'главный герой игры';
  const styleDesc = params.brief.visualStyle || 'яркий стилизованный 2D-арт для игры';
  const actionLine =
    params.attackActionIdea.trim() ||
    (params.attackType === 'ranged' ? opt.rangedIdeas[0] : opt.meleeIdeas[0]);
  const anatomyCustomNote =
    params.locomotionProfile === 'custom' && params.customLocomotionLabel?.trim()
      ? `Тип передвижения и тела: ${params.customLocomotionLabel.trim()}. `
      : '';

  return [
    `Создай ОДНО статичное 2D-изображение в позе атаки для того же самого персонажа: ${heroDesc}.`,
    `Возьми за основу внешность, пропорции, цвета, одежду и детали из уже готового спрайта героя без изменений дизайна.`,
    `Тип персонажа: ${opt.title}. ${anatomyCustomNote}${opt.anatomyRule}`,
    `Поза на картинке: ${actionLine}. Персонаж повернут строго вправо (вид сбоку для 2D-платформера), стоит в полный рост с отступом 12% от краёв кадра.`,
    `Стиль: ${styleDesc}.`,
    `СТРОГО ЗАПРЕЩЕНО: не превращай животное/птицу/змею в двуногого человека; не рисуй человеческие руки там, где их нет; не добавляй вылетающие снаряды, взрывы, вспышки магии, линии движения, фон, рамки, сетку спрайт-листа или текст.`,
    `Один персонаж строго на прозрачном или чистом однотонном белом фоне #FFFFFF.`,
  ].join(' ');
}

export function buildLesson3ProjectilePrompt(params: {
  heroName: string;
  brief: Partial<GameBrief>;
  idea: string;
}): string {
  const idea = params.idea.trim() || 'энергетический заряд';
  const style = params.brief.visualStyle || 'яркий стилизованный 2D-спрайт';
  return `Маленький 2D-снаряд для игры («${idea}») для героя «${params.heroName || 'Герой'}», летящий слева направо. Стиль: ${style}. Один компактный чёткий объект в центре с отступом 18% от краёв, без героя, без фона (прозрачный или чистый #FFFFFF), без текста.`;
}

// ============================================================
// Stage 0: Level 2 Story Intro Presets & Generator
// ============================================================

export interface StoryTonePreset {
  id: string;
  label: string;
}

export const STORY_TONE_PRESETS: StoryTonePreset[] = [
  { id: 'adventure', label: 'Новое приключение' },
  { id: 'mystery', label: 'Тайна новой локации' },
  { id: 'challenge', label: 'Решающий путь вперёд' },
];

export function generateLevel2StoryIntro(
  brief: Partial<GameBrief>,
  presetId = 'adventure',
): string {
  const hero = (brief.hero || 'Наш герой').trim();
  const world = (brief.world || 'таинственный мир').trim();
  const goal = (brief.goal || 'добраться до портала').trim();

  if (presetId === 'mystery') {
    return `${hero} открывает новую область мира «${world}». Здесь ждут необычные платформы и скрытые награды — пора исследовать путь и ${goal.toLowerCase()}!`;
  }
  if (presetId === 'challenge') {
    return `Первый этап пройден! На Уровне 2 герою пригодится новая атака, чтобы преодолеть ловушки мира «${world}» и дойти до финиша.`;
  }
  return `Путь ведёт дальше в глубь локации «${world}»! Собери ценные бонусы, испытай новую способность героя и открой дорогу к следующему порталу.`;
}

// ============================================================
// Stage 2: Custom Platform Styles & Prompt
// ============================================================

export interface CraftDirectionOption {
  id: string;
  title: string;
  hint: string;
}

export const PLATFORM_STYLE_OPTIONS: CraftDirectionOption[] = [
  { id: 'wood', title: 'Деревянная', hint: 'Мостик или балка с досками' },
  { id: 'stone', title: 'Каменная', hint: 'Древний блок или кирпич' },
  { id: 'ice', title: 'Ледяная', hint: 'Гладкая кристальная льдина' },
  { id: 'cloud', title: 'Облачная', hint: 'Воздушная мягкая опора' },
  { id: 'crystal', title: 'Кристальная', hint: 'Сияющая порода с гранями' },
  { id: 'metal', title: 'Металлическая', hint: 'Технологичная плита с заклёпками' },
  { id: 'magic', title: 'Магическая', hint: 'Парящий блок с узором' },
];

export function buildLesson3PlatformPrompt(params: {
  styleId: string;
  customIdea: string;
  brief: Partial<GameBrief>;
}): string {
  const styleLabel =
    PLATFORM_STYLE_OPTIONS.find((s) => s.id === params.styleId)?.title || params.styleId;
  const idea = params.customIdea.trim() || `${styleLabel} игровая платформа`;
  const world = params.brief.world || 'игровой мир';
  const visualStyle = params.brief.visualStyle || 'яркий стилизованный 2D-арт';
  return [
    `Один игровой 2D-тайл платформы для платформера: «${idea}» (стиль материала: ${styleLabel}).`,
    `Ракурс: строго прямой вид сбоку (2D side-view без 3D-перспективы сверху).`,
    `Верхняя кромка должна быть горизонтальной и ровной прямо под ногами персонажа, левый и правый края аккуратные для стыковки блоков в ряд.`,
    `Мир: ${world}, графика: ${visualStyle}.`,
    `Один квадратный блок 1:1 на прозрачном или чистом однотонном белом фоне #FFFFFF, без персонажа, без неба, без теней на фоне и без текста.`,
  ].join(' ');
}

// ============================================================
// Stage 3: Bonus Items & Strictly Real Engine Effects
// ============================================================

export const BONUS_DIRECTION_OPTIONS: CraftDirectionOption[] = [
  { id: 'coin', title: 'Монетка / жетон', hint: 'Классическая награда' },
  { id: 'life', title: 'Дополнительная жизнь', hint: 'Символ шанса на победу' },
  { id: 'heart', title: 'Аптечка / сердечко', hint: 'Лечит героя' },
  { id: 'energy', title: 'Энергия / ускорение', hint: 'Заряд скорости на 6 секунд' },
  { id: 'key', title: 'Ключ от портала', hint: 'Открывает выход с уровня' },
  { id: 'artifact', title: 'Редкий артефакт', hint: 'Ценный трофей уровня' },
  { id: 'special', title: 'Особый бонус', hint: 'Двойная награда очков' },
];

export type SupportedBonusEffectId = 'points' | 'life' | 'energy' | 'unlock_door' | 'bonus';

export interface SupportedBonusEffectMeta {
  id: SupportedBonusEffectId;
  title: string;
  description: string;
  defaultPoints: 1 | 5 | 10;
  defaultDirectionId: string;
}

/**
 * STRICTLY contains only behaviors genuinely executed in runnerRuntimeScript.ts.
 */
export const SUPPORTED_BONUS_EFFECTS: SupportedBonusEffectMeta[] = [
  {
    id: 'points',
    title: 'Даёт очки',
    description: 'Добавляет игровые очки и увеличивает счётчик собранных предметов.',
    defaultPoints: 5,
    defaultDirectionId: 'coin',
  },
  {
    id: 'life',
    title: 'Восстанавливает жизнь (+1)',
    description: 'Прибавляет +1 сердце герою (до максимума +1 сверх старта) и очки.',
    defaultPoints: 5,
    defaultDirectionId: 'heart',
  },
  {
    id: 'energy',
    title: 'Даёт энергию (ускорение)',
    description: 'Ускоряет бег и повышает прыжок героя на 6 секунд с золотым свечением.',
    defaultPoints: 5,
    defaultDirectionId: 'energy',
  },
  {
    id: 'unlock_door',
    title: 'Ключ (открывает портал)',
    description: 'Если такой ключ есть на уровне, финишный портал откроется только после его сбора!',
    defaultPoints: 10,
    defaultDirectionId: 'key',
  },
  {
    id: 'bonus',
    title: 'Особый бонус (×2 очки)',
    description: 'Даёт удвоенные очки (10 вместо 5) и праздничную вспышку.',
    defaultPoints: 10,
    defaultDirectionId: 'special',
  },
];

export function buildLesson3BonusPrompt(params: {
  directionId: string;
  customIdea: string;
  brief: Partial<GameBrief>;
}): string {
  const dirTitle =
    BONUS_DIRECTION_OPTIONS.find((d) => d.id === params.directionId)?.title || params.directionId;
  const idea = params.customIdea.trim() || dirTitle;
  const visualStyle = params.brief.visualStyle || 'яркий стилизованный 2D-арт';
  return [
    `Игровой 2D собираемый предмет-бонус (1:1): «${idea}» (${dirTitle}).`,
    `Крупный читаемый силуэт в центре с мягким отступом 12% от краёв, яркие цвета.`,
    `Стиль: ${visualStyle}, мир: ${params.brief.world || 'приключение'}.`,
    `Один изолированный объект на прозрачном или чистом белом фоне #FFFFFF, без рук, без пола, без текста и рамок.`,
  ].join(' ');
}

// ============================================================
// Stage 4: Decorations Prompt (Non-Blocking Layer Only)
// ============================================================

export const DECOR_DIRECTION_OPTIONS: CraftDirectionOption[] = [
  { id: 'grass', title: 'Трава / кустики', hint: 'Уютная зелень у дорожки' },
  { id: 'flowers', title: 'Цветы / светящиеся бутоны', hint: 'Яркие акценты' },
  { id: 'trees', title: 'Деревья / колонны', hint: 'Крупный фоновый объект' },
  { id: 'mushrooms', title: 'Грибы / кристаллы', hint: 'Деталь сказочной среды' },
  { id: 'stones', title: 'Камни / руины', hint: 'Природный рельеф фона' },
  { id: 'lanterns', title: 'Фонари / огни', hint: 'Световая деталь атмосферы' },
  { id: 'runes', title: 'Знаки / указатели', hint: 'Подсказка направления пути' },
];

export function buildLesson3DecorPrompt(params: {
  directionId: string;
  customIdea: string;
  brief: Partial<GameBrief>;
}): string {
  const dirTitle =
    DECOR_DIRECTION_OPTIONS.find((d) => d.id === params.directionId)?.title || params.directionId;
  const idea = params.customIdea.trim() || dirTitle;
  const visualStyle = params.brief.visualStyle || 'яркий стилизованный 2D-арт';
  return [
    `Декоративный 2D-объект окружения для фона платформера: «${idea}» (${dirTitle}).`,
    `Вид строго сбоку (2D side-view), чистый выразительный силуэт, объект НЕ является преградой и НЕ мешает бегу героя.`,
    `Стиль: ${visualStyle}, мир: ${params.brief.world || 'игровой мир'}.`,
    `Один изолированный объект на прозрачном или чистом белом фоне #FFFFFF, без земли снизу и без текста.`,
  ].join(' ');
}

// ============================================================
// Stage 5: Panoramic Background Calculator, Validator & Prompt
// ============================================================

export type PanoramaAspectPreset = '21:9' | '4:1' | '8:1';

export interface PanoramaAspectSpec {
  id: PanoramaAspectPreset;
  label: string;
  ratio: number;
  recommendedColsRange: string;
  hint: string;
}

export const PANORAMA_ASPECT_PRESETS: PanoramaAspectSpec[] = [
  {
    id: '21:9',
    label: '21:9 (Кинопанорама)',
    ratio: 21 / 9,
    recommendedColsRange: '24–48 колонок',
    hint: 'Хорошо подходит для компактного или среднего уровня.',
  },
  {
    id: '4:1',
    label: '4:1 (Широкий мир)',
    ratio: 4,
    recommendedColsRange: '48–72 колонки',
    hint: 'Оптимально для полноценного Уровня 2 — плавная прокрутка без повторов.',
  },
  {
    id: '8:1',
    label: '8:1 (Длинная панорама)',
    ratio: 8,
    recommendedColsRange: '72+ колонок',
    hint: 'Для очень длинных уровней с разными пейзажами по ходу пути.',
  },
];

export interface PanoramaSizingInfo {
  preset: PanoramaAspectSpec;
  viewportWidth: number;
  viewportHeight: number;
  levelCols: number;
  tileSize: number;
  levelLengthPx: number;
  targetAspectRatio: number;
  minRecommendedWidthPx: number;
  idealRenderWidthPx: number;
  idealRenderHeightPx: number;
}

export function calculatePanoramaSizing(
  level: RunnerLevelConfig | undefined,
  presetId: PanoramaAspectPreset = '4:1',
): PanoramaSizingInfo {
  const preset =
    PANORAMA_ASPECT_PRESETS.find((p) => p.id === presetId) ?? PANORAMA_ASPECT_PRESETS[1];
  const viewportWidth = 960;
  const viewportHeight = 540;
  const levelCols = level?.tilemap?.cols || 52;
  const tileSize = level?.tilemap?.tileSize || 45;
  const levelLengthPx = levelCols * tileSize;
  const idealRenderHeightPx = 540;
  const idealRenderWidthPx = Math.round(idealRenderHeightPx * preset.ratio);
  const minRecommendedWidthPx = Math.max(1280, idealRenderWidthPx);

  return {
    preset,
    viewportWidth,
    viewportHeight,
    levelCols,
    tileSize,
    levelLengthPx,
    targetAspectRatio: preset.ratio,
    minRecommendedWidthPx,
    idealRenderWidthPx,
    idealRenderHeightPx,
  };
}

export interface PanoramaCheckFeedback {
  ok: boolean;
  isNarrowWarning: boolean;
  aspectRatio: number;
  message: string;
}

export function evaluatePanoramaDimensions(
  width: number | undefined,
  height: number | undefined,
  presetId: PanoramaAspectPreset = '4:1',
): PanoramaCheckFeedback {
  if (!width || !height || height <= 0) {
    return {
      ok: false,
      isNarrowWarning: false,
      aspectRatio: 0,
      message: 'Загрузи широкую панорамную картинку для Уровня 2.',
    };
  }
  const ratio = Number((width / height).toFixed(2));
  const targetRatio =
    PANORAMA_ASPECT_PRESETS.find((p) => p.id === presetId)?.ratio ?? 4;
  if (ratio < 1.85) {
    return {
      ok: true,
      isNarrowWarning: true,
      aspectRatio: ratio,
      message: `Размер ${width}×${height} (пропорция ${ratio}:1) слишком узкий для настоящей панорамы (нужно от 2.2:1, идеально ${presetId}). При движении камеры фон почти не будет двигаться.`,
    };
  }
  if (ratio < targetRatio * 0.7) {
    return {
      ok: true,
      isNarrowWarning: true,
      aspectRatio: ratio,
      message: `Размер ${width}×${height} (${ratio}:1) уже выбранного формата ${presetId}, но панорамная прокрутка уже работает плавно.`,
    };
  }
  return {
    ok: true,
    isNarrowWarning: false,
    aspectRatio: ratio,
    message: `Отличная широкая панорама ${width}×${height} (${ratio}:1)! Плавный обзор мира без склеек и растяжения.`,
  };
}

export function buildLesson3PanoramaPrompt(params: {
  presetId: PanoramaAspectPreset;
  customScene: string;
  brief: Partial<GameBrief>;
}): string {
  const spec =
    PANORAMA_ASPECT_PRESETS.find((p) => p.id === params.presetId) ?? PANORAMA_ASPECT_PRESETS[1];
  const world = params.brief.world || 'волшебный мир';
  const style = params.brief.visualStyle || 'яркий стилизованный 2D-арт для игры';
  const palette = params.brief.moodPalette || 'атмосферное дневное/сказочное освещение';
  const scene = params.customScene.trim() || `панорамный пейзаж локации «${world}»`;
  return [
    `Создай ОДНУ цельную широкую бесшовную 2D-панораму фона для 2D-платформера: ${scene}.`,
    `Формат кадра: сверхширокое полотно ${params.presetId} (соотношение сторон примерно ${spec.ratio.toFixed(1)}:1, например ${Math.round(540 * spec.ratio)}×540 px).`,
    `Стиль: ${style}. Палитра: ${palette}.`,
    `Изображение должно быть единым непрерывным пейзажем слева направо с мягкой глубиной фона (дальние силуэты, небо/свет, атмосфера), БЕЗ разрезов, БЕЗ коллажей, БЕЗ персонажей, БЕЗ платформ переднего плана и БЕЗ текста.`,
  ].join(' ');
}

// ============================================================
// Stage 6: Guided Level 2 Quest Definitions (1 step at a time)
// ============================================================

export interface Lesson3QuestDefinition {
  id: Lesson3QuestId;
  order: number;
  title: string;
  markPrompt: string;
  hint: string;
}

export const LESSON3_LEVEL2_QUESTS: Lesson3QuestDefinition[] = [
  {
    id: 'l3_q1_platform',
    order: 1,
    title: 'Поставь свою платформу',
    markPrompt: 'Выбери свою новую платформу и поставь хотя бы несколько блоков на Уровень 2.',
    hint: 'Нажми на свою платформу в палитре или открой «Мои ассеты» и нарисуй путь на сетке.',
  },
  {
    id: 'l3_q2_bonus',
    order: 2,
    title: 'Размести свой бонус',
    markPrompt: 'Добавь свой новый бонусный предмет на Уровень 2, чтобы его можно было подобрать.',
    hint: 'Поставь бонус над платформой или на пути героя.',
  },
  {
    id: 'l3_q3_decor',
    order: 3,
    title: 'Укрась уровень декором',
    markPrompt: 'Добавь декорацию на слой декора — она украсит мир и не будет мешать герою.',
    hint: 'Декор ставится на отдельный слой, через который герой свободно пробегает.',
  },
  {
    id: 'l3_q4_panorama',
    order: 4,
    title: 'Подключи панорамный фон',
    markPrompt: 'Выбери свою широкую панораму фоном Уровня 2.',
    hint: 'Панорама плавно движется за камерой при беге по уровню.',
  },
  {
    id: 'l3_q5_route',
    order: 5,
    title: 'Проверь путь до финиша',
    markPrompt: 'Убедись, что от старта можно допрыгать до финишного портала.',
    hint: 'Если есть ямы или высокие уступы, проверь расстояние прыжка героя.',
  },
  {
    id: 'l3_q6_playtest',
    order: 6,
    title: 'Сыграй и проверь Уровень 2',
    markPrompt: 'Нажми «Проверить уровень»: пробеги по платформе, подбери бонус, нажми атаку (J/X) и пройди до финиша!',
    hint: 'После живой проверки этот шаг засчитается автоматически.',
  },
];
