import storyDirDefendImg from '../assets/images/story_dir_defend_1797253383035.jpg';
import storyDirEscapeImg from '../assets/images/story_dir_escape_1797253383539.jpg';
import storyDirExploreImg from '../assets/images/story_dir_explore_1797253381696.jpg';
import storyDirRescueImg from '../assets/images/story_dir_rescue_1797253382822.jpg';
import storyDirTreasureImg from '../assets/images/story_dir_treasure_1797253381286.jpg';
import panoThemeFloatingIslandsImg from '../assets/images/pano_theme_floating_islands_1797327008261.jpg';
import panoThemeMagicForestImg from '../assets/images/pano_theme_magic_forest_1797327009127.jpg';
import panoThemeSpaceStationImg from '../assets/images/pano_theme_space_station_1797327010167.jpg';
import panoThemeUnderwaterWorldImg from '../assets/images/pano_theme_underwater_world_1797327009375.jpg';
import panoThemeAncientDesertImg from '../assets/images/pano_theme_ancient_desert_1797327010542.jpg';
import panoThemeNeonCityImg from '../assets/images/pano_theme_neon_city_1797327010527.jpg';
import {
  CHARACTER_PRESETS,
  getDefaultSurfaceTileRefForTheme,
} from '../assets/starterLibrary';
import { LESSON3_MAX_COINS } from '../data/rewardsConfig';
import { awardCoinsIdempotent } from '../storage/projectFactory';
import type {
  CoinWallet,
  DecorPlacementMode,
  GameBrief,
  Lesson3QuestId,
  LocomotionProfile,
  PlatformMaterialId,
  PlatformPlacementMode,
  PlatformShapeId,
  PlatformSizeId,
  Project,
  RunnerCharacterConfig,
  RunnerGameConfig,
  RunnerLevelConfig,
  ThemeId,
  TilemapLevelData,
} from '../types/project';
import {
  analyzeVideoBgRecommendation,
  cleanDuplicatedHeroText,
  extractHeroPassport,
  type VideoBgRecommendation,
} from './heroPromptBuilder';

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
    shortDesc: 'Человек, робот, рыцарь',
    anatomyRule: 'Герой стоит на двух ногах, использует руки или оружие без лишних конечностей.',
    meleeIdeas: [
      'Взмах рукой или инструментом вперёд',
      'Мощный выпад вперёд корпусом',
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
    shortDesc: 'Котёнок, волк, лис, лев',
    anatomyRule:
      'Строго на 4 лапах! Нельзя превращать животное в двуногого человека и нельзя рисовать человеческие руки.',
    meleeIdeas: [
      'Удар передней лапой вперёд',
      'Быстрый укус или выпад головой вперёд',
      'Стремительный рывок вперёд',
    ],
    rangedIdeas: [
      'Выброс светящейся искры из пасти вперёд',
      'Волна энергии от рыка вперёд',
    ],
  },
  {
    id: 'flying',
    title: 'На крыльях',
    shortDesc: 'Птица, бабочка, крылатое существо (Летающий)',
    anatomyRule:
      'Летающий герой с крыльями в воздухе; сохраняются крылья и форма тела без добавления человеческих рук или лишних ног.',
    meleeIdeas: [
      'Удар клювом или рывок вперёд',
      'Широкий взмах крылом вперёд',
      'Быстрое пикирование вперёд',
    ],
    rangedIdeas: [
      'Запуск светящегося пера вперёд',
      'Выстрел солнечной искрой из клюва вперёд',
    ],
  },
  {
    id: 'crawling',
    title: 'Ползает',
    shortDesc: 'Змея, червяк, жук, слизень',
    anatomyRule:
      'Ползучее тело без вертикальной человеческой стойки и без лишних рук! Атака выполняется изгибом корпуса, головой, клешнёй или хвостом.',
    meleeIdeas: [
      'Быстрый выпад головой вперёд',
      'Удар передней частью тела или клешнёй вперёд',
      'Хлёсткий удар хвостом вперёд',
    ],
    rangedIdeas: [
      'Выпуск светящегося сгустка энергии вперёд',
    ],
  },
  {
    id: 'serpentine',
    title: 'Змееподобный',
    shortDesc: 'Змея, червяк, длинный дракон без лап',
    anatomyRule:
      'Строго длинное гибкое тело без рук и ног! Атака выполняется изгибом корпуса, головой или хвостом.',
    meleeIdeas: [
      'Молниеносный выпад головой вперёд с изгибом тела',
      'Хлёсткий удар хвостом вперёд',
    ],
    rangedIdeas: [
      'Выброс энергетического импульса изо рта вперёд',
    ],
  },
  {
    id: 'hovering',
    title: 'Парит в воздухе',
    shortDesc: 'Призрак, дух, дрон',
    anatomyRule:
      'Парит над землёй без касания ногами; сохраняет свою форму (корпус/шар/плащ) без дорисованных ног и рук.',
    meleeIdeas: [
      'Энергетический рывок корпусом вперёд',
      'Импульсный толчок вперёд с коротким свечением по контуру',
    ],
    rangedIdeas: [
      'Выстрел энергетическим зарядом прямо из центра вперёд',
    ],
  },
  {
    id: 'custom',
    title: 'Особенный способ движения',
    shortDesc: 'Нестандартное фантастическое существо',
    anatomyRule: 'Точно сохраняет исходную анатомию и пропорции героя с базового изображения.',
    meleeIdeas: [
      'Направленный рывок или выпад вперёд в естественной для героя позе',
    ],
    rangedIdeas: [
      'Выпуск заряда энергии вперёд в сторону цели',
    ],
  },
];

/**
 * Exactly 6 child-friendly locomotion cards shown in the Lesson 3 Attack UI.
 * Legacy 'serpentine' projects cleanly highlight 'crawling' while preserving underlying semantics.
 */
export const LESSON3_LOCOMOTION_CARDS: Array<{
  id: LocomotionProfile;
  title: string;
  examples: string;
}> = [
  { id: 'biped', title: 'На двух ногах', examples: 'человек, робот, рыцарь' },
  { id: 'quadruped', title: 'На четырёх лапах', examples: 'котёнок, волк, лис, лев' },
  { id: 'flying', title: 'На крыльях', examples: 'птица, бабочка, крылатое существо' },
  { id: 'crawling', title: 'Ползает', examples: 'змея, червяк, слизень' },
  { id: 'hovering', title: 'Парит в воздухе', examples: 'призрак, дух, дрон' },
  { id: 'custom', title: 'Особенный способ движения', examples: 'нестандартное фантастическое существо' },
];

export interface LocomotionInferenceResult {
  profile: LocomotionProfile;
  confident: boolean;
  reason: string;
}

export function inferLocomotionProfileWithConfidence(
  brief: Partial<GameBrief>,
  character?: Partial<RunnerCharacterConfig>,
): LocomotionInferenceResult {
  if (character?.locomotionProfile) {
    return {
      profile: character.locomotionProfile,
      confident: true,
      reason: 'Выбрано в настройках героя',
    };
  }

  const appearance = brief.heroAppearance;
  const raw = [
    appearance?.creatureType === 'Свой вариант'
      ? appearance.customCreatureType
      : appearance?.creatureType,
    appearance?.customCreatureType,
    brief.hero,
    character?.name,
    appearance?.roleTrait,
    appearance?.customNotes,
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();

  if (!raw.trim()) {
    return {
      profile: 'biped',
      confident: false,
      reason: 'В описании пока мало подсказок о способе передвижения',
    };
  }

  if (/змея|удав|питон|черв|угорь|змейк|гусениц/.test(raw)) {
    return {
      profile: 'serpentine',
      confident: true,
      reason: 'По описанию герой ползает с гибким телом',
    };
  }
  if (/слиз|краб|жук|паук|улитк|черепах|ящер|скорпион|мурав/.test(raw)) {
    return {
      profile: 'crawling',
      confident: true,
      reason: 'По описанию герой ползает у земли',
    };
  }
  if (/птиц|сов|ор[ёе]л|ворон|чайк|летуч|фея|пчел|бабоч|дракон\s*крыл|крыл|пегас|грифон/.test(raw)) {
    return {
      profile: 'flying',
      confident: true,
      reason: 'По описанию у героя есть крылья',
    };
  }
  if (/лис|кот|кот[ёе]нок|кошк|собак|волк|тигр|лев|медвед|лошад|конь|олен|кролик|заяц|ёж|еж|хомяк|п[ёе]с|щенок/.test(raw)) {
    return {
      profile: 'quadruped',
      confident: true,
      reason: 'По описанию герой передвигается на четырёх лапах',
    };
  }
  if (/призрак|привид|дрон|сфер|облач|огон[ёе]к|дух|парящ|голограмм/.test(raw)) {
    return {
      profile: 'hovering',
      confident: true,
      reason: 'По описанию герой парит в воздухе',
    };
  }
  if (/человек|девоч|мальч|рыцар|воин|маг|волшеб|робот|андроид|киборг|космонавт|пилот|ниндзя|самурай|исследователь|гуманоид/.test(raw)) {
    return {
      profile: 'biped',
      confident: true,
      reason: 'По описанию герой передвигается на двух ногах',
    };
  }

  if (character?.presetId && (!character.poses?.idle || character.poses.idle.startsWith('preset:'))) {
    const preset = CHARACTER_PRESETS.find((p) => p.id === character.presetId);
    if (preset) {
      return {
        profile: 'biped',
        confident: true,
        reason: `Определено по базовому герою «${preset.name}»`,
      };
    }
  }

  // Generic words like "животное" or "фантастическое существо" are ambiguous -> ask the child explicitly
  return {
    profile: 'biped',
    confident: false,
    reason: 'По описанию нельзя однозначно понять, как герой двигается',
  };
}

export function inferLocomotionProfileFromHero(
  brief: Partial<GameBrief>,
  character?: Partial<RunnerCharacterConfig>,
): LocomotionProfile {
  return inferLocomotionProfileWithConfidence(brief, character).profile;
}

export function getLocomotionOption(profile?: LocomotionProfile): LocomotionProfileOption {
  return (
    LOCOMOTION_PROFILE_OPTIONS.find((p) => p.id === (profile || 'biped')) ??
    LOCOMOTION_PROFILE_OPTIONS[0]
  );
}

/**
 * Filters and returns creature-specific attack action ideas matching both locomotion
 * AND creature subtype (e.g. kitten vs robot vs wizard vs bird) without ever offering
 * human hands/swords to quadrupeds or non-humanoids.
 */
export function getCreatureAttackIdeas(params: {
  locomotionProfile: LocomotionProfile;
  attackType: 'melee' | 'ranged';
  brief?: Partial<GameBrief>;
  heroName?: string;
}): string[] {
  const raw = [
    params.heroName,
    params.brief?.hero,
    params.brief?.heroAppearance?.creatureType,
    params.brief?.heroAppearance?.customCreatureType,
    params.brief?.heroAppearance?.roleTrait,
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();

  const isRobot = /робот|дрон|киборг|андроид|мех/.test(raw);
  const isMage = /маг|волшеб|чароде|ведьм|фея|кристалл/.test(raw);
  const isFelineOrCanine = /кот|кот[ёе]нок|кошк|лис|волк|собак|щенок|лев|тигр/.test(raw);
  const isBird = /птиц|сов|ор[ёе]л|ворон|чайк|попуга/.test(raw);

  if (params.locomotionProfile === 'quadruped') {
    if (params.attackType === 'melee') {
      return isFelineOrCanine
        ? [
            'Удар передней лапой вперёд',
            'Быстрый укус в коротком рывке',
            'Стремительный прыжок-рывок вперёд',
          ]
        : [
            'Удар передней лапой вперёд',
            'Толчок головой или плечом вперёд',
            'Стремительный рывок вперёд на четырёх лапах',
          ];
    }
    return [
      'Выброс светящейся искры из пасти вперёд',
      'Мощная звуковая волна или рык вперёд',
      'Магический заряд от усов или лба вперёд',
    ];
  }

  if (params.locomotionProfile === 'flying') {
    if (params.attackType === 'melee') {
      return isBird
        ? [
            'Быстрый удар клювом вперёд',
            'Широкий взмах крылом вперёд',
            'Стремительное пикирование вперёд',
          ]
        : [
            'Широкий взмах крыльями вперёд',
            'Стремительное пикирование вперёд',
            'Рывок корпусом в полёте',
          ];
    }
    return isBird
      ? [
          'Запуск светящегося пера вперёд',
          'Выстрел солнечной искрой из клюва вперёд',
        ]
      : [
          'Магический импульс взмахом крыльев вперёд',
          'Выстрел светящейся сферой вперёд в полёте',
        ];
  }

  if (params.locomotionProfile === 'crawling' || params.locomotionProfile === 'serpentine') {
    if (params.attackType === 'melee') {
      return [
        'Быстрый выпад головой вперёд',
        'Хлёсткий удар хвостом вперёд',
        'Резкий выпад передней частью тела',
      ];
    }
    return [
      'Выпуск светящегося сгустка энергии вперёд',
      'Импульс энергии изо рта вперёд',
    ];
  }

  if (params.locomotionProfile === 'hovering') {
    if (params.attackType === 'melee') {
      return [
        'Энергетический рывок корпусом вперёд',
        'Импульсный толчок вперёд в парении',
      ];
    }
    return [
      'Выстрел энергетическим зарядом из центра вперёд',
      'Запуск светящейся сферы вперёд',
    ];
  }

  if (params.locomotionProfile === 'custom') {
    if (params.attackType === 'melee') {
      return [
        'Рывок вперёд своей основной частью тела',
        'Направленный выпад вперёд в естественной для героя позе',
      ];
    }
    return ['Выпуск энергетического заряда вперёд в сторону цели'];
  }

  // biped
  if (isRobot) {
    return params.attackType === 'melee'
      ? [
          'Удар металлическим манипулятором вперёд',
          'Выпад выдвижным инструментом или энерго-клинком',
          'Мощный толчок корпусом вперёд',
        ]
      : [
          'Выстрел лазерным импульсом из руки-пушки вперёд',
          'Запуск энергетического заряда из ладони или визора',
        ];
  }

  if (isMage) {
    return params.attackType === 'melee'
      ? [
          'Взмах волшебным посохом или палочкой вперёд',
          'Энергетический удар ладонью вперёд',
          'Рывок с защитным движением вперёд',
        ]
      : [
          'Направленный магический жест рукой вперёд',
          'Выпуск светящегося заклинания с кончика посоха',
        ];
  }

  return getLocomotionOption('biped')[params.attackType === 'ranged' ? 'rangedIdeas' : 'meleeIdeas'];
}

export function getAttackPromptBackgroundRecommendation(
  brief: Partial<GameBrief>,
  sampledHeroColors?: Array<[number, number, number]>,
): VideoBgRecommendation {
  return analyzeVideoBgRecommendation(
    brief.heroAppearance,
    brief as GameBrief,
    sampledHeroColors,
  );
}

export function buildLesson3AttackPosePrompt(params: {
  heroName: string;
  brief: Partial<GameBrief>;
  locomotionProfile: LocomotionProfile;
  customLocomotionLabel?: string;
  attackType: 'melee' | 'ranged';
  attackActionIdea: string;
  sampledHeroColors?: Array<[number, number, number]>;
}): string {
  const opt = getLocomotionOption(params.locomotionProfile);
  const fullBrief = params.brief as GameBrief;
  const passport = extractHeroPassport(fullBrief, params.brief.heroAppearance);
  const bgRec = analyzeVideoBgRecommendation(
    params.brief.heroAppearance,
    fullBrief,
    params.sampledHeroColors,
  );

  const cleanHeroName = cleanDuplicatedHeroText(params.heroName || '');
  const isGenericName =
    !cleanHeroName ||
    cleanHeroName.toLowerCase() === 'герой' ||
    cleanHeroName.toLowerCase() === 'твой герой' ||
    cleanHeroName.toLowerCase() === 'главный герой' ||
    cleanHeroName.toLowerCase() === 'оригинальный игровой герой';
  const hasRealHeroTraits =
    !isGenericName ||
    Boolean(params.brief.hero?.trim()) ||
    Boolean(params.brief.heroAppearance?.creatureType?.trim());

  const subjectLine = hasRealHeroTraits
    ? `${!isGenericName ? `${cleanHeroName} — ` : ''}${passport.summary}`
    : 'героя с прикреплённого базового изображения (Idle)';

  const creatureDetailsLabel =
    passport.creatureType && passport.creatureType !== 'оригинальный игровой герой'
      ? passport.creatureType.toLowerCase()
      : opt.title.toLowerCase();

  const traitsDetails = [
    `существо: ${creatureDetailsLabel}`,
    `роль: ${passport.roleTrait.toLowerCase()}`,
    `приметы и детали: ${passport.faceAndTraits.toLowerCase()}`,
    `одежда или покров: ${passport.clothing.toLowerCase()}`,
    `аксессуары: ${passport.accessories.toLowerCase()}`,
    `цвета: ${passport.colors.toLowerCase()}`,
  ].join('; ');

  const defaultIdeas = getCreatureAttackIdeas({
    locomotionProfile: params.locomotionProfile,
    attackType: params.attackType,
    brief: params.brief,
    heroName: params.heroName,
  });
  const actionLine = params.attackActionIdea.trim() || defaultIdeas[0] || opt.meleeIdeas[0];
  const anatomyCustomNote =
    params.locomotionProfile === 'custom' && params.customLocomotionLabel?.trim()
      ? `Особенность движения: ${params.customLocomotionLabel.trim()}. `
      : '';

  const singleBgLine =
    bgRec.recommended.id === 'clean-white'
      ? 'Фон: один чистый однотонный белый фон (#FFFFFF) без градиентов, теней и рисунка.'
      : `Фон: один чистый однотонный ${bgRec.recommended.promptDesc} (${bgRec.recommended.hex}) без градиентов и теней, чтобы светлые детали героя чётко выделялись.`;

  return [
    `Создай ОДНУ статичную позу атаки (один PNG-кадр) для того же самого героя с прикреплённого базового изображения (Idle): ${subjectLine}.`,
    `Внешность сохраняется строго без изменений (${traitsDetails}).`,
    `Способ передвижения и строение тела (${opt.title}): ${anatomyCustomNote}${opt.anatomyRule}`,
    `Движение на картинке: ${actionLine}.`,
    `Ракурс и кадр (1:1 Профиль): строго вид сбоку (2D side-view), герой смотрит и атакует вправо, показан целиком от головы и ушей до подошв ног/лап, хвост, крылья и оружие не обрезаются краями, с небольшим отступом ~10% от краёв, стоит на той же линии земли и в том же масштабе, что и на базовой позе.`,
    `Стиль: ${passport.visualStyle}.`,
    `СТРОГО ЗАПРЕЩЕНО: не превращай животное/птицу/змею в двуногого человека; не рисуй человеческие руки там, где их нет; не добавляй вылетающие снаряды, взрывы, вспышки магии, линии скорости, других персонажей, рамки, коллаж, сетку спрайт-листа или текст.`,
    singleBgLine,
  ].join(' ');
}

export function buildLesson3ProjectilePrompt(params: {
  heroName: string;
  brief: Partial<GameBrief>;
  idea: string;
}): string {
  const idea = params.idea.trim() || 'энергетический заряд';
  const style = params.brief.visualStyle || 'яркий стилизованный 2D-спрайт';
  const heroLabel = cleanDuplicatedHeroText(params.heroName || '') || 'главного героя';
  return `Маленький 2D-снаряд для игры («${idea}») для героя «${heroLabel}», летящий слева направо, формат 1:1 «Профиль». Стиль: ${style}. Один крупный компактный чёткий силуэт в центре (75% кадра, с аккуратным отступом 12% от краёв), без героя, на одном чистом однотонном белом фоне (#FFFFFF), без рамки и без текста.`;
}

// ============================================================
// Stage 0: Game Opening Story Directions & Natural Generator
// ============================================================

export interface StoryTonePreset {
  id: string;
  label: string;
  hint: string;
  spriteKey: string;
  imageSrc: string;
}

export const STORY_TONE_PRESETS: StoryTonePreset[] = [
  {
    id: 'explore',
    label: 'Исследование нового мира',
    hint: 'Герой отправляется в неизвестный мир, чтобы узнать, какие тайны он скрывает.',
    spriteKey: 'world-forest',
    imageSrc: storyDirExploreImg,
  },
  {
    id: 'treasure',
    label: 'Поиск сокровищ',
    hint: 'Герой узнаёт о древнем сокровище и отправляется на его поиски.',
    spriteKey: 'scene-env-artifact',
    imageSrc: storyDirTreasureImg,
  },
  {
    id: 'rescue',
    label: 'Спасение',
    hint: 'Миру или его жителям грозит опасность. Герой должен им помочь.',
    spriteKey: 'scene-env-portal',
    imageSrc: storyDirRescueImg,
  },
  {
    id: 'defend',
    label: 'Защита мира',
    hint: 'Неизвестная сила угрожает родному миру героя.',
    spriteKey: 'scene-emotion-brave',
    imageSrc: storyDirDefendImg,
  },
  {
    id: 'escape',
    label: 'Побег',
    hint: 'Герой оказывается в опасном месте и должен найти путь к свободе.',
    spriteKey: 'backup-cave',
    imageSrc: storyDirEscapeImg,
  },
];

function normalizeStoryDirectionId(raw?: string): string {
  if (!raw) return 'explore';
  if (raw === 'adventure') return 'explore';
  if (raw === 'mystery') return 'treasure';
  if (raw === 'challenge') return 'defend';
  return STORY_TONE_PRESETS.some((p) => p.id === raw) ? raw : 'explore';
}

function isGenericWorldFallback(val: string): boolean {
  const lower = val.trim().toLowerCase();
  return (
    !lower ||
    lower === 'игровой мир' ||
    lower === 'приключенческий игровой мир' ||
    lower === 'таинственный мир' ||
    lower === 'неизвестный мир' ||
    lower === 'новый мир' ||
    lower === 'мир игры' ||
    /^уровень\s*\d+/i.test(lower)
  );
}

const GENERIC_OR_VISUAL_HERO_TERMS = [
  'герой',
  'твой герой',
  'наш герой',
  'наш отважный герой',
  'главный герой',
  'оригинальный игровой герой',
  'персонаж',
  'животное',
  'человек',
  'робот',
  'существо',
  'птица',
  'птица / крылатое существо',
  'сказочное существо',
  'фантастическое существо',
  'исследователь',
  'смелый исследователь',
  'быстрый курьер',
  'искатель сокровищ',
  'хранитель мира',
  'весёлый изобретатель',
  'веселый изобретатель',
  'отважный путешественник',
  'свой вариант',
];

const VISUAL_OR_STATS_PATTERN =
  /[,();]|молодой взрослый|реб[ёе]нок|подросток|взрослый|\d+\s*(?:лет|год|хп|hp|ур|уров)|возраст|рост|вес|сила|ловкост|скорост|здоровь|брон|хвост|крылышк|крыль|рюкзак|куртк|кед|кроссов|очки|визор|волос|ушки|шлем|плащ|жилет|шерст|шарф|цвет|оттен|бирюзов|золотист|фиолетов|кораллов|небесн|изумруд|графит|белоснеж|веснушк|улыбк|глаза|лап|ног|рук|клюв|рог/i;

function isLikelyProperHeroName(val: string): boolean {
  const trimmed = cleanDuplicatedHeroText(val || '');
  if (!trimmed) return false;
  const lower = trimmed.toLowerCase();
  if (GENERIC_OR_VISUAL_HERO_TERMS.includes(lower)) return false;
  if (VISUAL_OR_STATS_PATTERN.test(trimmed)) return false;
  const words = trimmed.split(/\s+/).filter(Boolean);
  if (words.length === 0 || words.length > 2) return false;
  if (trimmed.length > 22) return false;
  return true;
}

function lcFirst(text: string): string {
  if (!text) return '';
  return text.charAt(0).toLowerCase() + text.slice(1);
}

function ucFirst(text: string): string {
  if (!text) return '';
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function stripTrailingPunctuation(text: string): string {
  return text.trim().replace(/[.!?,;:]+$/g, '').trim();
}

type RussianGrammarKind = 'm' | 'f' | 'n' | 'pl' | 'wrapped';

function detectWorldGrammar(worldName: string): {
  label: string;
  grammar: RussianGrammarKind;
  hasWorldWord: boolean;
} {
  const clean = stripTrailingPunctuation(worldName);
  const lower = clean.toLowerCase();
  const hasWorldWord = /\bмир\b/i.test(lower);

  if (/(острова|пещеры|земли|горы|руины|джунгли|леса|облака|равнины|поля|края|туннели)$/i.test(lower)) {
    return { label: clean, grammar: 'pl', hasWorldWord };
  }
  if (/(станция|долина|пустыня|пещера|планета|крепость|башня|галактика|страна|бухта|роща|поляна|деревня|тропа|цитадель)$/i.test(lower)) {
    return { label: clean, grammar: 'f', hasWorldWord };
  }
  if (/(царство|королевство|подземелье|море|озеро|небо|побережье|ущелье|зазеркалье|пространство)$/i.test(lower)) {
    return { label: clean, grammar: 'n', hasWorldWord };
  }
  if (/(лес|остров|город|замок|мир|край|космос|лабиринт|каньон|порт|храм|океан|сад|берег|парк|городок)$/i.test(lower)) {
    return { label: clean, grammar: 'm', hasWorldWord };
  }
  return { label: clean, grammar: 'wrapped', hasWorldWord };
}

function inferThemeFallbackWorld(themeId?: ThemeId): string {
  switch (themeId) {
    case 'space':
      return 'Звёздный космос';
    case 'underwater':
      return 'Подводный риф';
    case 'desert':
      return 'Золотая пустыня';
    case 'ice':
      return 'Ледяная долина';
    case 'cyber':
      return 'Неоновый город';
    case 'clouds':
      return 'Облачный край';
    case 'forest':
      return 'Волшебный лес';
    default:
      return '';
  }
}

function formatWorldPhraseVariants(worldName: string, gameTitle: string, themeId?: ThemeId): {
  subject: string;
  subjectShort: string;
  stretchesVerb: string;
  inDangerVerb: string;
  locative: string;
  genitive: string;
} {
  const effectiveWorld = worldName || inferThemeFallbackWorld(themeId);
  if (!effectiveWorld) {
    if (gameTitle) {
      return {
        subject: `Удивительный мир «${gameTitle}»`,
        subjectShort: `мир «${gameTitle}»`,
        stretchesVerb: 'раскинулся',
        inDangerVerb: 'оказался',
        locative: `В мире «${gameTitle}»`,
        genitive: `мира «${gameTitle}»`,
      };
    }
    return {
      subject: 'Удивительный неизведанный край',
      subjectShort: 'этот край',
      stretchesVerb: 'раскинулся',
      inDangerVerb: 'оказался',
      locative: 'В далёких землях',
      genitive: 'этих земель',
    };
  }

  const info = detectWorldGrammar(effectiveWorld);
  if (info.grammar === 'pl') {
    return {
      subject: info.label,
      subjectShort: info.label,
      stretchesVerb: 'раскинулись',
      inDangerVerb: 'оказались',
      locative: `На просторах «${info.label}»`,
      genitive: `земель «${info.label}»`,
    };
  }
  if (info.grammar === 'f') {
    return {
      subject: info.label,
      subjectShort: info.label,
      stretchesVerb: 'раскинулась',
      inDangerVerb: 'оказалась',
      locative: `На территории «${info.label}»`,
      genitive: `локации «${info.label}»`,
    };
  }
  if (info.grammar === 'n') {
    return {
      subject: info.label,
      subjectShort: info.label,
      stretchesVerb: 'раскинулось',
      inDangerVerb: 'оказалось',
      locative: `Среди просторов «${info.label}»`,
      genitive: `просторов «${info.label}»`,
    };
  }
  if (info.grammar === 'm') {
    return {
      subject: info.label,
      subjectShort: info.label,
      stretchesVerb: 'раскинулся',
      inDangerVerb: 'оказался',
      locative: `Среди просторов «${info.label}»`,
      genitive: info.hasWorldWord ? 'этих земель' : `края «${info.label}»`,
    };
  }
  return {
    subject: `Удивительный мир «${info.label}»`,
    subjectShort: `мир «${info.label}»`,
    stretchesVerb: 'раскинулся',
    inDangerVerb: 'оказался',
    locative: `В мире «${info.label}»`,
    genitive: `мира «${info.label}»`,
  };
}

const INFINITIVE_START_RE =
  /^(найти|отыскать|собрать|спасти|защитить|добраться|дойти|открыть|раскрыть|вернуть|выбраться|победить|помочь|пройти|преодолеть|узнать|исследовать|изучить|остановить|освободить|достичь|сохранить)\b/i;

function extractCleanInfinitiveGoal(rawGoal: string): string {
  const cleaned = stripTrailingPunctuation(cleanDuplicatedHeroText(rawGoal || ''));
  if (!cleaned || cleaned.length > 50) return '';
  if (/уровень\s*\d+/i.test(cleaned)) return '';
  if (!INFINITIVE_START_RE.test(cleaned)) return '';
  return lcFirst(cleaned);
}

function extractThematicTreasureNoun(
  brief: Partial<GameBrief>,
  runner?: Partial<RunnerGameConfig>,
): string {
  const objectLabels = Object.values(runner?.objectSettings || {})
    .map((o) => o?.title || '')
    .join(' ');
  const combined = `${brief.item || ''} ${brief.goal || ''} ${objectLabels}`.toLowerCase();
  if (/кристалл/.test(combined)) return 'древние кристаллы';
  if (/артефакт/.test(combined)) return 'таинственные артефакты';
  if (/ключ/.test(combined)) return 'потерянные ключи';
  if (/зв[ёе]зд/.test(combined)) return 'сияющие звёзды';
  if (/монет/.test(combined)) return 'золотые монеты';
  if (/реликв/.test(combined)) return 'древние реликвии';
  return 'удивительные сокровища';
}

function extractAtmosphereMoodCue(brief: Partial<GameBrief>): string {
  const combined = `${brief.genre || ''} ${brief.visualStyle || ''}`.toLowerCase();
  if (/сказ|волшеб|фэнтез|маги/.test(combined)) return 'волшебными чудесами';
  if (/тайн|детектив|мистик|загад/.test(combined)) return 'неразгаданными загадками';
  if (/космос|фантаст|кибер|будущ/.test(combined)) return 'звёздными открытиями';
  if (/мульт|ярк|весел|комед/.test(combined)) return 'весёлыми сюрпризами';
  if (/ретро|пиксел|аркад/.test(combined)) return 'динамичными испытаниями';
  return 'удивительными открытиями';
}

function cleanStoryTitle(rawTitle: string): string {
  const cleaned = rawTitle
    .replace(/\s+/g, ' ')
    .replace(/«\s*»/g, '')
    .trim();
  if (cleaned.length <= 45) return cleaned;
  const shortened = cleaned.slice(0, 44);
  const lastSpace = shortened.lastIndexOf(' ');
  return (lastSpace > 20 ? shortened.slice(0, lastSpace) : shortened)
    .replace(/[:—–,-]+$/, '')
    .trim();
}

function polishStoryText(rawText: string): string {
  return rawText
    .replace(/«\s*»/g, '')
    .replace(/\(\s*\)/g, '')
    .replace(/\s+([,.!?])/g, '$1')
    .replace(/([.!?])\s*\1+/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

export interface StoryValidationResult {
  sentenceCount: number;
  charCount: number;
  titleCharCount: number;
  isRecommendedLength: boolean;
  titleWarning?: string;
  textWarning?: string;
}

export function validateStoryIntroInputs(title: string, text: string): StoryValidationResult {
  const cleanTitle = (title || '').trim();
  const cleanText = (text || '').trim();
  const sentences = cleanText
    .split(/[.!?…]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  const sentenceCount = sentences.length;
  const charCount = cleanText.length;
  const titleCharCount = cleanTitle.length;
  const isRecommendedLength =
    charCount >= 130 && charCount <= 260 && sentenceCount >= 2 && sentenceCount <= 4;

  let titleWarning: string | undefined;
  if (titleCharCount > 45) {
    titleWarning =
      'Заголовок длинноват — лучше уложиться в 45 символов, чтобы он красиво смотрелся в 1–2 строки.';
  }

  let textWarning: string | undefined;
  if (charCount > 350 || sentenceCount > 4) {
    textWarning =
      'История получилась длинной. Сократи её до 2–4 коротких предложений (до 350 символов), чтобы заставка легко читалась.';
  }

  return {
    sentenceCount,
    charCount,
    titleCharCount,
    isRecommendedLength,
    titleWarning,
    textWarning,
  };
}

export interface GeneratedStoryIntro {
  title: string;
  text: string;
}

export function buildGameIntroStoryDraft(params: {
  brief: Partial<GameBrief>;
  runnerGame?: Partial<RunnerGameConfig>;
  presetId?: string;
  variantIndex?: number;
}): GeneratedStoryIntro {
  const dir = normalizeStoryDirectionId(params.presetId);
  const variant = Math.abs(params.variantIndex || 0) % 5;
  const runner = params.runnerGame;
  const brief = params.brief;

  // Story character data: ONLY real proper name if specified; never appearance/age/clothes/body/stats.
  const charNameCandidate = cleanDuplicatedHeroText(runner?.character?.name || '');
  const briefHeroCandidate = cleanDuplicatedHeroText(brief.hero || '');
  const properName = isLikelyProperHeroName(charNameCandidate)
    ? charNameCandidate
    : isLikelyProperHeroName(briefHeroCandidate)
      ? briefHeroCandidate
      : '';

  const isFemale = brief.heroAppearance?.genderOption === 'Девочка / девушка';
  const heroNom = properName || 'наш герой';
  const heroCap = ucFirst(heroNom);
  const heroAlt = properName || 'путешественник';
  const heroAltCap = ucFirst(heroAlt);
  const pronounNom = isFemale ? 'она' : 'он';
  const pronounAcc = isFemale ? 'её' : 'его';
  const pronounDat = isFemale ? 'ей' : 'ему';

  const rawWorld = cleanDuplicatedHeroText(brief.world || '');
  const worldName = !isGenericWorldFallback(rawWorld) ? rawWorld : '';
  const rawGameTitle = cleanDuplicatedHeroText(brief.title || runner?.startScreen?.title || '');
  const gameTitle =
    rawGameTitle && rawGameTitle.toLowerCase() !== 'моя игра' ? rawGameTitle : '';

  const world = formatWorldPhraseVariants(worldName, gameTitle, runner?.themeId);
  const goalInf = extractCleanInfinitiveGoal(brief.goal || '');
  const moodCue = extractAtmosphereMoodCue(brief);
  const titleHint = gameTitle && gameTitle !== worldName ? `«${gameTitle}»` : '';

  if (dir === 'treasure') {
    const relicNoun = extractThematicTreasureNoun(brief, runner);
    const titles = [
      worldName ? `Тайна сокровищ: ${worldName}` : titleHint ? `Клад игры ${titleHint}` : 'Тайна древних сокровищ',
      'Легенда о потерянном кладе',
      'След редкой находки',
      'Секрет забытых сокровищ',
      'Карта далёких наград',
    ];
    const goalPart = goalInf || 'раскрыть главную тайну';
    const texts = [
      `${world.locative} спрятаны ${relicNoun}, о которых сложено немало легенд. ${heroCap} отправляется в путь, но дорогу охраняют хитрые преграды. Удастся ли ${pronounDat} дойти до цели?`,
      `${world.locative} хранится древний секрет, скрытый вдали от обычных троп. ${heroAltCap} выходит в дорогу, чтобы ${goalPart} и найти заветный клад. Приключение начинается!`,
      `Старинная карта указывает туда, где покоятся ${relicNoun}. ${heroCap} делает первый шаг навстречу испытаниям. Впереди ждут смелые прыжки и долгожданные находки.`,
      `Давным-давно в пределах ${world.genitive} пропали главные реликвии. Теперь ${heroNom} отправляется в дорогу за сокровищами, чтобы вернуть их и проверить свою смелость.`,
      `Среди тишины ${world.genitive} вспыхнул таинственный знак, ведущий к кладу. ${heroCap} спешит по следу ${relicNoun}, не зная, какие испытания ждут за следующим поворотом.`,
    ];
    return {
      title: cleanStoryTitle(titles[variant]),
      text: polishStoryText(texts[variant]),
    };
  }

  if (dir === 'rescue') {
    const titles = [
      worldName ? `Спасение: ${worldName}` : titleHint ? `Спасение в ${titleHint}` : 'Последняя надежда',
      'Сигнал о помощи',
      'Дорога к спасению',
      'Время выручать друзей',
      'Луч надежды',
    ];
    const goalPart = goalInf || 'вернуть миру спокойствие';
    const texts = [
      `${world.subject} ${world.inDangerVerb} в опасности, и местные жители ждут помощи. ${heroCap} отправляется в дорогу, чтобы преодолеть преграды и ${goalPart}.`,
      `Тревожный сигнал нарушил покой ${world.genitive}. Дороги стали непростыми, но ${heroNom} не оставляет друзей в беде. Пора сделать первый шаг к спасению!`,
      `Далеко за горизонтом прозвучал зов о помощи. Лишь ${heroNom} решается отправиться в путь, чтобы выручить всех, кто ждёт поддержки. Приключение начинается прямо сейчас!`,
      `${world.locative} сгустились тени, и знакомые тропы оказались перекрыты. ${heroCap} выходит навстречу испытаниям, чтобы пройти путь до конца и принести надежду.`,
      `Когда в родных краях случается беда, медлить нельзя. ${heroAltCap} спешит сквозь незнакомые земли на выручку, полагаясь только на отвагу и решимость.`,
    ];
    return {
      title: cleanStoryTitle(titles[variant]),
      text: polishStoryText(texts[variant]),
    };
  }

  if (dir === 'defend') {
    const titles = [
      worldName ? `На страже: ${worldName}` : titleHint ? `Защита ${titleHint}` : 'На защите родного мира',
      'Хранитель спокойствия',
      'Тень над горизонтом',
      'Рубеж отваги',
      'Щит родного края',
    ];
    const goalPart = goalInf || 'дать отпор незваной угрозе';
    const texts = [
      `Неизвестная сила угрожает покою ${world.genitive}. ${heroCap} встаёт на защиту родных земель, чтобы ${goalPart} и сохранить свет этого мира.`,
      `${world.locative} всегда царила тишина, но у границ появилась новая угроза. ${heroAltCap} выходит навстречу испытаниям, ведь от ${pronounAcc} смелости зависит будущее всех жителей.`,
      `Когда привычный покой оказался под ударом, медлить больше нельзя. ${heroCap} выбирает самый трудный маршрут, чтобы остановить опасность и защитить дом.`,
      `${world.locative} начались тревожные перемены, и впереди выросли преграды. ${heroCap} готов принять вызов, пройти весь путь и вернуть спокойствие на эти просторы.`,
      `Над горизонтом ${world.genitive} сгустились тучи нежданной беды. Только ${heroNom} может встать на пути угрозы и отстоять родной край в честном испытании.`,
    ];
    return {
      title: cleanStoryTitle(titles[variant]),
      text: polishStoryText(texts[variant]),
    };
  }

  if (dir === 'escape') {
    const titles = [
      worldName ? `Побег: ${worldName}` : titleHint ? `Выход из ${titleHint}` : 'Дорога к свободе',
      'Путь к открытому небу',
      'Рывок через преграды',
      'Выход из лабиринта',
      'Последний шаг к выходу',
    ];
    const goalPart = goalInf || 'найти дорогу домой';
    const texts = [
      `${heroCap} оказывается в запутанном месте, откуда не так просто выбраться. Впереди ждут крутые уступы и преграды, но нужно ${goalPart}. Сможет ли ${properName || pronounNom} дойти до выхода?`,
      `${world.locative} сомкнулись стены, и привычный путь назад исчез. ${heroAltCap} делает глубокий вдох и начинает рывок к свободе. Каждая минута на счету!`,
      `Время не ждёт: за спиной захлопнулись ворота, а тропа ведёт через опасные преграды. ${heroCap} устремляется вперёд, чтобы прорваться к открытому горизонту.`,
      `Выбраться из ловушки под силу только тому, кто не сдаётся. ${heroCap} ищет верный путь среди препятствий, шаг за шагом приближаясь к свободе.`,
      `Ночная тишина ${world.genitive} скрывает хитрый лабиринт без подсказок. Лишь смелый рывок вперёд поможет отыскать заветный выход и вернуться к свету.`,
    ];
    return {
      title: cleanStoryTitle(titles[variant]),
      text: polishStoryText(texts[variant]),
    };
  }

  // explore (default)
  const titles = [
    worldName ? `Тайны: ${worldName}` : titleHint ? `Дорога ${titleHint}` : 'За горизонтом приключений',
    'Дальняя дорога',
    'Зов неизведанных земель',
    'Вперёд, к новым открытиям',
    'Неизведанная тропа',
  ];
  const goalPart = goalInf || 'узнать, какие тайны скрываются впереди';
  const texts = [
    `Далеко за горизонтом ${world.stretchesVerb} ${worldName ? world.subjectShort : 'удивительный неизведанный край'} с ${moodCue}. ${heroCap} отправляется в путь, чтобы ${goalPart}.`,
    `${world.locative} открылась таинственная тропа, по которой ещё никто не ходил. ${heroAltCap} решает проверить, куда она ведёт. Так начинается большое путешествие!`,
    `Утренний ветер приносит загадочные знаки из дальних земель. ${heroCap} выходит в неизвестный мир, чтобы шаг за шагом раскрыть его секреты.`,
    `За краем знакомой карты начинается совершенно новый мир, где всё ещё впереди. ${heroCap} набирается смелости и делает первый шаг навстречу приключениям.`,
    `Никто ещё не добирался до самых дальних уголков ${world.genitive}. Настало время пройти по незнакомым тропам и увидеть их тайны своими глазами!`,
  ];
  return {
    title: cleanStoryTitle(titles[variant]),
    text: polishStoryText(texts[variant]),
  };
}

/** @deprecated Use buildGameIntroStoryDraft */
export const buildLevel2StoryDraft = buildGameIntroStoryDraft;

export function generateLevel2StoryIntro(
  brief: Partial<GameBrief>,
  presetId = 'explore',
  options?: { runnerGame?: Partial<RunnerGameConfig>; variantIndex?: number },
): string {
  return buildGameIntroStoryDraft({
    brief,
    runnerGame: options?.runnerGame,
    presetId,
    variantIndex: options?.variantIndex,
  }).text;
}

// ============================================================
// Stage 2: Custom Platform Sizes, Silhouettes, Materials & Prompt
// ============================================================

export interface CraftDirectionOption {
  id: string;
  title: string;
  hint: string;
}

export interface PlatformSizeSpec {
  id: PlatformSizeId;
  title: string;
  ratioLabel: string;
  widthCells: number;
  heightCells: number;
  placementMode: PlatformPlacementMode;
  placementLabel: string;
  summary: string;
  recommendedPxLabel: string;
  promptAspectText: string;
  generationFormatRatio: '1:1' | '16:9' | '4:1';
  generationFormatName: string;
  generationFormatHint: string;
  generationFormatExplanation: string;
  promptFormatRequirement: string;
  virtualWidthPx: number;
  virtualHeightPx: number;
  recommended?: boolean;
}

export const PLATFORM_SIZE_OPTIONS: PlatformSizeSpec[] = [
  {
    id: '1x1',
    title: 'Маленький блок',
    ratioLabel: '1×1',
    widthCells: 1,
    heightCells: 1,
    placementMode: 'modular',
    placementLabel: 'Модульный блок',
    summary: 'Одна клетка — легко соединять в дорожки, лестницы и опоры.',
    recommendedPxLabel: 'квадрат 1:1 (например 256×256 px)',
    promptAspectText: 'квадратный модульный блок 1×1 с ровными левым и правым краями для стыковки в ряд',
    generationFormatRatio: '1:1',
    generationFormatName: 'Профиль',
    generationFormatHint: 'Формат для генерации: 1:1 · Профиль',
    generationFormatExplanation:
      'Выбери квадратный формат. Он подходит для небольшого блока на одну клетку.',
    promptFormatRequirement:
      'один компактный квадратный объект, без пустых полей, с небольшим отступом от краёв',
    virtualWidthPx: 256,
    virtualHeightPx: 256,
  },
  {
    id: '2x1',
    title: 'Широкая платформа',
    ratioLabel: '2×1',
    widthCells: 2,
    heightCells: 1,
    placementMode: 'single',
    placementLabel: 'Цельная платформа',
    summary: 'Широкий уступ или мини-остров — ставится целиком и сразу готов к прыжкам.',
    recommendedPxLabel: 'широкая 2:1 (например 512×256 px)',
    promptAspectText: 'одна цельная горизонтальная широкая платформа формата 2:1 (ширина в 2 раза больше высоты)',
    generationFormatRatio: '16:9',
    generationFormatName: 'Широкий экран',
    generationFormatHint: 'Формат для генерации: 16:9 · Широкий экран',
    generationFormatExplanation:
      'Выбери широкий формат 16:9. Он подходит для платформы на две клетки.',
    promptFormatRequirement:
      'цельная горизонтальная платформа, занимающая большую часть ширины изображения. Не квадратный блок и не два отдельных блока рядом',
    virtualWidthPx: 512,
    virtualHeightPx: 256,
    recommended: true,
  },
  {
    id: '3x1',
    title: 'Длинная платформа',
    ratioLabel: '3×1',
    widthCells: 3,
    heightCells: 1,
    placementMode: 'single',
    placementLabel: 'Цельная платформа',
    summary: 'Длинный мост, балкон или площадка на 3 клетки в одном рисунке.',
    recommendedPxLabel: 'длинная 3:1 (например 768×256 px)',
    promptAspectText: 'одна цельная вытянутая длинная платформа или мост формата 3:1 (ширина в 3 раза больше высоты)',
    generationFormatRatio: '4:1',
    generationFormatName: 'Панорама',
    generationFormatHint: 'Формат для генерации: 4:1 · Панорама',
    generationFormatExplanation:
      'Выбери формат 4:1. Он поможет создать длинную платформу на три клетки.',
    promptFormatRequirement:
      'единая длинная горизонтальная конструкция, занимающая почти всю ширину изображения. Не создавать повторяющиеся отдельные квадратные блоки',
    virtualWidthPx: 768,
    virtualHeightPx: 256,
  },
];

export function getPlatformSizeSpec(sizeId?: PlatformSizeId): PlatformSizeSpec {
  return (
    PLATFORM_SIZE_OPTIONS.find((item) => item.id === sizeId) ?? PLATFORM_SIZE_OPTIONS[1]
  );
}

export interface PlatformShapeSpec {
  id: PlatformShapeId;
  title: string;
  hint: string;
  promptRule: string;
}

export const PLATFORM_SHAPE_OPTIONS: PlatformShapeSpec[] = [
  {
    id: 'block',
    title: 'Блок',
    hint: 'Чёткая опора для стыковки',
    promptRule: 'форма плотного строительного блока с ровным горизонтальным верхом',
  },
  {
    id: 'island',
    title: 'Остров',
    hint: 'Природный уступ с низом',
    promptRule: 'форма парящего природного островка: ровная верхняя площадка для бега и рельефный сужающийся низ',
  },
  {
    id: 'bridge',
    title: 'Мост',
    hint: 'Переправа на опорах',
    promptRule: 'форма прочного игрового моста с ровным настилом сверху и аккуратными боковыми опорами или перекладинами',
  },
  {
    id: 'floating-slab',
    title: 'Парящая плита',
    hint: 'Лёгкая плита в воздухе',
    promptRule: 'форма тонкой парящей плиты с чёткой горизонтальной верхней гранью для опоры ног героя',
  },
  {
    id: 'stepped',
    title: 'Ступенчатая',
    hint: 'Многоуровневый край',
    promptRule: 'форма многослойной уступчатой платформы с ровным верхним краем, на котором удобно стоять персонажу',
  },
  {
    id: 'custom',
    title: 'Особенная форма',
    hint: 'Придумай свой силуэт',
    promptRule: 'особая игровая платформа с чёткой ровной верхней поверхностью для бега героя',
  },
];

export interface PlatformMaterialSpec {
  id: PlatformMaterialId;
  title: string;
  hint: string;
  promptDetail: string;
}

export const PLATFORM_MATERIAL_OPTIONS: PlatformMaterialSpec[] = [
  {
    id: 'wood',
    title: 'Деревянная',
    hint: 'Доски, сучки и перекладины',
    promptDetail:
      'материал — тёплое дерево: видны доски, древесные волокна, крепкие балки, заклёпки или аккуратные подпорки',
  },
  {
    id: 'stone',
    title: 'Каменная',
    hint: 'Рельеф, трещины и мох',
    promptDetail:
      'материал — каменная порода: выразительный рельеф, сколы, трещинки и природные детали сбоку и снизу, но ровная кромка сверху',
  },
  {
    id: 'ice',
    title: 'Ледяная',
    hint: 'Прозрачные грани и сосульки',
    promptDetail:
      'материал — чистый игровой лёд: блестящая ледяная корка сверху, светлые блики и аккуратные сосульки снизу',
  },
  {
    id: 'cloud',
    title: 'Облачная',
    hint: 'Пышные мягкие контуры',
    promptDetail:
      'материал — пушистое облако: мягкие округлые и органичные очертания без жёсткого прямоугольника и резких углов, сверху слегка выровненная мягкая кромка для ног героя',
  },
  {
    id: 'crystal',
    title: 'Кристальная',
    hint: 'Сияющие грани и наросты',
    promptDetail:
      'материал — светящиеся кристаллы: полированные грани, мягкое внутреннее сияние и аккуратные кристаллические или коралловые наросты по краям и снизу',
  },
  {
    id: 'metal',
    title: 'Металлическая',
    hint: 'Пластины, швы и неон',
    promptDetail:
      'материал — прочный техно-металл: пластины с заклёпками, решётками и аккуратной светящейся полосой по кромке',
  },
  {
    id: 'magic',
    title: 'Магическая',
    hint: 'Светящиеся руны и узоры',
    promptDetail:
      'материал — волшебная опора со светящимися рунами, мягкой аурой и сказочным орнаментом по бокам',
  },
];

export const PLATFORM_STYLE_OPTIONS: CraftDirectionOption[] = PLATFORM_MATERIAL_OPTIONS.map((m) => ({
  id: m.id,
  title: m.title,
  hint: m.hint,
}));

export interface WorldPlatformRecommendation {
  worldGroupLabel: string;
  materialIds: PlatformMaterialId[];
  suggestionText: string;
}

export function getRecommendedPlatformMaterials(
  world?: string,
  themeId?: ThemeId,
): WorldPlatformRecommendation {
  const hay = `${world || ''} ${themeId || ''}`.toLowerCase();
  if (hay.includes('облак') || hay.includes('облач') || hay.includes('неб') || hay.includes('cloud')) {
    return {
      worldGroupLabel: 'Небо и облака',
      materialIds: ['cloud', 'wood', 'magic'],
      suggestionText: 'Для мира облаков отлично подходят пушистые облачные островки, небесный деревянный мост или светящиеся парящие плиты.',
    };
  }
  if (hay.includes('подвод') || hay.includes('океан') || hay.includes('мор') || hay.includes('вода')) {
    return {
      worldGroupLabel: 'Подводный мир',
      materialIds: ['crystal', 'stone', 'magic'],
      suggestionText: 'Для подводного мира подойдут кораллово-кристальные уступы, камни с водорослями или жемчужная опора.',
    };
  }
  if (hay.includes('кибер') || hay.includes('неон') || hay.includes('cyber') || hay.includes('техно') || hay.includes('робот')) {
    return {
      worldGroupLabel: 'Кибер-мир',
      materialIds: ['metal', 'crystal', 'magic'],
      suggestionText: 'Для кибер-мира лучше всего выбрать металлическую плиту, голо-панель или неоново-кристальный мост.',
    };
  }
  if (hay.includes('космос') || hay.includes('space') || hay.includes('планет') || hay.includes('звезд')) {
    return {
      worldGroupLabel: 'Космос',
      materialIds: ['metal', 'crystal', 'stone'],
      suggestionText: 'Для космоса подойдут металлическая станция, светящиеся кристаллы астероида или лунный камень.',
    };
  }
  if (hay.includes('лед') || hay.includes('лёд') || hay.includes('снег') || hay.includes('зима') || hay.includes('ice')) {
    return {
      worldGroupLabel: 'Снежный и ледяной мир',
      materialIds: ['ice', 'stone', 'wood'],
      suggestionText: 'Для снежного мира круто смотрятся ледяные уступы, заснеженный камень или деревянный мост.',
    };
  }
  if (hay.includes('пустын') || hay.includes('desert') || hay.includes('пес')) {
    return {
      worldGroupLabel: 'Пустыня',
      materialIds: ['stone', 'wood', 'magic'],
      suggestionText: 'Для пустыни подойдут древний резной камень, деревянный настил или золотая магическая плита.',
    };
  }
  if (hay.includes('лес') || hay.includes('forest') || hay.includes('джунгл') || hay.includes('сказ')) {
    return {
      worldGroupLabel: 'Лес и природа',
      materialIds: ['wood', 'stone', 'magic'],
      suggestionText: 'Для лесного мира особенно хороши замшелые камни, корни и деревянный мост, а также природные островки.',
    };
  }
  return {
    worldGroupLabel: world?.trim() || 'Твой игровой мир',
    materialIds: ['wood', 'stone', 'crystal'],
    suggestionText: 'Выбери материал, который лучше всего подходит по цвету и настроению к твоему игровому миру.',
  };
}

export function buildLesson3PlatformPrompt(params: {
  styleId: string;
  sizeId?: PlatformSizeId;
  shapeId?: PlatformShapeId;
  customShapeNote?: string;
  customIdea: string;
  brief: Partial<GameBrief>;
  themeId?: ThemeId;
}): string {
  const sizeSpec = getPlatformSizeSpec(params.sizeId || '2x1');
  const shapeSpec =
    PLATFORM_SHAPE_OPTIONS.find((s) => s.id === (params.shapeId || 'island')) ??
    PLATFORM_SHAPE_OPTIONS[1];
  const materialSpec =
    PLATFORM_MATERIAL_OPTIONS.find((m) => m.id === params.styleId) ??
    PLATFORM_MATERIAL_OPTIONS[0];

  const world = params.brief.world?.trim() || 'приключенческий игровой мир';
  const visualStyle = params.brief.visualStyle?.trim() || 'яркий стилизованный 2D-арт для игры';
  const palette = params.brief.moodPalette?.trim();
  const customShape = params.customShapeNote?.trim();
  const customDetail = params.customIdea.trim();
  const worldRec = getRecommendedPlatformMaterials(params.brief.world, params.themeId);

  const shapeClause =
    shapeSpec.id === 'custom' && customShape
      ? `особая форма: ${customShape}, с ровной горизонтальной верхней поверхностью для ног героя`
      : shapeSpec.promptRule;

  const isModular = sizeSpec.placementMode === 'modular';
  const edgeRule = isModular
    ? 'Сделай бесшовные левый и правый края (ровные торцы), чтобы одинаковые блоки 1×1 легко соединялись без зазоров в длинную дорожку.'
    : 'Сделай ОДНУ цельную неделимую платформу во всю ширину без повторяющихся квадратных швов и без разделения на отдельные одинаковые кубы.';

  const detailSentence = customDetail
    ? `Особенная деталь от автора: ${customDetail}.`
    : `Поддержи атмосферу локации (${worldRec.worldGroupLabel}).`;

  return [
    `Создай отдельный игровой ассет платформы для 2D-платформера.`,
    `Размер на игровой сетке: ${sizeSpec.promptAspectText}.`,
    `Рекомендуемый формат изображения в Google Flow / Nano Banana: ${sizeSpec.generationFormatRatio} «${sizeSpec.generationFormatName}» (${sizeSpec.generationFormatExplanation}).`,
    `Требование к заполнению кадра: ${sizeSpec.promptFormatRequirement}.`,
    `Силуэт: ${shapeClause}.`,
    `Материал и фактура: ${materialSpec.promptDetail}.`,
    detailSentence,
    `Мир игры: «${world}», стиль графики: ${visualStyle}${palette ? `, цвета: ${palette}` : ''}.`,
    `Ракурс: строго прямой 2D вид сбоку (2D side-view) — никакой 3D-перспективы сверху или изометрии. Верхняя кромка должна быть горизонтальной, ровной и понятной — именно по ней будет бегать и прыгать герой.`,
    edgeRule,
    `Объект полностью помещается внутри кадра с небольшим отступом, без лишних пустых полей, без персонажа, без фона неба или комнаты, на ровном контрастном однотонном белом фоне (#FFFFFF) для лёгкого удаления фона. Без текста и логотипов.`,
  ].join(' ');
}

// ============================================================
// Stage 3: Bonus Items & Strictly Real Engine Effects
// ============================================================

export type BonusAppearanceId =
  | 'coin'
  | 'heart'
  | 'crystal'
  | 'star'
  | 'berry'
  | 'key'
  | 'artifact'
  | 'chest'
  | 'custom';

export interface BonusAppearanceSpec {
  id: BonusAppearanceId;
  title: string;
  hint: string;
  promptSubject: string;
  samplePresetRef: string;
  recommendedThemes: ThemeId[];
}

export const BONUS_APPEARANCE_OPTIONS: BonusAppearanceSpec[] = [
  {
    id: 'coin',
    title: 'Монета',
    hint: 'Блестящий игровой жетон или монетка',
    promptSubject: 'блестящая золотая или серебряная игровая монета с чётким рельефом',
    samplePresetRef: 'preset:col:desert-coin',
    recommendedThemes: ['desert', 'forest', 'clouds'],
  },
  {
    id: 'heart',
    title: 'Сердце',
    hint: 'Светящееся сердце, эликсир или флакон',
    promptSubject: 'объёмное сияющее игровое сердце или флакон-сердце',
    samplePresetRef: 'preset:col:bonus-heart',
    recommendedThemes: ['forest', 'clouds', 'underwater'],
  },
  {
    id: 'star',
    title: 'Звезда',
    hint: 'Яркая звезда или небесный знак',
    promptSubject: 'сияющая объёмная игровая звезда с аккуратными бликами',
    samplePresetRef: 'preset:col:space-star',
    recommendedThemes: ['space', 'clouds', 'cyber'],
  },
  {
    id: 'crystal',
    title: 'Кристалл',
    hint: 'Самоцвет, кристалл силы или энергоядро',
    promptSubject: 'гранёный светящийся кристалл с яркими гранями',
    samplePresetRef: 'preset:col:forest-crystal',
    recommendedThemes: ['space', 'cyber', 'ice', 'forest', 'underwater'],
  },
  {
    id: 'berry',
    title: 'Ягода',
    hint: 'Волшебный плод или лесной нектар',
    promptSubject: 'сочная светящаяся магическая ягода с маленьким листочком',
    samplePresetRef: 'preset:col:forest-berry',
    recommendedThemes: ['forest', 'clouds'],
  },
  {
    id: 'key',
    title: 'Ключ',
    hint: 'Ключ, печать или символ открытия',
    promptSubject: 'выразительный декоративный ключ с красивым узором',
    samplePresetRef: 'preset:col:gold-key',
    recommendedThemes: ['desert', 'forest', 'cyber', 'ice'],
  },
  {
    id: 'artifact',
    title: 'Артефакт',
    hint: 'Древняя реликвия, амулет или чип',
    promptSubject: 'ценный игровой артефакт или загадочная реликвия с мягким свечением',
    samplePresetRef: 'preset:col:desert-relic',
    recommendedThemes: ['desert', 'underwater', 'cyber', 'space'],
  },
  {
    id: 'chest',
    title: 'Сундук',
    hint: 'Маленький сундучок с сокровищами',
    promptSubject: 'очаровательный игровой сундучок сокровищ с золотой окантовкой',
    samplePresetRef: 'preset:col:bonus-chest',
    recommendedThemes: ['desert', 'forest', 'underwater'],
  },
  {
    id: 'custom',
    title: 'Своя идея',
    hint: 'Опиши любой собственный предмет',
    promptSubject: 'оригинальный собираемый игровой предмет',
    samplePresetRef: 'preset:col:space-orb',
    recommendedThemes: ['forest', 'space', 'desert', 'underwater', 'cyber', 'ice', 'clouds'],
  },
];

/**
 * Inspiration-only visual examples shown in Lesson 3 Step 4 Part 3.
 * These are strictly visual examples and never lock gameplay mechanics or insert preset PNGs.
 */
export const BONUS_INSPIRATION_EXAMPLES: BonusAppearanceSpec[] =
  BONUS_APPEARANCE_OPTIONS.filter((opt) =>
    ['heart', 'star', 'crystal', 'berry', 'key', 'artifact', 'chest'].includes(opt.id),
  );

export const BONUS_DIRECTION_OPTIONS: CraftDirectionOption[] = BONUS_APPEARANCE_OPTIONS.map((a) => ({
  id: a.id,
  title: a.title,
  hint: a.hint,
}));

export type SupportedBonusEffectId = 'points' | 'life' | 'energy' | 'unlock_door' | 'bonus';

export interface SupportedBonusEffectMeta {
  id: SupportedBonusEffectId;
  title: string;
  shortBadge: string;
  description: string;
  variantsHint: string;
  defaultPoints: 1 | 5 | 10;
  defaultDirectionId: BonusAppearanceId;
  durationSec?: number;
  promptActionVisualHint: string;
}

/**
 * STRICTLY contains only behaviors genuinely executed in runnerRuntimeScript.ts.
 */
export const SUPPORTED_BONUS_EFFECTS: SupportedBonusEffectMeta[] = [
  {
    id: 'points',
    title: 'Очки',
    shortBadge: 'Очки',
    description: 'Добавляет +1, +5 или +10 очков и увеличивает счёт игрока.',
    variantsHint: 'Любой облик — например звезда, ягода, монета или артефакт',
    defaultPoints: 5,
    defaultDirectionId: 'star',
    promptActionVisualHint: 'награда за очки — яркий, радостный и сразу заметный собираемый трофей',
  },
  {
    id: 'life',
    title: 'Жизнь',
    shortBadge: '+1 жизнь',
    description: 'Восстанавливает 1 жизнь героя в пределах установленного максимума.',
    variantsHint: 'Например сердце, светящаяся ягода, зелье или звезда',
    defaultPoints: 5,
    defaultDirectionId: 'heart',
    promptActionVisualHint: 'предмет восстановления жизни — тёплое, доброе и заметное свечение',
  },
  {
    id: 'energy',
    title: 'Ускорение',
    shortBadge: 'Ускорение 6с',
    description: 'Временно увеличивает скорость бега и силу прыжка на 6 секунд.',
    variantsHint: 'Например кристалл, молния, звезда или артефакт',
    defaultPoints: 5,
    defaultDirectionId: 'crystal',
    durationSec: 6,
    promptActionVisualHint: 'энергетический заряд ускорения — динамичные искры или сияющее ядро энергии',
  },
  {
    id: 'unlock_door',
    title: 'Ключ',
    shortBadge: 'Ключ портала',
    description: 'Открывает возможность завершить уровень через финишный портал.',
    variantsHint: 'Например ключ, кристалл, печать или сундучный замок',
    defaultPoints: 10,
    defaultDirectionId: 'key',
    promptActionVisualHint: 'предмет для открытия финишного портала — выразительный силуэт с благородным отблеском',
  },
  {
    id: 'bonus',
    title: 'Редкая награда (×2 очки)',
    shortBadge: 'Редкая ×2',
    description: 'Даёт удвоенные очки (+10 при базовых 5) и праздничную вспышку частиц.',
    variantsHint: 'Сундук сокровищ, редкий артефакт, корона',
    defaultPoints: 5,
    defaultDirectionId: 'chest',
    promptActionVisualHint: 'особенный редкий трофей — выразительные грани, золотистый или магический отблеск',
  },
];

/**
 * The 4 distinct bonus mechanics presented in Lesson 3 Step 4 (no duplicate "rare ×2" option).
 */
export const LESSON3_STEP4_BONUS_EFFECTS: SupportedBonusEffectMeta[] =
  SUPPORTED_BONUS_EFFECTS.filter((e) => e.id !== 'bonus');

export function formatRussianPointsWord(points: number): string {
  const abs = Math.abs(Math.round(points)) % 100;
  const last = abs % 10;
  if (abs >= 11 && abs <= 14) return 'очков';
  if (last === 1) return 'очко';
  if (last >= 2 && last <= 4) return 'очка';
  return 'очков';
}

export function getBonusEffectSummarySentence(
  effect: SupportedBonusEffectId,
  points: 1 | 5 | 10 = 5,
): string {
  switch (effect) {
    case 'points':
      return `Твой бонус будет давать игроку +${points} ${formatRussianPointsWord(points)}.`;
    case 'life':
      return 'Твой бонус будет восстанавливать игроку 1 жизнь (не выше максимума).';
    case 'energy':
      return 'Твой бонус будет давать герою ускорение и высокий прыжок на 6 секунд.';
    case 'unlock_door':
      return 'Твой бонус будет ключом — после его подбора откроется финишный портал.';
    case 'bonus': {
      const doubled = points * 2;
      return `Твой бонус станет редкой наградой и принесёт +${doubled} ${formatRussianPointsWord(doubled)}.`;
    }
  }
}

export interface WorldBonusRecommendation {
  worldGroupLabel: string;
  appearanceIds: BonusAppearanceId[];
  suggestionText: string;
}

export function getRecommendedBonusAppearances(
  world?: string,
  themeId?: ThemeId,
): WorldBonusRecommendation {
  const hay = `${world || ''} ${themeId || ''}`.toLowerCase();
  if (hay.includes('космос') || hay.includes('space') || hay.includes('планет') || hay.includes('орбит')) {
    return {
      worldGroupLabel: 'Космос',
      appearanceIds: ['crystal', 'star', 'artifact'],
      suggestionText: 'Для космоса отлично подойдут энергетический кристалл, сияющая звезда или загадочный артефакт.',
    };
  }
  if (hay.includes('лес') || hay.includes('forest') || hay.includes('джунгл') || hay.includes('сказ')) {
    return {
      worldGroupLabel: 'Лесной мир',
      appearanceIds: ['berry', 'crystal', 'heart'],
      suggestionText: 'Для лесного мира хорошо подходят магическая ягода, изумрудный кристалл или лесное сердце.',
    };
  }
  if (hay.includes('пустын') || hay.includes('desert') || hay.includes('древн') || hay.includes('руин')) {
    return {
      worldGroupLabel: 'Древний мир',
      appearanceIds: ['artifact', 'key', 'chest'],
      suggestionText: 'Для древнего мира отлично подойдут золотой артефакт, древний ключ или сундук сокровищ.',
    };
  }
  if (hay.includes('кибер') || hay.includes('cyber') || hay.includes('неон') || hay.includes('техно')) {
    return {
      worldGroupLabel: 'Кибергород',
      appearanceIds: ['crystal', 'artifact', 'star'],
      suggestionText: 'Для кибер-мира круто смотрятся неоновый артефакт, энергокристалл или цифровая звезда.',
    };
  }
  if (hay.includes('подвод') || hay.includes('океан') || hay.includes('underwater') || hay.includes('мор')) {
    return {
      worldGroupLabel: 'Подводный мир',
      appearanceIds: ['chest', 'artifact', 'heart'],
      suggestionText: 'Для подводного мира подойдут морской сундучок, жемчужный артефакт или сердце океана.',
    };
  }
  if (hay.includes('лед') || hay.includes('лёд') || hay.includes('ice') || hay.includes('снег')) {
    return {
      worldGroupLabel: 'Ледяной мир',
      appearanceIds: ['crystal', 'star', 'key'],
      suggestionText: 'Для ледяного мира подойдут ледяной кристалл, полярная звезда или хрустальный ключ.',
    };
  }
  if (hay.includes('облак') || hay.includes('cloud') || hay.includes('неб')) {
    return {
      worldGroupLabel: 'Остров облаков',
      appearanceIds: ['star', 'heart', 'berry'],
      suggestionText: 'Для облачного мира отлично подойдут небесная звезда, мягкое сердце или сказочная ягода.',
    };
  }
  return {
    worldGroupLabel: world?.trim() || 'Твой игровой мир',
    appearanceIds: ['star', 'crystal', 'chest'],
    suggestionText: 'Выбери любую идею формы для вдохновения или придумай полностью свой предмет.',
  };
}

export function buildLesson3BonusPrompt(params: {
  directionId: string;
  effectId?: SupportedBonusEffectId;
  bonusTitle?: string;
  customIdea: string;
  brief: Partial<GameBrief>;
  themeId?: ThemeId;
}): string {
  // Never allow unrelated decor/platform ids (e.g., 'grass', 'trees', 'wood') to leak into bonus prompts
  const matchedAppearance = BONUS_APPEARANCE_OPTIONS.find((d) => d.id === params.directionId);
  const effectMeta =
    SUPPORTED_BONUS_EFFECTS.find((e) => e.id === params.effectId) ?? SUPPORTED_BONUS_EFFECTS[0];
  const fallbackAppearance =
    BONUS_APPEARANCE_OPTIONS.find((a) => a.id === effectMeta.defaultDirectionId) ??
    BONUS_APPEARANCE_OPTIONS[0];
  const appearance = matchedAppearance ?? fallbackAppearance;

  const titleText = params.bonusTitle?.trim();
  const customDetail = params.customIdea.trim();
  const world = params.brief.world?.trim() || 'приключенческий игровой мир';
  const visualStyle = params.brief.visualStyle?.trim() || 'яркий стилизованный 2D-арт для игры';
  const paletteParts = [
    params.brief.moodPalette?.trim(),
    params.brief.heroAppearance?.palette?.trim(),
    params.brief.heroAppearance?.primaryColor?.trim(),
    params.brief.heroAppearance?.secondaryColor?.trim(),
  ].filter(Boolean);
  const paletteText = paletteParts.length > 0 ? paletteParts.join(', ') : 'яркие контрастные цвета';

  const subjectPhrase =
    !matchedAppearance || appearance.id === 'custom'
      ? titleText || customDetail || fallbackAppearance.promptSubject
      : titleText && titleText.toLowerCase() !== appearance.title.toLowerCase()
        ? `${appearance.promptSubject} («${titleText}»)`
        : appearance.promptSubject;

  const detailSentence = customDetail
    ? `Особая деталь внешнего вида: ${customDetail}.`
    : `Настроение и эффект предмета (${effectMeta.title}): ${effectMeta.promptActionVisualHint}.`;

  return [
    `Создай отдельный 2D-спрайт собираемого игрового бонуса для 2D-платформера.`,
    `Тип игрового бонуса: «${effectMeta.title}» (${effectMeta.description}).`,
    `Формат изображения: строго квадрат 1:1 («Профиль»).`,
    `Что изображено: ${subjectPhrase}.`,
    detailSentence,
    `Мир игры: «${world}». Художественный стиль: ${visualStyle}. Палитра проекта: ${paletteText}.`,
    `Композиция: ровно ОДИН изолированный предмет строго по центру кадра, занимает 75–85% площади с чистым отступом ~10% от всех краёв, ни одна деталь не обрезана.`,
    `Фон: чистый ровный контрастный однотонный белый фон (#FFFFFF), чтобы легко удалить фон в прозрачный PNG.`,
    `Запрещено: никаких других объектов и украшений вокруг, никакой земли или пола, никаких рук или персонажей, никакого текста, цифр, рамок и логотипов.`,
  ].join(' ');
}

// ============================================================
// Stage 4: Decorations Prompt (Non-Blocking Layer Only)
// ============================================================

export type DecorFormatId = 'square' | 'vertical' | 'horizontal';

export interface DecorFormatSpec {
  id: DecorFormatId;
  ratio: string;
  flowFormatName: string;
  title: string;
  hint: string;
  promptRule: string;
}

export const DECOR_FORMAT_OPTIONS: DecorFormatSpec[] = [
  {
    id: 'square',
    ratio: '1:1',
    flowFormatName: 'Профиль',
    title: 'Квадрат 1:1',
    hint: 'Для небольших предметов: цветы, грибы, фонарь, указатель, небольшой куст',
    promptRule:
      'Формат изображения: квадрат 1:1 («Профиль»). Один компактный объект строго по центру кадра (75–85% площади) с аккуратным отступом от краёв без обрезанных деталей.',
  },
  {
    id: 'vertical',
    ratio: '3:4',
    flowFormatName: 'Портрет 3:4',
    title: 'Вертикальный 3:4',
    hint: 'Для высоких объектов: деревья, колонны, высокие столбы или тотемы',
    promptRule:
      'Формат изображения: вертикальный 3:4 («Портрет»). Один высокий стройный объект от основания до самой верхушки целиком внутри кадра без обрезанной кроны или верха.',
  },
  {
    id: 'horizontal',
    ratio: '16:9',
    flowFormatName: 'Широкий 16:9',
    title: 'Горизонтальный 16:9',
    hint: 'Для широких объектов: широкие кусты, каменные руины, живые изгороди',
    promptRule:
      'Формат изображения: горизонтальный 16:9 («Широкий экран»). Один вытянутый по ширине объект целиком от левого до правого края (75–85% ширины) без обрезанных краёв.',
  },
];

export function getDecorFormatSpec(formatId?: DecorFormatId): DecorFormatSpec {
  return (
    DECOR_FORMAT_OPTIONS.find((f) => f.id === formatId) ?? DECOR_FORMAT_OPTIONS[0]
  );
}

export type DecorCategoryId =
  | 'grass'
  | 'flowers'
  | 'trees'
  | 'mushrooms'
  | 'stones'
  | 'lanterns'
  | 'runes';

export interface DecorPlacementSpec {
  id: DecorPlacementMode;
  title: string;
  description: string;
  promptRule: string;
}

export const DECOR_PLACEMENT_OPTIONS: DecorPlacementSpec[] = [
  {
    id: 'ground',
    title: 'На земле',
    description: 'Основание объекта совмещается с поверхностью земли.',
    promptRule:
      'Способ размещения в игре: на земле — сделай аккуратное ровное нижнее основание самого объекта (ножка, корни, подставка или камень), чтобы оно ровно стояло на земле.',
  },
  {
    id: 'platform',
    title: 'На платформе',
    description: 'Основание объекта совмещается с верхней поверхностью платформы.',
    promptRule:
      'Способ размещения в игре: на поверхности платформы — сделай компактное ровное нижнее основание, чтобы предмет аккуратно стоял на верхнем крае игровой платформы.',
  },
  {
    id: 'floating',
    title: 'В воздухе',
    description:
      'Объект размещается на заданной высоте, например парящий кристалл или светящийся огонёк.',
    promptRule:
      'Способ размещения в игре: парит в воздухе — нарисуй цельный замкнутый объект без подставки, земли и тяжёлого фундамента снизу, чтобы он естественно парил над уровнем.',
  },
  {
    id: 'background',
    title: 'На заднем плане',
    description: 'Объект отображается за персонажем и основными игровыми элементами.',
    promptRule:
      'Способ размещения в игре: на заднем плане за героем — цельный атмосферный объект окружения, который красиво читается позади персонажа и платформ.',
  },
];

export function getDecorPlacementSpec(placement?: DecorPlacementMode): DecorPlacementSpec {
  return (
    DECOR_PLACEMENT_OPTIONS.find((p) => p.id === placement) ?? DECOR_PLACEMENT_OPTIONS[0]
  );
}

export interface DecorCategorySpec {
  id: DecorCategoryId;
  title: string;
  hint: string;
  promptSubject: string;
  defaultFormat: DecorFormatId;
  recommendedPlacement: DecorPlacementMode;
  recommendedPlacementLabel: string;
  inspireSpriteKey: string;
  recommendedThemes: ThemeId[];
}

export const DECOR_CATEGORY_OPTIONS: DecorCategorySpec[] = [
  {
    id: 'grass',
    title: 'Кусты и трава',
    hint: 'Пышные кустики, травинки, папоротник или водоросли',
    promptSubject: 'уютный игровой кустик или пучок стилизованной травы',
    defaultFormat: 'square',
    recommendedPlacement: 'ground',
    recommendedPlacementLabel: 'На земле',
    inspireSpriteKey: 'decor-inspire-grass',
    recommendedThemes: ['forest', 'clouds', 'underwater'],
  },
  {
    id: 'flowers',
    title: 'Цветы и растения',
    hint: 'Яркие бутоны, цветочные кустики или светящиеся растения',
    promptSubject: 'яркие выразительные игровые цветы и декоративные растения',
    defaultFormat: 'square',
    recommendedPlacement: 'platform',
    recommendedPlacementLabel: 'На платформе',
    inspireSpriteKey: 'decor-inspire-flowers',
    recommendedThemes: ['forest', 'clouds', 'underwater'],
  },
  {
    id: 'trees',
    title: 'Деревья и колонны',
    hint: 'Высокие деревья, резные колонны, тотемы или арки',
    promptSubject: 'высокое декоративное дерево или резная игровая колонна',
    defaultFormat: 'vertical',
    recommendedPlacement: 'background',
    recommendedPlacementLabel: 'На заднем плане',
    inspireSpriteKey: 'decor-inspire-trees',
    recommendedThemes: ['forest', 'desert', 'ice', 'clouds'],
  },
  {
    id: 'mushrooms',
    title: 'Грибы и кристаллы',
    hint: 'Сказочные грибочки, самоцветы и светящиеся наросты',
    promptSubject: 'декоративные сказочные грибы или скопление мягко светящихся кристаллов',
    defaultFormat: 'square',
    recommendedPlacement: 'ground',
    recommendedPlacementLabel: 'На земле',
    inspireSpriteKey: 'decor-inspire-mushrooms',
    recommendedThemes: ['forest', 'ice', 'space', 'underwater', 'cyber'],
  },
  {
    id: 'stones',
    title: 'Камни и руины',
    hint: 'Широкие обломки стен, древние камни со мхом или глыбы',
    promptSubject: 'декоративные древние камни или невысокие живописные руины',
    defaultFormat: 'horizontal',
    recommendedPlacement: 'ground',
    recommendedPlacementLabel: 'На земле',
    inspireSpriteKey: 'decor-inspire-stones',
    recommendedThemes: ['desert', 'forest', 'ice'],
  },
  {
    id: 'lanterns',
    title: 'Фонари и светящиеся объекты',
    hint: 'Тёплые фонарики, маяки, парящие огоньки или неон-лампы',
    promptSubject: 'атмосферный декоративный фонарь или мягкий светящийся объект окружения',
    defaultFormat: 'square',
    recommendedPlacement: 'floating',
    recommendedPlacementLabel: 'В воздухе',
    inspireSpriteKey: 'decor-inspire-lanterns',
    recommendedThemes: ['forest', 'cyber', 'space', 'desert'],
  },
  {
    id: 'runes',
    title: 'Знаки и указатели',
    hint: 'Деревянные таблички, стрелки пути, рунные камни',
    promptSubject: 'декоративный игровой указатель пути или знак с символом без читаемых слов',
    defaultFormat: 'square',
    recommendedPlacement: 'ground',
    recommendedPlacementLabel: 'На земле',
    inspireSpriteKey: 'decor-inspire-signs',
    recommendedThemes: ['forest', 'desert', 'cyber', 'clouds'],
  },
];

export const DECOR_DIRECTION_OPTIONS: CraftDirectionOption[] = DECOR_CATEGORY_OPTIONS.map((d) => ({
  id: d.id,
  title: d.title,
  hint: d.hint,
}));

export function buildLesson3DecorPrompt(params: {
  directionId: string;
  formatId?: DecorFormatId;
  placement?: DecorPlacementMode;
  decorTitle?: string;
  customIdea: string;
  brief: Partial<GameBrief>;
}): string {
  // Never allow unrelated bonus/platform ids (e.g., 'heart', 'crystal', 'wood') to leak into decor prompts
  const matchedCategory = DECOR_CATEGORY_OPTIONS.find((d) => d.id === params.directionId);
  const category = matchedCategory ?? DECOR_CATEGORY_OPTIONS[0];
  const formatSpec = getDecorFormatSpec(params.formatId ?? category.defaultFormat);
  const placementSpec = getDecorPlacementSpec(params.placement ?? category.recommendedPlacement);

  const titleText = params.decorTitle?.trim();
  const customDetail = params.customIdea.trim();
  const world = params.brief.world?.trim() || 'игровой мир';
  const visualStyle = params.brief.visualStyle?.trim() || 'яркий стилизованный 2D-арт для игры';
  const paletteParts = [
    params.brief.moodPalette?.trim(),
    params.brief.heroAppearance?.palette?.trim(),
    params.brief.heroAppearance?.primaryColor?.trim(),
    params.brief.heroAppearance?.secondaryColor?.trim(),
  ].filter(Boolean);
  const paletteText = paletteParts.length > 0 ? paletteParts.join(', ') : 'гармоничные цвета мира';

  const subjectPhrase =
    titleText && titleText.toLowerCase() !== category.title.toLowerCase()
      ? `${category.promptSubject} («${titleText}»)`
      : category.promptSubject;

  const detailSentence = customDetail
    ? `Особая идея от автора: ${customDetail}.`
    : `Сделай деталь выразительной и гармоничной для мира «${world}».`;

  return [
    `Создай отдельный 2D-спрайт декора окружения для 2D-платформера.`,
    `Категория декора: «${category.title}». Что изображено: ${subjectPhrase}.`,
    detailSentence,
    formatSpec.promptRule,
    placementSpec.promptRule,
    `Мир игры: «${world}». Художественный стиль: ${visualStyle}. Палитра проекта: ${paletteText}.`,
    `Ракурс: строго прямой 2D вид сбоку (2D side-view) с аккуратным нижним основанием объекта без обрезанных деталей.`,
    `Назначение объекта: это ТОЛЬКО украшение окружения — объект НЕ выглядит как твёрдая стена, блок-платформа или опасная ловушка и не мешает движению героя.`,
    `Фон: чистый ровный контрастный однотонный белый фон (#FFFFFF) для лёгкого удаления фона в прозрачный PNG.`,
    `Запрещено: без куска земли, травяного пола и платформ под объектом, без случайных посторонних предметов вокруг, без падающих теней на полу, без персонажей, без текста, цифр и рамок.`,
  ].join(' ');
}

// ============================================================
// Stage 5: Panoramic Background Calculator, Themes, Validator & Prompt
// ============================================================

export const PANORAMA_FLOW_URL = 'https://labs.google/fx/tools/flow';
export const PANORAMA_FLOW_HELP_URL = 'https://support.google/flow/answer/16353333';

export type PanoramaAspectPreset = '21:9' | '4:1' | '8:1';

export type PanoramaThemeId =
  | 'floating_islands'
  | 'magic_forest'
  | 'space_station'
  | 'underwater_world'
  | 'ancient_desert'
  | 'neon_city'
  | 'custom';

export interface PanoramaThemeIdea {
  id: PanoramaThemeId;
  title: string;
  description: string;
  promptSubject: string;
  imageSrc?: string;
}

export const PANORAMA_THEME_IDEAS: PanoramaThemeIdea[] = [
  {
    id: 'floating_islands',
    title: 'Парящие острова',
    description: 'Небесные утёсы, облака, дальние водопады и светлые арки в небе.',
    promptSubject:
      'широкое небо с далёкими парящими островами, мягкими облаками, далёкими водопадами и каменными арками на горизонте',
    imageSrc: panoThemeFloatingIslandsImg,
  },
  {
    id: 'magic_forest',
    title: 'Волшебный лес',
    description: 'От солнечной опушки через древние деревья к светящейся поляне.',
    promptSubject:
      'переход от солнечной лесной опушки через таинственную чащу древних деревьев к светящейся сказочной долине вдалеке',
    imageSrc: panoThemeMagicForestImg,
  },
  {
    id: 'space_station',
    title: 'Космическая станция',
    description: 'Туманности, кольца планет и далёкие орбитальные купола.',
    promptSubject:
      'глубокий космос со звёздной туманностью, кольцами далёкой планеты и силуэтами орбитальной станции на дальнем плане',
    imageSrc: panoThemeSpaceStationImg,
  },
  {
    id: 'underwater_world',
    title: 'Подводный мир',
    description: 'Коралловые долины, лучи света сквозь воду и затонувшие руины.',
    promptSubject:
      'подводная панорама с солнечными лучами сквозь толщу воды, коралловыми рифами вдалеке и силуэтами затонувших колонн',
    imageSrc: panoThemeUnderwaterWorldImg,
  },
  {
    id: 'ancient_desert',
    title: 'Древняя пустыня',
    description: 'Золотые дюны, каньоны и пирамиды под тёплым небом заката.',
    promptSubject:
      'бескрайняя пустыня с плавными золотыми дюнами, скальными каньонами, оазисом вдалеке и силуэтами древних пирамид',
    imageSrc: panoThemeAncientDesertImg,
  },
  {
    id: 'neon_city',
    title: 'Неоновый город',
    description: 'Силуэты небоскрёбов, светящиеся вывески вдалеке и вечернее небо.',
    promptSubject:
      'панорама ночного футуристичного города с далёкими небоскрёбами, мягким неоновым свечением на горизонте и вечерним небом',
    imageSrc: panoThemeNeonCityImg,
  },
  {
    id: 'custom',
    title: 'Своя идея',
    description: 'Придумай уникальный пейзаж своего мира — студия добавит его в промпт.',
    promptSubject: '',
  },
];

export interface PanoramaAspectSpec {
  id: PanoramaAspectPreset;
  shortTitle: string;
  label: string;
  ratio: number;
  recommendedColsRange: string;
  hint: string;
  flowTip: string;
}

export const PANORAMA_ASPECT_PRESETS: PanoramaAspectSpec[] = [
  {
    id: '21:9',
    shortTitle: 'Широкая кинопанорама',
    label: '21:9 — широкая кинопанорама',
    ratio: 21 / 9,
    recommendedColsRange: '~28 колонок',
    hint: 'Компактная панорама — хорошо подходит для короткого уровня.',
    flowTip: 'В настройках формата выбери 21:9 (широкоэкранный кадр).',
  },
  {
    id: '4:1',
    shortTitle: 'Длинная панорама',
    label: '4:1 — длинная панорама',
    ratio: 4,
    recommendedColsRange: '~48 колонок',
    hint: 'Оптимальная длина для стандартного Уровня 2 без повторов и обрывов.',
    flowTip: 'В настройках выбери самый широкий формат (21:9 или шире) и опиши длинный непрерывный пейзаж слева направо.',
  },
  {
    id: '8:1',
    shortTitle: 'Сверхширокий баннер',
    label: '8:1 — сверхширокий баннер',
    ratio: 8,
    recommendedColsRange: '~96 колонок',
    hint: 'Для очень длинных уровней, где за время пути сменяются несколько зон мира.',
    flowTip: 'Для 8:1 в генераторе выбирай самый широкий доступный формат и при необходимости аккуратно кадрируй по горизонту.',
  },
];

export interface PanoramaPresetMetrics {
  preset: PanoramaAspectSpec;
  renderWidthPx: number;
  renderHeightPx: number;
  equivalentCols: number;
  coverageRatio: number;
  coveragePercent: number;
}

export interface PanoramaSizingInfo {
  preset: PanoramaAspectSpec;
  viewportWidth: number;
  viewportHeight: number;
  levelCols: number;
  tileSize: number;
  levelLengthPx: number;
  levelTargetAspectRatio: number;
  recommendedPresetId: PanoramaAspectPreset;
  recommendedCols: number;
  recommendedWidthPx: number;
  targetAspectRatio: number;
  minRecommendedWidthPx: number;
  idealRenderWidthPx: number;
  idealRenderHeightPx: number;
  coverageRatio: number;
  coveragePercent: number;
  widthDiffPx: number;
  isShorterThanLevel: boolean;
  isWiderThanLevel: boolean;
  presetsWithMetrics: PanoramaPresetMetrics[];
}

export function recommendPanoramaPresetForAspect(
  levelTargetAspectRatio: number,
): PanoramaAspectPreset {
  const mid21to4 = (21 / 9 + 4) / 2; // ~3.167
  const mid4to8 = (4 + 8) / 2; // 6.0
  if (levelTargetAspectRatio < mid21to4) return '21:9';
  if (levelTargetAspectRatio < mid4to8) return '4:1';
  return '8:1';
}

export function calculatePanoramaSizing(
  level: RunnerLevelConfig | undefined,
  presetId?: PanoramaAspectPreset,
): PanoramaSizingInfo {
  const viewportWidth = 960;
  const viewportHeight = 540;
  const levelCols = Math.max(12, level?.tilemap?.cols || 48);
  const tileSize = Math.max(16, level?.tilemap?.tileSize || 45);
  const levelLengthPx = levelCols * tileSize;
  const levelTargetAspectRatio = Number((levelLengthPx / viewportHeight).toFixed(2));
  const recommendedPresetId = recommendPanoramaPresetForAspect(levelTargetAspectRatio);
  const effectivePresetId = presetId ?? recommendedPresetId;
  const preset =
    PANORAMA_ASPECT_PRESETS.find((p) => p.id === effectivePresetId) ??
    PANORAMA_ASPECT_PRESETS[1];
  const recommendedPreset =
    PANORAMA_ASPECT_PRESETS.find((p) => p.id === recommendedPresetId) ??
    PANORAMA_ASPECT_PRESETS[1];

  const idealRenderHeightPx = viewportHeight;
  const idealRenderWidthPx = Math.round(idealRenderHeightPx * preset.ratio);
  const recommendedWidthPx = Math.round(idealRenderHeightPx * recommendedPreset.ratio);
  const recommendedCols = Math.round(recommendedWidthPx / tileSize);
  const minRecommendedWidthPx = Math.max(1260, idealRenderWidthPx);
  const coverageRatio = Number((idealRenderWidthPx / Math.max(1, levelLengthPx)).toFixed(2));
  const coveragePercent = Math.round(coverageRatio * 100);
  const widthDiffPx = idealRenderWidthPx - levelLengthPx;

  const presetsWithMetrics: PanoramaPresetMetrics[] = PANORAMA_ASPECT_PRESETS.map((p) => {
    const rw = Math.round(viewportHeight * p.ratio);
    const cov = Number((rw / Math.max(1, levelLengthPx)).toFixed(2));
    return {
      preset: p,
      renderWidthPx: rw,
      renderHeightPx: viewportHeight,
      equivalentCols: Math.round(rw / tileSize),
      coverageRatio: cov,
      coveragePercent: Math.round(cov * 100),
    };
  });

  return {
    preset,
    viewportWidth,
    viewportHeight,
    levelCols,
    tileSize,
    levelLengthPx,
    levelTargetAspectRatio,
    recommendedPresetId,
    recommendedCols,
    recommendedWidthPx,
    targetAspectRatio: preset.ratio,
    minRecommendedWidthPx,
    idealRenderWidthPx,
    idealRenderHeightPx,
    coverageRatio,
    coveragePercent,
    widthDiffPx,
    isShorterThanLevel: idealRenderWidthPx < levelLengthPx * 0.88,
    isWiderThanLevel: idealRenderWidthPx > levelLengthPx * 1.45,
    presetsWithMetrics,
  };
}

export interface PanoramaCheckFeedback {
  ok: boolean;
  isNarrowWarning: boolean;
  isEndsEarlyWarning: boolean;
  isTooWideWarning: boolean;
  aspectRatio: number;
  renderedWidthAt540: number;
  routeCoveragePct: number;
  excessWidthPx: number;
  message: string;
  markMessage?: string;
}

export const MARK_PANORAMA_ENDS_EARLY_MESSAGE =
  'Пейзаж заканчивается раньше маршрута. Попробуй создать более широкую панораму или сократи её масштаб без искажения';

export function evaluatePanoramaDimensions(
  width: number | undefined,
  height: number | undefined,
  presetId: PanoramaAspectPreset = '4:1',
  level?: RunnerLevelConfig,
): PanoramaCheckFeedback {
  if (!width || !height || height <= 0) {
    return {
      ok: false,
      isNarrowWarning: false,
      isEndsEarlyWarning: false,
      isTooWideWarning: false,
      aspectRatio: 0,
      renderedWidthAt540: 0,
      routeCoveragePct: 0,
      excessWidthPx: 0,
      message: 'Загрузи широкую панорамную картинку для Уровня 2.',
    };
  }
  const exactRatio = width / height;
  const ratio = Number(exactRatio.toFixed(2));
  const targetRatio =
    PANORAMA_ASPECT_PRESETS.find((p) => p.id === presetId)?.ratio ?? 4;
  const sizing = calculatePanoramaSizing(level, presetId);
  const renderedWidthAt540 = Math.round(sizing.viewportHeight * exactRatio);
  const compareLengthPx = level ? sizing.levelLengthPx : sizing.idealRenderWidthPx;
  const routeCoveragePct = Math.round((renderedWidthAt540 / Math.max(1, compareLengthPx)) * 100);
  const excessWidthPx = renderedWidthAt540 - compareLengthPx;

  if (ratio < 1.85) {
    return {
      ok: true,
      isNarrowWarning: true,
      isEndsEarlyWarning: true,
      isTooWideWarning: false,
      aspectRatio: ratio,
      renderedWidthAt540,
      routeCoveragePct,
      excessWidthPx,
      message: `Размер ${width}×${height} (пропорция ${ratio}:1) слишком узкий для панорамы (нужно от 2.2:1, под уровень лучше ${sizing.recommendedPresetId}). При движении камеры фон почти не раскроет новый пейзаж.`,
      markMessage: MARK_PANORAMA_ENDS_EARLY_MESSAGE,
    };
  }

  if (renderedWidthAt540 < compareLengthPx * 0.85 || ratio < targetRatio * 0.7) {
    return {
      ok: true,
      isNarrowWarning: true,
      isEndsEarlyWarning: true,
      isTooWideWarning: false,
      aspectRatio: ratio,
      renderedWidthAt540,
      routeCoveragePct,
      excessWidthPx,
      message: `Изображение ${width}×${height} (${ratio}:1) покрывает около ${routeCoveragePct}% длины маршрута. Лучше подобрать более широкую панораму или аккуратно подогнать кадрирование без растяжения.`,
      markMessage: MARK_PANORAMA_ENDS_EARLY_MESSAGE,
    };
  }

  if (renderedWidthAt540 > compareLengthPx * 1.45) {
    return {
      ok: true,
      isNarrowWarning: false,
      isEndsEarlyWarning: false,
      isTooWideWarning: true,
      aspectRatio: ratio,
      renderedWidthAt540,
      routeCoveragePct,
      excessWidthPx,
      message: `Панорама ${width}×${height} (${ratio}:1) значительно длиннее маршрута (+${excessWidthPx} px). Проверь на предпросмотре, какая часть пейзажа останется в кадре, или подгони область без искажения.`,
    };
  }

  return {
    ok: true,
    isNarrowWarning: false,
    isEndsEarlyWarning: false,
    isTooWideWarning: false,
    aspectRatio: ratio,
    renderedWidthAt540,
    routeCoveragePct,
    excessWidthPx,
    message: `Отличная широкая панорама ${width}×${height} (${ratio}:1)! Пейзаж плавно открывается по всему маршруту без повторов и искажения.`,
  };
}

export function buildLesson3PanoramaPrompt(params: {
  presetId: PanoramaAspectPreset;
  customScene: string;
  brief: Partial<GameBrief>;
  themeId?: PanoramaThemeId | string;
  sizing?: Pick<PanoramaSizingInfo, 'levelCols' | 'idealRenderWidthPx' | 'idealRenderHeightPx'>;
}): string {
  const spec =
    PANORAMA_ASPECT_PRESETS.find((p) => p.id === params.presetId) ?? PANORAMA_ASPECT_PRESETS[1];
  const theme = PANORAMA_THEME_IDEAS.find((t) => t.id === params.themeId);
  const world = params.brief.world || 'оригинальный игровой мир';
  const style = params.brief.visualStyle || 'яркий стилизованный 2D-арт для игры';
  const paletteParts = [
    params.brief.moodPalette,
    params.brief.heroAppearance?.palette,
  ].filter(Boolean);
  const palette =
    paletteParts.length > 0
      ? paletteParts.join(', ')
      : 'гармоничная атмосферная палитра с мягким контрастом для читаемости героя';

  const customDetail = params.customScene.trim();
  const sceneParts: string[] = [];
  if (theme && theme.id !== 'custom') {
    sceneParts.push(`тематика «${theme.title}»: ${theme.promptSubject}`);
  }
  if (customDetail) {
    sceneParts.push(`идея автора: ${customDetail}`);
  }
  if (sceneParts.length === 0) {
    sceneParts.push(`панорамный пейзаж мира «${world}»`);
  }

  const targetWidth = params.sizing?.idealRenderWidthPx ?? Math.round(540 * spec.ratio);
  const targetHeight = params.sizing?.idealRenderHeightPx ?? 540;
  const colsHint = params.sizing?.levelCols
    ? `под маршрут длиной ${params.sizing.levelCols} клеток`
    : 'под прохождение всего уровня';

  return [
    `Одна цельная непрерывная панорама игрового мира без коллажей, разрезов и видимых внутренних стыков. Изображение должно показывать последовательный пейзаж слева направо и использоваться как длинный фон, который открывается при движении камеры (${colsHint}).`,
    `Сюжет пейзажа для мира «${world}»: ${sceneParts.join('; ')}.`,
    `Формат кадра: широкое полотно ${params.presetId} (пропорции примерно ${spec.ratio.toFixed(1)}:1, ориентир размера ${targetWidth}×${targetHeight} px), 2D вид сбоку с дальним небом, средними планами и мягкой глубиной без перспективы «сверху».`,
    `Художественный стиль: ${style}. Палитра проекта: ${palette}.`,
    `Запрещено: без главного героя, без врагов, без отдельных игровых бонусов, без игровых платформ переднего плана, без текста и интерфейсов, без повторяющихся одинаковых участков.`,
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
    hint: 'Нажми на свою платформу в палитре или открой Библиотеку и нарисуй путь на сетке.',
  },
  {
    id: 'l3_q2_bonus',
    order: 2,
    title: 'Размести свой бонус',
    markPrompt: 'Добавь свой новый бонус на Уровень 2, чтобы герой мог его подобрать.',
    hint: 'Поставь бонус над платформой или на пути героя.',
  },
  {
    id: 'l3_q3_decor',
    order: 3,
    title: 'Укрась уровень декором',
    markPrompt: 'Добавь украшение на слой декора — оно оживит мир и не будет мешать бегу.',
    hint: 'Декор ставится на отдельный слой, через который герой пробегает свободно.',
  },
  {
    id: 'l3_q4_panorama',
    order: 4,
    title: 'Подключи широкий фон',
    markPrompt: 'Выбери свою широкую панораму фоном Уровня 2.',
    hint: 'Широкий фон плавно движется за камерой при беге по уровню.',
  },
  {
    id: 'l3_q5_route',
    order: 5,
    title: 'Проверь путь до выхода',
    markPrompt: 'Убедись, что от старта можно допрыгать до финишного портала.',
    hint: 'Если есть большие пропасти или высокие уступы, поправь расстояние между платформами.',
  },
  {
    id: 'l3_q6_playtest',
    order: 6,
    title: 'Сыграй и проверь Уровень 2',
    markPrompt: 'Запусти проверку уровня: пробеги по платформе, подбери бонус, попробуй атаку и дойди до финиша!',
    hint: 'После прохождения в окне проверки этот шаг засчитается сам.',
  },
];

/**
 * Convenience helper resolving a real hero description for display/prompts across Lesson 3.
 */
const GENERIC_HERO_DISPLAY_LABELS = new Set([
  'герой',
  'твой герой',
  'главный герой',
  'оригинальный игровой герой',
]);

export function resolveLesson3HeroDisplayName(project: Pick<Project, 'gameBrief' | 'runnerGame'>): string {
  const charName = cleanDuplicatedHeroText(project.runnerGame?.character?.name || '');
  if (charName && !GENERIC_HERO_DISPLAY_LABELS.has(charName.toLowerCase())) {
    return charName;
  }
  const briefHero = cleanDuplicatedHeroText(project.gameBrief?.hero || '');
  if (briefHero && !GENERIC_HERO_DISPLAY_LABELS.has(briefHero.toLowerCase())) {
    return briefHero;
  }
  const passport = extractHeroPassport(project.gameBrief, project.gameBrief?.heroAppearance);
  if (
    passport.creatureType &&
    !GENERIC_HERO_DISPLAY_LABELS.has(passport.creatureType.toLowerCase())
  ) {
    return passport.creatureType;
  }
  return 'Твой герой';
}

// ============================================================
// Stage 6 (Step 8) Helpers: Length Presets, Resizer, 5 Quests & 15 ReCoins Cap
// ============================================================

export interface Level2LengthPresetSpec {
  id: 'short' | 'standard' | 'long';
  cols: 32 | 48 | 64;
  title: string;
  subtitle: string;
  recommended?: boolean;
  recommendedPanoramaAspect: '21:9' | '4:1' | '8:1';
}

export const LEVEL2_LENGTH_PRESETS: Level2LengthPresetSpec[] = [
  {
    id: 'short',
    cols: 32,
    title: 'Короткий уровень',
    subtitle: '32 клетки — быстрый динамичный забег',
    recommendedPanoramaAspect: '21:9',
  },
  {
    id: 'standard',
    cols: 48,
    title: 'Стандартный уровень',
    subtitle: '48 клеток — удобный баланс маршрута и испытаний',
    recommended: true,
    recommendedPanoramaAspect: '4:1',
  },
  {
    id: 'long',
    cols: 64,
    title: 'Длинный уровень',
    subtitle: '64 клетки — большое путешествие с чекпоинтами',
    recommendedPanoramaAspect: '8:1',
  },
];

export interface Lesson3Step8QuestDef {
  id: 'l3_s8_goal' | 'l3_s8_length' | 'l3_s8_route' | 'l3_s8_challenges' | 'l3_s8_playtest';
  order: number;
  title: string;
  hint: string;
}

export const LESSON3_STEP8_QUESTS: Lesson3Step8QuestDef[] = [
  {
    id: 'l3_s8_goal',
    order: 1,
    title: 'Определи цель своего уровня',
    hint: 'Выбери, как игрок победит на Уровне 2 (добраться до финиша, собрать предметы, успеть по времени или найти ключ).',
  },
  {
    id: 'l3_s8_length',
    order: 2,
    title: 'Выбери длину маршрута',
    hint: 'Подбери размер уровня: 32, 48 (рекомендуется) или 64 клетки.',
  },
  {
    id: 'l3_s8_route',
    order: 3,
    title: 'Построй путь от старта к финишу',
    hint: 'Убедись, что по платформам можно добраться от старта до финишного портала.',
  },
  {
    id: 'l3_s8_challenges',
    order: 4,
    title: 'Добавь интересные испытания, награды или противников по своему замыслу',
    hint: 'Используй свои платформы, бонусы, декор или врагов по желанию — ограничений по количеству нет!',
  },
  {
    id: 'l3_s8_playtest',
    order: 5,
    title: 'Проверь уровень в игре',
    hint: 'Запусти тестовую игру, побегай по Уровню 2 и заверши проверку.',
  },
];

export function resolveLevel2LengthPresetId(cols?: number): 'short' | 'standard' | 'long' {
  const safeCols = Number(cols) || 48;
  if (safeCols <= 36) return 'short';
  if (safeCols >= 58) return 'long';
  return 'standard';
}

export function resizeLevel2TilemapCols(
  tilemap: TilemapLevelData,
  nextColsInput: number,
  themeId: ThemeId = 'forest',
): TilemapLevelData {
  const nextCols = Math.max(24, Math.min(120, Math.round(nextColsInput)));
  const prevCols = Math.max(12, Math.round(tilemap.cols || 48));
  const rows = Math.max(8, Math.round(tilemap.rows || 12));
  if (nextCols === prevCols) {
    return tilemap;
  }

  const { topRef, fillRef } = getDefaultSurfaceTileRefForTheme(themeId);
  const clampedSpawnCol = Math.max(1, Math.min(nextCols - 4, tilemap.spawn.col));
  const clampedSpawnRow = Math.max(0, Math.min(rows - 2, tilemap.spawn.row));

  const nextPortalCol =
    nextCols > prevCols
      ? Math.max(clampedSpawnCol + 4, nextCols - 4)
      : Math.max(clampedSpawnCol + 3, Math.min(nextCols - 2, tilemap.portal.col));
  const nextPortalRow = Math.max(0, Math.min(rows - 2, tilemap.portal.row));

  const nextCells = (tilemap.cells || []).filter(
    (c) => c.col >= 0 && c.col < nextCols && c.row >= 0 && c.row < rows,
  );
  const nextDecor = (tilemap.decorCells || []).filter(
    (c) => c.col >= 0 && c.col < nextCols && c.row >= 0 && c.row < rows,
  );

  // If extended, add clean starter ground continuation so the new tail isn't an empty void
  if (nextCols > prevCols) {
    const existingKeys = new Set(nextCells.map((c) => `${c.col},${c.row}`));
    const groundTopRow = Math.max(1, rows - 2);
    const groundFillRow = Math.max(1, rows - 1);
    for (let c = prevCols; c < nextCols; c++) {
      if (!existingKeys.has(`${c},${groundTopRow}`)) {
        nextCells.push({
          col: c,
          row: groundTopRow,
          ref: topRef,
          category: 'surface',
          kind: 'solid',
        });
      }
      if (groundFillRow !== groundTopRow && !existingKeys.has(`${c},${groundFillRow}`)) {
        nextCells.push({
          col: c,
          row: groundFillRow,
          ref: fillRef,
          category: 'surface',
          kind: 'solid',
        });
      }
    }
  }

  // Ensure portal stands over solid ground when shrinking or extending
  const portalGroundRow = Math.min(rows - 1, nextPortalRow + 1);
  const hasGroundUnderPortal = nextCells.some(
    (c) =>
      c.col === nextPortalCol &&
      c.row === portalGroundRow &&
      (c.kind === 'solid' || c.category === 'platform' || c.category === 'surface'),
  );
  if (!hasGroundUnderPortal) {
    for (let c = Math.max(0, nextPortalCol - 1); c <= Math.min(nextCols - 1, nextPortalCol + 1); c++) {
      const hasSolidAtCol = nextCells.some(
        (cell) =>
          cell.col === c &&
          cell.row === portalGroundRow &&
          (cell.kind === 'solid' || cell.category === 'platform' || cell.category === 'surface'),
      );
      if (!hasSolidAtCol) {
        nextCells.push({
          col: c,
          row: portalGroundRow,
          ref: topRef,
          category: 'surface',
          kind: 'solid',
        });
      }
    }
  }

  return {
    ...tilemap,
    cols: nextCols,
    rows,
    cells: nextCells,
    decorCells: nextDecor,
    spawn: { col: clampedSpawnCol, row: clampedSpawnRow },
    portal: { col: nextPortalCol, row: nextPortalRow },
  };
}

export interface TilemapShrinkAnalysis {
  nextCols: number;
  removedCellsCount: number;
  removedDecorCount: number;
  totalRemovedObjects: number;
  portalWillMove: boolean;
  spawnWillMove: boolean;
}

export function analyzeTilemapShrink(
  tilemap: TilemapLevelData,
  nextColsInput: number,
): TilemapShrinkAnalysis {
  const nextCols = Math.max(24, Math.min(120, Math.round(nextColsInput)));
  const removedCellsCount = (tilemap.cells || []).filter((c) => c.col >= nextCols).length;
  const removedDecorCount = (tilemap.decorCells || []).filter((c) => c.col >= nextCols).length;
  const clampedSpawnCol = Math.max(1, Math.min(nextCols - 4, tilemap.spawn.col));
  const nextPortalCol = Math.max(clampedSpawnCol + 3, Math.min(nextCols - 2, tilemap.portal.col));
  return {
    nextCols,
    removedCellsCount,
    removedDecorCount,
    totalRemovedObjects: removedCellsCount + removedDecorCount,
    portalWillMove: nextPortalCol !== tilemap.portal.col,
    spawnWillMove: clampedSpawnCol !== tilemap.spawn.col,
  };
}


export function getMission3CoinsEarned(wallet: CoinWallet): number {
  return wallet.transactions
    .filter((tx) => tx.missionId === 'mission-03')
    .reduce((sum, tx) => sum + Math.max(0, tx.amount), 0);
}

export function awardLesson3CoinsWithCap(
  wallet: CoinWallet,
  requestedAmount: number,
  reason: string,
  idempotencyKey: string,
  stepId?: string,
): { wallet: CoinWallet; awarded: number } {
  if (requestedAmount <= 0) {
    return { wallet, awarded: 0 };
  }
  if (wallet.transactions.some((tx) => tx.idempotencyKey === idempotencyKey)) {
    return { wallet, awarded: 0 };
  }
  const alreadyEarned = getMission3CoinsEarned(wallet);
  const remainingRoom = Math.max(0, LESSON3_MAX_COINS - alreadyEarned);
  const grant = Math.min(requestedAmount, remainingRoom);
  if (grant <= 0) {
    return { wallet, awarded: 0 };
  }
  return {
    wallet: awardCoinsIdempotent(wallet, grant, reason, idempotencyKey, 'mission-03', stepId),
    awarded: grant,
  };
}

