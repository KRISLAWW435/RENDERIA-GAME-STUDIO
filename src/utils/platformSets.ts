import type { ThemeId } from '../types/project';

export type PlatformSetId =
  | 'grass-dirt'
  | 'stone'
  | 'wood-bridge'
  | 'asphalt'
  | 'cloud'
  | 'sand'
  | 'underwater-coral'
  | 'ice'
  | 'neon';

export interface PlatformSetPalette {
  body: string;
  dark: string;
  light: string;
  cap: string;
  hi: string;
  shade: string;
  edge: string;
  bottom: string;
  accent: string;
  capRatio: number;
  r: number;
}

export interface PlatformSetMeta {
  id: PlatformSetId;
  ref: string;
  title: string;
  description: string;
  themes: ThemeId[];
  palette: PlatformSetPalette;
}

export function svgToDataUri(svgMarkup: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgMarkup.trim())}`;
}

export const PLATFORM_SETS: PlatformSetMeta[] = [
  {
    id: 'grass-dirt',
    ref: 'preset:tile:set:grass-dirt',
    title: 'Земля и трава',
    description: 'Живая зелёная трава с мягким почвенным слоем',
    themes: ['forest', 'clouds'],
    palette: {
      body: '#6E452B',
      dark: '#53321D',
      light: '#8B5B3B',
      cap: '#45AA3C',
      hi: '#7BE45C',
      shade: '#2F822A',
      edge: '#3D2414',
      bottom: '#361F10',
      accent: '#65C954',
      capRatio: 0.27,
      r: 6,
    },
  },
  {
    id: 'stone',
    ref: 'preset:tile:set:stone',
    title: 'Каменные платформы',
    description: 'Прочная каменная кладка для уступов и башен',
    themes: ['forest', 'desert', 'ice', 'space'],
    palette: {
      body: '#516073',
      dark: '#394657',
      light: '#6B7D94',
      cap: '#7B8EA6',
      hi: '#B4C6DC',
      shade: '#475569',
      edge: '#27313F',
      bottom: '#232B38',
      accent: '#94A3B8',
      capRatio: 0.2,
      r: 5,
    },
  },
  {
    id: 'wood-bridge',
    ref: 'preset:tile:set:wood-bridge',
    title: 'Деревянные мостики',
    description: 'Тёплые дощатые балки с заклёпками',
    themes: ['forest', 'clouds', 'desert'],
    palette: {
      body: '#9C5C2A',
      dark: '#733F17',
      light: '#BD773E',
      cap: '#C98345',
      hi: '#F0B67D',
      shade: '#81491D',
      edge: '#542C0E',
      bottom: '#47240A',
      accent: '#472811',
      capRatio: 0.24,
      r: 5,
    },
  },
  {
    id: 'sand',
    ref: 'preset:tile:set:sand',
    title: 'Песчаные дюны',
    description: 'Золотистый песчаник древних каньонов',
    themes: ['desert'],
    palette: {
      body: '#D49A54',
      dark: '#B37837',
      light: '#E7B472',
      cap: '#F1C778',
      hi: '#FFE4A3',
      shade: '#C68841',
      edge: '#8D5821',
      bottom: '#7E4D1B',
      accent: '#F7D894',
      capRatio: 0.24,
      r: 6,
    },
  },
  {
    id: 'underwater-coral',
    ref: 'preset:tile:set:underwater-coral',
    title: 'Коралловый риф',
    description: 'Бирюзовые морские плиты с кораллами',
    themes: ['underwater'],
    palette: {
      body: '#1D5E70',
      dark: '#124250',
      light: '#287A8F',
      cap: '#20B5A7',
      hi: '#67E8F9',
      shade: '#15887E',
      edge: '#0E333F',
      bottom: '#0B2B36',
      accent: '#FB7185',
      capRatio: 0.26,
      r: 7,
    },
  },
  {
    id: 'ice',
    ref: 'preset:tile:set:ice',
    title: 'Ледяные платформы',
    description: 'Снежный наст и прозрачный кристальный лёд',
    themes: ['ice'],
    palette: {
      body: '#289CE0',
      dark: '#1875B2',
      light: '#56C9FA',
      cap: '#CBEFFB',
      hi: '#FFFFFF',
      shade: '#7CD7F9',
      edge: '#0E5B8F',
      bottom: '#0C4D7A',
      accent: '#E0F7FF',
      capRatio: 0.23,
      r: 6,
    },
  },
  {
    id: 'cloud',
    ref: 'preset:tile:set:cloud',
    title: 'Облачные островки',
    description: 'Пушистые воздушные платформы для прыжков в небе',
    themes: ['clouds', 'forest', 'ice'],
    palette: {
      body: '#CFE7F7',
      dark: '#A3CCE8',
      light: '#EBF6FE',
      cap: '#FFFFFF',
      hi: '#FFFFFF',
      shade: '#B6DBF3',
      edge: '#7DB2D9',
      bottom: '#7FAFD2',
      accent: '#E0F2FE',
      capRatio: 0.28,
      r: 8,
    },
  },
  {
    id: 'neon',
    ref: 'preset:tile:set:neon',
    title: 'Неоновые кибер-блоки',
    description: 'Светящиеся энерго-платформы будущего',
    themes: ['cyber', 'space'],
    palette: {
      body: '#1B1A3B',
      dark: '#121028',
      light: '#2A275A',
      cap: '#0EA5E9',
      hi: '#67E8F9',
      shade: '#4338CA',
      edge: '#7C3AED',
      bottom: '#0D0B1F',
      accent: '#22D3EE',
      capRatio: 0.2,
      r: 5,
    },
  },
  {
    id: 'asphalt',
    ref: 'preset:tile:set:asphalt',
    title: 'Орбитальные плиты',
    description: 'Тёмные технологичные мосты с жёлтой разметкой',
    themes: ['space', 'cyber'],
    palette: {
      body: '#2A303C',
      dark: '#1C2029',
      light: '#3B4354',
      cap: '#465063',
      hi: '#94A3B8',
      shade: '#262C37',
      edge: '#11151C',
      bottom: '#0F131A',
      accent: '#FACC15',
      capRatio: 0.2,
      r: 4,
    },
  },
];

const LEGACY_SET_ALIASES: Record<string, PlatformSetId> = {
  grass: 'grass-dirt',
  'forest-grass-top': 'grass-dirt',
  dirt: 'grass-dirt',
  'forest-dirt-fill': 'grass-dirt',
  stone: 'stone',
  'plat-steps': 'stone',
  wood: 'wood-bridge',
  'plat-long': 'wood-bridge',
  'plat-medium': 'grass-dirt',
  'plat-small': 'stone',
  'plat-floating': 'grass-dirt',
  ice: 'ice',
  sand: 'sand',
  asphalt: 'asphalt',
  cloud: 'cloud',
  'cloud-moving': 'cloud',
  coral: 'underwater-coral',
  'underwater-coral': 'underwater-coral',
  neon: 'neon',
  'grass-dirt': 'grass-dirt',
  'wood-bridge': 'wood-bridge',
};

export function getDefaultPlatformSetForTheme(themeId: ThemeId): PlatformSetId {
  switch (themeId) {
    case 'space':
      return 'neon';
    case 'desert':
      return 'sand';
    case 'underwater':
      return 'underwater-coral';
    case 'cyber':
      return 'neon';
    case 'ice':
      return 'ice';
    case 'clouds':
      return 'cloud';
    case 'forest':
    default:
      return 'grass-dirt';
  }
}

export function getPlatformSetsForWorld(
  themeId: ThemeId,
  showAllWorlds: boolean,
): PlatformSetMeta[] {
  if (showAllWorlds) return PLATFORM_SETS;
  const matched = PLATFORM_SETS.filter((s) => s.themes.includes(themeId));
  return matched.length > 0 ? matched : PLATFORM_SETS;
}

export function resolvePlatformSetIdFromRef(ref: string): PlatformSetId | null {
  if (!ref || !ref.startsWith('preset:tile:')) return null;
  const raw = ref.slice('preset:tile:'.length);
  if (raw.startsWith('set:')) {
    const candidate = raw.slice(4) as PlatformSetId;
    return PLATFORM_SETS.some((s) => s.id === candidate) ? candidate : null;
  }
  return LEGACY_SET_ALIASES[raw] ?? null;
}

const previewCache = new Map<string, string>();

export function getPlatformSetPreviewDataUrl(setId: PlatformSetId | string): string {
  const cached = previewCache.get(setId);
  if (cached) return cached;

  if (setId === 'cloud' || setId === 'cloud-moving') {
    const isMoving = setId === 'cloud-moving';
    const cloudSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64">
      <defs>
        <linearGradient id="cg" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#FFFFFF"/>
          <stop offset="55%" stop-color="#E6F4FE"/>
          <stop offset="100%" stop-color="#B9DCF5"/>
        </linearGradient>
      </defs>
      <path d="M16 44 C8 44 4 38 5 31 C6 24 12 20 19 20 C22 14 28 11 35 12 C42 12 47 16 49 21 C56 21 60 26 60 33 C60 39 55 44 48 44 Z" fill="url(#cg)" stroke="#88BFE4" stroke-width="2.2" stroke-linejoin="round"/>
      <path d="M13 21 Q32 17 51 21" fill="none" stroke="#FFFFFF" stroke-width="3.5" stroke-linecap="round"/>
      <circle cx="24" cy="31" r="6" fill="#FFFFFF" opacity="0.55"/>
      <circle cx="40" cy="33" r="5" fill="#FFFFFF" opacity="0.45"/>
      ${
        isMoving
          ? '<path d="M32 48 L36 53 L33.5 53 L33.5 57 L36 57 L32 62 L28 57 L30.5 57 L30.5 53 L28 53 Z" fill="#0EA5E9" stroke="#FFFFFF" stroke-width="1"/>'
          : ''
      }
    </svg>`;
    const uri = svgToDataUri(cloudSvg);
    previewCache.set(setId, uri);
    return uri;
  }

  const meta =
    PLATFORM_SETS.find((s) => s.id === setId) ?? PLATFORM_SETS[0];
  const p = meta.palette;
  const capH = Math.round(64 * p.capRatio);

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64">
    <rect x="0" y="0" width="64" height="64" rx="${p.r}" fill="${p.body}"/>
    <rect x="8" y="30" width="14" height="8" rx="2" fill="${p.dark}"/>
    <rect x="36" y="42" width="16" height="8" rx="2" fill="${p.dark}"/>
    <rect x="22" y="34" width="12" height="6" rx="2" fill="${p.light}"/>
    <rect x="0" y="0" width="64" height="${capH}" rx="${Math.min(p.r, 4)}" fill="${p.cap}"/>
    <rect x="0" y="0" width="64" height="5" fill="${p.hi}"/>
    <rect x="0" y="${capH - 2}" width="64" height="2" fill="${p.shade}"/>
    <rect x="0" y="60" width="64" height="4" fill="${p.bottom}"/>
  </svg>`;

  const uri = svgToDataUri(svg);
  previewCache.set(setId, uri);
  return uri;
}
