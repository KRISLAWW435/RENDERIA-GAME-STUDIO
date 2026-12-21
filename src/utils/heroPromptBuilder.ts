import type {
  GameBrief,
  HeroAgeFeel,
  HeroAppearanceConfig,
  HeroDesignState,
  HeroGenderOption,
  LayoutPresetId,
  PoseKey,
  StartScreenSceneConfig,
  Project,
} from '../types/project';

export const HERO_CREATURE_TYPES = [
  { id: 'Человек', label: 'Человек', glyph: '🧑', humanoid: true },
  { id: 'Животное', label: 'Животное', glyph: '🦊', humanoid: false },
  { id: 'Птица / крылатое существо', label: 'Птица / крылатое', glyph: '🦅', humanoid: false },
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

function dedupeCaseInsensitive(items: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of items) {
    const clean = raw.trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
  }
  return out;
}

/**
 * Cleans duplicated / recursive-summary / intermediate-typing artifacts from hero text
 * (e.g. "П (По, ...) (Пок, ...)" or repeated fragments), while leaving clean user phrases untouched.
 */
export function cleanDuplicatedHeroText(raw: string): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return '';

  const hasParenChain = /\([^)]*\)\s*\(/.test(trimmed) || trimmed.includes('(');
  if (!hasParenChain && !trimmed.includes(',') && !trimmed.includes('·') && !trimmed.includes(';')) {
    // Also collapse repeated whitespace-separated consecutive phrases/words like "Покемон Покемон"
    const words = trimmed.split(/\s+/).filter(Boolean);
    if (words.length >= 2) {
      const collapsed: string[] = [];
      for (const w of words) {
        const prev = collapsed[collapsed.length - 1];
        if (!prev || prev.toLowerCase() !== w.toLowerCase()) {
          collapsed.push(w);
        }
      }
      return collapsed.join(' ');
    }
    return trimmed;
  }

  // Flatten recursive parenthetical wrapper chains and split on separators
  const rawTokens = trimmed
    .replace(/[()]/g, ',')
    .split(/[,;·]+/)
    .map((t) => t.trim())
    .filter(Boolean);

  if (rawTokens.length <= 1) {
    return rawTokens[0] || '';
  }

  // Drop intermediate typing-prefix tokens (e.g. "П", "По", "Пок", "Поке", "Покем" before "Покемон")
  const filtered: string[] = [];
  for (let i = 0; i < rawTokens.length; i++) {
    const cur = rawTokens[i];
    const curLower = cur.toLowerCase();
    const hasLongerPrefixSuccessor = rawTokens.slice(i + 1).some((later) => {
      const laterLower = later.toLowerCase();
      return (
        laterLower.length > curLower.length &&
        laterLower.startsWith(curLower) &&
        (hasParenChain || laterLower.slice(curLower.length).length <= 12)
      );
    });
    if (hasLongerPrefixSuccessor) continue;
    filtered.push(cur);
  }

  const deduped = dedupeCaseInsensitive(filtered);
  return deduped.join(', ');
}

export function isCorruptedHeroDescription(raw: string): boolean {
  const trimmed = (raw || '').trim();
  if (!trimmed) return false;
  if (/\([^)]*\)\s*\(/.test(trimmed)) return true;
  if (trimmed.length > 180 && (trimmed.match(/[,(]/g)?.length || 0) >= 6) return true;
  const cleaned = cleanDuplicatedHeroText(trimmed);
  if (cleaned.length > 0 && cleaned.length + 8 < trimmed.length) return true;
  const tokens = trimmed
    .replace(/[()]/g, ',')
    .split(/[,;·]+/)
    .map((t) => t.trim().toLowerCase())
    .filter(Boolean);
  const uniqueCount = new Set(tokens).size;
  return tokens.length >= 2 && uniqueCount < tokens.length;
}

export const GENERIC_HERO_BRIEF_TERMS = [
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

export const HERO_VISUAL_OR_STATS_PATTERN =
  /[,();]|молодой взрослый|реб[ёе]нок|подросток|взрослый|\d+\s*(?:лет|год|хп|hp|ур|уров)|возраст|рост|вес|сила|ловкост|скорост|здоровь|брон|хвост|крылышк|крыль|рюкзак|куртк|кед|кроссов|очки|визор|волос|ушки|шлем|плащ|жилет|шерст|шарф|цвет|оттен|бирюзов|золотист|фиолетов|кораллов|небесн|изумруд|графит|белоснеж|веснушк|улыбк|глаза|лап|ног|рук|клюв|рог|(?:^|[\s,.;:!?«»"'()-])по имени(?=$|[\s,.;:!?«»"'()-])|(?:^|[\s,.;:!?«»"'()-])или(?=$|[\s,.;:!?«»"'()-])|(?:^|[\s,.;:!?«»"'()-])с\s+(?:рюкзак|крыл|хвост|очк|шлем|плащ|шарф|куртк|меч|лук|посох|щит|фонар|компас|карт|ключ)[а-яё]*(?=$|[\s,.;:!?«»"'()-])|(?:^|[\s,.;:!?«»"'()-])в\s+(?:куртк|плащ|шлем|очк|шапк|костюм|брон|жилет|кроссов|кед|шарф)[а-яё]*(?=$|[\s,.;:!?«»"'()-])/i;

const STORY_HERO_DESC_HINT_RE =
  /молодой взрослый|реб[ёе]нок|подросток|взрослый|\d+\s*(?:лет|год|хп|hp|ур|уров)|возраст|рост|вес|брон|хвост|крылышк|крыль|рюкзак|куртк|кед|кроссов|очки|визор|волос|ушки|шлем|плащ|жилет|шерст|шарф|бирюзов|золотист|фиолетов|кораллов|небесн|изумруд|графит|белоснеж|веснушк|улыбк|оригинальный игровой герой|весёлый изобретатель|веселый изобретатель|смелый исследователь|быстрый курьер|искатель сокровищ|хранитель мира|отважный путешественник|птица\s*\/\s*крылатое существо|сказочное существо|фантастическое существо|свой вариант|(?:^|[\s,.;:!?«»"'()-])(?:исследователь|изобретатель|животное|существо|персонаж)(?=$|[\s,.;:!?«»"'()-])|(?:^|[\s,.;:!?«»"'()-])с\s+(?:рюкзак|крыл|хвост|очк|шлем|плащ|шарф|куртк|меч|лук|посох|щит|фонар|компас|карт|ключ)[а-яё]*(?=$|[\s,.;:!?«»"'()-])|(?:^|[\s,.;:!?«»"'()-])в\s+(?:куртк|плащ|шлем|очк|шапк|костюм|брон|жилет|кроссов|кед|шарф)[а-яё]*(?=$|[\s,.;:!?«»"'()-])/i;

const STORY_CLAUSE_GUARD_RE =
  /(?:^|[\s,.;:!?«»"'()-])(?:когда|где|куда|откуда|почему|зачем|что|чтобы|если|пока|хотя|но|ведь|однако|и\s+тут|после|перед|вдруг)(?=$|[\s,.;:!?«»"'()-])/i;

const STORY_HERO_LEAD_VERBS =
  'решает|решил|решила|решается|отправляется|отправился|отправилась|выходит|вышел|вышла|набирается|делает|спешит|устремляется|встаёт|встает|идёт|идет|пошёл|пошел|пошла|покидает|начинает|хочет|мечтает|берёт|берет|оказывается|слышит|узнаёт|узнает|видит|находит|попадает|пробирается|прорывается|движется|бросает|готов|готова|должен|должна|может|не\\s+оставляет|проверяет|ищет|защищает';

const STORY_LEAD_IN_RE = new RegExp(
  `(^|[.!?…\\n]\\s*|[,;]\\s+)(Однажды|Теперь|Лишь|Только|Но|но)\\s+([^.!?\\n]{3,220}?)\\s+(?=(?:${STORY_HERO_LEAD_VERBS})(?=$|[\\s,.;:!?«»"'()-]))`,
  'g',
);

const STORY_SENTENCE_START_HERO_RE = new RegExp(
  `(^|[.!?…\\n]\\s*)([^.!?\\n]{3,220}?)\\s+(?=(?:${STORY_HERO_LEAD_VERBS})(?=$|[\\s,.;:!?«»"'()-]))`,
  'g',
);

const STORY_SMOG_LI_RE =
  /(Сможет ли|Удастся ли)\s+([^.!?…\n]{3,220}?)\s+(?=(?:дойти|выбраться|найти|открыть|спасти|вернуть|победить|пройти|преодолеть|раскрыть|отыскать|собрать)(?=$|[\s,.;:!?«»"'()-]))/g;

const STORY_NAMED_DUMP_RE =
  /(^|[.!?…\n]\s*)(Однажды\s+|Теперь\s+|Лишь\s+|Только\s+|но\s+|Но\s+)?([^.!?\n]{3,200}?\s+по\s+имени\s+[^.!?\n,;:]{2,80}?)(?=\s+[а-яё]{3,}|\s*[,.;!?…\n]|$)/gi;

function isLeakedHeroDescriptionPhrase(rawPhrase: string): boolean {
  const phrase = rawPhrase.trim().replace(/\s+/g, ' ');
  if (!phrase) return false;
  const lower = phrase.toLowerCase();
  if (
    lower === 'наш герой' ||
    lower === 'главный герой' ||
    lower === 'путешественник' ||
    lower === 'герой' ||
    lower === 'он' ||
    lower === 'она'
  ) {
    return false;
  }
  if (STORY_CLAUSE_GUARD_RE.test(phrase)) return false;

  const namedParts = phrase.split(/(?:^|\s)по\s+имени(?:\s|$)/i);
  if (namedParts.length >= 2) {
    const before = (namedParts[0] || '').trim();
    const after = namedParts.slice(1).join(' ').trim();
    if (
      before.includes(',') ||
      STORY_HERO_DESC_HINT_RE.test(before) ||
      STORY_HERO_DESC_HINT_RE.test(after) ||
      GENERIC_HERO_BRIEF_TERMS.includes(before.toLowerCase()) ||
      GENERIC_HERO_BRIEF_TERMS.includes(after.toLowerCase()) ||
      after.split(/\s+/).filter(Boolean).length > 2
    ) {
      return true;
    }
    return false;
  }

  if (STORY_HERO_DESC_HINT_RE.test(phrase)) return true;

  if (phrase.includes(',')) {
    const parts = phrase.split(',').map((p) => p.trim()).filter(Boolean);
    const nonGenericSafe = new Set([
      'герой',
      'твой герой',
      'наш герой',
      'наш отважный герой',
      'главный герой',
    ]);
    if (
      parts.length >= 2 &&
      parts.some(
        (p) =>
          GENERIC_HERO_BRIEF_TERMS.includes(p.toLowerCase()) &&
          !nonGenericSafe.has(p.toLowerCase()),
      )
    ) {
      return true;
    }
  }

  return false;
}

/**
 * Replaces leaked raw hero descriptions (e.g. "животное, молодой взрослый, весёлый изобретатель,
 * хвост или крылышки по имени Исследователь с рюкзаком") inside intro story texts with a clean
 * generalized phrase ("наш герой" / "Наш герой"), while leaving normal names and child-written
 * stories untouched.
 */
export function sanitizeIntroStoryText(rawText: string): string {
  const input = typeof rawText === 'string' ? rawText : '';
  if (!input.trim()) return input;

  let out = input;

  out = out.replace(STORY_LEAD_IN_RE, (full, prefix: string, leadIn: string, subject: string) => {
    if (!isLeakedHeroDescriptionPhrase(subject)) return full;
    return `${prefix}${leadIn} наш герой `;
  });

  out = out.replace(STORY_SMOG_LI_RE, (full, leadIn: string, subject: string) => {
    if (!isLeakedHeroDescriptionPhrase(subject)) return full;
    return `${leadIn} наш герой `;
  });

  out = out.replace(STORY_NAMED_DUMP_RE, (full, prefix: string, leadIn: string | undefined, subject: string) => {
    if (!isLeakedHeroDescriptionPhrase(subject)) return full;
    if (leadIn) {
      return `${prefix}${leadIn}наш герой`;
    }
    return `${prefix}Наш герой`;
  });

  out = out.replace(STORY_SENTENCE_START_HERO_RE, (full, prefix: string, subject: string) => {
    if (!isLeakedHeroDescriptionPhrase(subject)) return full;
    return `${prefix}Наш герой `;
  });

  return out;
}

export function summarizeHeroAppearance(
  briefHeroText: string,
  app: HeroAppearanceConfig,
): string {
  const creature =
    app.creatureType === 'Свой вариант'
      ? cleanDuplicatedHeroText(app.customCreatureType || '')
      : (app.creatureType || '').trim();
  const cleanIdea = cleanDuplicatedHeroText(briefHeroText);

  if (!cleanIdea && !creature && !app.roleTrait && !app.standoutDetail) {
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
      ? cleanDuplicatedHeroText(app.customRole || '')
      : (app.roleTrait || '').trim();
  if (role) parts.push(role.toLowerCase());

  const detail =
    app.standoutDetail === 'Свой вариант'
      ? cleanDuplicatedHeroText(app.customStandoutDetail || '')
      : (app.standoutDetail || '').trim();
  if (detail) parts.push(detail.toLowerCase());

  const dedupedParts = dedupeCaseInsensitive(parts);
  if (!cleanIdea) {
    return dedupedParts.join(', ');
  }

  const ideaLower = cleanIdea.toLowerCase();
  const remainingParts = dedupedParts.filter((p) => {
    const pLower = p.toLowerCase();
    return !ideaLower.includes(pLower) && !pLower.includes(ideaLower);
  });

  if (remainingParts.length === 0) {
    return cleanIdea;
  }
  return [cleanIdea, ...remainingParts.slice(0, 3)].join(', ');
}

const CREATURE_KEYWORD_GROUPS: Array<{
  match: (normCreature: string) => boolean;
  conflictingTerms: string[];
}> = [
  {
    match: (c) => c.includes('человек') || c.includes('девоч') || c.includes('мальч') || c.includes('сказоч'),
    conflictingTerms: ['робот', 'андроид', 'киборг', 'лис', 'кот', 'котик', 'собак', 'медвеж', 'дракон', 'монстр', 'звер', 'животн'],
  },
  {
    match: (c) => c.includes('робот'),
    conflictingTerms: ['человек', 'девоч', 'мальч', 'юнош', 'девушк', 'лис', 'кот', 'собак', 'животн', 'дракон'],
  },
  {
    match: (c) => c.includes('животн'),
    conflictingTerms: ['робот', 'андроид', 'человек', 'девоч', 'мальч', 'юнош', 'девушк'],
  },
  {
    match: (c) => c.includes('фантастич'),
    conflictingTerms: ['человек', 'девоч', 'мальч', 'робот'],
  },
];

export function doesHeroTextConflictWithCreature(
  heroText: string,
  creatureType: string,
): boolean {
  const textNorm = (heroText || '').trim().toLowerCase();
  const creatureNorm = (creatureType || '').trim().toLowerCase();
  if (!textNorm || !creatureNorm) return false;
  for (const grp of CREATURE_KEYWORD_GROUPS) {
    if (grp.match(creatureNorm)) {
      if (grp.conflictingTerms.some((term) => textNorm.includes(term))) {
        return true;
      }
    }
  }
  return false;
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

  const rawHeroIdea = (brief.hero || '').trim();
  const heroIdea = doesHeroTextConflictWithCreature(rawHeroIdea, creature || app.creatureType)
    ? ''
    : rawHeroIdea;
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

export function createDefaultStartScreenSceneConfig(): StartScreenSceneConfig {
  return {
    action: 'Стоит на тропе в начале приключения',
    pose: 'Готов к забегу, корпус слегка развёрнут',
    gaze: 'Смотрит вперёд на дорогу приключений',
    emotion: 'Уверенность и азарт',
    interaction: 'Ноги уверенно стоят на земле с мягкой тенью, рядом сияющий фонарик или компас',
    customDescription: '',
  };
}

export interface CreatureAwareSceneOptions {
  actions: string[];
  poses: string[];
  gazes: string[];
  emotions: string[];
  interactions: string[];
}

export interface SceneCardOptionItem {
  id: string;
  value: string;
  shortLabel: string;
  iconVariant:
    | 'walk'
    | 'jump'
    | 'hover'
    | 'scan'
    | 'look-world'
    | 'ready-pose'
    | 'dynamic-pose'
    | 'wings-pose'
    | 'paws-pose'
    | 'hero-3q'
    | 'gaze-player'
    | 'gaze-horizon'
    | 'gaze-target'
    | 'emotion-joy'
    | 'emotion-brave'
    | 'emotion-curious'
    | 'emotion-calm'
    | 'env-artifact'
    | 'env-portal'
    | 'env-arch'
    | 'env-particles';
}

export interface CreatureAwareSceneCardGroups {
  action: SceneCardOptionItem[];
  pose: SceneCardOptionItem[];
  gaze: SceneCardOptionItem[];
  emotion: SceneCardOptionItem[];
  interaction: SceneCardOptionItem[];
}

export function getCreatureAwareSceneOptions(
  creatureType = '',
  world = '',
): CreatureAwareSceneOptions {
  const norm = (creatureType || '').trim().toLowerCase();
  const isWingedBird =
    norm.includes('птиц') ||
    norm.includes('крылат') ||
    norm.includes('сокол') ||
    norm.includes('орёл') ||
    norm.includes('орел') ||
    norm.includes('сова') ||
    norm.includes('ворон') ||
    norm.includes('пегас') ||
    norm.includes('дракон') ||
    norm.includes('фея') ||
    norm.includes('летуч');
  const isRobot = norm.includes('робот') || norm.includes('дрон') || norm.includes('андроид') || norm.includes('киборг');
  const isAnimal =
    norm.includes('животн') ||
    norm.includes('звер') ||
    norm.includes('лис') ||
    norm.includes('кот') ||
    norm.includes('волк') ||
    norm.includes('соб') ||
    norm.includes('пёс') ||
    norm.includes('пес') ||
    norm.includes('медве') ||
    norm.includes('заяц') ||
    norm.includes('кролик');
  const isFantasy =
    norm.includes('сказоч') ||
    norm.includes('волшеб') ||
    norm.includes('эльф') ||
    norm.includes('маг') ||
    norm.includes('фантастич') ||
    norm.includes('существ') ||
    norm.includes('единорог');

  const worldSnippet = (world || '').trim();
  const worldPlaceAction = worldSnippet
    ? `Осматривает локацию «${worldSnippet}» в начале пути`
    : 'Осматривается в начале маршрута';

  if (isWingedBird) {
    return {
      actions: [
        'Парит низко над тропой перед стартом забега',
        'Отталкивается от ветки или камня и расправляет крылья',
        'Готовится к стремительному полёту через мир',
        worldPlaceAction,
      ],
      poses: [
        'Крылья широко раскрыты, лёгкий наклон корпуса вперёд',
        'Уверенный баланс перед взлётом, крылья приподняты',
        'Плавное парение вполоборота к камере, хорошо видны крылья',
        'Стоит на выступе тропы, готов мгновенно взмыть вверх',
      ],
      gazes: [
        'Смотрит зоркими глазами вперёд на открытую трассу',
        'Дружелюбно смотрит прямо на игрока вполоборота',
        'Высматривает сияющий ориентир в глубине неба и мира',
      ],
      emotions: [
        'Воодушевление и свобода полёта',
        'Смелость и боевой настрой',
        'Любопытный живой блеск в глазах',
      ],
      interactions: [
        'Светящееся перо, звезда или артефакт парит рядом, ветер шевелит траву внизу',
        'Сияющий портал вдали, мягкие лучи света подчёркивают контур крыльев',
        'Древняя арка или ветви на стартовой площадке, лёгкая тень под героем',
        'Потоки воздуха и светлячки закручиваются вокруг раскрытых крыльев',
      ],
    };
  }

  if (isRobot) {
    return {
      actions: [
        'Стоит на платформе и сканирует маршрут',
        'Готовится к старту с лёгким свечением двигателей',
        'Парит чуть над тропой перед рывком вперёд',
        worldPlaceAction,
      ],
      poses: [
        'Корпус слегка наклонён вперёд, готов к ускорению',
        'Устойчивая стойка, датчики и антенна направлены вперёд',
        'Динамичный полётный баланс перед прыжком',
        'Развёрнут вполоборота к зрителю и к дороге',
      ],
      gazes: [
        'Смотрит светящимися оптическими глазами в сторону игрока',
        'Направляет взгляд визора вдаль на открытую трассу',
        'Фокусируется на сияющем ориентире в глубине мира',
      ],
      emotions: [
        'Бодрая готовность и сосредоточенность',
        'Дружелюбный огонь в глазах и энергия',
        'Спокойная уверенность перед миссией',
      ],
      interactions: [
        'Светящийся кристалл или энергомаяк рядом, отражения света на корпусе и визоре',
        'Таинственный портал впереди, мягкое свечение снизу и чёткая тень на земле',
        'Древний механизм или мостик на старте пути, лёгкие искорки энергии вокруг',
        'Парящие светлячки или частицы мира подчёркивают объём корпуса',
      ],
    };
  }

  if (isAnimal) {
    return {
      actions: [
        'Стоит на стартовой тропе перед началом забега',
        'Присел перед быстрым прыжком вперёд',
        'Бежит лёгкой рысью по живописной дорожке',
        worldPlaceAction,
      ],
      poses: [
        'Лапы на земле, хвост и уши приподняты в предвкушении',
        'Лёгкий разгон, корпус плавно наклонён вперёд',
        'Повёрнут вполоборота к камере, хорошо читается весь силуэт',
        'Уверенная опора перед большим прыжком',
      ],
      gazes: [
        'Смотрит живыми выразительными глазами прямо на игрока',
        'Смотрит вперёд на открытую дорогу и сияющий горизонт',
        'С любопытством заглядывает в глубь волшебного мира',
      ],
      emotions: [
        'Радостное предвкушение приключения',
        'Смелость и азарт исследователя',
        'Любопытный и дружелюбный настрой',
      ],
      interactions: [
        'Сияющие артефакты или кристаллы на тропе рядом, лапы уверенно касаются земли с тенью',
        'Светящийся портал впереди и мягкий свет мира на контуре силуэта',
        'Каменная арка, корни или мостик у старта, вокруг шевелятся травинки и блики',
        'Маленький светлячок или путеводный огонёк летит рядом с героем',
      ],
    };
  }

  if (isFantasy) {
    return {
      actions: [
        'Стоит на стартовой тропе, собирая магическую искру',
        'Готовится к волшебному прыжку через преграду',
        'Делает уверенный шаг навстречу приключению',
        worldPlaceAction,
      ],
      poses: [
        'Уверенная стойка вполоборота, силуэт читается целиком',
        'Динамичный наклон вперёд, плащ или детали слегка развеваются',
        'Лёгкий стартовый импульс, готовность к рывку',
        'Спокойная выразительная поза хранителя мира',
      ],
      gazes: [
        'Смотрит живыми глазами на игрока с улыбкой',
        'Смотрит вперёд на открытую дорогу и сияющий портал',
        'Устремляет взгляд к таинственным ориентирам мира',
      ],
      emotions: [
        'Воодушевление и магия приключения',
        'Смелость и уверенность',
        'Тёплое любопытство исследователя',
      ],
      interactions: [
        'Волшебный фонарик, кристалл или талисман светится рядом с героем',
        'Сияющий портал впереди отбрасывает мягкие блики на контур персонажа',
        'Древняя каменная арка или мостик у старта, мягкая тень на тропе',
        'Золотистые искры и светлячки кружат вокруг героя',
      ],
    };
  }

  return {
    actions: [
      'Стоит на тропе в начале приключения',
      'Делает первый шаг навстречу дороге',
      'Полон сил в предвкушении прыжка и забега',
      worldPlaceAction,
    ],
    poses: [
      'Готов к забегу, корпус слегка развёрнут',
      'Динамичная стартовая стойка вполоборота',
      'Лёгкий наклон вперёд в момент старта',
      'Спокойная уверенная стойка с хорошо читаемым силуэтом',
    ],
    gazes: [
      'Смотрит вперёд на дорогу приключений',
      'Смотрит дружелюбно на зрителя и чуть вбок к трассе',
      'Глядит на дальние ориентиры мира',
    ],
    emotions: [
      'Уверенность и азарт',
      'Радостное воодушевление',
      'Любопытство и смелость',
    ],
    interactions: [
      'Ноги уверенно стоят на земле с мягкой тенью, рядом сияющий фонарик или компас',
      'Древний каменный мост, арка или портал на стартовой площадке, блики света на одежде',
      'Мерцающие кристаллы или звёздочки-артефакты впереди на трассе',
      'Лёгкий ветер, травинки и светлячки мира окружают героя',
    ],
  };
}

export function getCreatureAwareSceneCardGroups(
  creatureType = '',
  world = '',
): CreatureAwareSceneCardGroups {
  const opts = getCreatureAwareSceneOptions(creatureType, world);
  const shortify = (text: string, fallback: string): string => {
    const clean = text.replace(/«[^»]+»/g, '').trim();
    const words = clean.split(/\s+/).filter(Boolean);
    if (words.length <= 4) return clean || fallback;
    return `${words.slice(0, 4).join(' ')}…`;
  };

  const actionIcons: SceneCardOptionItem['iconVariant'][] = ['walk', 'jump', 'hover', 'look-world'];
  const poseIcons: SceneCardOptionItem['iconVariant'][] = [
    creatureType.toLowerCase().includes('птиц') || creatureType.toLowerCase().includes('крыл')
      ? 'wings-pose'
      : creatureType.toLowerCase().includes('животн')
        ? 'paws-pose'
        : 'ready-pose',
    'dynamic-pose',
    'hero-3q',
    'ready-pose',
  ];
  const gazeIcons: SceneCardOptionItem['iconVariant'][] = ['gaze-horizon', 'gaze-player', 'gaze-target'];
  const emotionIcons: SceneCardOptionItem['iconVariant'][] = ['emotion-brave', 'emotion-joy', 'emotion-curious'];
  const envIcons: SceneCardOptionItem['iconVariant'][] = ['env-artifact', 'env-portal', 'env-arch', 'env-particles'];

  return {
    action: opts.actions.map((value, i) => ({
      id: `act-${i}`,
      value,
      shortLabel:
        i === 3
          ? 'Осматривает мир'
          : shortify(value, `Действие ${i + 1}`),
      iconVariant: actionIcons[i % actionIcons.length],
    })),
    pose: opts.poses.map((value, i) => ({
      id: `pose-${i}`,
      value,
      shortLabel: shortify(value, `Поза ${i + 1}`),
      iconVariant: poseIcons[i % poseIcons.length],
    })),
    gaze: opts.gazes.map((value, i) => ({
      id: `gaze-${i}`,
      value,
      shortLabel: shortify(value, `Взгляд ${i + 1}`),
      iconVariant: gazeIcons[i % gazeIcons.length],
    })),
    emotion: opts.emotions.map((value, i) => ({
      id: `emo-${i}`,
      value,
      shortLabel: shortify(value, `Настрой ${i + 1}`),
      iconVariant: emotionIcons[i % emotionIcons.length],
    })),
    interaction: opts.interactions.map((value, i) => ({
      id: `env-${i}`,
      value,
      shortLabel: shortify(value, `Сцена ${i + 1}`),
      iconVariant: envIcons[i % envIcons.length],
    })),
  };
}

export function computeHeroBriefSignature(
  brief: GameBrief,
  app: HeroAppearanceConfig,
): string {
  return buildCleanRussianHeroPrompt(brief, app);
}

/**
 * Built-in studio splash preset ("Исследователь на тропе приключений")
 * is only valid as Stage 4 completion when the project actually uses
 * a compatible forest-explorer/neutral hero rather than a custom or robot/animal hero.
 */
export function isStudioSplashCompatibleWithHero(project: Project): boolean {
  const idle = project.runnerGame.character.poses.idle || '';
  if (idle.startsWith('blob:')) return false;

  const presetId = project.runnerGame.character.presetId || '';
  const compatiblePresetIds = new Set(['backup-hero', 'forest-explorer']);
  if (presetId && !compatiblePresetIds.has(presetId)) return false;

  const creature = (project.gameBrief.heroAppearance?.creatureType || '').trim();
  if (creature && creature !== 'Человек') return false;

  if ((project.gameBrief.heroAppearance?.customNotes || '').trim().length > 0) {
    return false;
  }

  return true;
}

export function buildCleanRussianStartScreenArtworkPrompt(params: {
  brief: GameBrief;
  heroAppearance: HeroAppearanceConfig;
  sceneConfig: StartScreenSceneConfig;
  layoutPreset: LayoutPresetId;
}): string {
  const { brief, heroAppearance, sceneConfig, layoutPreset } = params;
  const world = (brief.world || '').trim() || 'красочный приключенческий игровой мир';
  const style =
    (brief.visualStyle || '').trim() ||
    'стилизованная 3D-графика и сочная игровая иллюстрация';
  const mood = (brief.moodPalette || '').trim();

  const creature =
    heroAppearance.creatureType === 'Свой вариант'
      ? (heroAppearance.customCreatureType || '').trim()
      : (heroAppearance.creatureType || '').trim();
  const rawHeroIdea = (brief.hero || '').trim();
  const safeHeroIdea = doesHeroTextConflictWithCreature(
    rawHeroIdea,
    creature || heroAppearance.creatureType,
  )
    ? ''
    : rawHeroIdea;

  const heroIdentityParts: string[] = [];
  if (creature) heroIdentityParts.push(creature.toLowerCase());
  if (isHumanoidCreatureType(creature || heroAppearance.creatureType) && heroAppearance.genderOption) {
    heroIdentityParts.push(heroAppearance.genderOption.toLowerCase());
  }
  if (isHumanoidCreatureType(creature || heroAppearance.creatureType) && heroAppearance.ageFeel) {
    heroIdentityParts.push(heroAppearance.ageFeel.toLowerCase());
  }
  const role =
    heroAppearance.roleTrait === 'Свой вариант'
      ? (heroAppearance.customRole || '').trim()
      : (heroAppearance.roleTrait || '').trim();
  if (role) heroIdentityParts.push(role.toLowerCase());
  const heroIdentity = heroIdentityParts.join(', ') || safeHeroIdea || 'главный герой игры';

  const heroDetailBits: string[] = [];
  const head =
    heroAppearance.hairOrHead === 'Свой вариант'
      ? (heroAppearance.customHairOrHead || '').trim()
      : (heroAppearance.hairOrHead || '').trim();
  if (head) heroDetailBits.push(head.toLowerCase());
  const clothes =
    heroAppearance.clothing === 'Свой вариант'
      ? (heroAppearance.customClothing || '').trim()
      : (heroAppearance.clothing || '').trim();
  if (clothes) heroDetailBits.push(clothes.toLowerCase());
  const accs = [
    ...(heroAppearance.accessories || []),
    ...(heroAppearance.customAccessories?.trim() ? [heroAppearance.customAccessories.trim()] : []),
  ];
  if (accs.length > 0) heroDetailBits.push(accs.join(', ').toLowerCase());
  const standout =
    heroAppearance.standoutDetail === 'Свой вариант'
      ? (heroAppearance.customStandoutDetail || '').trim()
      : (heroAppearance.standoutDetail || '').trim();
  if (standout) heroDetailBits.push(standout.toLowerCase());

  const palette =
    (heroAppearance.palette || '').trim() ||
    formatPaletteText(heroAppearance.primaryColor, heroAppearance.secondaryColor);

  let compositionLine = '';
  if (layoutPreset === 'hero-right') {
    compositionLine =
      'Композиция кадра: герой крупно и чётко расположен в правой трети кадра в полный рост; вся левая половина изображения оставлена более открытой, светлой и спокойной (воздух, небо и мягкий дальний план) специально под будущее название игры и кнопку старта.';
  } else if (layoutPreset === 'hero-left') {
    compositionLine =
      'Композиция кадра: герой крупно и чётко расположен в левой трети кадра в полный рост; вся правая половина изображения оставлена более открытой и спокойной (воздух, небо и дальний план) специально под будущее название игры и кнопку старта.';
  } else if (layoutPreset === 'hero-center') {
    compositionLine =
      'Композиция кадра: герой расположен по центру в нижней половине кадра на стартовой точке пути; верхняя треть неба и нижний передний край оставлены чистыми и спокойными специально под заголовок и кнопку.';
  } else {
    compositionLine =
      'Композиция кадра: герой стоит внизу по центру на переднем плане тропы, а верхние 45% кадра занимает спокойное чистое небо или мягкий открытый фон для названия игры.';
  }

  const sceneParts: string[] = [];
  if (sceneConfig.action.trim()) sceneParts.push(`Действие: ${sceneConfig.action.trim()}`);
  if (sceneConfig.pose.trim()) sceneParts.push(`Поза: ${sceneConfig.pose.trim()}`);
  if (sceneConfig.gaze.trim()) sceneParts.push(`Взгляд: ${sceneConfig.gaze.trim()}`);
  if (sceneConfig.emotion.trim()) sceneParts.push(`Эмоция: ${sceneConfig.emotion.trim()}`);
  if (sceneConfig.interaction.trim()) sceneParts.push(`Окружение и контакт: ${sceneConfig.interaction.trim()}`);
  if (sceneConfig.customDescription.trim()) {
    sceneParts.push(`Сюжет сцены: ${sceneConfig.customDescription.trim()}`);
  }

  return [
    `Создай цельную художественную заставку для стартового экрана видеоигры в стиле «${style}».`,
    `Используй прикреплённое изображение моего героя как точный визуальный референс: сохрани того же персонажа (${heroIdentity}${
      heroDetailBits.length ? `, детали: ${heroDetailBits.join(', ')}` : ''
    }${palette ? `, цвета: ${palette}` : ''}) без изменения его внешности.`,
    `Впиши героя естественным образом внутрь мира «${world}»${
      mood ? ` с настроением «${mood}»` : ''
    } — не как отдельную плоскую наклейку, а с единым освещением, перспективой, воздушной глубиной, отражённым светом и естественной тенью под ногами.`,
    sceneParts.length > 0 ? `${sceneParts.join('. ')}.` : '',
    compositionLine,
    'Строго без какого-либо текста, без букв, без логотипов, без заголовков, без кнопок, без рамок и без элементов интерфейса.',
  ]
    .filter(Boolean)
    .join(' ');
}

export interface HeroPassportSummary {
  summary: string;
  creatureType: string;
  roleTrait: string;
  faceAndTraits: string;
  clothing: string;
  accessories: string;
  colors: string;
  visualStyle: string;
  world: string;
  mood: string;
}

export interface PoseGuideMeta {
  key: PoseKey;
  order: number;
  title: string;
  shortTitle: string;
  usage: string;
  promptDescription: string;
  requiredInBase: boolean;
}

export const POSE_GUIDE_META: Record<PoseKey, PoseGuideMeta> = {
  idle: {
    key: 'idle',
    order: 1,
    title: 'Спокойная поза (Idle)',
    shortTitle: 'Idle · Покой',
    usage: 'Герой стоит и ожидает перед началом забега и в паузах на старте.',
    promptDescription:
      'Спокойная поза (Idle) — герой уверенно стоит на месте в профиль вправо, корпус ровный, ноги устойчиво на земле, руки расслаблены и слегка согнуты по бокам, взгляд устремлён вперёд вправо.',
    requiredInBase: true,
  },
  runA: {
    key: 'runA',
    order: 2,
    title: 'Бег — кадр A (Run A)',
    shortTitle: 'Run A · Шаг 1',
    usage: 'Первая фаза бега: одна нога/лапа вынесена далеко вперёд, другая оттолкнулась сзади, руки помогают движению.',
    promptDescription:
      'Бег — кадр A (Run A) — первая широкая фаза бега вправо: одна нога или передняя лапа вынесена далеко вперёд, другая оттолкнулась назад, корпус слегка наклонён вперёд, противоположная рука вынесена вперёд, другая отведена назад.',
    requiredInBase: true,
  },
  runB: {
    key: 'runB',
    order: 3,
    title: 'Бег — кадр B (Run B)',
    shortTitle: 'Run B · Шаг 2',
    usage: 'Противоположная фаза шага: ноги и руки меняют положение относительно кадра A, чтобы бег выглядел живым.',
    promptDescription:
      'Бег — кадр B (Run B) — заметно отличающаяся противоположная фаза шага вправо: ноги и руки поменяли положение относительно кадра A — передняя нога/колено высоко подтянута в проходящем шаге, опорная нога толкается сзади под корпусом, передняя и задняя руки поменялись местами.',
    requiredInBase: true,
  },
  jump: {
    key: 'jump',
    order: 4,
    title: 'Прыжок (Jump)',
    shortTitle: 'Jump · Прыжок',
    usage: 'Герой оторван от земли, тело и конечности показывают стремительное движение вверх.',
    promptDescription:
      'Прыжок (Jump) — герой находится в воздухе в момент отрыва вверх вправо: переднее колено или лапы подтянуты, руки/крылья подняты вверх для импульса, поза энергичная и лёгкая.',
    requiredInBase: true,
  },
  fall: {
    key: 'fall',
    order: 5,
    title: 'Падение / приземление (Fall / Land)',
    shortTitle: 'Fall · Приземление',
    usage: 'Дополнительная поза для плавного приземления. В базовом маршруте можно пропустить — движок безопасно использует кадр прыжка.',
    promptDescription:
      'Падение и подготовка к приземлению (Fall/Land) — герой опускается в воздухе лицом вправо, колени слегка согнуты для мягкого приземления, руки/крылья расставлены для баланса.',
    requiredInBase: false,
  },
};

export const POSE_GUIDE_ORDER: PoseKey[] = ['idle', 'runA', 'runB', 'jump', 'fall'];

export function extractHeroPassport(
  brief: GameBrief,
  appInput?: HeroAppearanceConfig,
): HeroPassportSummary {
  const app = appInput || resolveHeroAppearance(brief);
  const creatureRaw =
    app.creatureType === 'Свой вариант'
      ? cleanDuplicatedHeroText(app.customCreatureType || '')
      : (app.creatureType || '').trim();
  const creatureType = creatureRaw || 'оригинальный игровой герой';

  const roleTrait =
    app.roleTrait === 'Свой вариант'
      ? cleanDuplicatedHeroText(app.customRole || '')
      : (app.roleTrait || '').trim();

  const rawHeroText = cleanDuplicatedHeroText(brief.hero || '');
  const safeHeroText = doesHeroTextConflictWithCreature(rawHeroText, creatureType)
    ? ''
    : rawHeroText;

  const faceBits: string[] = [
    ...(app.faceFeatures || []),
    ...(app.customFaceFeature?.trim() ? [cleanDuplicatedHeroText(app.customFaceFeature)] : []),
  ];
  const head =
    app.hairOrHead === 'Свой вариант'
      ? cleanDuplicatedHeroText(app.customHairOrHead || '')
      : (app.hairOrHead || '').trim();
  if (head) faceBits.push(head);
  const standout =
    app.standoutDetail === 'Свой вариант'
      ? cleanDuplicatedHeroText(app.customStandoutDetail || '')
      : (app.standoutDetail || '').trim();
  if (standout) faceBits.push(standout);
  if (app.moodExpression?.trim()) faceBits.push(`выражение: ${app.moodExpression.trim()}`);
  if (app.customNotes?.trim()) faceBits.push(cleanDuplicatedHeroText(app.customNotes));

  const dedupedFaceBits = dedupeCaseInsensitive(faceBits);

  const clothingRaw =
    app.clothing === 'Свой вариант'
      ? cleanDuplicatedHeroText(app.customClothing || '')
      : (app.clothing || '').trim();

  const accList = dedupeCaseInsensitive([
    ...(app.accessories || []),
    ...(app.customAccessories?.trim() ? [cleanDuplicatedHeroText(app.customAccessories)] : []),
  ]);

  const colors =
    (app.palette || '').trim() ||
    formatPaletteText(app.primaryColor || '#20B5A7', app.secondaryColor || '#F3C54A');

  const visualStyle =
    (brief.visualStyle || '').trim() ||
    'аккуратная стилизованная 3D-графика для семейной приключенческой игры';

  const humanoid = isHumanoidCreatureType(creatureType);
  const summaryParts: string[] = [];
  if (safeHeroText) summaryParts.push(safeHeroText);
  else if (creatureType) summaryParts.push(creatureType);
  if (humanoid && app.genderOption) summaryParts.push(app.genderOption.toLowerCase());
  if (humanoid && app.ageFeel) summaryParts.push(app.ageFeel.toLowerCase());
  if (roleTrait && !summaryParts.join(' ').toLowerCase().includes(roleTrait.toLowerCase())) {
    summaryParts.push(roleTrait.toLowerCase());
  }

  const dedupedSummary = dedupeCaseInsensitive(summaryParts).join(' · ');

  return {
    summary: dedupedSummary || summarizeHeroAppearance('', app) || 'Главный герой игры',
    creatureType,
    roleTrait: roleTrait || 'отважный путешественник',
    faceAndTraits:
      dedupedFaceBits.length > 0
        ? dedupedFaceBits.join(', ')
        : safeHeroText || 'дружелюбный выразительный облик и узнаваемый силуэт',
    clothing:
      clothingRaw ||
      (creatureType.toLowerCase().includes('робот')
        ? 'гладкий защитный корпус со светящимися элементами'
        : creatureType.toLowerCase().includes('животн') || creatureType.toLowerCase().includes('птиц')
          ? 'аккуратный жилет или естественный узор шерсти/оперения'
          : 'удобный приключенческий костюм и прочная обувь'),
    accessories:
      accList.length > 0 ? accList.join(', ') : 'без лишних предметов, только характерные детали героя',
    colors,
    visualStyle,
    world: (brief.world || '').trim() || 'приключенческий игровой мир',
    mood: (brief.moodPalette || '').trim() || 'яркое приключенческое настроение',
  };
}

export function computeHeroPromptSignature(
  brief: GameBrief,
  appInput?: HeroAppearanceConfig,
): string {
  const passport = extractHeroPassport(brief, appInput);
  return [
    passport.summary,
    passport.creatureType,
    passport.roleTrait,
    passport.faceAndTraits,
    passport.clothing,
    passport.accessories,
    passport.colors,
    passport.visualStyle,
  ]
    .map((part) => part.trim().toLowerCase())
    .join('|');
}

export function buildSinglePoseRussianPrompt(
  brief: GameBrief,
  appInput: HeroAppearanceConfig | undefined,
  poseKey: PoseKey,
  hasHeroReference = true,
): string {
  const passport = extractHeroPassport(brief, appInput);
  const poseMeta = POSE_GUIDE_META[poseKey];

  const identityPrefix = hasHeroReference
    ? 'Создай одно изображение того же игрового героя, что на прикреплённом референсе. Сохрани его внешность без изменений:'
    : 'Создай одно изображение оригинального игрового героя с постоянной узнаваемой внешностью:';

  const creatureLower = passport.creatureType.toLowerCase();
  const isWinged =
    creatureLower.includes('птиц') ||
    creatureLower.includes('крыл') ||
    creatureLower.includes('дракон');
  const isRobot = creatureLower.includes('робот') || creatureLower.includes('дрон');
  const isAnimal = creatureLower.includes('животн') || creatureLower.includes('лис') || creatureLower.includes('кот');

  const framingDetail = isWinged
    ? 'Покажи персонажа целиком от головы и крыльев до лап и хвоста, не обрезай ни одну часть тела или аксессуары.'
    : isRobot
      ? 'Покажи робота целиком от антенны/головы до колёс или опор и манипуляторов, не обрезай детали корпуса.'
      : isAnimal
        ? 'Покажи персонажа целиком от ушек до кончиков лап и хвоста, не обрезай ни одну часть тела или аксессуары.'
        : 'Покажи персонажа целиком с головы до ног и обуви, не обрезай ни одну часть тела или аксессуары.';

  const traitsChunk = [
    passport.creatureType.toLowerCase(),
    passport.roleTrait.toLowerCase(),
    passport.faceAndTraits.toLowerCase(),
    `одежда/корпус: ${passport.clothing.toLowerCase()}`,
    `аксессуары: ${passport.accessories.toLowerCase()}`,
    `основные цвета: ${passport.colors.toLowerCase()}`,
    `стиль: ${passport.visualStyle}`,
  ].join(', ');

  return [
    `${identityPrefix} ${traitsChunk}.`,
    `Сейчас нужна только одна поза: ${poseMeta.promptDescription}`,
    'Ракурс сбоку, герой смотрит и движется вправо.',
    framingDetail,
    'Сохрани тот же масштаб персонажа, расстояние камеры и пропорции, чтобы все позы совпадали по росту.',
    'Один персонаж, одна поза, одно изображение. Чистый однотонный светлый фон (#FFFFFF, чистый белый) для лёгкого вырезания.',
    'Не создавать лист поз, сетку 2×2, коллаж, несколько вариантов или дополнительные фигуры. Строго без посторонних объектов, текста, рамок, логотипов и водяных знаков.',
  ].join(' ');
}

export interface VideoBgColorOption {
  id:
    | 'deep-teal'
    | 'deep-indigo'
    | 'bright-green'
    | 'bright-blue'
    | 'bright-pink'
    | 'clean-white'
    | 'bright-yellow';
  label: string;
  hex: string;
  rgb: [number, number, number];
  promptDesc: string;
  colorKeywords: string[];
}

export const VIDEO_BG_COLOR_OPTIONS: VideoBgColorOption[] = [
  {
    id: 'deep-teal',
    label: 'Тёмно-бирюзовый',
    hex: '#0E6B6B',
    rgb: [14, 107, 107],
    promptDesc: 'чистый тёмно-бирюзовый однотонный фон',
    colorKeywords: ['бирюз', 'морск', 'изумруд'],
  },
  {
    id: 'deep-indigo',
    label: 'Глубокий синий',
    hex: '#1B4B8A',
    rgb: [27, 75, 138],
    promptDesc: 'чистый глубокий тёмно-синий однотонный фон',
    colorKeywords: ['тёмно-син', 'темно-син', 'индиго', 'ночн', 'син'],
  },
  {
    id: 'bright-green',
    label: 'Ярко-зелёный',
    hex: '#18D848',
    rgb: [24, 216, 72],
    promptDesc: 'чистый ярко-зелёный однотонный фон',
    colorKeywords: ['зелён', 'зелен', 'изумруд', 'салат', 'бирюз'],
  },
  {
    id: 'bright-blue',
    label: 'Ярко-синий',
    hex: '#1E78FF',
    rgb: [30, 120, 255],
    promptDesc: 'чистый ярко-синий однотонный фон',
    colorKeywords: ['син', 'голуб', 'небесн', 'графит', 'бирюз'],
  },
  {
    id: 'bright-pink',
    label: 'Ярко-розовый',
    hex: '#E635A8',
    rgb: [230, 53, 168],
    promptDesc: 'чистый ярко-розовый однотонный фон',
    colorKeywords: ['розов', 'малинов', 'фиолет', 'магическ', 'рубин', 'красн'],
  },
  {
    id: 'clean-white',
    label: 'Чистый белый (#FFFFFF)',
    hex: '#FFFFFF',
    rgb: [255, 255, 255],
    promptDesc: 'чистый ровный белый однотонный фон (#FFFFFF)',
    colorKeywords: ['бел', 'белоснеж', 'серебр', 'сед', 'пепельн', 'снежн', 'светл', 'блондин'],
  },
  {
    id: 'bright-yellow',
    label: 'Ярко-жёлтый',
    hex: '#F5D236',
    rgb: [245, 210, 54],
    promptDesc: 'чистый ярко-жёлтый однотонный фон',
    colorKeywords: ['жёлт', 'желт', 'золот', 'оранж', 'коралл', 'кремов'],
  },
];

function parseHexToRgb(hex = ''): [number, number, number] | null {
  const clean = hex.trim().replace(/^#/, '');
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return null;
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

function rgbDistanceWeighted(a: [number, number, number], b: [number, number, number]): number {
  const dr = a[0] - b[0];
  const dg = a[1] - b[1];
  const db = a[2] - b[2];
  return Math.sqrt(2 * dr * dr + 4 * dg * dg + 3 * db * db);
}

export interface VideoBgRecommendation {
  recommended: VideoBgColorOption;
  lightHeroDetected: boolean;
  reason: string;
}

/**
 * Picks a solid background color that maximizes contrast against the hero's colors/palette,
 * hair, clothing, and optional sampled image pixels so white/silver hair and light clothes
 * don't blend into the background.
 */
export function analyzeVideoBgRecommendation(
  appInput?: HeroAppearanceConfig,
  brief?: GameBrief,
  sampledHeroColors?: Array<[number, number, number]>,
): VideoBgRecommendation {
  const primaryRgb = parseHexToRgb(appInput?.primaryColor) || [32, 181, 167];
  const secondaryRgb = parseHexToRgb(appInput?.secondaryColor) || [243, 197, 74];
  const paletteColors: Array<[number, number, number]> = [
    primaryRgb,
    secondaryRgb,
    ...(sampledHeroColors || []),
  ];

  const heroColorText = [
    appInput?.palette || '',
    appInput?.hairOrHead || '',
    appInput?.customHairOrHead || '',
    ...(appInput?.faceFeatures || []),
    appInput?.customFaceFeature || '',
    appInput?.clothing || '',
    appInput?.customClothing || '',
    appInput?.standoutDetail || '',
    appInput?.customStandoutDetail || '',
    appInput?.customNotes || '',
    brief?.hero || '',
  ]
    .join(' ')
    .toLowerCase();

  const hasLightOrWhiteFeatures =
    /(бел|серебр|сед|пепельн|светл|снеж|молочн|блондин|кремов)/.test(heroColorText) ||
    paletteColors.some(([r, g, b]) => Math.min(r, g, b) >= 190 && Math.max(r, g, b) - Math.min(r, g, b) <= 45);

  const hasDarkFeatures =
    /(чёрн|черн|тёмн|темн|графит|угольн)/.test(heroColorText) ||
    paletteColors.some(([r, g, b]) => Math.max(r, g, b) <= 68);

  let best = VIDEO_BG_COLOR_OPTIONS[0];
  let bestScore = -Infinity;

  for (const opt of VIDEO_BG_COLOR_OPTIONS) {
    const minDist = Math.min(...paletteColors.map((c) => rgbDistanceWeighted(opt.rgb, c)));
    const hasKeywordConflict = opt.colorKeywords.some((kw) => heroColorText.includes(kw));

    const isLightOption = opt.id === 'clean-white' || opt.id === 'bright-yellow';
    const isDeepContrast = opt.id === 'deep-teal' || opt.id === 'deep-indigo';

    let bias = 0;
    if (hasLightOrWhiteFeatures) {
      if (isLightOption) bias -= 260;
      if (isDeepContrast) bias += 65;
      if (opt.id === 'deep-teal') bias += 18;
    } else if (hasDarkFeatures && opt.id === 'clean-white') {
      bias += 15;
    } else if (opt.id === 'clean-white') {
      bias -= 45;
    }

    const keywordPenalty = hasKeywordConflict ? 240 : 0;
    const score = minDist - keywordPenalty + bias;
    if (score > bestScore) {
      bestScore = score;
      best = opt;
    }
  }

  const reason = hasLightOrWhiteFeatures
    ? `У твоего героя есть светлые детали или волосы, поэтому рекомендуем контрастный фон (${best.label}), чтобы края не слились с фоном.`
    : `Выбран ровный однотонный фон (${best.label}), который заметно отличается от цветов героя.`;

  return {
    recommended: best,
    lightHeroDetected: hasLightOrWhiteFeatures,
    reason,
  };
}

export function recommendVideoBgColor(
  appInput?: HeroAppearanceConfig,
  brief?: GameBrief,
  sampledHeroColors?: Array<[number, number, number]>,
): VideoBgColorOption {
  return analyzeVideoBgRecommendation(appInput, brief, sampledHeroColors).recommended;
}

export function getWhiteCleanBgOption(): VideoBgColorOption {
  return (
    VIDEO_BG_COLOR_OPTIONS.find((opt) => opt.id === 'clean-white') || VIDEO_BG_COLOR_OPTIONS[5]
  );
}

export const AI_GENERATOR_MOTION_DISCLAIMER =
  'Важно: генератор видео иногда может менять детали позы или неточно выдерживать шаг — обязательно проверь движение на предпросмотре и при необходимости сгенерируй ролик ещё раз.';

function buildHeroPromptContext(
  brief: GameBrief,
  appInput: HeroAppearanceConfig | undefined,
  hasHeroReference: boolean,
  actionTitle: string,
): {
  identityPrefix: string;
  traitsChunk: string;
  framingDetail: string;
} {
  const app = appInput || resolveHeroAppearance(brief);
  const passport = extractHeroPassport(brief, app);

  const identityPrefix = hasHeroReference
    ? `Используй загруженного героя на прикреплённом изображении как главный визуальный референс: создай короткое видео «${actionTitle}» с тем же игровым персонажем, полностью сохраняя его внешность, одежду, цвета, пропорции и отличительные детали:`
    : `Создай короткое видео (3–5 секунд) «${actionTitle}» с одним узнаваемым игровым персонажем, полностью сохраняя его внешность, одежду, цвета, пропорции и отличительные детали на всём протяжении ролика:`;

  const creatureLower = passport.creatureType.toLowerCase();
  const isHumanoid = isHumanoidCreatureType(passport.creatureType);
  const isWinged =
    creatureLower.includes('птиц') ||
    creatureLower.includes('крыл') ||
    creatureLower.includes('дракон');
  const isRobot = creatureLower.includes('робот') || creatureLower.includes('дрон');
  const isAnimal =
    creatureLower.includes('животн') ||
    creatureLower.includes('лис') ||
    creatureLower.includes('кот');

  const framingDetail = isWinged
    ? 'Полный рост персонажа: герой полностью и целиком помещается в кадре от головы и крыльев до лап и хвоста, со свободным отступом до краёв кадра.'
    : isRobot
      ? 'Полный рост персонажа: робот полностью и целиком помещается в кадре от верхней части головы/антенны до опор, без обрезанных деталей и со свободным отступом до краёв.'
      : isAnimal
        ? 'Полный рост персонажа: герой полностью и целиком помещается в кадре от ушек до кончиков лап и хвоста, со свободным отступом до краёв кадра.'
        : 'Полный рост персонажа: герой полностью и целиком помещается в кадре с головы до ног и обуви, со свободным отступом до краёв кадра.';

  const traitsList: string[] = [passport.creatureType.toLowerCase()];
  if (isHumanoid && app.genderOption) {
    traitsList.push(app.genderOption.toLowerCase());
  }
  if (app.ageFeel) {
    traitsList.push(app.ageFeel.toLowerCase());
  }
  traitsList.push(
    passport.roleTrait.toLowerCase(),
    passport.faceAndTraits.toLowerCase(),
    `одежда/корпус: ${passport.clothing.toLowerCase()}`,
    `аксессуары: ${passport.accessories.toLowerCase()}`,
    `основные цвета: ${passport.colors.toLowerCase()}`,
    `стиль: ${passport.visualStyle}`,
  );

  return {
    identityPrefix,
    traitsChunk: dedupeCaseInsensitive(traitsList).join(', '),
    framingDetail,
  };
}

function buildSharedVideoRules(bgOption: VideoBgColorOption, framingDetail: string): string[] {
  const bgClause =
    bgOption.id === 'clean-white'
      ? 'Фон: однотонный чистый белый фон #FFFFFF без теней, пола, узоров, градиентов, декораций и посторонних объектов. Строго без текста, логотипов, надписей и водяных знаков.'
      : `Фон: ${bgOption.promptDesc} (${bgOption.hex}), абсолютно ровный и однотонный цвет по всему кадру без текстур, узоров, градиентов, резких теней, пола, декораций и посторонних объектов. Цвет фона заметно отличается от цвета волос и одежды персонажа. Строго без текста, логотипов, надписей и водяных знаков.`;

  return [
    'Ракурс: строго вид сбоку (side view), в профиль вправо; герой не поворачивается к камере и сохраняет постоянные пропорции.',
    framingDetail,
    'Камера: неподвижная, постоянный масштаб персонажа без приближения, без тряски и без панорамирования.',
    bgClause,
  ];
}

export const HERO_IDLE_POSE_BASE_PROMPT =
  'Используй героя на прикреплённом изображении из Урока 1 как точный визуальный референс внешности. Создай одно статичное PNG-изображение того же персонажа, полностью сохраняя его внешность, одежду, цвета, пропорции и характерные детали. Поза покоя (Idle): персонаж стоит спокойно в естественной стойке, без бега и прыжка. Ракурс: строго боковой ракурс, профиль вправо (side view, facing right). Полный рост: голова и ноги полностью видны в кадре, ничего не обрезано. Обе ноги уверенно стоят на одной невидимой линии земли. Постоянный масштаб и положение персонажа по центру кадра. Фон: чистый ярко-синий однотонный фон (#1E78FF), ровный и однотонный без текстур, узоров, градиентов, теней, пола и декораций, заметно отличающийся по цвету от волос и одежды героя. Одна картинка, один персонаж, без сетки поз, коллажей, логотипов и водяных знаков.';

export function buildStage2IdlePngPrompt(
  _brief: GameBrief,
  _appInput: HeroAppearanceConfig | undefined,
  _hasLesson1HeroRef = true,
  bgColorOption?: VideoBgColorOption,
): string {
  if (!bgColorOption || bgColorOption.id === 'bright-blue') {
    return HERO_IDLE_POSE_BASE_PROMPT;
  }

  const bgSentence =
    bgColorOption.id === 'clean-white'
      ? 'Фон: чистый ровный белый фон #FFFFFF без теней, без пола, без узоров, без градиентов, без декораций, без посторонних предметов и без любых надписей.'
      : `Фон: ${bgColorOption.promptDesc} (${bgColorOption.hex}), ровный и однотонный без текстур, узоров, градиентов, теней, пола и декораций, заметно отличающийся по цвету от волос и одежды героя.`;

  return [
    'Используй героя на прикреплённом изображении из Урока 1 как точный визуальный референс внешности. Создай одно статичное PNG-изображение того же персонажа, полностью сохраняя его внешность, одежду, цвета, пропорции и характерные детали.',
    'Поза покоя (Idle): персонаж стоит спокойно в естественной стойке, без бега и прыжка.',
    'Ракурс: строго боковой ракурс, профиль вправо (side view, facing right).',
    'Полный рост: голова и ноги полностью видны в кадре, ничего не обрезано.',
    'Обе ноги уверенно стоят на одной невидимой линии земли. Постоянный масштаб и положение персонажа по центру кадра.',
    bgSentence,
    'Одна картинка, один персонаж, без сетки поз, коллажей, логотипов и водяных знаков.',
  ].join(' ');
}

export const HERO_FALL_POSE_BASE_PROMPT =
  'Используй героя из Урока 1 и подтверждённую боковую позу покоя (Idle) как визуальный референс. Создай одну статичную PNG-картинку того же героя, полностью сохраняя его внешность, одежду, цвета, пропорции и стиль. Поза падения (Fall): персонаж находится в воздухе и опускается вниз, готовится к мягкому приземлению на платформу. Ноги слегка согнуты и готовы коснуться земли, руки раскрыты для равновесия, корпус наклонён в движении вниз. Эта поза должна чётко отличаться от спокойного стояния на земле (Idle) и от толчка вверх (Jump). Ракурс: строго вид сбоку, профиль вправо. Персонаж полностью помещается в кадре с головы до ног, масштаб совпадает с позой покоя. Фон: чистый белый фон #FFFFFF без теней, без земли/пола, без узоров, без градиентов, без декораций, без лишних предметов и надписей. Одно изображение, одна поза, без коллажей, листов спрайтов и водяных знаков.';

export function buildStage8FallPngPrompt(
  _brief: GameBrief,
  _appInput: HeroAppearanceConfig | undefined,
  _hasHeroReference = true,
  bgColorOption?: VideoBgColorOption,
): string {
  const bgOption = bgColorOption || getWhiteCleanBgOption();
  if (bgOption.id === 'clean-white') {
    return HERO_FALL_POSE_BASE_PROMPT;
  }

  return [
    'Используй героя из Урока 1 и подтверждённую боковую позу покоя (Idle) как визуальный референс. Создай одну статичную PNG-картинку того же героя, полностью сохраняя его внешность, одежду, цвета, пропорции и стиль.',
    'Поза падения (Fall): персонаж находится в воздухе и опускается вниз, готовится к мягкому приземлению на платформу. Ноги слегка согнуты и готовы коснуться земли, руки раскрыты для равновесия, корпус наклонён в движении вниз.',
    'Эта поза должна чётко отличаться от спокойного стояния на земле (Idle) и от толчка вверх (Jump).',
    'Ракурс: строго вид сбоку, профиль вправо. Персонаж полностью помещается в кадре с головы до ног, масштаб совпадает с позой покоя.',
    `Фон: ${bgOption.promptDesc} (${bgOption.hex}), однотонный без текстур, узоров, градиентов, теней, пола и декораций, заметно отличающийся по цвету от волос и одежды героя.`,
    'Одно изображение, одна поза, без коллажей, листов спрайтов и водяных знаков.',
  ].join(' ');
}

export const HERO_JUMP_POSE_BASE_PROMPT = [
  'Используй загруженного персонажа как главный визуальный референс. Создай одно статичное изображение этого же игрового героя в выразительной позе прыжка\nСохрани внешность персонажа, лицо, причёску, цвет волос, одежду, пропорции, аксессуары, художественный стиль и все отличительные детали оригинала. Не изменяй дизайн героя.\nПоза: персонаж находится в воздухе в верхней точке прыжка. Обе ноги согнуты в коленях и немного подняты, ступни не касаются земли и чётко отделены друг от друга. Корпус слегка приподнят, руки естественно помогают удерживать равновесие. Поза должна однозначно читаться как прыжок, а не как бег, ходьба или обычное стояние.',
  'Ракурс: строго боковой вид, профиль вправо (side view, facing right). Персонаж смотрит и направлен вправо. Не поворачивай его лицом к камере.',
  'Композиция: полный рост, персонаж полностью помещается в кадре от головы до обуви, масштаб совпадает с позой покоя. Не обрезай волосы, руки, ноги, одежду и аксессуары. Оставь свободное пространство вокруг силуэта.',
  'Изображение должно быть одним неподвижным снимком — без последовательности действий, без нескольких поз, без серии картинок и без эффекта движения камеры.',
  'Фон: однотонный контрастный чистый белый цвет (#FFFFFF), заметно отличающийся от волос и одежды персонажа, без теней, узоров, градиентов, земли, пола и декораций.',
  'Без текста, надписей, логотипов, дополнительных персонажей и посторонних предметов.',
].join('\n\n');

export function buildStageJumpPosePngPrompt(
  _brief: GameBrief,
  _appInput: HeroAppearanceConfig | undefined,
  _hasHeroReference = true,
  bgColorOption?: VideoBgColorOption,
): string {
  const bgOption = bgColorOption || getWhiteCleanBgOption();
  if (bgOption.id === 'clean-white') {
    return HERO_JUMP_POSE_BASE_PROMPT;
  }

  return [
    'Используй загруженного персонажа как главный визуальный референс. Создай одно статичное изображение этого же игрового героя в выразительной позе прыжка\nСохрани внешность персонажа, лицо, причёску, цвет волос, одежду, пропорции, аксессуары, художественный стиль и все отличительные детали оригинала. Не изменяй дизайн героя.\nПоза: персонаж находится в воздухе в верхней точке прыжка. Обе ноги согнуты в коленях и немного подняты, ступни не касаются земли и чётко отделены друг от друга. Корпус слегка приподнят, руки естественно помогают удерживать равновесие. Поза должна однозначно читаться как прыжок, а не как бег, ходьба или обычное стояние.',
    'Ракурс: строго боковой вид, профиль вправо (side view, facing right). Персонаж смотрит и направлен вправо. Не поворачивай его лицом к камере.',
    'Композиция: полный рост, персонаж полностью помещается в кадре от головы до обуви, масштаб совпадает с позой покоя. Не обрезай волосы, руки, ноги, одежду и аксессуары. Оставь свободное пространство вокруг силуэта.',
    'Изображение должно быть одним неподвижным снимком — без последовательности действий, без нескольких поз, без серии картинок и без эффекта движения камеры.',
    `Фон: однотонный контрастный цвет — ${bgOption.label.toLowerCase()} (${bgOption.hex}), заметно отличающийся от волос и одежды персонажа, без теней, узоров, градиентов, земли, пола и декораций.`,
    'Без текста, надписей, логотипов, дополнительных персонажей и посторонних предметов.',
  ].join('\n\n');
}

export const HERO_RUN_VIDEO_BASE_PROMPT =
  'Используй загруженного героя на прикреплённом изображении как главный визуальный референс: создай короткое видео «бег на месте» с тем же игровым персонажем, полностью сохраняя его внешность, одежду, цвета, пропорции и отличительные детали. строго боком бежит. Фон: однотонный чистый белый фон #FFFFFF без теней, пола, узоров, градиентов, декораций и посторонних объектов. Строго без текста, логотипов, надписей и водяных знаков.';

export function buildHeroRunVideoPrompt(
  _brief: GameBrief,
  _appInput: HeroAppearanceConfig | undefined,
  bgColorOption?: VideoBgColorOption,
  _hasHeroReference = true,
): string {
  const bgOption = bgColorOption || getWhiteCleanBgOption();
  if (bgOption.id === 'clean-white') {
    return HERO_RUN_VIDEO_BASE_PROMPT;
  }
  return `Используй загруженного героя на прикреплённом изображении как главный визуальный референс: создай короткое видео «бег на месте» с тем же игровым персонажем, полностью сохраняя его внешность, одежду, цвета, пропорции и отличительные детали. строго боком бежит. Фон: ${bgOption.promptDesc} (${bgOption.hex}) без теней, пола, узоров, градиентов, декораций и посторонних объектов. Строго без текста, логотипов, надписей и водяных знаков.`;
}

export function buildHeroJumpVideoPrompt(
  brief: GameBrief,
  appInput: HeroAppearanceConfig | undefined,
  hasHeroReference = true,
  bgColorOption?: VideoBgColorOption,
): string {
  const bgOption = bgColorOption || getWhiteCleanBgOption();
  const { identityPrefix, traitsChunk, framingDetail } = buildHeroPromptContext(
    brief,
    appInput,
    hasHeroReference,
    'прыжок вверх',
  );

  return [
    `${identityPrefix} ${traitsChunk}.`,
    'Действие (Jump): персонаж начинает движение из боковой стойки, отталкивается от земли, поднимается вверх в воздух, сгибает ноги и принимает выразительную позу прыжка. Не превращать прыжок в бег или полёт. Персонаж остаётся по центру кадра.',
    ...buildSharedVideoRules(bgOption, framingDetail),
  ].join(' ');
}

export function buildHeroFallVideoPrompt(
  brief: GameBrief,
  appInput: HeroAppearanceConfig | undefined,
  hasHeroReference = true,
  bgColorOption?: VideoBgColorOption,
): string {
  const bgOption = bgColorOption || getWhiteCleanBgOption();
  const { identityPrefix, traitsChunk, framingDetail } = buildHeroPromptContext(
    brief,
    appInput,
    hasHeroReference,
    'падение вниз',
  );

  return [
    `${identityPrefix} ${traitsChunk}.`,
    'Действие (Fall): персонаж находится в воздухе и опускается вниз. Ноги и руки принимают положение, подходящее для снижения и подготовки к мягкому приземлению, корпус собран. Не изображать обычное стояние на земле или бег. Персонаж остаётся по центру кадра.',
    ...buildSharedVideoRules(bgOption, framingDetail),
  ].join(' ');
}

export function buildHeroIdleVideoPrompt(
  brief: GameBrief,
  appInput: HeroAppearanceConfig | undefined,
  hasHeroReference = true,
  bgColorOption?: VideoBgColorOption,
): string {
  const bgOption = bgColorOption || getWhiteCleanBgOption();
  const { identityPrefix, traitsChunk, framingDetail } = buildHeroPromptContext(
    brief,
    appInput,
    hasHeroReference,
    'спокойное ожидание',
  );

  return [
    `${identityPrefix} ${traitsChunk}.`,
    'Действие (Idle): персонаж спокойно стоит на месте в профиль вправо, расслабленное ровное дыхание и лёгкое естественное покачивание без шага и бега. Ноги уверенно стоят на невидимой линии земли. Персонаж остаётся по центру кадра.',
    ...buildSharedVideoRules(bgOption, framingDetail),
  ].join(' ');
}

export function buildMotionVideoPrompt(
  motion: 'idle' | 'run' | 'jump' | 'fall',
  brief: GameBrief,
  appInput: HeroAppearanceConfig | undefined,
  hasHeroReference = true,
): string {
  switch (motion) {
    case 'idle':
      return buildStage2IdlePngPrompt(brief, appInput, hasHeroReference);
    case 'run':
      return buildHeroRunVideoPrompt(brief, appInput, getWhiteCleanBgOption(), hasHeroReference);
    case 'jump':
      return buildHeroJumpVideoPrompt(brief, appInput, hasHeroReference);
    case 'fall':
      return buildStage8FallPngPrompt(brief, appInput, hasHeroReference);
  }
}

export function buildMotionPosePngPrompt(
  motion: 'idle' | 'run' | 'jump' | 'fall',
  brief: GameBrief,
  appInput: HeroAppearanceConfig | undefined,
  hasHeroReference = true,
): string {
  if (motion === 'idle') {
    return buildStage2IdlePngPrompt(brief, appInput, hasHeroReference);
  }
  if (motion === 'jump') {
    return buildStageJumpPosePngPrompt(brief, appInput, hasHeroReference);
  }
  if (motion === 'fall') {
    return buildStage8FallPngPrompt(brief, appInput, hasHeroReference);
  }
  if (motion === 'run') {
    return [
      buildSinglePoseRussianPrompt(brief, appInput, 'runA', hasHeroReference),
      'Для плавного цикла бега сгенерируй ещё 1–2 промежуточных кадра с другой опорной ногой в том же масштабе на фоне #FFFFFF.',
    ].join(' ');
  }
  return buildSinglePoseRussianPrompt(brief, appInput, motion, hasHeroReference);
}

export interface MarkLesson2Question {
  id: 'run' | 'jump' | 'fall' | 'ground' | 'controls';
  topic: string;
  question: string;
  options: Array<{ id: string; label: string; isCorrect: boolean }>;
  explanation: string;
}

export const LESSON2_MARK_QUESTIONS: MarkLesson2Question[] = [
  {
    id: 'run',
    topic: 'Бег (Run)',
    question: 'Зачем в видео герой должен бежать на месте в центре кадра?',
    options: [
      { id: 'center', label: 'Чтобы в игре герой плавно бежал и не уезжал за край рамки', isCorrect: true },
      { id: 'escape', label: 'Чтобы герой сам убежал за правый край экрана', isCorrect: false },
      { id: 'zoom', label: 'Чтобы камера постоянно приближала лицо героя', isCorrect: false },
    ],
    explanation: 'Правильно! В игре герой двигается по уровню за счёт кода, а кадры анимации должны меняться чётко на одном месте.',
  },
  {
    id: 'jump',
    topic: 'Прыжок (Jump)',
    question: 'Почему для прыжка нужна отдельная анимация, а не повтор бега?',
    options: [
      { id: 'pose', label: 'Игрок сразу видит толчок вверх и согнутые ноги в воздухе', isCorrect: true },
      { id: 'same', label: 'Никакой разницы нет, можно везде оставить бег', isCorrect: false },
      { id: 'speed', label: 'Без картинки прыжка герой не сможет прыгать физически', isCorrect: false },
    ],
    explanation: 'Верно! Выразительная поза отталкивания и полёта вверх делает управление отзывчивым и живым.',
  },
  {
    id: 'fall',
    topic: 'Падение (Fall)',
    question: 'Когда в игре включается анимация падения (Fall)?',
    options: [
      { id: 'down', label: 'Когда герой находится в воздухе и летит вниз к земле', isCorrect: true },
      { id: 'stand', label: 'Когда герой просто стоит на платформе', isCorrect: false },
      { id: 'up', label: 'Только в самом начале прыжка при отталкивании', isCorrect: false },
    ],
    explanation: 'Точно! Пока скорость направлена вверх — играет Jump, а как только герой начинает снижаться — включается Fall.',
  },
  {
    id: 'ground',
    topic: 'Линия земли',
    question: 'Зачем выравнивать ноги героя по одной линии земли?',
    options: [
      { id: 'steady', label: 'Чтобы герой не дёргался вверх-вниз и не проваливался под пол', isCorrect: true },
      { id: 'color', label: 'Чтобы цвет фона автоматически стал зелёным', isCorrect: false },
      { id: 'sound', label: 'Чтобы звук прыжка звучал громче', isCorrect: false },
    ],
    explanation: 'Супер! Единая линия земли связывает ноги спрайта с твёрдой платформой в игровом движке.',
  },
  {
    id: 'controls',
    topic: 'Управление',
    question: 'Какое состояние должно включаться, когда игрок отпустил кнопки на земле?',
    options: [
      { id: 'idle', label: 'Спокойное ожидание (Idle), а не бесконечный бег на месте', isCorrect: true },
      { id: 'run', label: 'Бег (Run), даже если герой никуда не идёт', isCorrect: false },
      { id: 'fall', label: 'Падение (Fall) прямо на ровном полу', isCorrect: false },
    ],
    explanation: 'Отлично! Настоящая машина состояний переключается в Idle, когда персонаж стоит на земле без движения.',
  },
];




