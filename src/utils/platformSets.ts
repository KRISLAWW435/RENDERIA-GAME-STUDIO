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
    title: 'Неподвижное облако',
    description: 'Цельная облачная платформа — соседние клетки плавно соединяются в одно облако',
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
  'cloud-short': 'cloud',
  'cloud-long': 'cloud',
  'cloud-puff': 'cloud',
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

  if (
    setId === 'cloud' ||
    setId === 'cloud-moving' ||
    setId === 'cloud-short' ||
    setId === 'cloud-long' ||
    setId === 'cloud-puff'
  ) {
    const isMoving = setId === 'cloud-moving';
    const isLong = setId === 'cloud-long';
    const isShort = setId === 'cloud-short';
    const isPuff = setId === 'cloud-puff';
    const cloudPath = isLong
      ? 'M8 42 C3 42 2 35 4 29 C6 23 11 20 17 20 L47 20 C53 20 58 24 60 30 C61 36 58 42 52 42 C48 45 42 45 38 42 C34 45 28 45 24 42 C19 45 13 44 8 42 Z'
      : isPuff
        ? 'M18 44 C10 44 6 37 8 29 C10 21 17 16 25 16 C30 11 38 11 43 16 C51 17 56 23 56 31 C56 38 51 44 43 44 C38 47 33 47 29 44 C25 46 21 46 18 44 Z'
        : isShort
          ? 'M13 43 C7 43 4 37 5 30 C7 24 12 20 19 20 L45 20 C52 20 57 25 58 32 C59 38 54 43 48 43 C43 46 37 45 32 42 C27 45 19 46 13 43 Z'
          : 'M14 44 C7 44 4 38 5 31 C6 24 12 20 19 20 C23 15 29 13 35 14 C42 14 47 17 49 21 C56 21 60 26 60 33 C60 39 55 44 48 44 C43 47 36 47 32 44 C27 47 20 47 14 44 Z';
    const cloudSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64">
      <defs>
        <linearGradient id="cg" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#FFFFFF"/>
          <stop offset="58%" stop-color="#E7F5FE"/>
          <stop offset="100%" stop-color="#B7DCF6"/>
        </linearGradient>
      </defs>
      <path d="${cloudPath}" fill="url(#cg)" stroke="#7BB3DB" stroke-width="2.2" stroke-linejoin="round"/>
      <path d="M15 21.5 Q32 19 49 21.5" fill="none" stroke="#FFFFFF" stroke-width="3.6" stroke-linecap="round"/>
      <circle cx="23" cy="31" r="5.5" fill="#FFFFFF" opacity="0.6"/>
      <circle cx="41" cy="32" r="5" fill="#FFFFFF" opacity="0.5"/>
      ${
        isMoving
          ? '<path d="M32 47 L36 52 L33.5 52 L33.5 56 L36 56 L32 61 L28 56 L30.5 56 L30.5 52 L28 52 Z" fill="#0EA5E9" stroke="#FFFFFF" stroke-width="1"/>'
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

  let svg = '';
  if (meta.id === 'grass-dirt') {
    svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64">
      <path d="M6 12 H58 Q60 12 60 18 V44 Q60 56 48 56 H16 Q4 56 4 44 V18 Q4 12 6 12 Z" fill="${p.body}" stroke="${p.edge}" stroke-width="2"/>
      <rect x="12" y="34" width="12" height="7" rx="3" fill="${p.dark}"/>
      <rect x="37" y="40" width="14" height="7" rx="3" fill="${p.dark}"/>
      <rect x="25" y="44" width="10" height="5" rx="2.5" fill="${p.light}"/>
      <path d="M4 12 Q4 7 10 7 H54 Q60 7 60 12 V22 Q54 27 48 22 Q41 28 34 22 Q27 27 20 22 Q12 27 4 22 Z" fill="${p.cap}"/>
      <path d="M7 9.5 H57" stroke="${p.hi}" stroke-width="3.5" stroke-linecap="round"/>
    </svg>`;
  } else if (meta.id === 'stone') {
    svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64">
      <polygon points="10,8 54,8 60,14 60,48 54,56 10,56 4,48 4,14" fill="${p.body}" stroke="${p.edge}" stroke-width="2"/>
      <rect x="7" y="21" width="24" height="14" rx="2" fill="${p.light}"/>
      <rect x="34" y="21" width="23" height="14" rx="2" fill="${p.dark}"/>
      <rect x="7" y="38" width="32" height="14" rx="2" fill="${p.dark}"/>
      <rect x="42" y="38" width="15" height="14" rx="2" fill="${p.light}"/>
      <polygon points="10,8 54,8 59,13 59,18 5,18 5,13" fill="${p.cap}"/>
      <line x1="11" y1="10" x2="53" y2="10" stroke="${p.hi}" stroke-width="3" stroke-linecap="round"/>
    </svg>`;
  } else if (meta.id === 'wood-bridge') {
    svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64">
      <rect x="4" y="16" width="56" height="30" rx="8" fill="${p.body}" stroke="${p.edge}" stroke-width="2"/>
      <rect x="6" y="16" width="52" height="9" rx="4" fill="${p.cap}"/>
      <line x1="8" y1="18" x2="56" y2="18" stroke="${p.hi}" stroke-width="2.8" stroke-linecap="round"/>
      <line x1="22" y1="17" x2="22" y2="45" stroke="${p.dark}" stroke-width="2"/>
      <line x1="42" y1="17" x2="42" y2="45" stroke="${p.dark}" stroke-width="2"/>
      <circle cx="12" cy="31" r="2.6" fill="${p.accent}"/>
      <circle cx="52" cy="31" r="2.6" fill="${p.accent}"/>
      <rect x="10" y="45" width="44" height="4" rx="2" fill="${p.bottom}"/>
    </svg>`;
  } else if (meta.id === 'ice') {
    svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64">
      <polygon points="8,9 56,9 60,15 58,42 50,42 45,56 39,42 32,54 25,42 18,57 12,42 6,42 4,15" fill="${p.body}" stroke="${p.edge}" stroke-width="2" stroke-linejoin="round"/>
      <polygon points="14,18 28,18 20,40 10,40" fill="rgba(255,255,255,0.42)"/>
      <polygon points="36,20 46,20 40,38 32,38" fill="rgba(255,255,255,0.28)"/>
      <path d="M7 9 H57 L60 15 Q52 20 44 16 Q35 21 26 16 Q16 20 5 15 Z" fill="${p.cap}"/>
      <line x1="10" y1="11" x2="54" y2="11" stroke="#FFFFFF" stroke-width="3" stroke-linecap="round"/>
    </svg>`;
  } else if (meta.id === 'neon') {
    svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64">
      <polygon points="11,14 53,14 60,21 60,40 53,47 11,47 4,40 4,21" fill="${p.body}" stroke="${p.edge}" stroke-width="2.2"/>
      <polygon points="11,14 53,14 59,20 5,20" fill="${p.cap}"/>
      <line x1="12" y1="16" x2="52" y2="16" stroke="${p.hi}" stroke-width="3" stroke-linecap="round"/>
      <rect x="14" y="29" width="36" height="5" rx="2.5" fill="${p.accent}"/>
      <rect x="14" y="47" width="12" height="5" rx="2.5" fill="${p.accent}"/>
      <rect x="38" y="47" width="12" height="5" rx="2.5" fill="${p.accent}"/>
    </svg>`;
  } else if (meta.id === 'sand') {
    svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64">
      <path d="M5 14 Q5 9 12 9 H52 Q59 9 59 14 V39 Q59 54 45 54 H19 Q5 54 5 39 Z" fill="${p.body}" stroke="${p.edge}" stroke-width="2"/>
      <path d="M6 26 Q24 22 40 27 Q51 30 58 25 V35 Q45 39 30 35 Q16 32 6 36 Z" fill="${p.dark}" opacity="0.55"/>
      <path d="M5 14 Q5 9 12 9 H52 Q59 9 59 14 V20 Q44 24 30 20 Q16 18 5 21 Z" fill="${p.cap}"/>
      <line x1="10" y1="11" x2="54" y2="11" stroke="${p.hi}" stroke-width="3" stroke-linecap="round"/>
    </svg>`;
  } else if (meta.id === 'underwater-coral') {
    svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64">
      <path d="M6 15 Q6 9 13 9 H51 Q58 9 58 15 V40 Q58 52 48 52 Q42 56 35 51 Q28 56 21 51 Q14 55 8 48 Q6 44 6 40 Z" fill="${p.body}" stroke="${p.edge}" stroke-width="2"/>
      <circle cx="19" cy="36" r="5" fill="${p.accent}"/>
      <circle cx="44" cy="40" r="4" fill="${p.accent}" opacity="0.85"/>
      <rect x="27" y="29" width="15" height="6" rx="3" fill="${p.light}"/>
      <path d="M6 14 Q6 9 13 9 H51 Q58 9 58 14 V22 Q45 26 32 21 Q18 26 6 22 Z" fill="${p.cap}"/>
      <line x1="11" y1="11" x2="53" y2="11" stroke="${p.hi}" stroke-width="3" stroke-linecap="round"/>
    </svg>`;
  } else {
    svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64">
      <rect x="4" y="13" width="56" height="36" rx="5" fill="${p.body}" stroke="${p.edge}" stroke-width="2"/>
      <line x1="12" y1="24" x2="24" y2="44" stroke="${p.dark}" stroke-width="4"/>
      <line x1="28" y1="24" x2="40" y2="44" stroke="${p.dark}" stroke-width="4"/>
      <line x1="44" y1="24" x2="54" y2="44" stroke="${p.dark}" stroke-width="4"/>
      <rect x="4" y="13" width="56" height="10" rx="3" fill="${p.cap}"/>
      <rect x="10" y="29" width="14" height="5" rx="2" fill="${p.accent}"/>
      <rect x="38" y="29" width="14" height="5" rx="2" fill="${p.accent}"/>
    </svg>`;
  }

  const uri = svgToDataUri(svg);
  previewCache.set(setId, uri);
  return uri;
}

