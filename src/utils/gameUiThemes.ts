import type {
  GameUiConfig,
  GameUiHealthMode,
  GameUiLayoutPreset,
  GameUiPanelShape,
  GameUiThemeId,
  GameUiVisibility,
  ThemeId,
} from '../types/project';

export interface SvgPrimitive {
  tag: 'path' | 'circle' | 'rect' | 'polygon' | 'ellipse';
  attrs: Record<string, string | number>;
}

export interface SvgIconSpec {
  viewBox: string;
  elements: SvgPrimitive[];
}

export interface GameUiThemePreset {
  id: GameUiThemeId;
  name: string;
  tagline: string;
  description: string;
  defaultPrimaryColor: string;
  defaultAccentColor: string;
  defaultPanelShape: GameUiPanelShape;
  defaultPanelOpacity: number;
  fontFamilyCss: string;
  displayFontCss: string;
  isLightBase?: boolean;
  previewSwatches: [string, string, string];
  suggestedWorldThemes: ThemeId[];
}

export const GAME_UI_THEMES: GameUiThemePreset[] = [
  {
    id: 'adventure',
    name: 'Adventure',
    tagline: 'Приключение и сокровища',
    description: 'Деревянные панели, золотые заклёпки, рубиновые сердца и дух экспедиции.',
    defaultPrimaryColor: '#4A2D18',
    defaultAccentColor: '#F3C54A',
    defaultPanelShape: 'rounded',
    defaultPanelOpacity: 0.92,
    fontFamilyCss: '"Rubik", "Onest", system-ui, sans-serif',
    displayFontCss: '"Rubik", "Onest", system-ui, sans-serif',
    previewSwatches: ['#4A2D18', '#F3C54A', '#FFF8E7'],
    suggestedWorldThemes: ['forest', 'desert'],
  },
  {
    id: 'fantasy',
    name: 'Fantasy',
    tagline: 'Магия и кристаллы',
    description: 'Гранёные кристальные рамки, аметистовая глубина и мягкое бирюзовое свечение.',
    defaultPrimaryColor: '#25174A',
    defaultAccentColor: '#38BDF8',
    defaultPanelShape: 'chamfer',
    defaultPanelOpacity: 0.88,
    fontFamilyCss: '"Nunito", "Onest", system-ui, sans-serif',
    displayFontCss: '"Nunito", "Rubik", system-ui, sans-serif',
    previewSwatches: ['#25174A', '#A855F7', '#38BDF8'],
    suggestedWorldThemes: ['ice', 'clouds', 'underwater'],
  },
  {
    id: 'pixel',
    name: 'Pixel Game',
    tagline: 'Ретро 16-бит аркада',
    description: 'Ступенчатые пиксельные рамки, чёткие пиксельные иконки и аркадная контрастность.',
    defaultPrimaryColor: '#1B1F38',
    defaultAccentColor: '#FFD541',
    defaultPanelShape: 'pixel',
    defaultPanelOpacity: 0.95,
    fontFamilyCss: '"JetBrains Mono", ui-monospace, monospace',
    displayFontCss: '"JetBrains Mono", ui-monospace, monospace',
    previewSwatches: ['#1B1F38', '#FFD541', '#FF4D6D'],
    suggestedWorldThemes: ['forest', 'desert', 'space'],
  },
  {
    id: 'cyber',
    name: 'Cyber',
    tagline: 'Технологичный HUD',
    description: 'Скошенные тактические панели, неоновый бирюзовый контур и визирные метки.',
    defaultPrimaryColor: '#0B1829',
    defaultAccentColor: '#22D3EE',
    defaultPanelShape: 'chamfer',
    defaultPanelOpacity: 0.88,
    fontFamilyCss: '"JetBrains Mono", "Manrope", sans-serif',
    displayFontCss: '"Manrope", "JetBrains Mono", sans-serif',
    previewSwatches: ['#0B1829', '#22D3EE', '#2DD4BF'],
    suggestedWorldThemes: ['cyber', 'space'],
  },
  {
    id: 'cute',
    name: 'Cute',
    tagline: 'Дружелюбный мульт-стиль',
    description: 'Мягкие округлые капсулы, тёплые конфетные оттенки и игривые глянцевые иконки.',
    defaultPrimaryColor: '#FFF5F8',
    defaultAccentColor: '#FF5C93',
    defaultPanelShape: 'pill',
    defaultPanelOpacity: 0.95,
    fontFamilyCss: '"Nunito", "Rubik", system-ui, sans-serif',
    displayFontCss: '"Nunito", "Rubik", system-ui, sans-serif',
    isLightBase: true,
    previewSwatches: ['#FFF5F8', '#FF5C93', '#FBBF24'],
    suggestedWorldThemes: ['clouds', 'forest'],
  },
  {
    id: 'minimal',
    name: 'Minimal',
    tagline: 'Чистый современный интерфейс',
    description: 'Лаконичные полупрозрачные панели, тонкие линии и максимум обзора на уровень.',
    defaultPrimaryColor: '#131F2B',
    defaultAccentColor: '#20B5A7',
    defaultPanelShape: 'rounded',
    defaultPanelOpacity: 0.78,
    fontFamilyCss: '"Onest", "Manrope", system-ui, sans-serif',
    displayFontCss: '"Onest", "Manrope", system-ui, sans-serif',
    previewSwatches: ['#131F2B', '#20B5A7', '#F8FAFC'],
    suggestedWorldThemes: ['forest', 'ice', 'space'],
  },
];

export const DEFAULT_GAME_UI_VISIBILITY: GameUiVisibility = {
  showHealth: true,
  showLives: true,
  showCoins: true,
  showScore: true,
  showGoal: true,
  showTimer: true,
  showLevelProgress: true,
  showPauseButton: true,
};

export const GAME_UI_THEME_SWATCHES: Record<
  GameUiThemeId,
  { primary: string[]; accent: string[] }
> = {
  adventure: {
    primary: ['#4A2D18', '#332218', '#5C3A21', '#2B3A2E'],
    accent: ['#F3C54A', '#EA9838', '#4ADE80', '#F28C69'],
  },
  fantasy: {
    primary: ['#25174A', '#1B254B', '#35194D', '#183542'],
    accent: ['#38BDF8', '#C084FC', '#2DD4BF', '#F472B6'],
  },
  pixel: {
    primary: ['#1B1F38', '#111827', '#291D3A', '#1B2D28'],
    accent: ['#FFD541', '#4ADE80', '#FF4D6D', '#38BDF8'],
  },
  cyber: {
    primary: ['#0B1829', '#0F172A', '#141332', '#0A2226'],
    accent: ['#22D3EE', '#2DD4BF', '#A855F7', '#F59E0B'],
  },
  cute: {
    primary: ['#FFF5F8', '#FFFBEB', '#F0FDF9', '#F5F3FF'],
    accent: ['#FF5C93', '#20B5A7', '#F59E0B', '#8B5CF6'],
  },
  minimal: {
    primary: ['#131F2B', '#1E293B', '#18181B', '#FFFFFF'],
    accent: ['#20B5A7', '#38BDF8', '#F3C54A', '#F43F5E'],
  },
};

export function inferUiThemeFromWorld(worldTheme?: ThemeId): GameUiThemeId {
  if (worldTheme === 'cyber' || worldTheme === 'space') return 'cyber';
  if (worldTheme === 'ice' || worldTheme === 'underwater') return 'fantasy';
  if (worldTheme === 'clouds') return 'cute';
  return 'adventure';
}

export function getGameUiThemePreset(themeId?: GameUiThemeId | string): GameUiThemePreset {
  return (
    GAME_UI_THEMES.find((t) => t.id === themeId) ??
    GAME_UI_THEMES[0]
  );
}

export function createDefaultGameUiConfig(
  themeId?: GameUiThemeId,
  worldTheme?: ThemeId,
): GameUiConfig {
  const resolvedId = themeId ?? inferUiThemeFromWorld(worldTheme);
  const preset = getGameUiThemePreset(resolvedId);
  return {
    themeId: preset.id,
    primaryColor: preset.defaultPrimaryColor,
    accentColor: preset.defaultAccentColor,
    panelShape: preset.defaultPanelShape,
    hudScale: 1,
    iconScale: 1,
    panelOpacity: preset.defaultPanelOpacity,
    hudLayout: 'corners',
    healthMode: 'hearts',
    visibility: { ...DEFAULT_GAME_UI_VISIBILITY },
  };
}

function clamp(num: number, min: number, max: number, fallback: number): number {
  if (typeof num !== 'number' || Number.isNaN(num)) return fallback;
  return Math.max(min, Math.min(max, num));
}

function isValidHex(val?: unknown): val is string {
  return typeof val === 'string' && /^#[0-9a-fA-F]{6}$/.test(val.trim());
}

export function normalizeGameUiConfig(
  raw?: Partial<GameUiConfig> | null,
  worldTheme?: ThemeId,
): GameUiConfig {
  const preset = getGameUiThemePreset(raw?.themeId || inferUiThemeFromWorld(worldTheme));
  const validShape: GameUiPanelShape =
    raw?.panelShape === 'rounded' ||
    raw?.panelShape === 'sharp' ||
    raw?.panelShape === 'chamfer' ||
    raw?.panelShape === 'pixel' ||
    raw?.panelShape === 'pill'
      ? raw.panelShape
      : preset.defaultPanelShape;
  const validLayout: GameUiLayoutPreset =
    raw?.hudLayout === 'corners' ||
    raw?.hudLayout === 'top-bar' ||
    raw?.hudLayout === 'compact-split'
      ? raw.hudLayout
      : 'corners';
  const validHealthMode: GameUiHealthMode =
    raw?.healthMode === 'bar' || raw?.healthMode === 'hearts'
      ? raw.healthMode
      : 'hearts';
  const vis = raw?.visibility;

  return {
    themeId: preset.id,
    primaryColor: isValidHex(raw?.primaryColor)
      ? raw.primaryColor.trim()
      : preset.defaultPrimaryColor,
    accentColor: isValidHex(raw?.accentColor)
      ? raw.accentColor.trim()
      : preset.defaultAccentColor,
    panelShape: validShape,
    hudScale: clamp(Number(raw?.hudScale), 0.8, 1.25, 1),
    iconScale: clamp(Number(raw?.iconScale), 0.8, 1.35, 1),
    panelOpacity: clamp(Number(raw?.panelOpacity), 0.65, 0.98, preset.defaultPanelOpacity),
    hudLayout: validLayout,
    healthMode: validHealthMode,
    visibility: {
      showHealth: vis?.showHealth ?? DEFAULT_GAME_UI_VISIBILITY.showHealth,
      showLives: vis?.showLives ?? DEFAULT_GAME_UI_VISIBILITY.showLives,
      showCoins: vis?.showCoins ?? DEFAULT_GAME_UI_VISIBILITY.showCoins,
      showScore: vis?.showScore ?? DEFAULT_GAME_UI_VISIBILITY.showScore,
      showGoal: vis?.showGoal ?? DEFAULT_GAME_UI_VISIBILITY.showGoal,
      showTimer: vis?.showTimer ?? DEFAULT_GAME_UI_VISIBILITY.showTimer,
      showLevelProgress: vis?.showLevelProgress ?? DEFAULT_GAME_UI_VISIBILITY.showLevelProgress,
      showPauseButton: vis?.showPauseButton ?? DEFAULT_GAME_UI_VISIBILITY.showPauseButton,
    },
  };
}

export function applyThemePresetPreservingSettings(
  current: GameUiConfig,
  nextThemeId: GameUiThemeId,
): GameUiConfig {
  const preset = getGameUiThemePreset(nextThemeId);
  return {
    ...current,
    themeId: preset.id,
    primaryColor: preset.defaultPrimaryColor,
    accentColor: preset.defaultAccentColor,
    panelShape: preset.defaultPanelShape,
    panelOpacity: preset.defaultPanelOpacity,
  };
}

export function resetThemeToDefaults(themeId: GameUiThemeId): GameUiConfig {
  return createDefaultGameUiConfig(themeId);
}

export function parseHexRgb(hex: string): { r: number; g: number; b: number } {
  const clean = isValidHex(hex) ? hex.trim().slice(1) : '131F2B';
  return {
    r: parseInt(clean.slice(0, 2), 16),
    g: parseInt(clean.slice(2, 4), 16),
    b: parseInt(clean.slice(4, 6), 16),
  };
}

export function getRelativeLuminance(hex: string): number {
  const { r, g, b } = parseHexRgb(hex);
  const srgb = [r, g, b].map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * srgb[0] + 0.7152 * srgb[1] + 0.0722 * srgb[2];
}

export function isLightHex(hex: string): boolean {
  return getRelativeLuminance(hex) > 0.42;
}

export function getContrastTextColor(bgHex: string, darkFallback = '#1E293B'): string {
  return isLightHex(bgHex) ? darkFallback : '#FFFFFF';
}

export function hexToRgba(hex: string, alpha: number): string {
  const { r, g, b } = parseHexRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${clamp(alpha, 0, 1, 0.9).toFixed(2)})`;
}

export function mixHexColors(hexA: string, hexB: string, ratio: number): string {
  const a = parseHexRgb(hexA);
  const b = parseHexRgb(hexB);
  const t = clamp(ratio, 0, 1, 0.5);
  const ch = (x: number, y: number) =>
    Math.round(x + (y - x) * t)
      .toString(16)
      .padStart(2, '0');
  return `#${ch(a.r, b.r)}${ch(a.g, b.g)}${ch(a.b, b.b)}`;
}

export interface ResolvedGameUiTokens {
  preset: GameUiThemePreset;
  isLightPanel: boolean;
  panelBg: string;
  panelBgDeep: string;
  panelText: string;
  panelMuted: string;
  accentColor: string;
  accentText: string;
  accentSoft: string;
  borderColor: string;
  secondaryBorder: string;
  heartFill: string;
  heartEmpty: string;
  coinPrimary: string;
  coinSecondary: string;
  overlayBackdrop: string;
  radiusPx: string;
  clipPathCss: string;
  panelShadowCss: string;
  buttonShadowCss: string;
}

export function resolveGameUiTokens(rawConfig?: Partial<GameUiConfig> | null): ResolvedGameUiTokens {
  const cfg = normalizeGameUiConfig(rawConfig);
  const preset = getGameUiThemePreset(cfg.themeId);
  const light = isLightHex(cfg.primaryColor);

  const panelBg = hexToRgba(cfg.primaryColor, cfg.panelOpacity);
  const panelBgDeep = hexToRgba(
    light ? mixHexColors(cfg.primaryColor, '#E2E8F0', 0.25) : mixHexColors(cfg.primaryColor, '#050811', 0.38),
    Math.min(0.98, cfg.panelOpacity + 0.06),
  );

  const panelText =
    cfg.themeId === 'cute' && light
      ? '#4A1D3D'
      : cfg.themeId === 'adventure' && !light
        ? '#FFF8E7'
        : light
          ? '#1E293B'
          : '#F8FAFC';

  const panelMuted =
    light ? 'rgba(30, 41, 59, 0.72)' : 'rgba(226, 232, 240, 0.78)';

  const accentText = getContrastTextColor(
    cfg.accentColor,
    cfg.themeId === 'adventure' ? '#2A180B' : '#111827',
  );
  const accentSoft = hexToRgba(cfg.accentColor, light ? 0.18 : 0.22);

  const borderColor =
    cfg.themeId === 'minimal'
      ? light
        ? 'rgba(15, 23, 42, 0.16)'
        : 'rgba(255, 255, 255, 0.2)'
      : cfg.themeId === 'adventure'
        ? mixHexColors(cfg.accentColor, '#D97706', 0.3)
        : cfg.accentColor;

  const secondaryBorder = light ? 'rgba(15, 23, 42, 0.12)' : 'rgba(255, 255, 255, 0.18)';

  const heartFill =
    cfg.themeId === 'cyber'
      ? '#FB7185'
      : cfg.themeId === 'fantasy'
        ? '#EC4899'
        : cfg.themeId === 'pixel'
          ? '#FF3B5C'
          : '#EF4444';

  const heartEmpty = light ? 'rgba(74, 29, 61, 0.18)' : 'rgba(255, 255, 255, 0.2)';

  const radiusMap: Record<GameUiPanelShape, string> = {
    rounded: '14px',
    sharp: '4px',
    chamfer: '2px',
    pixel: '0px',
    pill: '999px',
  };

  const clipPathCss =
    cfg.panelShape === 'chamfer'
      ? 'polygon(10px 0, calc(100% - 10px) 0, 100% 10px, 100% calc(100% - 10px), calc(100% - 10px) 100%, 10px 100%, 0 calc(100% - 10px), 0 10px)'
      : 'none';

  const panelShadowCss =
    cfg.panelShape === 'pixel' || cfg.themeId === 'pixel'
      ? `0 4px 0 ${mixHexColors(cfg.primaryColor, '#000000', 0.55)}, 0 0 0 2px ${borderColor}`
      : cfg.themeId === 'adventure'
        ? `0 4px 0 ${mixHexColors(cfg.primaryColor, '#000000', 0.52)}, 0 10px 24px rgba(0,0,0,0.32)`
        : cfg.themeId === 'cute'
          ? `0 4px 0 ${mixHexColors(cfg.accentColor, '#9D174D', 0.35)}, 0 10px 22px rgba(74,29,61,0.16)`
          : cfg.themeId === 'cyber' || cfg.themeId === 'fantasy'
            ? `0 8px 24px rgba(2, 6, 23, 0.48), 0 0 14px ${hexToRgba(cfg.accentColor, 0.24)}`
            : '0 8px 20px rgba(2, 6, 23, 0.28)';

  const chamferFilter =
    cfg.panelShape === 'chamfer'
      ? `filter: drop-shadow(0 5px 12px rgba(2, 6, 23, 0.48)) drop-shadow(0 0 8px ${hexToRgba(cfg.accentColor, 0.3)});`
      : '';

  const buttonShadowCss =
    cfg.panelShape === 'pixel' || cfg.themeId === 'pixel'
      ? `0 4px 0 ${mixHexColors(cfg.accentColor, '#000000', 0.45)}`
      : `0 3px 0 ${mixHexColors(cfg.accentColor, '#000000', 0.38)}, 0 6px 14px ${hexToRgba(cfg.accentColor, 0.28)}`;
  void chamferFilter;

  const overlayBackdrop =
    cfg.themeId === 'fantasy'
      ? 'radial-gradient(circle at 50% 40%, rgba(59, 28, 105, 0.82), rgba(11, 7, 26, 0.88))'
      : cfg.themeId === 'cyber'
        ? 'radial-gradient(circle at 50% 40%, rgba(11, 41, 66, 0.84), rgba(4, 10, 20, 0.9))'
        : cfg.themeId === 'cute'
          ? 'rgba(42, 16, 36, 0.66)'
          : 'rgba(15, 23, 42, 0.78)';

  return {
    preset,
    isLightPanel: light,
    panelBg,
    panelBgDeep,
    panelText,
    panelMuted,
    accentColor: cfg.accentColor,
    accentText,
    accentSoft,
    borderColor,
    secondaryBorder,
    heartFill,
    heartEmpty,
    coinPrimary: '#FACC15',
    coinSecondary: '#D97706',
    overlayBackdrop,
    radiusPx: radiusMap[cfg.panelShape],
    clipPathCss,
    panelShadowCss,
    buttonShadowCss,
  };
}

export type GameUiSvgIconKind =
  | 'heart-full'
  | 'heart-empty'
  | 'coin'
  | 'score'
  | 'goal'
  | 'pause'
  | 'play'
  | 'restart'
  | 'menu'
  | 'victory'
  | 'defeat'
  | 'timer';

export function getGameUiSvgIconSpec(
  themeId: GameUiThemeId,
  kind: GameUiSvgIconKind,
  tokens: ResolvedGameUiTokens,
): SvgIconSpec {
  const accent = tokens.accentColor;
  const heartFill = tokens.heartFill;
  const heartEmpty = tokens.heartEmpty;

  if (kind === 'heart-full' || kind === 'heart-empty') {
    const fill = kind === 'heart-full' ? heartFill : heartEmpty;
    const stroke =
      kind === 'heart-full'
        ? themeId === 'adventure'
          ? '#FDE68A'
          : themeId === 'cyber'
            ? '#FDA4AF'
            : themeId === 'cute'
              ? '#9D174D'
              : '#FFFFFF'
        : tokens.secondaryBorder;

    if (themeId === 'pixel') {
      return {
        viewBox: '0 0 16 16',
        elements: [
          {
            tag: 'path',
            attrs: {
              d: 'M2 4h3v1h2v1h2V5h2V4h3v4h-1v2h-2v2H9v2H7v-2H5v-2H3V8H2V4z',
              fill,
              stroke,
              'stroke-width': 1,
            },
          },
          ...(kind === 'heart-full'
            ? [{ tag: 'rect' as const, attrs: { x: 4, y: 5, width: 2, height: 2, fill: '#FFE4E6' } }]
            : []),
        ],
      };
    }
    if (themeId === 'cyber') {
      return {
        viewBox: '0 0 24 24',
        elements: [
          {
            tag: 'polygon',
            attrs: {
              points: '12,21 3,12 3,7 7,4 12,8 17,4 21,7 21,12',
              fill,
              stroke,
              'stroke-width': 1.8,
              'stroke-linejoin': 'miter',
            },
          },
          ...(kind === 'heart-full'
            ? [
                {
                  tag: 'polygon' as const,
                  attrs: { points: '12,17 7,12 7,9 12,11 17,9 17,12', fill: 'rgba(255,255,255,0.28)' },
                },
              ]
            : []),
        ],
      };
    }
    if (themeId === 'fantasy') {
      return {
        viewBox: '0 0 24 24',
        elements: [
          {
            tag: 'path',
            attrs: {
              d: 'M12 21.3L4.2 13.4C2.4 11.4 2.6 7.8 5 5.8C7.2 4 10.2 4.8 12 7.2C13.8 4.8 16.8 4 19 5.8C21.4 7.8 21.6 11.4 19.8 13.4L12 21.3Z',
              fill,
              stroke,
              'stroke-width': 1.6,
            },
          },
          ...(kind === 'heart-full'
            ? [
                {
                  tag: 'polygon' as const,
                  attrs: { points: '12,8.5 15.5,12 12,17.5 8.5,12', fill: 'rgba(255,255,255,0.34)' },
                },
              ]
            : []),
        ],
      };
    }
    return {
      viewBox: '0 0 24 24',
      elements: [
        {
          tag: 'path',
          attrs: {
            d: 'M12 20.6C12 20.6 3.5 15.2 3.5 9.1C3.5 6.1 5.9 3.8 8.7 3.8C10.4 3.8 11.6 4.7 12 5.7C12.4 4.7 13.6 3.8 15.3 3.8C18.1 3.8 20.5 6.1 20.5 9.1C20.5 15.2 12 20.6 12 20.6Z',
            fill,
            stroke,
            'stroke-width': themeId === 'cute' ? 2 : 1.5,
          },
        },
        ...(kind === 'heart-full'
          ? [
              {
                tag: 'ellipse' as const,
                attrs: { cx: 8.3, cy: 7.5, rx: 1.5, ry: 0.9, fill: 'rgba(255,255,255,0.55)' },
              },
            ]
          : []),
      ],
    };
  }

  if (kind === 'coin') {
    if (themeId === 'pixel') {
      return {
        viewBox: '0 0 16 16',
        elements: [
          { tag: 'rect', attrs: { x: 4, y: 1, width: 8, height: 14, fill: '#FACC15' } },
          { tag: 'rect', attrs: { x: 2, y: 3, width: 12, height: 10, fill: '#FACC15' } },
          { tag: 'rect', attrs: { x: 5, y: 3, width: 6, height: 10, fill: '#FEF08A' } },
          { tag: 'rect', attrs: { x: 7, y: 4, width: 2, height: 8, fill: '#CA8A04' } },
        ],
      };
    }
    if (themeId === 'cyber') {
      return {
        viewBox: '0 0 24 24',
        elements: [
          {
            tag: 'polygon',
            attrs: {
              points: '12,2 21,7 21,17 12,22 3,17 3,7',
              fill: '#FACC15',
              stroke: '#FEF08A',
              'stroke-width': 1.8,
            },
          },
          {
            tag: 'polygon',
            attrs: {
              points: '12,6 17,9 17,15 12,18 7,15 7,9',
              fill: '#D97706',
              stroke: '#FEF9C3',
              'stroke-width': 1.2,
            },
          },
          { tag: 'rect', attrs: { x: 11, y: 8.5, width: 2, height: 7, rx: 1, fill: '#FFFBEB' } },
        ],
      };
    }
    return {
      viewBox: '0 0 24 24',
      elements: [
        {
          tag: 'circle',
          attrs: { cx: 12, cy: 12, r: 10, fill: '#F59E0B', stroke: '#FEF08A', 'stroke-width': 1.8 },
        },
        {
          tag: 'circle',
          attrs: { cx: 12, cy: 12, r: 7.3, fill: '#FACC15', stroke: '#B45309', 'stroke-width': 1.1 },
        },
        ...(themeId === 'adventure' || themeId === 'fantasy'
          ? [
              {
                tag: 'polygon' as const,
                attrs: {
                  points: '12,7 13.4,10.2 16.8,10.5 14.2,12.7 15,16 12,14.2 9,16 9.8,12.7 7.2,10.5 10.6,10.2',
                  fill: '#FFFBEB',
                },
              },
            ]
          : [
              { tag: 'rect' as const, attrs: { x: 10.8, y: 7.5, width: 2.4, height: 9, rx: 1.2, fill: '#FFFBEB' } },
            ]),
      ],
    };
  }

  if (kind === 'score') {
    return {
      viewBox: '0 0 24 24',
      elements: [
        {
          tag: 'polygon',
          attrs: {
            points: '12,2.5 14.9,8.4 21.4,9.3 16.7,13.9 17.8,20.4 12,17.3 6.2,20.4 7.3,13.9 2.6,9.3 9.1,8.4',
            fill: accent,
            stroke: '#FFFFFF',
            'stroke-width': 1.2,
            'stroke-linejoin': themeId === 'pixel' || themeId === 'cyber' ? 'miter' : 'round',
          },
        },
      ],
    };
  }

  if (kind === 'goal') {
    if (themeId === 'cyber') {
      return {
        viewBox: '0 0 24 24',
        elements: [
          { tag: 'circle', attrs: { cx: 12, cy: 12, r: 8.5, fill: 'none', stroke: accent, 'stroke-width': 2 } },
          { tag: 'circle', attrs: { cx: 12, cy: 12, r: 3.5, fill: accent } },
          { tag: 'path', attrs: { d: 'M12 2v4M12 18v4M2 12h4M18 12h4', stroke: accent, 'stroke-width': 2 } },
        ],
      };
    }
    if (themeId === 'pixel') {
      return {
        viewBox: '0 0 16 16',
        elements: [
          { tag: 'rect', attrs: { x: 3, y: 2, width: 2, height: 12, fill: '#FFFFFF' } },
          { tag: 'rect', attrs: { x: 5, y: 2, width: 8, height: 5, fill: accent } },
          { tag: 'rect', attrs: { x: 7, y: 3, width: 4, height: 3, fill: '#FFFFFF' } },
        ],
      };
    }
    return {
      viewBox: '0 0 24 24',
      elements: [
        { tag: 'path', attrs: { d: 'M5 3v18', stroke: accent, 'stroke-width': 2.5, 'stroke-linecap': 'round' } },
        {
          tag: 'path',
          attrs: {
            d: 'M6 4h11l-2.2 4L17 12H6z',
            fill: accent,
            stroke: '#FFFFFF',
            'stroke-width': 1.1,
            'stroke-linejoin': 'round',
          },
        },
      ],
    };
  }

  if (kind === 'pause') {
    return {
      viewBox: '0 0 24 24',
      elements: [
        { tag: 'rect', attrs: { x: 6.5, y: 5, width: 4, height: 14, rx: themeId === 'pixel' ? 0 : 1.5, fill: 'currentColor' } },
        { tag: 'rect', attrs: { x: 13.5, y: 5, width: 4, height: 14, rx: themeId === 'pixel' ? 0 : 1.5, fill: 'currentColor' } },
      ],
    };
  }

  if (kind === 'play') {
    return {
      viewBox: '0 0 24 24',
      elements: [
        { tag: 'polygon', attrs: { points: '7,4.5 19.5,12 7,19.5', fill: 'currentColor' } },
      ],
    };
  }

  if (kind === 'restart') {
    return {
      viewBox: '0 0 24 24',
      elements: [
        {
          tag: 'path',
          attrs: {
            d: 'M4 12a8 8 0 1 0 2.3-5.6L4 8.7M4 4v4.7h4.7',
            fill: 'none',
            stroke: 'currentColor',
            'stroke-width': 2.2,
            'stroke-linecap': 'round',
            'stroke-linejoin': 'round',
          },
        },
      ],
    };
  }

  if (kind === 'menu') {
    return {
      viewBox: '0 0 24 24',
      elements: [
        {
          tag: 'path',
          attrs: {
            d: 'M4 10.5L12 4l8 6.5V20a1 1 0 0 1-1 1h-4.5v-5.5h-5V21H5a1 1 0 0 1-1-1v-9.5z',
            fill: 'currentColor',
          },
        },
      ],
    };
  }

  if (kind === 'timer') {
    return {
      viewBox: '0 0 24 24',
      elements: [
        { tag: 'circle', attrs: { cx: 12, cy: 13, r: 7.5, fill: 'none', stroke: 'currentColor', 'stroke-width': 2.2 } },
        { tag: 'path', attrs: { d: 'M12 9v4l2.8 1.8M9.5 3h5', fill: 'none', stroke: 'currentColor', 'stroke-width': 2.2, 'stroke-linecap': 'round' } },
      ],
    };
  }

  if (kind === 'victory') {
    return {
      viewBox: '0 0 24 24',
      elements: [
        {
          tag: 'path',
          attrs: {
            d: 'M7 4h10v5a5 5 0 0 1-10 0V4z',
            fill: '#FACC15',
            stroke: '#FEF08A',
            'stroke-width': 1.4,
          },
        },
        { tag: 'path', attrs: { d: 'M7 6H4.5a2 2 0 0 0 0 4H7M17 6h2.5a2 2 0 0 1 0 4H17', fill: 'none', stroke: '#FACC15', 'stroke-width': 1.8 } },
        { tag: 'path', attrs: { d: 'M12 14v4M8.5 20h7', stroke: '#FDE047', 'stroke-width': 2.2, 'stroke-linecap': 'round' } },
      ],
    };
  }

  // defeat
  return {
    viewBox: '0 0 24 24',
    elements: [
      {
        tag: 'circle',
        attrs: { cx: 12, cy: 12, r: 9, fill: 'rgba(248, 113, 113, 0.2)', stroke: '#F87171', 'stroke-width': 2 },
      },
      {
        tag: 'path',
        attrs: { d: 'M12 7.5v5.5M12 16.3h.01', stroke: '#FCA5A5', 'stroke-width': 2.4, 'stroke-linecap': 'round' },
      },
    ],
  };
}

export function svgSpecToHtml(spec: SvgIconSpec, className = '', sizePx?: number): string {
  const sizeAttr = sizePx ? ` width="${sizePx}" height="${sizePx}"` : '';
  const clsAttr = className ? ` class="${className}"` : '';
  const body = spec.elements
    .map((el) => {
      const attrs = Object.entries(el.attrs)
        .map(([k, v]) => `${k}="${String(v)}"`)
        .join(' ');
      return `<${el.tag} ${attrs} />`;
    })
    .join('');
  return `<svg viewBox="${spec.viewBox}"${sizeAttr}${clsAttr} aria-hidden="true">${body}</svg>`;
}

export function buildGameUiCss(rawConfig?: Partial<GameUiConfig> | null): string {
  const cfg = normalizeGameUiConfig(rawConfig);
  const t = resolveGameUiTokens(cfg);
  const hudScale = cfg.hudScale;
  const iconScale = cfg.iconScale;

  const adventurePattern =
    cfg.themeId === 'adventure'
      ? 'background-image: repeating-linear-gradient(90deg, rgba(255,255,255,0.03) 0px, rgba(255,255,255,0.03) 2px, transparent 2px, transparent 14px);'
      : cfg.themeId === 'cyber'
        ? 'background-image: linear-gradient(135deg, rgba(34,211,238,0.08) 0%, transparent 45%);'
        : cfg.themeId === 'fantasy'
          ? 'background-image: radial-gradient(circle at 20% 20%, rgba(168,85,247,0.22), transparent 60%);'
          : cfg.themeId === 'cute'
            ? 'background-image: linear-gradient(180deg, rgba(255,255,255,0.55) 0%, rgba(255,255,255,0) 52%);'
            : '';

  const hudPanelBorder =
    cfg.themeId === 'minimal'
      ? '1px solid var(--rgs-border)'
      : cfg.themeId === 'pixel'
        ? '2px solid var(--rgs-border)'
        : cfg.themeId === 'cute'
          ? `1.5px solid ${hexToRgba(cfg.accentColor, 0.45)}`
          : '1.5px solid var(--rgs-border)';

  const hudPanelShadow =
    cfg.panelShape === 'pixel' || cfg.themeId === 'pixel'
      ? `0 3px 0 ${mixHexColors(cfg.primaryColor, '#000000', 0.5)}, 0 0 0 2px ${t.borderColor}`
      : t.isLightPanel
        ? '0 2px 10px rgba(15, 23, 42, 0.14)'
        : '0 4px 14px rgba(2, 6, 23, 0.30)';

  return `
.rgs-ui-root {
  --rgs-panel-bg: ${t.panelBg};
  --rgs-panel-deep: ${t.panelBgDeep};
  --rgs-text: ${t.panelText};
  --rgs-muted: ${t.panelMuted};
  --rgs-accent: ${t.accentColor};
  --rgs-accent-text: ${t.accentText};
  --rgs-accent-soft: ${t.accentSoft};
  --rgs-border: ${t.borderColor};
  --rgs-border-soft: ${t.secondaryBorder};
  --rgs-radius: ${t.radiusPx};
  --rgs-clip: ${t.clipPathCss};
  --rgs-shadow: ${t.panelShadowCss};
  --rgs-hud-shadow: ${hudPanelShadow};
  --rgs-btn-shadow: ${t.buttonShadowCss};
  --rgs-hud-scale: ${hudScale};
  --rgs-icon-scale: ${iconScale};
  --rgs-font: ${t.preset.fontFamilyCss};
  --rgs-display-font: ${t.preset.displayFontCss};
  --rgs-backdrop: ${t.overlayBackdrop};
  font-family: var(--rgs-font);
  color: var(--rgs-text);
  font-variant-numeric: tabular-nums;
}

.rgs-hud-wrap {
  position: absolute;
  top: 0;
  left: 0;
  width: calc(100% / var(--rgs-hud-scale));
  height: calc(100% / var(--rgs-hud-scale));
  transform: scale(var(--rgs-hud-scale));
  transform-origin: top left;
  padding: 10px 12px;
  pointer-events: none;
  display: flex;
  flex-direction: column;
  justify-content: flex-start;
  gap: 6px;
  z-index: 12;
  box-sizing: border-box;
}

.rgs-hud-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: nowrap;
  gap: 6px;
  width: 100%;
}

.rgs-hud-wrap[data-layout="top-bar"] .rgs-hud-row {
  background: var(--rgs-panel-bg);
  ${adventurePattern}
  border: ${hudPanelBorder};
  border-radius: var(--rgs-radius);
  clip-path: var(--rgs-clip);
  box-shadow: var(--rgs-hud-shadow);
  padding: 4px 10px;
  align-items: center;
}

.rgs-hud-wrap[data-layout="top-bar"] .rgs-panel,
.rgs-hud-wrap[data-layout="top-bar"] .rgs-hud-group {
  background: transparent;
  border-color: transparent;
  box-shadow: none;
  clip-path: none;
  filter: none;
  padding: 2px 6px;
  min-height: 30px;
}

.rgs-hud-cluster {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: nowrap;
  min-width: 0;
  flex-shrink: 1;
}

.rgs-hud-cluster-left { justify-content: flex-start; flex: 0 1 auto; }
.rgs-hud-cluster-center { justify-content: center; flex: 0 0 auto; }
.rgs-hud-cluster-right { justify-content: flex-end; margin-left: auto; flex: 0 0 auto; }

.rgs-panel {
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: 36px;
  padding: 4px 9px;
  box-sizing: border-box;
  background: var(--rgs-panel-bg);
  ${adventurePattern}
  color: var(--rgs-text);
  border: ${hudPanelBorder};
  border-radius: var(--rgs-radius);
  clip-path: var(--rgs-clip);
  box-shadow: var(--rgs-hud-shadow);
  ${cfg.panelShape === 'chamfer' ? `filter: drop-shadow(0 3px 8px rgba(2, 6, 23, 0.35)) drop-shadow(0 0 6px ${hexToRgba(cfg.accentColor, 0.22)});` : ''}
  backdrop-filter: ${cfg.themeId === 'minimal' || cfg.themeId === 'cyber' || t.isLightPanel ? 'blur(8px)' : 'none'};
  pointer-events: auto;
  transition: transform 0.16s ease, box-shadow 0.16s ease, border-color 0.16s ease;
}

.rgs-hud-group {
  gap: 0;
  padding: 4px 10px;
}

.rgs-hud-group-item {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  white-space: nowrap;
}

.rgs-hud-divider {
  width: 1px;
  height: 20px;
  background: var(--rgs-border-soft);
  margin: 0 9px;
  flex-shrink: 0;
}

.rgs-panel-goal {
  max-width: 230px;
  gap: 6px;
}

.rgs-panel-goal.is-done {
  border-color: #22C55E;
  animation: rgsGoalComplete 0.45s cubic-bezier(0.22, 1, 0.36, 1);
}

.rgs-ui-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: calc(18px * var(--rgs-icon-scale));
  height: calc(18px * var(--rgs-icon-scale));
  flex-shrink: 0;
}

.rgs-ui-icon svg {
  width: 100%;
  height: 100%;
  display: block;
}

.rgs-hearts-list {
  display: inline-flex;
  align-items: center;
  gap: 3px;
}

.rgs-heart-slot {
  display: inline-flex;
  width: calc(17px * var(--rgs-icon-scale));
  height: calc(17px * var(--rgs-icon-scale));
  transition: transform 0.2s ease, opacity 0.2s ease;
}

.rgs-heart-slot.is-empty {
  opacity: 0.46;
  transform: scale(0.88);
}

.rgs-heart-slot.is-lost {
  animation: rgsHeartLose 0.42s ease;
}

.rgs-heart-slot.is-healed {
  animation: rgsHeartHeal 0.42s ease;
}

.rgs-hp-bar-track {
  width: 84px;
  height: 10px;
  background: var(--rgs-panel-deep);
  border: 1.5px solid var(--rgs-border-soft);
  border-radius: ${cfg.panelShape === 'pixel' ? '0px' : '999px'};
  overflow: hidden;
  padding: 1px;
}

.rgs-hp-bar-fill {
  height: 100%;
  border-radius: ${cfg.panelShape === 'pixel' ? '0px' : '999px'};
  background: linear-gradient(90deg, ${t.heartFill}, var(--rgs-accent));
  transition: width 0.25s cubic-bezier(0.22, 1, 0.36, 1);
}

.rgs-coin-spin {
  transform-style: preserve-3d;
  animation: rgsCoinSpin 2.8s linear infinite;
  filter: drop-shadow(0 0 4px rgba(250, 204, 21, 0.45));
}

.rgs-coin-pop {
  animation: rgsCoinPop 0.38s cubic-bezier(0.22, 1, 0.36, 1);
}

.rgs-score-pop {
  animation: rgsScoreBump 0.3s cubic-bezier(0.22, 1, 0.36, 1);
}

.rgs-metric-col {
  display: flex;
  flex-direction: column;
  line-height: 1.08;
  min-width: 0;
}

.rgs-metric-label {
  font-size: 9px;
  font-weight: 700;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: var(--rgs-muted);
  white-space: nowrap;
}

.rgs-metric-val {
  font-size: 14.5px;
  font-weight: 800;
  font-family: var(--rgs-display-font);
  color: var(--rgs-text);
  white-space: nowrap;
}

.rgs-goal-text {
  font-size: 11.5px;
  font-weight: 800;
  color: var(--rgs-text);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  max-width: 175px;
}

.rgs-goal-track {
  width: 100%;
  min-width: 72px;
  height: 5px;
  margin-top: 2px;
  background: var(--rgs-panel-deep);
  border-radius: ${cfg.panelShape === 'pixel' ? '0px' : '999px'};
  overflow: hidden;
}

.rgs-goal-fill {
  height: 100%;
  background: var(--rgs-accent);
  transition: width 0.22s ease;
}

.rgs-pause-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  min-width: 34px;
  min-height: 36px;
  padding: 5px 10px;
  background: var(--rgs-accent);
  color: var(--rgs-accent-text);
  border: 1.5px solid rgba(255,255,255,0.28);
  border-radius: var(--rgs-radius);
  clip-path: var(--rgs-clip);
  box-shadow: var(--rgs-hud-shadow);
  font-family: var(--rgs-display-font);
  font-size: 11.5px;
  font-weight: 800;
  white-space: nowrap;
  cursor: pointer;
  pointer-events: auto;
  transition: transform 0.14s ease, filter 0.14s ease;
}

.rgs-pause-btn:hover { filter: brightness(1.06); transform: translateY(-1px); }
.rgs-pause-btn:active { transform: translateY(2px); }

.rgs-boss-bar {
  position: absolute;
  bottom: 10px;
  left: 50%;
  transform: translateX(-50%);
  width: 300px;
  min-width: 240px;
  max-width: 360px;
  flex-direction: column;
  align-items: stretch;
  gap: 3px;
  padding: 5px 11px;
  min-height: 0;
  border-color: rgba(239, 68, 68, 0.78);
  pointer-events: none;
  z-index: 12;
}

.rgs-toast-banner {
  align-self: center;
  padding: 4px 12px;
  min-height: 0;
  font-size: 11.5px;
  font-weight: 800;
  border-color: var(--rgs-accent);
  animation: rgsOverlayIn 0.2s ease;
}

.rgs-level-prog-wrap {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 58px;
}

.rgs-level-name {
  font-size: 10.5px;
  font-weight: 800;
  white-space: nowrap;
  max-width: 110px;
  overflow: hidden;
  text-overflow: ellipsis;
}

/* Overlays (Pause / Victory / Defeat) */
.rgs-overlay-backdrop {
  position: absolute;
  inset: 0;
  z-index: 24;
  background: var(--rgs-backdrop);
  backdrop-filter: blur(4px);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 14px;
  animation: rgsOverlayIn 0.2s ease-out;
}

.rgs-overlay-card {
  position: relative;
  width: 100%;
  max-width: 490px;
  max-height: 100%;
  overflow-y: auto;
  background: var(--rgs-panel-bg);
  ${adventurePattern}
  color: var(--rgs-text);
  border: 2.5px solid var(--rgs-border);
  border-radius: ${cfg.panelShape === 'pill' ? '28px' : cfg.panelShape === 'pixel' ? '0px' : cfg.panelShape === 'sharp' ? '8px' : '20px'};
  clip-path: ${cfg.panelShape === 'chamfer' ? 'polygon(16px 0, calc(100% - 16px) 0, 100% 16px, 100% calc(100% - 16px), calc(100% - 16px) 100%, 16px 100%, 0 calc(100% - 16px), 0 16px)' : 'none'};
  box-shadow: var(--rgs-shadow);
  ${cfg.panelShape === 'chamfer' ? `filter: drop-shadow(0 12px 24px rgba(2, 6, 23, 0.55)) drop-shadow(0 0 12px ${hexToRgba(cfg.accentColor, 0.3)});` : ''}
  padding: 16px 22px;
  text-align: center;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
}

.rgs-overlay-emblem {
  width: 46px;
  height: 46px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: ${cfg.panelShape === 'pixel' ? '0px' : '14px'};
  background: var(--rgs-accent-soft);
  border: 2px solid var(--rgs-border);
  flex-shrink: 0;
}

.rgs-overlay-emblem.is-victory {
  animation: rgsVictoryFloat 2.2s ease-in-out infinite;
}

.rgs-overlay-title {
  margin: 0;
  font-family: var(--rgs-display-font);
  font-size: 22px;
  font-weight: 900;
  line-height: 1.15;
  color: var(--rgs-text);
}

.rgs-overlay-sub {
  margin: 0;
  font-size: 12.5px;
  font-weight: 600;
  color: var(--rgs-muted);
  line-height: 1.35;
}

.rgs-stats-grid {
  width: 100%;
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}

.rgs-stat-box {
  background: var(--rgs-panel-deep);
  border: 1.5px solid var(--rgs-border-soft);
  border-radius: ${cfg.panelShape === 'pixel' ? '0px' : '12px'};
  padding: 9px 12px;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
}

.rgs-bonus-list {
  width: 100%;
  background: var(--rgs-panel-deep);
  border: 1px solid var(--rgs-border-soft);
  border-radius: ${cfg.panelShape === 'pixel' ? '0px' : '12px'};
  padding: 8px 12px;
  text-align: left;
  font-size: 12px;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.rgs-overlay-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: 8px;
  width: 100%;
  margin-top: 2px;
}

.rgs-btn-primary {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
  min-height: 42px;
  padding: 9px 18px;
  background: var(--rgs-accent);
  color: var(--rgs-accent-text);
  border: 2px solid rgba(255,255,255,0.28);
  border-radius: var(--rgs-radius);
  clip-path: var(--rgs-clip);
  box-shadow: var(--rgs-btn-shadow);
  font-family: var(--rgs-display-font);
  font-size: 13.5px;
  font-weight: 800;
  cursor: pointer;
  transition: transform 0.14s ease, filter 0.14s ease;
}

.rgs-btn-primary:hover { filter: brightness(1.06); transform: translateY(-1px); }
.rgs-btn-primary:active { transform: translateY(2px); }

.rgs-btn-secondary {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
  min-height: 42px;
  padding: 9px 15px;
  background: var(--rgs-panel-deep);
  color: var(--rgs-text);
  border: 1.5px solid var(--rgs-border-soft);
  border-radius: var(--rgs-radius);
  clip-path: var(--rgs-clip);
  font-family: var(--rgs-display-font);
  font-size: 13px;
  font-weight: 800;
  cursor: pointer;
  transition: transform 0.14s ease, border-color 0.14s ease;
}

.rgs-btn-secondary:hover { border-color: var(--rgs-accent); transform: translateY(-1px); }
.rgs-btn-secondary:active { transform: translateY(2px); }

@keyframes rgsCoinSpin {
  0% { transform: rotateY(0deg); }
  100% { transform: rotateY(360deg); }
}

@keyframes rgsCoinPop {
  0% { transform: scale(1); }
  40% { transform: scale(1.26); }
  100% { transform: scale(1); }
}

@keyframes rgsScoreBump {
  0% { transform: scale(1); }
  45% { transform: scale(1.16); color: var(--rgs-accent); }
  100% { transform: scale(1); }
}

@keyframes rgsHeartLose {
  0% { transform: scale(1); }
  25% { transform: scale(1.2) translateX(-3px); }
  55% { transform: scale(0.84) translateX(3px); }
  100% { transform: scale(0.88) translateX(0); }
}

@keyframes rgsHeartHeal {
  0% { transform: scale(0.85); }
  50% { transform: scale(1.25); }
  100% { transform: scale(1); }
}

@keyframes rgsGoalComplete {
  0% { transform: scale(1); }
  50% { transform: scale(1.05); }
  100% { transform: scale(1); }
}

@keyframes rgsOverlayIn {
  from { opacity: 0; transform: scale(0.96); }
  to { opacity: 1; transform: scale(1); }
}

@keyframes rgsVictoryFloat {
  0%, 100% { transform: translateY(0) scale(1); }
  50% { transform: translateY(-4px) scale(1.04); }
}

@media (prefers-reduced-motion: reduce) {
  .rgs-coin-spin,
  .rgs-overlay-emblem.is-victory,
  .rgs-coin-pop,
  .rgs-heart-slot.is-lost,
  .rgs-heart-slot.is-healed,
  .rgs-score-pop {
    animation: none !important;
  }
}
`;
}
