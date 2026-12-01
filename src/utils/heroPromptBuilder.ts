import type {
  GameBrief,
  HeroAgeFeel,
  HeroAppearanceConfig,
  HeroDesignState,
  HeroGenderOption,
} from '../types/project';

export const HERO_CREATURE_TYPES = [
  { id: 'Человек', label: 'Человек', glyph: '🧑', humanoid: true },
  { id: 'Животное', label: 'Животное', glyph: '🦊', humanoid: false },
  { id: 'Робот', label: 'Робот', glyph: '🤖', humanoid: false },
  { id: 'Фантастическое существо', label: 'Существо', glyph: '👾', humanoid: false },
  { id: 'Сказочное существо', label: 'Сказочный герой', glyph: '🧙', humanoid: true },
  { id: 'Свой вариант', label: 'Свой вариант', glyph: '✏️', humanoid: false },
] as const;

export const HERO_GENDER_OPTIONS: Array<{ id: HeroGenderOption; label: string }> = [
  { id: '', label: 'Не указывать' },
  { id: 'Мальчик / юноша', label: 'Мальчик / юноша' },
  { id: 'Девочка / девушка', label: 'Девочка / девушка' },
  { id: 'Нейтральный образ', label: 'Нейтральный образ' },
];

export const HERO_AGE_OPTIONS: Array<{ id: HeroAgeFeel; label: string }> = [
  { id: '', label: 'Не указывать' },
  { id: 'Ребёнок', label: 'Ребёнок' },
  { id: 'Подросток', label: 'Подросток' },
  { id: 'Молодой взрослый', label: 'Молодой герой' },
  { id: 'Взрослый', label: 'Взрослый' },
];

export const HERO_ROLE_PRESETS = [
  'Смелый исследователь',
  'Быстрый курьер',
  'Искатель сокровищ',
  'Хранитель мира',
  'Весёлый изобретатель',
  'Свой вариант',
];

export const HERO_FACE_FEATURE_OPTIONS = [
  'Выразительные большие глаза',
  'Дружелюбная улыбка',
  'Очки или визор',
  'Веснушки / румянец',
  'Светящиеся глаза',
  'Усы или клювик',
];

export const HERO_HAIR_OR_HEAD_HUMAN_OPTIONS = [
  'Короткие взъерошенные волосы',
  'Длинные волосы / коса',
  'Капюшон путешественника',
  'Шлем или шапка',
  'Кепка козырьком назад',
  'Свой вариант',
];

export const HERO_HAIR_OR_HEAD_NONHUMAN_OPTIONS = [
  'Пушистые ушки',
  'Антенна со светящимся шариком',
  'Забавные рожки или гребешок',
  'Шлем или козырёк',
  'Гладкий купол',
  'Свой вариант',
];

export const HERO_CLOTHING_OPTIONS = [
  'Удобная куртка и кеды',
  'Плащ путешественника',
  'Костюм космонавта / акванавта',
  'Лёгкий жилет с карманами',
  'Шерстяная шёрстка / корпус без одежды',
  'Свой вариант',
];

export const HERO_ACCESSORY_OPTIONS = [
  'Шарф',
  'Рюкзак исследователя',
  'Компас или фонарик',
  'Кроссовки-скороходы',
  'Очки на лбу',
  'Перчатки без пальцев',
  'Светящийся значок',
];

export const HERO_COLOR_SWATCHES = [
  { hex: '#20B5A7', name: 'бирюзовый' },
  { hex: '#F3C54A', name: 'золотисто-жёлтый' },
  { hex: '#F28C69', name: 'кораллово-оранжевый' },
  { hex: '#9679DD', name: 'магический фиолетовый' },
  { hex: '#38BDF8', name: 'небесно-голубой' },
  { hex: '#4E9F72', name: 'изумрудно-зелёный' },
  { hex: '#E11D48', name: 'рубиново-красный' },
  { hex: '#263D45', name: 'тёмно-синий графит' },
  { hex: '#F8FAFC', name: 'белоснежный' },
];

export const HERO_STANDOUT_OPTIONS = [
  'Светящийся рюкзак-ранец',
  'Развевающийся шарф',
  'Хвост или крылышки',
  'Яркий визор',
  'Волшебный фонарик',
  'Свой вариант',
];

export const HERO_MOOD_OPTIONS = [
  'Радостный',
  'Смелый и уверенный',
  'Любопытный',
  'Сосредоточенный',
  'Загадочный',
];

export function isHumanoidCreatureType(creatureType = ''): boolean {
  const norm = (creatureType || '').trim().toLowerCase();
  if (!norm) return false;
  return (
    norm.includes('человек') ||
    norm.includes('путешественник') ||
    norm.includes('сказоч') ||
    norm.includes('волшебник') ||
    norm.includes('принц') ||
    norm.includes('девоч') ||
    norm.includes('мальч')
  );
}

export function createDefaultHeroAppearance(): HeroAppearanceConfig {
  return {
    creatureType: '',
    customCreatureType: '',
    genderOption: '',
    ageFeel: '',
    roleTrait: '',
    customRole: '',
    faceFeatures: [],
    customFaceFeature: '',
    hairOrHead: '',
    customHairOrHead: '',
    clothing: '',
    customClothing: '',
    accessories: [],
    customAccessories: '',
    primaryColor: '#20B5A7',
    secondaryColor: '#F3C54A',
    palette: 'бирюзовый и золотисто-жёлтый',
    standoutDetail: '',
    customStandoutDetail: '',
    moodExpression: '',
    customNotes: '',
  };
}

function colorNameFromHex(hex: string): string {
  const clean = (hex || '').trim().toUpperCase();
  const match = HERO_COLOR_SWATCHES.find((s) => s.hex.toUpperCase() === clean);
  return match ? match.name : clean;
}

export function formatPaletteText(primaryColor: string, secondaryColor: string): string {
  const c1 = colorNameFromHex(primaryColor);
  const c2 = colorNameFromHex(secondaryColor);
  if (c1 && c2 && c1 !== c2) return `${c1} и ${c2}`;
  return c1 || c2 || 'гармоничные яркие оттенки';
}

export function resolveHeroAppearance(brief: GameBrief, pipelineDesign?: HeroDesignState): HeroAppearanceConfig {
  const base = createDefaultHeroAppearance();
  const fromBrief = brief.heroAppearance;
  const fromPipe = pipelineDesign?.appearance;

  const merged: HeroAppearanceConfig = {
    ...base,
    ...(fromPipe || {}),
    ...(fromBrief || {}),
    faceFeatures: fromBrief?.faceFeatures ?? fromPipe?.faceFeatures ?? [],
    accessories: fromBrief?.accessories ?? fromPipe?.accessories ?? pipelineDesign?.accessories ?? [],
  };

  if (!merged.creatureType && pipelineDesign?.baseType) {
    merged.creatureType = pipelineDesign.baseType.includes('Человек')
      ? 'Человек'
      : pipelineDesign.baseType === 'Сказочный персонаж'
        ? 'Сказочное существо'
        : pipelineDesign.baseType;
    merged.customCreatureType = pipelineDesign.customBase || merged.customCreatureType;
  }
  if (!merged.roleTrait && pipelineDesign?.roleTrait) {
    merged.roleTrait = pipelineDesign.roleTrait;
    merged.customRole = pipelineDesign.customRole || merged.customRole;
  }
  if (!merged.standoutDetail && pipelineDesign?.feature) {
    merged.standoutDetail = pipelineDesign.feature;
    merged.customStandoutDetail = pipelineDesign.customFeature || merged.customStandoutDetail;
  }
  if (!merged.moodExpression && pipelineDesign?.mood) {
    merged.moodExpression = pipelineDesign.mood;
  }
  if (!merged.palette && pipelineDesign?.palette) {
    merged.palette = pipelineDesign.palette;
  }
  if (!isHumanoidCreatureType(merged.creatureType)) {
    merged.genderOption = '';
  }

  return merged;
}

export function appearanceToLegacyHeroDesign(app: HeroAppearanceConfig): HeroDesignState {
  return {
    baseType: app.creatureType || 'Человек / путешественник',
    customBase: app.customCreatureType || '',
    roleTrait: app.roleTrait || 'Смелый исследователь',
    customRole: app.customRole || '',
    feature: app.standoutDetail || 'Выразительный силуэт',
    customFeature: app.customStandoutDetail || '',
    accessories: app.accessories || [],
    customAccessories: app.customAccessories || '',
    palette: app.palette || formatPaletteText(app.primaryColor, app.secondaryColor),
    mood: app.moodExpression || 'Радостный',
    appearance: app,
  };
}

export function summarizeHeroAppearance(
  briefHeroText: string,
  app: HeroAppearanceConfig,
): string {
  const creature =
    app.creatureType === 'Свой вариант'
      ? (app.customCreatureType || '').trim()
      : (app.creatureType || '').trim();
  const baseName = briefHeroText.trim() || creature;
  if (!baseName && !app.roleTrait && !app.standoutDetail) {
    return '';
  }

  const parts: string[] = [];
  if (creature) parts.push(creature);
  if (isHumanoidCreatureType(app.creatureType) && app.genderOption) {
    parts.push(app.genderOption.toLowerCase());
  }
  if (app.ageFeel) parts.push(app.ageFeel.toLowerCase());

  const role =
    app.roleTrait === 'Свой вариант'
      ? (app.customRole || '').trim()
      : (app.roleTrait || '').trim();
  if (role) parts.push(role.toLowerCase());

  const detail =
    app.standoutDetail === 'Свой вариант'
      ? (app.customStandoutDetail || '').trim()
      : (app.standoutDetail || '').trim();
  if (detail) parts.push(detail.toLowerCase());

  if (briefHeroText.trim() && !parts.join(' ').toLowerCase().includes(briefHeroText.trim().toLowerCase())) {
    return `${briefHeroText.trim()} (${parts.slice(0, 3).join(', ')})`;
  }
  return parts.join(', ');
}

/**
 * Builds clean Russian prompt strictly from SELECTED fields only.
 * Never mentions PhotoRoom or aspect ratio text inside prompt text.
 */
export function buildCleanRussianHeroPrompt(
  brief: GameBrief,
  app: HeroAppearanceConfig,
): string {
  const creature =
    app.creatureType === 'Свой вариант'
      ? (app.customCreatureType || '').trim()
      : (app.creatureType || '').trim();

  const heroIdea = (brief.hero || '').trim();
  const humanoid = isHumanoidCreatureType(creature || app.creatureType);

  const identityParts: string[] = [];
  if (creature) identityParts.push(creature.toLowerCase());
  if (humanoid && app.genderOption) identityParts.push(app.genderOption.toLowerCase());
  if (humanoid && app.ageFeel) identityParts.push(app.ageFeel.toLowerCase());

  const role =
    app.roleTrait === 'Свой вариант'
      ? (app.customRole || '').trim()
      : (app.roleTrait || '').trim();
  if (role) identityParts.push(role.toLowerCase());

  const whoLine =
    identityParts.length > 0
      ? identityParts.join(', ')
      : heroIdea || 'оригинальный игровой герой';

  const sentences: string[] = [];
  sentences.push(
    `Создай ОДНОГО оригинального игрового персонажа: ${whoLine}${
      heroIdea && !whoLine.toLowerCase().includes(heroIdea.toLowerCase()) ? ` (${heroIdea})` : ''
    }.`,
  );

  const lookBits: string[] = [];
  const faceList = [
    ...(app.faceFeatures || []),
    ...(app.customFaceFeature?.trim() ? [app.customFaceFeature.trim()] : []),
  ];
  if (faceList.length > 0) {
    lookBits.push(`Лицо и взгляд: ${faceList.join(', ').toLowerCase()}`);
  }

  const head =
    app.hairOrHead === 'Свой вариант'
      ? (app.customHairOrHead || '').trim()
      : (app.hairOrHead || '').trim();
  if (head) {
    lookBits.push(`Голова / причёска: ${head.toLowerCase()}`);
  }

  const clothes =
    app.clothing === 'Свой вариант'
      ? (app.customClothing || '').trim()
      : (app.clothing || '').trim();
  if (clothes) {
    lookBits.push(`Одежда / корпус: ${clothes.toLowerCase()}`);
  }

  const accs = [
    ...(app.accessories || []),
    ...(app.customAccessories?.trim() ? [app.customAccessories.trim()] : []),
  ];
  if (accs.length > 0) {
    lookBits.push(`Аксессуары: ${accs.join(', ').toLowerCase()}`);
  }

  const standout =
    app.standoutDetail === 'Свой вариант'
      ? (app.customStandoutDetail || '').trim()
      : (app.standoutDetail || '').trim();
  if (standout) {
    lookBits.push(`Заметная деталь: ${standout.toLowerCase()}`);
  }

  if (lookBits.length > 0) {
    sentences.push(`${lookBits.join('. ')}.`);
  }

  const paletteText =
    (app.palette || '').trim() ||
    (app.primaryColor || app.secondaryColor ? formatPaletteText(app.primaryColor, app.secondaryColor) : '');
  if (paletteText) {
    sentences.push(`Основные цвета: ${paletteText}.`);
  }

  if (app.moodExpression?.trim()) {
    sentences.push(`Настроение и мимика: ${app.moodExpression.trim().toLowerCase()}.`);
  }

  if (app.customNotes?.trim()) {
    sentences.push(`Особые детали от автора: ${app.customNotes.trim()}.`);
  }

  const styleText = (brief.visualStyle || '').trim();
  if (styleText) {
    sentences.push(`Художественный стиль: ${styleText}.`);
  } else {
    sentences.push('Художественный стиль: аккуратная стилизованная 3D-графика для семейной приключенческой игры.');
  }

  sentences.push(
    'Персонаж показан целиком с головы до ног, стоит в нейтральной позе, слегка развёрнут вправо. Весь силуэт полностью помещается в кадр: не обрезать голову, руки, ноги, обувь или аксессуары. Фон — ровный однотонный белый, без декораций. Только один персонаж, без других фигур, текста, надписей, логотипов и лишних предметов.',
  );

  return sentences.join(' ');
}
