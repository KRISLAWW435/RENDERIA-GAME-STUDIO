import type { EnemyBehavior, PoseKey, ThemeId, TileCategory } from '../types/project';
import { getBuiltinEnemySvgDataUrl } from '../utils/enemyCatalog';
import { resolveBuiltinEnemySpriteUrl } from '../utils/enemySprites';
import {
  getDefaultPlatformSetForTheme,
  getPlatformSetPreviewDataUrl,
  resolvePlatformSetIdFromRef,
  svgToDataUri,
} from '../utils/platformSets';
import { GENERATED_IMAGES, getExtractedSpriteUrl } from '../utils/spriteAssets';

export interface ThemeMeta {
  id: ThemeId;
  title: string;
  subtitle: string;
  markers: string[];
  worldSpriteKey: string;
  defaultHeroPresetId: string;
  groundColor: string;
  groundAccentColor: string;
  accentHex: string;
}

export interface CharacterPresetMeta {
  id: string;
  themeId: ThemeId;
  name: string;
  description: string;
  poses: Record<PoseKey, string>;
}

export interface BackgroundPresetMeta {
  ref: string;
  themeId: ThemeId;
  title: string;
  spriteKey?: string;
  groundColor: string;
  groundAccentColor: string;
}

export interface ObjectPresetMeta {
  ref: string;
  themeId: ThemeId;
  kind: 'obstacle' | 'collectible' | 'enemy';
  subtype?:
    | 'hazard'
    | 'bomb'
    | 'trap'
    | 'points'
    | 'bonus'
    | 'life'
    | 'energy'
    | 'unlock_door'
    | 'patrol'
    | 'fly'
    | 'guard'
    | 'chase'
    | 'ranged';
  behavior?: EnemyBehavior;
  effect?: 'points' | 'bonus' | 'life' | 'energy' | 'unlock_door' | 'lose_life' | 'lose_points';
  title: string;
}

export interface GroundPresetMeta {
  ref: string;
  themeId: ThemeId;
  title: string;
  spriteKey: string;
  groundColor: string;
  groundAccentColor: string;
}

export interface PortalPresetMeta {
  ref: string;
  themeId: ThemeId;
  title: string;
  spriteKey: string;
  glowHex: string;
}

export interface TilePresetMeta {
  ref: string;
  category: TileCategory;
  kind: 'solid' | 'decor' | 'collectible' | 'hazard' | 'enemy' | 'spring' | 'checkpoint';
  title: string;
  spriteKey?: string;
  themeId?: ThemeId;
  brushSpanCols?: number;
  points?: number;
  effect?: 'points' | 'bonus' | 'life' | 'lose_life' | 'lose_points';
  behavior?: 'patrol' | 'fly' | 'guard';
}

export const THEME_PACKS: ThemeMeta[] = [
  {
    id: 'forest',
    title: 'Волшебный лес',
    subtitle: 'Зелёные тропы, светлячки, древние корни и порталы',
    markers: ['Светлячки', 'Древние корни', 'Лесной портал'],
    worldSpriteKey: 'world-forest',
    defaultHeroPresetId: 'forest-explorer',
    groundColor: '#3E6B48',
    groundAccentColor: '#66B05E',
    accentHex: '#20B5A7',
  },
  {
    id: 'space',
    title: 'Космическая станция',
    subtitle: 'Орбитальные платформы, звёзды, астероиды и лазеры',
    markers: ['Орбитальные мосты', 'Невесомость', 'Астероиды'],
    worldSpriteKey: 'world-space',
    defaultHeroPresetId: 'space-robot',
    groundColor: '#2E3A59',
    groundAccentColor: '#56CFE1',
    accentHex: '#9679DD',
  },
  {
    id: 'desert',
    title: 'Древняя пустыня',
    subtitle: 'Золотые барханы, каньоны, кактусы и реликвии',
    markers: ['Золотые барханы', 'Древние руины', 'Солнечный каньон'],
    worldSpriteKey: 'world-desert',
    defaultHeroPresetId: 'desert-adventurer',
    groundColor: '#C57B42',
    groundAccentColor: '#F3C54A',
    accentHex: '#F28C69',
  },
  {
    id: 'underwater',
    title: 'Подводный мир',
    subtitle: 'Коралловые рифы, светящиеся кристаллы и жемчуг',
    markers: ['Коралловый риф', 'Затонувшие арки', 'Пузыри и свет'],
    worldSpriteKey: 'world-underwater',
    defaultHeroPresetId: 'underwater-diver',
    groundColor: '#1F5C6E',
    groundAccentColor: '#48CAE4',
    accentHex: '#20B5A7',
  },
  {
    id: 'cyber',
    title: 'Кибергород',
    subtitle: 'Неоновые мосты будущего, голограммы и энергоядра',
    markers: ['Неоновые мосты', 'Голограммы', 'Ночной скайлайн'],
    worldSpriteKey: 'world-cyber',
    defaultHeroPresetId: 'cyber-courier',
    groundColor: '#24224A',
    groundAccentColor: '#38BDF8',
    accentHex: '#9679DD',
  },
  {
    id: 'ice',
    title: 'Ледяной остров',
    subtitle: 'Северное сияние, снежные арки и ледяные самоцветы',
    markers: ['Северное сияние', 'Снежные арки', 'Ледяные пики'],
    worldSpriteKey: 'world-ice',
    defaultHeroPresetId: 'ice-explorer',
    groundColor: '#3B6E8C',
    groundAccentColor: '#A5F3FC',
    accentHex: '#20B5A7',
  },
  {
    id: 'clouds',
    title: 'Остров облаков',
    subtitle: 'Воздушные мельницы, радужные мосты и крылатые звёзды',
    markers: ['Воздушные мельницы', 'Радужные мосты', 'Парящие острова'],
    worldSpriteKey: 'world-clouds',
    defaultHeroPresetId: 'cloud-pilot',
    groundColor: '#568F6B',
    groundAccentColor: '#F3C54A',
    accentHex: '#F28C69',
  },
];

export const CHARACTER_PRESETS: CharacterPresetMeta[] = [
  {
    id: 'forest-explorer',
    themeId: 'forest',
    name: 'Исследователь Лиам',
    description: 'С рюкзаком и компасом — уверенно прыгает через лесные корни.',
    poses: {
      idle: 'preset:char:forest-explorer:idle',
      runA: 'preset:char:forest-explorer:runA',
      runB: 'preset:char:forest-explorer:runB',
      jump: 'preset:char:forest-explorer:jump',
      fall: 'preset:char:forest-explorer:fall',
    },
  },
  {
    id: 'space-robot',
    themeId: 'space',
    name: 'Робот Бип-7',
    description: 'Быстрый космический бот с реактивными ботинками и антенной.',
    poses: {
      idle: 'preset:char:space-robot:idle',
      runA: 'preset:char:space-robot:runA',
      runB: 'preset:char:space-robot:runB',
      jump: 'preset:char:space-robot:jump',
      fall: 'preset:char:space-robot:fall',
    },
  },
  {
    id: 'desert-adventurer',
    themeId: 'desert',
    name: 'Искательница Амира',
    description: 'Смелая путешественница в шарфе с фонарём искателя.',
    poses: {
      idle: 'preset:char:desert-adventurer:idle',
      runA: 'preset:char:desert-adventurer:runA',
      runB: 'preset:char:desert-adventurer:runB',
      jump: 'preset:char:desert-adventurer:jump',
      fall: 'preset:char:desert-adventurer:fall',
    },
  },
  {
    id: 'underwater-diver',
    themeId: 'underwater',
    name: 'Акванавт Лео',
    description: 'Исследователь коралловых глубин в бирюзовом костюме.',
    poses: {
      idle: 'preset:char:underwater-diver:idle',
      runA: 'preset:char:underwater-diver:runA',
      runB: 'preset:char:underwater-diver:runB',
      jump: 'preset:char:underwater-diver:jump',
      fall: 'preset:char:underwater-diver:fall',
    },
  },
  {
    id: 'cyber-courier',
    themeId: 'cyber',
    name: 'Кибер-курьер Нова',
    description: 'Ловкий бегун по неоновым мостам в светящемся визоре.',
    poses: {
      idle: 'preset:char:cyber-courier:idle',
      runA: 'preset:char:cyber-courier:runA',
      runB: 'preset:char:cyber-courier:runB',
      jump: 'preset:char:cyber-courier:jump',
      fall: 'preset:char:cyber-courier:fall',
    },
  },
  {
    id: 'ice-explorer',
    themeId: 'ice',
    name: 'Полярник Кай',
    description: 'Отважный покоритель ледяных вершин в тёплом капюшоне.',
    poses: {
      idle: 'preset:char:ice-explorer:idle',
      runA: 'preset:char:ice-explorer:runA',
      runB: 'preset:char:ice-explorer:runB',
      jump: 'preset:char:ice-explorer:jump',
      fall: 'preset:char:ice-explorer:fall',
    },
  },
  {
    id: 'cloud-pilot',
    themeId: 'clouds',
    name: 'Небесная Мила',
    description: 'Пилот воздушного острова в лётных очках и жёлтом шарфе.',
    poses: {
      idle: 'preset:char:cloud-pilot:idle',
      runA: 'preset:char:cloud-pilot:runA',
      runB: 'preset:char:cloud-pilot:runB',
      jump: 'preset:char:cloud-pilot:jump',
      fall: 'preset:char:cloud-pilot:fall',
    },
  },
];

export const BACKGROUND_PRESETS: BackgroundPresetMeta[] = [
  { ref: 'preset:bg:forest-1', themeId: 'forest', title: 'Волшебный лес', spriteKey: 'world-forest', groundColor: '#3E6B48', groundAccentColor: '#66B05E' },
  { ref: 'preset:bg:forest-2', themeId: 'forest', title: 'Сказочная долина', spriteKey: 'world-forest-valley', groundColor: '#365C43', groundAccentColor: '#56A36B' },
  { ref: 'preset:bg:forest-3', themeId: 'forest', title: 'Кристальная пещера', spriteKey: 'backup-cave', groundColor: '#2E4944', groundAccentColor: '#38B2AC' },
  { ref: 'preset:bg:space-1', themeId: 'space', title: 'Космическая станция', spriteKey: 'world-space', groundColor: '#2E3A59', groundAccentColor: '#56CFE1' },
  { ref: 'preset:bg:space-2', themeId: 'space', title: 'Галактический закат', spriteKey: 'world-space-sunset', groundColor: '#26294A', groundAccentColor: '#9679DD' },
  { ref: 'preset:bg:space-3', themeId: 'space', title: 'Космический портал', spriteKey: 'world-space-portal', groundColor: '#1E2845', groundAccentColor: '#F3C54A' },
  { ref: 'preset:bg:desert-1', themeId: 'desert', title: 'Солнечный каньон и дюны', spriteKey: 'world-desert', groundColor: '#C57B42', groundAccentColor: '#F3C54A' },
  { ref: 'preset:bg:desert-2', themeId: 'desert', title: 'Древние руины', spriteKey: 'world-desert-ruins', groundColor: '#A9663B', groundAccentColor: '#E9A84C' },
  { ref: 'preset:bg:desert-3', themeId: 'desert', title: 'Храмовый каньон', spriteKey: 'world-desert-temple', groundColor: '#8B4D36', groundAccentColor: '#F28C69' },
  { ref: 'preset:bg:underwater-1', themeId: 'underwater', title: 'Подводный риф и кристаллы', spriteKey: 'world-underwater', groundColor: '#1F5C6E', groundAccentColor: '#48CAE4' },
  { ref: 'preset:bg:underwater-2', themeId: 'underwater', title: 'Затонувший храм', spriteKey: 'world-underwater-temple', groundColor: '#174859', groundAccentColor: '#20B5A7' },
  { ref: 'preset:bg:underwater-3', themeId: 'underwater', title: 'Жемчужный грот', spriteKey: 'world-underwater-grotto', groundColor: '#14394B', groundAccentColor: '#90E0EF' },
  { ref: 'preset:bg:cyber-1', themeId: 'cyber', title: 'Неоновый кибергород', spriteKey: 'world-cyber', groundColor: '#24224A', groundAccentColor: '#38BDF8' },
  { ref: 'preset:bg:cyber-2', themeId: 'cyber', title: 'Ночной парк аттракционов', spriteKey: 'world-amusement', groundColor: '#1F1B3D', groundAccentColor: '#9679DD' },
  { ref: 'preset:bg:cyber-3', themeId: 'cyber', title: 'Центр данных', spriteKey: 'world-cyber-datacenter', groundColor: '#171530', groundAccentColor: '#20B5A7' },
  { ref: 'preset:bg:ice-1', themeId: 'ice', title: 'Северное сияние и горы', spriteKey: 'world-ice', groundColor: '#3B6E8C', groundAccentColor: '#A5F3FC' },
  { ref: 'preset:bg:ice-2', themeId: 'ice', title: 'Арка сияния', spriteKey: 'world-ice-arch', groundColor: '#2D5875', groundAccentColor: '#67E8F9' },
  { ref: 'preset:bg:ice-3', themeId: 'ice', title: 'Хрустальный пик', spriteKey: 'world-ice-peak', groundColor: '#23445E', groundAccentColor: '#C4B5FD' },
  { ref: 'preset:bg:clouds-1', themeId: 'clouds', title: 'Остров в облаках и мельница', spriteKey: 'world-clouds', groundColor: '#568F6B', groundAccentColor: '#F3C54A' },
  { ref: 'preset:bg:clouds-2', themeId: 'clouds', title: 'Яркий сказочный город', spriteKey: 'world-clouds-city', groundColor: '#4A7F6B', groundAccentColor: '#F28C69' },
  { ref: 'preset:bg:clouds-3', themeId: 'clouds', title: 'Закатный остров', spriteKey: 'world-clouds-sunset', groundColor: '#516A8A', groundAccentColor: '#FCD34D' },
];

export const STUDIO_RASTER_BACKGROUNDS: Array<{
  ref: string;
  spriteKey: string;
  title: string;
  mood: string;
  themeId: ThemeId;
}> = [
  { ref: 'preset:bg:forest-1', spriteKey: 'world-forest', title: 'Волшебный лес', mood: 'Светлая зелёная поляна со светлячками', themeId: 'forest' },
  { ref: 'preset:bg:space-1', spriteKey: 'world-space', title: 'Космическая станция', mood: 'Планеты, звёзды и сияющие мосты', themeId: 'space' },
  { ref: 'preset:bg:underwater-1', spriteKey: 'world-underwater', title: 'Подводный океан', mood: 'Чистая вода, кораллы и кристаллы', themeId: 'underwater' },
  { ref: 'preset:bg:cyber-1', spriteKey: 'world-cyber', title: 'Неоновый кибергород', mood: 'Вечерние огни и футуристические башни', themeId: 'cyber' },
  { ref: 'preset:bg:desert-1', spriteKey: 'world-desert', title: 'Закат в каньоне', mood: 'Тёплый золотой свет и арки', themeId: 'desert' },
  { ref: 'preset:bg:ice-1', spriteKey: 'world-ice', title: 'Горы и сияние', mood: 'Свежая холодная палитра и снег', themeId: 'ice' },
  { ref: 'preset:bg:clouds-1', spriteKey: 'world-clouds', title: 'Остров в облаках', mood: 'Лёгкое дневное небо и радуга', themeId: 'clouds' },
  { ref: 'preset:bg:cyber-2', spriteKey: 'world-amusement', title: 'Сказочный вечерний парк', mood: 'Огоньки, колесо обозрения и праздник', themeId: 'cyber' },
  { ref: 'preset:bg:forest-3', spriteKey: 'backup-cave', title: 'Кристальная пещера', mood: 'Тайный грот с мягким свечением', themeId: 'forest' },
];

export interface NeutralHeroPreset {
  id: string;
  name: string;
  tagline: string;
  spriteKey?: string;
  poses: Record<PoseKey, string>;
}

export const NEUTRAL_HERO_PRESETS: NeutralHeroPreset[] = [
  {
    id: 'backup-hero',
    name: 'Исследователь с рюкзаком',
    tagline: 'Растровый 3D-герой на прозрачном фоне для приключений',
    spriteKey: 'backup-hero',
    poses: {
      idle: 'preset:char:backup-hero:idle',
      runA: 'preset:char:backup-hero:idle',
      runB: 'preset:char:backup-hero:idle',
      jump: 'preset:char:backup-hero:idle',
      fall: 'preset:char:backup-hero:idle',
    },
  },
  {
    id: 'backup-robot',
    name: 'Дрон-помощник Пиксель',
    tagline: 'Растровый робот-герой на прозрачном фоне без привязки к сюжету',
    spriteKey: 'backup-robot',
    poses: {
      idle: 'preset:char:backup-robot:idle',
      runA: 'preset:char:backup-robot:idle',
      runB: 'preset:char:backup-robot:idle',
      jump: 'preset:char:backup-robot:idle',
      fall: 'preset:char:backup-robot:idle',
    },
  },
];

export const STUDIO_SPLASH_ARTWORK_PRESET = {
  id: 'studio-explorer-splash',
  ref: 'preset:splash:explorer-world',
  spriteKey: 'game-splash-scene',
  title: 'Исследователь на тропе приключений',
  subtitle: 'Готовая цельная сцена-заставка 16:9 с вписанным героем и освещением',
  heroId: 'backup-hero',
} as const;

export const OBJECT_PRESETS: ObjectPresetMeta[] = [
  // Obstacles & Hazards / Bombs (13 variants)
  { ref: 'preset:obs:forest-roots', themeId: 'forest', kind: 'obstacle', subtype: 'hazard', effect: 'lose_life', title: 'Корни и валун' },
  { ref: 'preset:obs:forest-thorns', themeId: 'forest', kind: 'obstacle', subtype: 'trap', effect: 'lose_life', title: 'Деревянные шипы' },
  { ref: 'preset:obs:forest-bomb', themeId: 'forest', kind: 'obstacle', subtype: 'bomb', effect: 'lose_life', title: 'Классическая бомба' },
  { ref: 'preset:obs:space-laser', themeId: 'space', kind: 'obstacle', subtype: 'hazard', effect: 'lose_life', title: 'Лазерный барьер' },
  { ref: 'preset:obs:space-meteor', themeId: 'space', kind: 'obstacle', subtype: 'hazard', effect: 'lose_life', title: 'Метеоритный камень' },
  { ref: 'preset:obs:space-mine', themeId: 'space', kind: 'obstacle', subtype: 'bomb', effect: 'lose_life', title: 'Космическая мина' },
  { ref: 'preset:obs:desert-cactus', themeId: 'desert', kind: 'obstacle', subtype: 'hazard', effect: 'lose_life', title: 'Колючий кактус' },
  { ref: 'preset:obs:desert-rock', themeId: 'desert', kind: 'obstacle', subtype: 'hazard', effect: 'lose_life', title: 'Древний валун' },
  { ref: 'preset:obs:desert-trap', themeId: 'desert', kind: 'obstacle', subtype: 'trap', effect: 'lose_points', title: 'Ловушка-капкан' },
  { ref: 'preset:obs:underwater-coral', themeId: 'underwater', kind: 'obstacle', subtype: 'hazard', effect: 'lose_life', title: 'Острый коралл' },
  { ref: 'preset:obs:cyber-barrier', themeId: 'cyber', kind: 'obstacle', subtype: 'hazard', effect: 'lose_life', title: 'Энерго-барьер' },
  { ref: 'preset:obs:ice-spike', themeId: 'ice', kind: 'obstacle', subtype: 'hazard', effect: 'lose_life', title: 'Ледяные шипы' },
  { ref: 'preset:obs:clouds-storm', themeId: 'clouds', kind: 'obstacle', subtype: 'hazard', effect: 'lose_life', title: 'Грозовая туча' },
  // Collectibles (15 variants including multiple coins & crystals)
  { ref: 'preset:col:desert-coin', themeId: 'desert', kind: 'collectible', subtype: 'points', effect: 'points', title: 'Золотая монета' },
  { ref: 'preset:col:silver-coin', themeId: 'ice', kind: 'collectible', subtype: 'points', effect: 'points', title: 'Серебряная монета' },
  { ref: 'preset:col:forest-crystal', themeId: 'forest', kind: 'collectible', subtype: 'bonus', effect: 'bonus', title: 'Изумрудный кристалл' },
  { ref: 'preset:col:ruby-crystal', themeId: 'cyber', kind: 'collectible', subtype: 'bonus', effect: 'bonus', title: 'Рубиновый кристалл' },
  { ref: 'preset:col:forest-berry', themeId: 'forest', kind: 'collectible', subtype: 'points', effect: 'points', title: 'Волшебная ягода' },
  { ref: 'preset:col:space-star', themeId: 'space', kind: 'collectible', subtype: 'bonus', effect: 'bonus', title: 'Золотая звезда' },
  { ref: 'preset:col:gold-key', themeId: 'desert', kind: 'collectible', subtype: 'unlock_door', effect: 'unlock_door', title: 'Золотой ключ' },
  { ref: 'preset:col:bonus-chest', themeId: 'desert', kind: 'collectible', subtype: 'bonus', effect: 'bonus', title: 'Сундук сокровищ' },
  { ref: 'preset:col:bonus-heart', themeId: 'forest', kind: 'collectible', subtype: 'life', effect: 'life', title: 'Сердечко (+1 жизнь)' },
  { ref: 'preset:col:space-orb', themeId: 'space', kind: 'collectible', subtype: 'energy', effect: 'energy', title: 'Молния ускорения' },
  { ref: 'preset:col:desert-relic', themeId: 'desert', kind: 'collectible', subtype: 'bonus', effect: 'bonus', title: 'Древняя реликвия' },
  { ref: 'preset:col:underwater-pearl', themeId: 'underwater', kind: 'collectible', subtype: 'points', effect: 'points', title: 'Морская жемчужина' },
  { ref: 'preset:col:cyber-chip', themeId: 'cyber', kind: 'collectible', subtype: 'points', effect: 'points', title: 'Неоновый чип' },
  { ref: 'preset:col:ice-gem', themeId: 'ice', kind: 'collectible', subtype: 'points', effect: 'points', title: 'Ледяной самоцвет' },
  { ref: 'preset:col:clouds-feather', themeId: 'clouds', kind: 'collectible', subtype: 'bonus', effect: 'bonus', title: 'Крылатая звезда' },
  // Enemies (9 unified SVG variants)
  { ref: 'preset:enemy:slime', themeId: 'forest', kind: 'enemy', subtype: 'patrol', behavior: 'patrol', title: 'Лесной слизень' },
  { ref: 'preset:enemy:drone', themeId: 'space', kind: 'enemy', subtype: 'ranged', behavior: 'ranged', title: 'Патрульный дрон' },
  { ref: 'preset:enemy:crab', themeId: 'underwater', kind: 'enemy', subtype: 'chase', behavior: 'chase', title: 'Коралловый краб' },
  { ref: 'preset:enemy:ghost', themeId: 'ice', kind: 'enemy', subtype: 'fly', behavior: 'fly', title: 'Ледяной дух' },
  { ref: 'preset:enemy:spark', themeId: 'cyber', kind: 'enemy', subtype: 'chase', behavior: 'chase', title: 'Кибер-искра' },
  { ref: 'preset:enemy:beetle', themeId: 'desert', kind: 'enemy', subtype: 'chase', behavior: 'chase', title: 'Рогатый жук' },
  { ref: 'preset:enemy:bot', themeId: 'cyber', kind: 'enemy', subtype: 'ranged', behavior: 'ranged', title: 'Робот-страж' },
  { ref: 'preset:enemy:bat', themeId: 'clouds', kind: 'enemy', subtype: 'fly', behavior: 'fly', title: 'Летучая мышь' },
  { ref: 'preset:enemy:golem', themeId: 'forest', kind: 'enemy', subtype: 'guard', behavior: 'guard', title: 'Каменный голем' },
  { ref: 'preset:enemy:guard-dog', themeId: 'forest', kind: 'enemy', subtype: 'guard', behavior: 'guard', title: 'Сторожевой пёс' },
  { ref: 'preset:enemy:mini-dragon', themeId: 'clouds', kind: 'enemy', subtype: 'fly', behavior: 'fly', title: 'Маленький дракон' },
];

export const GROUND_PRESETS: GroundPresetMeta[] = [
  { ref: 'preset:ground:forest', themeId: 'forest', title: 'Изумрудная лесная тропа', spriteKey: 'ground-forest', groundColor: '#3E6B48', groundAccentColor: '#66B05E' },
  { ref: 'preset:ground:space', themeId: 'space', title: 'Космическая платформа', spriteKey: 'ground-space', groundColor: '#2E3A59', groundAccentColor: '#56CFE1' },
  { ref: 'preset:ground:desert', themeId: 'desert', title: 'Песчаная дорога дюн', spriteKey: 'ground-desert', groundColor: '#C57B42', groundAccentColor: '#F3C54A' },
  { ref: 'preset:ground:underwater', themeId: 'underwater', title: 'Коралловое дно', spriteKey: 'ground-underwater', groundColor: '#1F5C6E', groundAccentColor: '#48CAE4' },
  { ref: 'preset:ground:cyber', themeId: 'cyber', title: 'Неоновый кибер-мост', spriteKey: 'ground-cyber', groundColor: '#24224A', groundAccentColor: '#38BDF8' },
  { ref: 'preset:ground:ice', themeId: 'ice', title: 'Снежно-ледяная тропа', spriteKey: 'ground-ice', groundColor: '#3B6E8C', groundAccentColor: '#A5F3FC' },
  { ref: 'preset:ground:clouds', themeId: 'clouds', title: 'Небесный облачный мост', spriteKey: 'ground-clouds', groundColor: '#568F6B', groundAccentColor: '#F3C54A' },
  { ref: 'preset:ground:temple', themeId: 'desert', title: 'Древние каменные плиты', spriteKey: 'ground-temple', groundColor: '#4A5568', groundAccentColor: '#CBD5E1' },
];

export const PORTAL_PRESETS: PortalPresetMeta[] = [
  { ref: 'preset:portal:forest', themeId: 'forest', title: 'Лесная арка светлячков', spriteKey: 'portal-forest', glowHex: '#4ADE80' },
  { ref: 'preset:portal:space', themeId: 'space', title: 'Космический гипер-шлюз', spriteKey: 'portal-space', glowHex: '#38BDF8' },
  { ref: 'preset:portal:desert', themeId: 'desert', title: 'Солнечный портал оазиса', spriteKey: 'portal-desert', glowHex: '#F3C54A' },
  { ref: 'preset:portal:underwater', themeId: 'underwater', title: 'Коралловые врата океана', spriteKey: 'portal-underwater', glowHex: '#22D3EE' },
  { ref: 'preset:portal:cyber', themeId: 'cyber', title: 'Неоновый голо-портал', spriteKey: 'portal-cyber', glowHex: '#A855F7' },
  { ref: 'preset:portal:ice', themeId: 'ice', title: 'Хрустальная арка льда', spriteKey: 'portal-ice', glowHex: '#67E8F9' },
  { ref: 'preset:portal:clouds', themeId: 'clouds', title: 'Радужные небесные врата', spriteKey: 'portal-clouds', glowHex: '#FCD34D' },
  { ref: 'preset:portal:victory', themeId: 'forest', title: 'Золотой финишный портал', spriteKey: 'portal-victory', glowHex: '#F3C54A' },
  { ref: 'preset:portal:crystal', themeId: 'forest', title: 'Магический кристальный портал', spriteKey: 'portal-crystal', glowHex: '#C084FC' },
];

export function getDefaultGroundRefForTheme(themeId: ThemeId): string {
  return GROUND_PRESETS.find((g) => g.themeId === themeId)?.ref ?? GROUND_PRESETS[0].ref;
}

export function getDefaultPortalRefForTheme(themeId: ThemeId): string {
  return PORTAL_PRESETS.find((p) => p.themeId === themeId)?.ref ?? PORTAL_PRESETS[0].ref;
}

export const TILE_PRESETS: TilePresetMeta[] = [
  // 1. Поверхность (surface)
  { ref: 'preset:tile:grass', category: 'surface', kind: 'solid', title: 'Трава', spriteKey: 'tile-grass', themeId: 'forest' },
  { ref: 'preset:tile:dirt', category: 'surface', kind: 'solid', title: 'Земля', spriteKey: 'tile-dirt', themeId: 'forest' },
  { ref: 'preset:tile:stone', category: 'surface', kind: 'solid', title: 'Камень', spriteKey: 'tile-stone', themeId: 'desert' },
  { ref: 'preset:tile:ice', category: 'surface', kind: 'solid', title: 'Ледяная поверхность', spriteKey: 'tile-ice', themeId: 'ice' },
  { ref: 'preset:tile:wood', category: 'surface', kind: 'solid', title: 'Деревянная платформа', spriteKey: 'tile-wood', themeId: 'clouds' },

  // 2. Отдельные платформы (platform)
  { ref: 'preset:tile:plat-small', category: 'platform', kind: 'solid', title: 'Небольшой блок', spriteKey: 'plat-small' },
  { ref: 'preset:tile:plat-medium', category: 'platform', kind: 'solid', title: 'Средняя платформа', spriteKey: 'plat-medium', brushSpanCols: 2 },
  { ref: 'preset:tile:plat-long', category: 'platform', kind: 'solid', title: 'Длинная платформа', spriteKey: 'plat-long', brushSpanCols: 3 },
  { ref: 'preset:tile:plat-steps', category: 'platform', kind: 'solid', title: 'Ступени', spriteKey: 'plat-steps' },
  { ref: 'preset:tile:plat-floating', category: 'platform', kind: 'solid', title: 'Парящая платформа', spriteKey: 'plat-floating', brushSpanCols: 2 },

  // 3. Декоративные элементы (decor — non-blocking visual layer)
  { ref: 'preset:tile:decor-plant', category: 'decor', kind: 'decor', title: 'Растения', spriteKey: 'decor-plant' },
  { ref: 'preset:tile:decor-rock', category: 'decor', kind: 'decor', title: 'Камни', spriteKey: 'decor-rock' },
  { ref: 'preset:tile:decor-glow', category: 'decor', kind: 'decor', title: 'Светящийся цветок', spriteKey: 'decor-glow' },
  { ref: 'preset:tile:decor-lantern', category: 'decor', kind: 'decor', title: 'Фонарь-украшение', spriteKey: 'decor-lantern' },
  { ref: 'preset:tile:decor-crystals', category: 'decor', kind: 'decor', title: 'Кристаллы мира', spriteKey: 'decor-crystals' },
  { ref: 'preset:tile:decor-sign', category: 'decor', kind: 'decor', title: 'Указатель пути', spriteKey: 'decor-sign' },

  // 4. Игровые объекты (object)
  { ref: 'preset:col:desert-coin', category: 'object', kind: 'collectible', title: 'Золотая монета', points: 1, effect: 'points' },
  { ref: 'preset:col:silver-coin', category: 'object', kind: 'collectible', title: 'Серебряная монета', points: 1, effect: 'points' },
  { ref: 'preset:col:forest-crystal', category: 'object', kind: 'collectible', title: 'Изумрудный кристалл', points: 5, effect: 'bonus' },
  { ref: 'preset:col:ruby-crystal', category: 'object', kind: 'collectible', title: 'Рубиновый кристалл', points: 5, effect: 'bonus' },
  { ref: 'preset:col:space-star', category: 'object', kind: 'collectible', title: 'Бонус: звезда', points: 5, effect: 'bonus' },
  { ref: 'preset:col:bonus-chest', category: 'object', kind: 'collectible', title: 'Бонус: сундук', points: 10, effect: 'bonus' },
  { ref: 'preset:col:bonus-heart', category: 'object', kind: 'collectible', title: 'Сердечко (+1 жизнь)', points: 1, effect: 'life' },
  { ref: 'preset:tile:obj-spring', category: 'object', kind: 'spring', title: 'Пружина-батут', spriteKey: 'obj-spring-pad' },
  { ref: 'preset:tile:obj-checkpoint', category: 'object', kind: 'checkpoint', title: 'Контрольная точка', spriteKey: 'obj-checkpoint-flag' },
  { ref: 'preset:tile:obj-thorns', category: 'object', kind: 'hazard', title: 'Колючая преграда', spriteKey: 'obj-thorns-strip', effect: 'lose_life' },
  { ref: 'preset:obs:forest-thorns', category: 'object', kind: 'hazard', title: 'Деревянные шипы', effect: 'lose_life' },
  { ref: 'preset:obs:ice-spike', category: 'object', kind: 'hazard', title: 'Ледяные шипы', effect: 'lose_life' },
  { ref: 'preset:obs:desert-cactus', category: 'object', kind: 'hazard', title: 'Колючий кактус', effect: 'lose_life' },
  { ref: 'preset:obs:forest-bomb', category: 'object', kind: 'hazard', title: 'Бомба-ловушка', effect: 'lose_life' },
  { ref: 'preset:enemy:slime', category: 'object', kind: 'enemy', title: 'Лесной слизень', behavior: 'patrol', effect: 'lose_life' },
  { ref: 'preset:enemy:drone', category: 'object', kind: 'enemy', title: 'Патрульный дрон', behavior: 'fly', effect: 'lose_life' },
  { ref: 'preset:enemy:crab', category: 'object', kind: 'enemy', title: 'Страж-краб', behavior: 'guard', effect: 'lose_life' },
  { ref: 'preset:enemy:ghost', category: 'object', kind: 'enemy', title: 'Летающий дух', behavior: 'fly', effect: 'lose_life' },
];

export function getDefaultSurfaceTileRefForTheme(themeId: ThemeId): {
  topRef: string;
  fillRef: string;
} {
  const setId = getDefaultPlatformSetForTheme(themeId);
  const setRef = `preset:tile:set:${setId}`;
  if (themeId === 'space') {
    return { topRef: setRef, fillRef: 'preset:tile:stone' };
  }
  return { topRef: setRef, fillRef: setRef };
}

const presetDataUrlCache = new Map<string, string>();

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function renderBackgroundPreset(key: string): string {
  const W = 960;
  const H = 540;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  const parts = key.split(':'); // preset:bg:forest-1
  const bgId = parts[2] || 'forest-1';
  const [theme, variantStr] = bgId.split('-');
  const variant = Number(variantStr || '1');

  if (theme === 'forest') {
    const skyColors =
      variant === 1
        ? ['#B8EEEC', '#E7F9EC']
        : variant === 2
          ? ['#9DE0D6', '#DDF3DF']
          : ['#517693', '#B4E3DA'];
    const grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, skyColors[0]);
    grad.addColorStop(1, skyColors[1]);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    ctx.fillStyle = variant === 3 ? 'rgba(243,197,74,0.35)' : 'rgba(255,248,200,0.75)';
    ctx.beginPath();
    ctx.arc(variant === 2 ? 730 : 220, 120, 68, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = variant === 3 ? '#5E8A86' : '#8AD0AE';
    ctx.beginPath();
    ctx.moveTo(0, 380);
    for (let x = 0; x <= W; x += 60) {
      ctx.lineTo(x, 310 + Math.sin(x * 0.008 + variant) * 38);
    }
    ctx.lineTo(W, H);
    ctx.lineTo(0, H);
    ctx.closePath();
    ctx.fill();

    const treeColor = variant === 3 ? '#3A6662' : '#4E9F72';
    for (let i = 0; i < 8; i++) {
      const tx = i * 135 + (variant * 23) % 45;
      const th = 140 + ((i * 37) % 60);
      ctx.fillStyle = '#6D4C3D';
      ctx.fillRect(tx - 8, 420 - th * 0.55, 16, th * 0.65);
      ctx.fillStyle = treeColor;
      ctx.beginPath();
      ctx.arc(tx, 420 - th * 0.65, 48, 0, Math.PI * 2);
      ctx.arc(tx - 24, 420 - th * 0.5, 34, 0, Math.PI * 2);
      ctx.arc(tx + 24, 420 - th * 0.5, 34, 0, Math.PI * 2);
      ctx.fill();
    }

    if (variant === 3) {
      ctx.strokeStyle = '#F3C54A';
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.arc(760, 360, 82, Math.PI, 0);
      ctx.stroke();
    }
    for (let i = 0; i < 12; i++) {
      ctx.fillStyle = 'rgba(243,197,74,0.75)';
      ctx.beginPath();
      ctx.arc((i * 89 + 40) % W, 140 + ((i * 53) % 230), 4, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (theme === 'space') {
    const grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, variant === 2 ? '#1A1C3A' : '#1E2B4D');
    grad.addColorStop(1, variant === 3 ? '#3B2F63' : '#2D416E');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    for (let i = 0; i < 65; i++) {
      ctx.fillStyle = i % 5 === 0 ? '#F3C54A' : 'rgba(255,255,255,0.8)';
      const sx = (i * 173 + variant * 41) % W;
      const sy = (i * 97 + variant * 19) % 410;
      ctx.beginPath();
      ctx.arc(sx, sy, i % 4 === 0 ? 2.5 : 1.4, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = variant === 1 ? '#56CFE1' : variant === 2 ? '#F28C69' : '#9679DD';
    ctx.beginPath();
    ctx.arc(variant === 2 ? 250 : 720, 145, 72, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.ellipse(variant === 2 ? 250 : 720, 145, 115, 22, -0.22, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = 'rgba(20, 28, 52, 0.72)';
    for (let i = 0; i < 7; i++) {
      const bx = i * 150 + 10;
      const bh = 90 + ((i * 47) % 110);
      roundRectPath(ctx, bx, 435 - bh, 88, bh + 10, 12);
      ctx.fill();
      ctx.fillStyle = 'rgba(86, 207, 225, 0.45)';
      ctx.fillRect(bx + 18, 435 - bh + 20, 52, 8);
      ctx.fillStyle = 'rgba(20, 28, 52, 0.72)';
    }
  } else if (theme === 'underwater') {
    const grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, variant === 3 ? '#0E5B73' : '#26B5D4');
    grad.addColorStop(1, variant === 2 ? '#124659' : '#187B94');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    // Light rays
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.moveTo(120 + i * 220, 0);
      ctx.lineTo(200 + i * 220, 0);
      ctx.lineTo(310 + i * 210, H);
      ctx.lineTo(150 + i * 210, H);
      ctx.closePath();
      ctx.fill();
    }

    // Coral silhouettes & temple columns
    ctx.fillStyle = 'rgba(13, 56, 72, 0.45)';
    for (let i = 0; i < 4; i++) {
      const cx = 140 + i * 240;
      ctx.fillRect(cx, 170 + (i % 2) * 40, 28, 280);
      ctx.fillRect(cx - 10, 160 + (i % 2) * 40, 48, 16);
    }

    // Bubbles
    for (let i = 0; i < 18; i++) {
      ctx.strokeStyle = 'rgba(255,255,255,0.5)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc((i * 73 + variant * 31) % W, 70 + ((i * 59) % 340), 5 + (i % 4) * 3, 0, Math.PI * 2);
      ctx.stroke();
    }
  } else if (theme === 'cyber') {
    const grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, variant === 2 ? '#17153B' : '#1B224B');
    grad.addColorStop(1, '#2D2763');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    for (let i = 0; i < 10; i++) {
      const bx = i * 105;
      const bh = 130 + ((i * 61 + variant * 30) % 210);
      ctx.fillStyle = '#18183A';
      roundRectPath(ctx, bx, 445 - bh, 82, bh + 15, 8);
      ctx.fill();
      ctx.fillStyle = i % 2 === 0 ? 'rgba(56, 189, 248, 0.65)' : 'rgba(150, 121, 221, 0.65)';
      for (let wy = 445 - bh + 20; wy < 410; wy += 26) {
        ctx.fillRect(bx + 14, wy, 54, 7);
      }
    }
    ctx.strokeStyle = 'rgba(32, 181, 167, 0.7)';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(0, 340);
    ctx.lineTo(W, 290);
    ctx.stroke();
  } else if (theme === 'ice') {
    const grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, variant === 2 ? '#1C3554' : '#31628A');
    grad.addColorStop(1, '#BBE9FA');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    // Aurora ribbons
    ctx.fillStyle = 'rgba(32, 181, 167, 0.35)';
    ctx.beginPath();
    ctx.moveTo(0, 110);
    for (let x = 0; x <= W; x += 60) {
      ctx.lineTo(x, 90 + Math.sin(x * 0.012 + variant) * 35);
    }
    ctx.lineTo(W, 180);
    ctx.lineTo(0, 180);
    ctx.closePath();
    ctx.fill();

    // Snowy peaks
    ctx.fillStyle = '#E0F7FF';
    for (let i = 0; i < 5; i++) {
      const px = i * 210 + 40;
      ctx.beginPath();
      ctx.moveTo(px - 120, 440);
      ctx.lineTo(px, 190 + (i % 2) * 50);
      ctx.lineTo(px + 120, 440);
      ctx.closePath();
      ctx.fill();
    }
  } else if (theme === 'clouds') {
    const grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, variant === 3 ? '#F5A97F' : '#74C7F2');
    grad.addColorStop(1, '#FFF3D9');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    // Rainbow arc in variant 2
    if (variant === 2) {
      ['#F28C69', '#F3C54A', '#66B05E', '#56CFE1'].forEach((col, idx) => {
        ctx.strokeStyle = col;
        ctx.lineWidth = 10;
        ctx.beginPath();
        ctx.arc(520, 370, 220 - idx * 11, Math.PI, 0);
        ctx.stroke();
      });
    }

    // Fluffy sunlit clouds
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    for (let i = 0; i < 6; i++) {
      const cx = i * 185 + 60;
      const cy = 170 + (i % 3) * 65;
      ctx.beginPath();
      ctx.arc(cx, cy, 46, 0, Math.PI * 2);
      ctx.arc(cx - 38, cy + 12, 34, 0, Math.PI * 2);
      ctx.arc(cx + 38, cy + 12, 34, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    // Desert
    const grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, variant === 3 ? '#F5A47E' : '#FFE1A8');
    grad.addColorStop(1, variant === 3 ? '#FFD59E' : '#FFF4D4');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    ctx.fillStyle = '#F3C54A';
    ctx.beginPath();
    ctx.arc(740, 125, 60, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#D99B52';
    ctx.beginPath();
    ctx.moveTo(140, 410);
    ctx.lineTo(270, 235);
    ctx.lineTo(400, 410);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#C7823F';
    ctx.beginPath();
    ctx.moveTo(520, 415);
    ctx.lineTo(680, 200);
    ctx.lineTo(840, 415);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#E6A75E';
    ctx.beginPath();
    ctx.moveTo(0, 390);
    for (let x = 0; x <= W; x += 40) {
      ctx.lineTo(x, 370 + Math.sin(x * 0.01 + variant) * 24);
    }
    ctx.lineTo(W, H);
    ctx.lineTo(0, H);
    ctx.closePath();
    ctx.fill();
  }

  return canvas.toDataURL('image/png');
}

function renderCharacterPosePreset(key: string): string {
  // key: preset:char:forest-explorer:runA
  const parts = key.split(':');
  const charId = parts[2] || 'forest-explorer';
  const pose = (parts[3] || 'idle') as PoseKey;

  const W = 240;
  const H = 300;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  // Shared ground baseline at y = 276 so runA/runB never bounce vertically in frame
  const baseY = 276;
  const cx = 120;

  let legFrontAngle = 0.08;
  let legBackAngle = -0.08;
  let armFrontAngle = -0.15;
  let armBackAngle = 0.15;
  let torsoShiftY = 0;
  let torsoTilt = 0.05;

  if (pose === 'runA') {
    legFrontAngle = 0.58;
    legBackAngle = -0.52;
    armFrontAngle = -0.55;
    armBackAngle = 0.52;
    torsoShiftY = -4;
    torsoTilt = 0.12;
  } else if (pose === 'runB') {
    legFrontAngle = -0.52;
    legBackAngle = 0.58;
    armFrontAngle = 0.52;
    armBackAngle = -0.55;
    torsoShiftY = -2;
    torsoTilt = 0.12;
  } else if (pose === 'jump') {
    legFrontAngle = 0.72;
    legBackAngle = -0.28;
    armFrontAngle = -0.95;
    armBackAngle = -0.55;
    torsoShiftY = -18;
    torsoTilt = 0.06;
  } else if (pose === 'fall') {
    legFrontAngle = 0.25;
    legBackAngle = -0.35;
    armFrontAngle = -1.25;
    armBackAngle = 0.95;
    torsoShiftY = -10;
    torsoTilt = -0.08;
  }

  const palette =
    charId === 'space-robot'
      ? {
          skin: '#DDF6FA',
          body: '#20B5A7',
          accent: '#9679DD',
          pants: '#2B3A55',
          boots: '#F3C54A',
          hair: '#56CFE1',
        }
      : charId === 'desert-adventurer'
        ? {
            skin: '#F3C19D',
            body: '#F28C69',
            accent: '#F3C54A',
            pants: '#4A5D6E',
            boots: '#6E4730',
            hair: '#3A2622',
          }
        : charId === 'underwater-diver'
          ? {
              skin: '#F4C6A8',
              body: '#0EA5E9',
              accent: '#48CAE4',
              pants: '#164E63',
              boots: '#F3C54A',
              hair: '#4A3123',
            }
          : charId === 'cyber-courier'
            ? {
                skin: '#F2C7AE',
                body: '#6D28D9',
                accent: '#38BDF8',
                pants: '#1E1B4B',
                boots: '#20B5A7',
                hair: '#22D3EE',
              }
            : charId === 'ice-explorer'
              ? {
                  skin: '#FAD2BE',
                  body: '#38BDF8',
                  accent: '#FFFFFF',
                  pants: '#1E3A5F',
                  boots: '#F28C69',
                  hair: '#5A3A28',
                }
              : charId === 'cloud-pilot'
                ? {
                    skin: '#F7C9AA',
                    body: '#F28C69',
                    accent: '#F3C54A',
                    pants: '#3B5C7A',
                    boots: '#7D4E32',
                    hair: '#6B4228',
                  }
                : {
                    skin: '#F7C9AA',
                    body: '#20B5A7',
                    accent: '#F3C54A',
                    pants: '#35545E',
                    boots: '#7D4E32',
                    hair: '#5C3A28',
                  };

  const hipY = baseY - 68 + torsoShiftY;

  const drawLimb = (
    ox: number,
    oy: number,
    angle: number,
    len: number,
    width: number,
    color: string,
    shoeColor?: string,
  ) => {
    ctx.save();
    ctx.translate(ox, oy);
    ctx.rotate(angle);
    ctx.fillStyle = color;
    roundRectPath(ctx, -width / 2, 0, width, len, width / 2);
    ctx.fill();
    if (shoeColor) {
      ctx.fillStyle = shoeColor;
      roundRectPath(ctx, -width / 2 - 2, len - 14, width + 14, 16, 7);
      ctx.fill();
    }
    ctx.restore();
  };

  // Back arm & back leg
  drawLimb(cx + 8, hipY - 46, armBackAngle, 48, 15, palette.body);
  drawLimb(cx - 8, hipY, legBackAngle, 64, 18, palette.pants, palette.boots);

  // Backpack / Jetpack
  ctx.save();
  ctx.translate(cx - 24, hipY - 52);
  ctx.rotate(torsoTilt);
  ctx.fillStyle = palette.accent;
  roundRectPath(ctx, -18, 0, 26, 48, 10);
  ctx.fill();
  ctx.restore();

  // Torso
  ctx.save();
  ctx.translate(cx, hipY - 56);
  ctx.rotate(torsoTilt);
  ctx.fillStyle = palette.body;
  roundRectPath(ctx, -22, 0, 44, 60, 16);
  ctx.fill();

  // Scarf or chest emblem
  ctx.fillStyle = palette.accent;
  roundRectPath(ctx, -12, 16, 24, 10, 5);
  ctx.fill();

  // Head
  ctx.translate(4, -34);
  if (charId === 'space-robot') {
    ctx.fillStyle = '#FFFFFF';
    roundRectPath(ctx, -28, -28, 56, 50, 18);
    ctx.fill();
    ctx.strokeStyle = palette.body;
    ctx.lineWidth = 4;
    ctx.stroke();

    // Antenna
    ctx.beginPath();
    ctx.moveTo(0, -28);
    ctx.lineTo(0, -44);
    ctx.stroke();
    ctx.fillStyle = '#F3C54A';
    ctx.beginPath();
    ctx.arc(0, -46, 6, 0, Math.PI * 2);
    ctx.fill();

    // Visor
    ctx.fillStyle = '#1E2D38';
    roundRectPath(ctx, -18, -14, 40, 24, 10);
    ctx.fill();
    ctx.fillStyle = '#56CFE1';
    ctx.beginPath();
    ctx.arc(-4, -2, 4.5, 0, Math.PI * 2);
    ctx.arc(12, -2, 4.5, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.fillStyle = palette.skin;
    ctx.beginPath();
    ctx.arc(0, 0, 28, 0, Math.PI * 2);
    ctx.fill();

    // Hair / Hood
    ctx.fillStyle = palette.hair;
    ctx.beginPath();
    ctx.arc(-3, -10, 28, Math.PI * 0.9, Math.PI * 2.08);
    ctx.fill();

    // Eyes facing right
    ctx.fillStyle = '#263D45';
    ctx.beginPath();
    ctx.arc(10, -2, 3.6, 0, Math.PI * 2);
    ctx.arc(21, -2, 3.2, 0, Math.PI * 2);
    ctx.fill();

    // Smile
    ctx.strokeStyle = '#9D4E3B';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(14, 7, 6, 0.1, Math.PI * 0.8);
    ctx.stroke();
  }
  ctx.restore();

  // Front leg & front arm
  drawLimb(cx + 6, hipY, legFrontAngle, 64, 18, palette.pants, palette.boots);
  drawLimb(cx - 4, hipY - 44, armFrontAngle, 48, 15, palette.body);

  return canvas.toDataURL('image/png');
}

function renderObjectPreset(key: string): string {
  const W = 128;
  const H = 128;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  const id = key.split(':')[2] || 'forest-berry';

  if (id === 'forest-roots') {
    return svgToDataUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" width="128" height="128">
      <path d="M14 114 Q28 74 44 58 Q56 46 64 24 Q72 48 86 58 Q102 72 114 114 Z" fill="#5C3A22" stroke="#3D2412" stroke-width="4" stroke-linejoin="round"/>
      <path d="M22 114 C28 84 44 64 56 42 M104 114 C96 86 84 68 72 44" fill="none" stroke="#7E5233" stroke-width="9" stroke-linecap="round"/>
      <path d="M40 72 L24 54 L36 62 M88 74 L104 54 L92 64 M64 46 L52 24 L64 34 L76 22 L68 46" fill="#479C66" stroke="#2D6A44" stroke-width="2.5" stroke-linejoin="round"/>
      <ellipse cx="64" cy="112" rx="48" ry="8" fill="#3B2313"/>
    </svg>`);
  } else if (id === 'forest-thorns') {
    ctx.fillStyle = '#336B53';
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.moveTo(18 + i * 24, 114);
      ctx.lineTo(30 + i * 24, 24 + (i % 2) * 14);
      ctx.lineTo(44 + i * 24, 114);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = '#F28C69';
    ctx.beginPath();
    ctx.arc(45, 75, 7, 0, Math.PI * 2);
    ctx.arc(82, 65, 7, 0, Math.PI * 2);
    ctx.fill();
  } else if (id === 'space-laser' || id === 'cyber-barrier') {
    ctx.fillStyle = '#3A4A6B';
    roundRectPath(ctx, 44, 92, 40, 26, 6);
    ctx.fill();
    ctx.fillStyle = id === 'cyber-barrier' ? '#38BDF8' : '#F25C54';
    roundRectPath(ctx, 52, 16, 24, 80, 10);
    ctx.fill();
    ctx.fillStyle = id === 'cyber-barrier' ? '#E0F2FE' : '#FFD6D6';
    roundRectPath(ctx, 59, 22, 10, 68, 5);
    ctx.fill();
  } else if (id === 'space-meteor') {
    return svgToDataUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" width="128" height="128">
      <path d="M36 52 L92 14 L76 50 L108 32 L78 72 Z" fill="#F97316" opacity="0.88"/>
      <path d="M44 58 L84 26 L68 56 L92 46 L72 74 Z" fill="#FACC15"/>
      <circle cx="56" cy="78" r="34" fill="#635A80" stroke="#3E3754" stroke-width="4"/>
      <circle cx="44" cy="68" r="9" fill="#463E5E"/>
      <circle cx="68" cy="88" r="7" fill="#463E5E"/>
      <circle cx="66" cy="66" r="5" fill="#8C83AD"/>
      <path d="M26 70 A32 32 0 0 1 60 46" fill="none" stroke="#FB923C" stroke-width="3.5" stroke-linecap="round"/>
    </svg>`);
  } else if (id === 'desert-cactus') {
    ctx.fillStyle = '#3D9970';
    roundRectPath(ctx, 48, 22, 32, 92, 16);
    ctx.fill();
    roundRectPath(ctx, 24, 48, 28, 18, 9);
    ctx.fill();
    roundRectPath(ctx, 76, 38, 28, 18, 9);
    ctx.fill();
    ctx.fillStyle = '#F3C54A';
    ctx.beginPath();
    ctx.arc(64, 20, 7, 0, Math.PI * 2);
    ctx.fill();
  } else if (id === 'desert-rock') {
    return svgToDataUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" width="128" height="128">
      <circle cx="64" cy="70" r="42" fill="#B8733B" stroke="#7A441C" stroke-width="4"/>
      <path d="M36 48 Q58 34 84 44 Q98 56 96 76 Q82 46 36 48 Z" fill="#DC9556"/>
      <path d="M44 62 L58 72 L52 88 M72 56 L82 68 L74 82" fill="none" stroke="#7A441C" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/>
      <circle cx="48" cy="84" r="5" fill="#9A5927"/>
    </svg>`);
  } else if (id === 'ice-spike') {
    ctx.fillStyle = '#67E8F9';
    ctx.beginPath();
    ctx.moveTo(16, 114);
    ctx.lineTo(38, 42);
    ctx.lineTo(86, 36);
    ctx.lineTo(112, 114);
    ctx.closePath();
    ctx.fill();
  } else if (id === 'underwater-coral') {
    ctx.fillStyle = '#F472B6';
    roundRectPath(ctx, 48, 34, 24, 80, 12);
    ctx.fill();
    roundRectPath(ctx, 24, 54, 22, 60, 11);
    ctx.fill();
    roundRectPath(ctx, 78, 46, 22, 68, 11);
    ctx.fill();
  } else if (id === 'clouds-storm') {
    ctx.fillStyle = '#64748B';
    ctx.beginPath();
    ctx.arc(48, 68, 26, 0, Math.PI * 2);
    ctx.arc(80, 68, 24, 0, Math.PI * 2);
    ctx.arc(64, 52, 28, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#F3C54A';
    ctx.beginPath();
    ctx.moveTo(68, 76);
    ctx.lineTo(52, 98);
    ctx.lineTo(66, 98);
    ctx.lineTo(58, 118);
    ctx.lineTo(80, 92);
    ctx.lineTo(66, 92);
    ctx.closePath();
    ctx.fill();
  } else if (id === 'forest-berry') {
    ctx.fillStyle = '#F2647D';
    ctx.beginPath();
    ctx.arc(64, 70, 34, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#56B870';
    ctx.beginPath();
    ctx.ellipse(64, 34, 22, 10, -0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.6)';
    ctx.beginPath();
    ctx.arc(52, 56, 8, 0, Math.PI * 2);
    ctx.fill();
  } else if (id === 'space-orb') {
    ctx.fillStyle = '#38BDF8';
    ctx.beginPath();
    ctx.moveTo(74, 14);
    ctx.lineTo(34, 68);
    ctx.lineTo(62, 68);
    ctx.lineTo(48, 114);
    ctx.lineTo(94, 56);
    ctx.lineTo(66, 56);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#FACC15';
    ctx.lineWidth = 4;
    ctx.stroke();
  } else if (id === 'forest-crystal' || id === 'ice-gem') {
    ctx.fillStyle = id === 'forest-crystal' ? '#20B5A7' : '#38BDF8';
    ctx.beginPath();
    ctx.moveTo(64, 16);
    ctx.lineTo(100, 44);
    ctx.lineTo(100, 84);
    ctx.lineTo(64, 112);
    ctx.lineTo(28, 84);
    ctx.lineTo(28, 44);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.beginPath();
    ctx.moveTo(64, 24);
    ctx.lineTo(84, 64);
    ctx.lineTo(64, 96);
    ctx.closePath();
    ctx.fill();
  } else if (id === 'cyber-chip') {
    ctx.fillStyle = '#312E81';
    roundRectPath(ctx, 28, 28, 72, 72, 12);
    ctx.fill();
    ctx.strokeStyle = '#38BDF8';
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.fillStyle = '#EC4899';
    roundRectPath(ctx, 48, 48, 32, 32, 6);
    ctx.fill();
  } else if (id === 'underwater-pearl') {
    ctx.fillStyle = '#FB7185';
    ctx.beginPath();
    ctx.arc(64, 72, 40, Math.PI, 0);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#FFF1F2';
    ctx.beginPath();
    ctx.arc(64, 72, 18, 0, Math.PI * 2);
    ctx.fill();
  } else if (id === 'desert-relic') {
    ctx.fillStyle = '#D97706';
    ctx.beginPath();
    ctx.arc(64, 64, 42, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#2DD4BF';
    ctx.beginPath();
    ctx.arc(64, 64, 18, 0, Math.PI * 2);
    ctx.fill();
  } else if (id === 'clouds-feather') {
    ctx.fillStyle = '#BAE6FD';
    ctx.beginPath();
    ctx.ellipse(32, 64, 24, 14, -0.35, 0, Math.PI * 2);
    ctx.ellipse(96, 64, 24, 14, 0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#F3C54A';
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 === 0 ? 34 : 15;
      const a = (Math.PI / 5) * i - Math.PI / 2;
      const x = 64 + Math.cos(a) * r;
      const y = 64 + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fill();
  } else if (id === 'space-star') {
    ctx.fillStyle = '#F3C54A';
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 === 0 ? 46 : 20;
      const a = (Math.PI / 5) * i - Math.PI / 2;
      const x = 64 + Math.cos(a) * r;
      const y = 64 + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fill();
  } else if (id === 'forest-bomb') {
    return svgToDataUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" width="128" height="128">
      <defs>
        <radialGradient id="bg" cx="38%" cy="35%" r="65%">
          <stop offset="0%" stop-color="#64748B"/>
          <stop offset="45%" stop-color="#1E293B"/>
          <stop offset="100%" stop-color="#0F172A"/>
        </radialGradient>
      </defs>
      <rect x="50" y="28" width="28" height="14" rx="5" fill="#D97706" stroke="#92400E" stroke-width="2.5"/>
      <circle cx="64" cy="76" r="38" fill="url(#bg)" stroke="#0F172A" stroke-width="3.5"/>
      <ellipse cx="48" cy="60" rx="11" ry="7" transform="rotate(-28 48 60)" fill="#FFFFFF" opacity="0.32"/>
      <path d="M64 28 Q70 14 88 18" fill="none" stroke="#F59E0B" stroke-width="4.5" stroke-linecap="round"/>
      <polygon points="92,6 96,15 106,15 98,21 101,30 92,24 83,30 86,21 78,15 88,15" fill="#EF4444"/>
      <circle cx="92" cy="19" r="5" fill="#FDE047"/>
    </svg>`);
  } else if (id === 'space-mine') {
    ctx.fillStyle = '#334155';
    ctx.beginPath();
    ctx.arc(64, 72, 34, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#F25C54';
    for (let i = 0; i < 6; i++) {
      const a = (Math.PI / 3) * i;
      ctx.beginPath();
      ctx.arc(64 + Math.cos(a) * 34, 72 + Math.sin(a) * 34, 6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#4A5568';
    roundRectPath(ctx, 52, 32, 24, 12, 5);
    ctx.fill();
    ctx.strokeStyle = '#F3C54A';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(64, 32);
    ctx.quadraticCurveTo(72, 16, 86, 18);
    ctx.stroke();
    ctx.fillStyle = '#F25C54';
    ctx.beginPath();
    ctx.arc(88, 18, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#F3C54A';
    ctx.beginPath();
    ctx.arc(88, 18, 4, 0, Math.PI * 2);
    ctx.fill();
  } else if (id === 'desert-trap') {
    ctx.fillStyle = '#B45309';
    roundRectPath(ctx, 18, 92, 92, 22, 8);
    ctx.fill();
    ctx.fillStyle = '#E2E8F0';
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.moveTo(24 + i * 22, 92);
      ctx.lineTo(35 + i * 22, 48);
      ctx.lineTo(46 + i * 22, 92);
      ctx.closePath();
      ctx.fill();
    }
  } else if (id === 'bonus-heart') {
    ctx.fillStyle = '#F25C54';
    ctx.beginPath();
    ctx.moveTo(64, 102);
    ctx.bezierCurveTo(18, 74, 18, 30, 44, 30);
    ctx.bezierCurveTo(56, 30, 64, 42, 64, 46);
    ctx.bezierCurveTo(64, 42, 72, 30, 84, 30);
    ctx.bezierCurveTo(110, 30, 110, 74, 64, 102);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.beginPath();
    ctx.arc(44, 48, 8, 0, Math.PI * 2);
    ctx.fill();
  } else if (id === 'bonus-chest') {
    ctx.fillStyle = '#92400E';
    roundRectPath(ctx, 22, 46, 84, 62, 12);
    ctx.fill();
    ctx.fillStyle = '#F3C54A';
    roundRectPath(ctx, 22, 66, 84, 12, 4);
    ctx.fill();
    roundRectPath(ctx, 56, 58, 16, 26, 6);
    ctx.fill();
  } else if (id === 'slime') {
    ctx.fillStyle = '#38B2AC';
    ctx.beginPath();
    ctx.moveTo(22, 106);
    ctx.quadraticCurveTo(22, 36, 64, 34);
    ctx.quadraticCurveTo(106, 36, 106, 106);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(48, 70, 9, 0, Math.PI * 2);
    ctx.arc(76, 70, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1E293B';
    ctx.beginPath();
    ctx.arc(45, 70, 4.5, 0, Math.PI * 2);
    ctx.arc(73, 70, 4.5, 0, Math.PI * 2);
    ctx.fill();
  } else if (id === 'drone' || id === 'spark') {
    ctx.fillStyle = id === 'spark' ? '#7C3AED' : '#334155';
    roundRectPath(ctx, 24, 42, 80, 44, 20);
    ctx.fill();
    ctx.fillStyle = '#F25C54';
    ctx.beginPath();
    ctx.arc(46, 64, 8, 0, Math.PI * 2);
    ctx.arc(82, 64, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#56CFE1';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(34, 34);
    ctx.lineTo(94, 34);
    ctx.stroke();
  } else if (id === 'crab') {
    ctx.fillStyle = '#F97316';
    roundRectPath(ctx, 28, 56, 72, 44, 20);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(24, 48, 14, 0, Math.PI * 2);
    ctx.arc(104, 48, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(50, 52, 7, 0, Math.PI * 2);
    ctx.arc(78, 52, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1E293B';
    ctx.beginPath();
    ctx.arc(50, 52, 3.5, 0, Math.PI * 2);
    ctx.arc(78, 52, 3.5, 0, Math.PI * 2);
    ctx.fill();
  } else if (id === 'ghost') {
    ctx.fillStyle = '#A5F3FC';
    ctx.beginPath();
    ctx.arc(64, 56, 34, Math.PI, 0);
    ctx.lineTo(98, 108);
    ctx.lineTo(80, 96);
    ctx.lineTo(64, 108);
    ctx.lineTo(48, 96);
    ctx.lineTo(30, 108);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#1E3A8A';
    ctx.beginPath();
    ctx.arc(52, 58, 6, 0, Math.PI * 2);
    ctx.arc(76, 58, 6, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.fillStyle = '#F3C54A';
    ctx.beginPath();
    ctx.arc(64, 64, 42, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#D49A1F';
    ctx.lineWidth = 6;
    ctx.stroke();
    ctx.fillStyle = '#FFF5C4';
    ctx.beginPath();
    ctx.arc(52, 50, 10, 0, Math.PI * 2);
    ctx.fill();
  }

  return canvas.toDataURL('image/png');
}

function renderGroundPreset(key: string): string {
  const meta = GROUND_PRESETS.find((g) => g.ref === key) ?? GROUND_PRESETS[0];
  const W = 256;
  const H = 96;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = meta.groundColor;
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = meta.groundAccentColor;
  ctx.fillRect(0, 0, W, 16);
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  for (let x = 14; x < W; x += 64) {
    roundRectPath(ctx, x, 30, 32, 10, 4);
    ctx.fill();
  }
  return canvas.toDataURL('image/png');
}

function renderPortalPreset(key: string): string {
  const meta = PORTAL_PRESETS.find((p) => p.ref === key) ?? PORTAL_PRESETS[0];
  const W = 128;
  const H = 128;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = meta.glowHex;
  ctx.beginPath();
  ctx.ellipse(64, 66, 38, 52, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#20B5A7';
  ctx.beginPath();
  ctx.ellipse(64, 66, 24, 38, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.beginPath();
  ctx.ellipse(64, 66, 11, 20, 0, 0, Math.PI * 2);
  ctx.fill();
  return canvas.toDataURL('image/png');
}

const BG_SPRITE_LOOKUP: Record<string, string> = Object.fromEntries(
  BACKGROUND_PRESETS.filter((b) => b.spriteKey).map((b) => [b.ref, b.spriteKey!]),
);

const GROUND_SPRITE_LOOKUP: Record<string, string> = Object.fromEntries(
  GROUND_PRESETS.map((g) => [g.ref, g.spriteKey]),
);

const PORTAL_SPRITE_LOOKUP: Record<string, string> = Object.fromEntries(
  PORTAL_PRESETS.map((p) => [p.ref, p.spriteKey]),
);

export const OBJECT_SPRITE_LOOKUP: Record<string, string> = {
  // Collectibles -> crisp 3x3 raster PNGs
  'preset:col:desert-coin': 'obj-coin-gold',
  'preset:col:silver-coin': 'obj-coin-silver',
  'preset:col:forest-crystal': 'obj-crystal-green',
  'preset:col:ruby-crystal': 'obj-crystal-red',
  'preset:col:forest-berry': 'obj-berry-magic',
  'preset:col:space-star': 'obj-star-gold',
  'preset:col:gold-key': 'obj-key-gold',
  'preset:col:bonus-chest': 'obj-chest-treasure',
  'preset:col:bonus-heart': 'obj-heart-gem',
  'preset:col:space-orb': 'obj-speed-bolt',
  'preset:col:desert-relic': 'obj-desert-relic',
  'preset:col:underwater-pearl': 'obj-ocean-pearl',
  'preset:col:cyber-chip': 'obj-cyber-chip',
  'preset:col:ice-gem': 'obj-ice-gem',
  'preset:col:clouds-feather': 'obj-winged-star',
  // Obstacles & Hazards -> crisp 3x3 raster PNGs (forest-roots, forest-bomb, space-meteor, desert-rock use distinct SVG art)
  'preset:obs:forest-thorns': 'obj-spikes-wood',
  'preset:obs:space-laser': 'obj-laser-gate',
  'preset:obs:space-mine': 'obj-mine-space',
  'preset:obs:desert-cactus': 'obj-cactus',
  'preset:obs:desert-trap': 'obj-trap-jaw',
  'preset:obs:underwater-coral': 'obj-spikes-ice',
  'preset:obs:cyber-barrier': 'obj-laser-gate',
  'preset:obs:ice-spike': 'obj-spikes-ice',
  'preset:obs:clouds-storm': 'obj-storm-cloud',
  // Enemies -> crisp 3x3 raster PNGs
  'preset:enemy:slime': 'obj-enemy-slime',
  'preset:enemy:drone': 'obj-enemy-drone',
  'preset:enemy:crab': 'obj-enemy-crab',
  'preset:enemy:ghost': 'obj-enemy-ghost',
  'preset:enemy:spark': 'obj-enemy-spark',
  'preset:enemy:beetle': 'obj-enemy-beetle',
  'preset:enemy:bot': 'obj-enemy-bot',
  'preset:enemy:bat': 'obj-enemy-bat',
  'preset:enemy:golem': 'obj-enemy-golem',
  'preset:enemy:guard-dog': 'obj-enemy-guard-dog',
  'preset:enemy:mini-dragon': 'obj-enemy-mini-dragon',
};

export const TILE_SPRITE_LOOKUP: Record<string, string> = Object.fromEntries(
  TILE_PRESETS.filter((t) => t.spriteKey).map((t) => [t.ref, t.spriteKey!]),
);

function renderTilePreset(key: string): string {
  const meta = TILE_PRESETS.find((t) => t.ref === key);
  const W = 96;
  const H = 96;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;
  if (key.includes('grass')) {
    ctx.fillStyle = '#734B30';
    roundRectPath(ctx, 4, 8, 88, 80, 12);
    ctx.fill();
    ctx.fillStyle = '#56B870';
    roundRectPath(ctx, 4, 6, 88, 28, 10);
    ctx.fill();
  } else if (key.includes('dirt')) {
    ctx.fillStyle = '#7C5032';
    roundRectPath(ctx, 4, 8, 88, 80, 12);
    ctx.fill();
    ctx.fillStyle = '#9C6842';
    roundRectPath(ctx, 12, 16, 72, 20, 6);
    ctx.fill();
  } else if (key.includes('stone') || key.includes('steps')) {
    ctx.fillStyle = '#64748B';
    roundRectPath(ctx, 4, 8, 88, 80, 12);
    ctx.fill();
    ctx.fillStyle = '#94A3B8';
    roundRectPath(ctx, 10, 12, 76, 20, 6);
    ctx.fill();
  } else if (key.includes('ice')) {
    ctx.fillStyle = '#38BDF8';
    roundRectPath(ctx, 4, 8, 88, 80, 12);
    ctx.fill();
    ctx.fillStyle = '#E0F2FE';
    roundRectPath(ctx, 4, 6, 88, 24, 10);
    ctx.fill();
  } else if (key.includes('wood') || key.includes('plat')) {
    ctx.fillStyle = '#B4723D';
    roundRectPath(ctx, 4, 24, 88, 44, 10);
    ctx.fill();
    ctx.fillStyle = '#E2A368';
    roundRectPath(ctx, 8, 26, 80, 16, 6);
    ctx.fill();
  } else if (key.includes('spring')) {
    ctx.fillStyle = '#E11D48';
    roundRectPath(ctx, 16, 26, 64, 20, 8);
    ctx.fill();
    ctx.fillStyle = '#FACC15';
    roundRectPath(ctx, 24, 46, 48, 34, 6);
    ctx.fill();
  } else if (key.includes('checkpoint')) {
    ctx.fillStyle = '#854D0E';
    roundRectPath(ctx, 26, 14, 10, 72, 4);
    ctx.fill();
    ctx.fillStyle = '#20B5A7';
    roundRectPath(ctx, 36, 16, 44, 28, 6);
    ctx.fill();
  } else if (key.includes('thorns')) {
    ctx.fillStyle = '#7E22CE';
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.moveTo(8 + i * 20, 84);
      ctx.lineTo(18 + i * 20, 26);
      ctx.lineTo(28 + i * 20, 84);
      ctx.closePath();
      ctx.fill();
    }
  } else if (meta?.category === 'decor') {
    ctx.fillStyle = key.includes('lantern') || key.includes('glow') ? '#38BDF8' : '#4ADE80';
    ctx.beginPath();
    ctx.arc(48, 52, 26, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.fillStyle = '#20B5A7';
    roundRectPath(ctx, 8, 8, 80, 80, 12);
    ctx.fill();
  }
  return canvas.toDataURL('image/png');
}

export const ALL_OBJECT_REFS = OBJECT_PRESETS.map((o) => o.ref);

const rasterPreloadStarted = new Set<string>();

function resolveSpriteKeyForRef(ref: string): string | null {
  if (ref.startsWith('preset:enemy:') || ref.startsWith('preset:enemy-frame:')) return null;
  if (ref.startsWith('preset:tile:set:')) return null;
  if (BG_SPRITE_LOOKUP[ref]) return BG_SPRITE_LOOKUP[ref];
  if (OBJECT_SPRITE_LOOKUP[ref]) return OBJECT_SPRITE_LOOKUP[ref];
  if (GROUND_SPRITE_LOOKUP[ref]) return GROUND_SPRITE_LOOKUP[ref];
  if (PORTAL_SPRITE_LOOKUP[ref]) return PORTAL_SPRITE_LOOKUP[ref];
  if (TILE_SPRITE_LOOKUP[ref]) return TILE_SPRITE_LOOKUP[ref];
  if (ref === STUDIO_SPLASH_ARTWORK_PRESET.ref) return STUDIO_SPLASH_ARTWORK_PRESET.spriteKey;
  if (ref.startsWith('preset:char:backup-hero:')) return 'backup-hero';
  if (ref.startsWith('preset:char:backup-robot:')) return 'backup-robot';
  return null;
}

export async function preloadStarterRasterAssets(refs?: string[]): Promise<void> {
  const targets = refs ?? [
    ...STUDIO_RASTER_BACKGROUNDS.map((b) => b.ref),
    ...ALL_OBJECT_REFS,
    ...GROUND_PRESETS.map((g) => g.ref),
    ...PORTAL_PRESETS.map((p) => p.ref),
    ...TILE_PRESETS.map((t) => t.ref),
    'preset:char:backup-hero:idle',
    'preset:char:backup-robot:idle',
    STUDIO_SPLASH_ARTWORK_PRESET.ref,
  ];
  await Promise.all(
    targets.map(async (ref) => {
      await resolvePresetAssetDataUrlAsync(ref);
    }),
  );
}

export async function resolvePresetAssetDataUrlAsync(ref: string): Promise<string> {
  if (!ref || !ref.startsWith('preset:')) return ref;
  const cached = presetDataUrlCache.get(ref);
  if (cached && cached.startsWith('data:')) return cached;

  if (ref.startsWith('preset:enemy:') || ref.startsWith('preset:enemy-frame:')) {
    const enemyUrl = resolveBuiltinEnemySpriteUrl(ref);
    if (enemyUrl) {
      if (enemyUrl.startsWith('data:')) {
        presetDataUrlCache.set(ref, enemyUrl);
        return enemyUrl;
      }
      if (!enemyUrl.startsWith('file://') && typeof fetch !== 'undefined' && typeof FileReader !== 'undefined') {
        try {
          const res = await fetch(enemyUrl);
          if (res.ok) {
            const blob = await res.blob();
            const dataUrl = await new Promise<string>((resolve) => {
              const reader = new FileReader();
              reader.onloadend = () => resolve(String(reader.result || enemyUrl));
              reader.readAsDataURL(blob);
            });
            presetDataUrlCache.set(ref, dataUrl);
            return dataUrl;
          }
        } catch {
          // Fall back to direct URL if fetch is unavailable
        }
      }
      presetDataUrlCache.set(ref, enemyUrl);
      return enemyUrl;
    }
  }

  const spriteKey = resolveSpriteKeyForRef(ref);
  if (spriteKey) {
    try {
      const extracted = await getExtractedSpriteUrl(spriteKey);
      if (extracted) {
        if (extracted.startsWith('data:')) {
          presetDataUrlCache.set(ref, extracted);
          return extracted;
        }
        // If static path (like backup-cave), turn into dataUrl for offline HTML export safety
        const res = await fetch(extracted);
        const blob = await res.blob();
        const dataUrl = await new Promise<string>((resolve) => {
          const reader = new FileReader();
          reader.onloadend = () => resolve(String(reader.result || extracted));
          reader.readAsDataURL(blob);
        });
        presetDataUrlCache.set(ref, dataUrl);
        return dataUrl;
      }
    } catch {
      // fall through to sync resolver
    }
  }
  return resolvePresetAssetDataUrl(ref);
}

export function resolvePresetAssetDataUrl(ref: string): string {
  if (!ref || !ref.startsWith('preset:')) return ref;
  const cached = presetDataUrlCache.get(ref);
  if (cached) return cached;

  if (ref.startsWith('preset:enemy:') || ref.startsWith('preset:enemy-frame:')) {
    const enemyUrl = resolveBuiltinEnemySpriteUrl(ref);
    if (enemyUrl) {
      presetDataUrlCache.set(ref, enemyUrl);
      return enemyUrl;
    }
  }

  const spriteKey = resolveSpriteKeyForRef(ref);
  if (spriteKey) {
    if (spriteKey === 'backup-cave') {
      presetDataUrlCache.set(ref, GENERATED_IMAGES.caveBackground);
      return GENERATED_IMAGES.caveBackground;
    }
    if (spriteKey === 'game-splash-scene') {
      presetDataUrlCache.set(ref, GENERATED_IMAGES.gameSplashScene);
      return GENERATED_IMAGES.gameSplashScene;
    }
    if (!rasterPreloadStarted.has(ref)) {
      rasterPreloadStarted.add(ref);
      void getExtractedSpriteUrl(spriteKey)
        .then((url) => {
          if (url) presetDataUrlCache.set(ref, url);
        })
        .catch(() => {});
    }
  }

  let dataUrl = '';
  if (ref.startsWith('preset:bg:')) {
    dataUrl = renderBackgroundPreset(ref);
  } else if (ref.startsWith('preset:char:')) {
    dataUrl = renderCharacterPosePreset(ref);
  } else if (ref.startsWith('preset:ground:')) {
    dataUrl = renderGroundPreset(ref);
  } else if (ref.startsWith('preset:portal:')) {
    dataUrl = renderPortalPreset(ref);
  } else if (ref.startsWith('preset:tile:set:')) {
    const setId = resolvePlatformSetIdFromRef(ref);
    dataUrl = setId ? getPlatformSetPreviewDataUrl(setId) : renderTilePreset(ref);
  } else if (ref.startsWith('preset:tile:')) {
    dataUrl = renderTilePreset(ref);
  } else if (ref.startsWith('preset:enemy:')) {
    dataUrl = getBuiltinEnemySvgDataUrl(ref) || renderObjectPreset(ref);
  } else if (
    ref.startsWith('preset:obs:') ||
    ref.startsWith('preset:col:')
  ) {
    dataUrl = renderObjectPreset(ref);
  }

  if (dataUrl && !spriteKey) {
    presetDataUrlCache.set(ref, dataUrl);
  }
  return dataUrl;
}
