import type {
  GameIntroPanelContrast,
  GameIntroPanelPosition,
  GameIntroStoryThemeId,
  GameUiConfig,
  GameUiThemeId,
  ThemeId,
} from '../types/project';
import {
  getContrastTextColor,
  hexToRgba,
  isLightHex,
  mixHexColors,
  normalizeGameUiConfig,
  resolveGameUiTokens,
} from './gameUiThemes';

export interface GameIntroThemePreset {
  id: GameIntroStoryThemeId;
  label: string;
  moodLabel: string;
  previewBgCss: string;
  previewBorderCss: string;
  previewAccentColor: string;
  previewTextColor: string;
}

export const GAME_INTRO_THEME_PRESETS: GameIntroThemePreset[] = [
  {
    id: 'storybook',
    label: 'Книжная хроника',
    moodLabel: 'Книжный шрифт, двойная рамка, линии страниц и виньетки',
    previewBgCss: 'linear-gradient(145deg, #4A2D18 0%, #26160B 100%)',
    previewBorderCss: '2px solid #F3C54A',
    previewAccentColor: '#F3C54A',
    previewTextColor: '#FFF7E6',
  },
  {
    id: 'magic',
    label: 'Звёздный свиток',
    moodLabel: 'Плавные края, звёздный узор, мягкое свечение и искры',
    previewBgCss: 'linear-gradient(135deg, #25174A 0%, #3E2278 100%)',
    previewBorderCss: '1.5px solid #38BDF8',
    previewAccentColor: '#38BDF8',
    previewTextColor: '#F5F0FF',
  },
  {
    id: 'cartoon',
    label: 'Комикс-табличка',
    moodLabel: 'Округлые углы, диагональные полосы-блики и объёмная тень',
    previewBgCss: 'linear-gradient(160deg, #FFF5F8 0%, #FFE4EE 100%)',
    previewBorderCss: '3px solid #4A1D3D',
    previewAccentColor: '#FF5C93',
    previewTextColor: '#4A1D3D',
  },
  {
    id: 'scifi',
    label: 'Гранёная рамка',
    moodLabel: 'Скошенные углы, координатная сетка и техно-типографика',
    previewBgCss: 'linear-gradient(150deg, #0B1829 0%, #102B47 100%)',
    previewBorderCss: '1.5px solid #22D3EE',
    previewAccentColor: '#22D3EE',
    previewTextColor: '#E6FAFF',
  },
  {
    id: 'mystery',
    label: 'Карта экспедиции',
    moodLabel: 'Чёткая рамка, боковая полоса, точечная карта и компас',
    previewBgCss: 'linear-gradient(180deg, #131F2B 0%, #0D1821 100%)',
    previewBorderCss: '1.5px solid #20B5A7',
    previewAccentColor: '#20B5A7',
    previewTextColor: '#F1F7F6',
  },
  {
    id: 'retro',
    label: 'Пиксельная плашка',
    moodLabel: 'Пиксельные углы, сканлайны, аркадный шрифт и чёткая тень',
    previewBgCss: 'linear-gradient(180deg, #1B1F38 0%, #111428 100%)',
    previewBorderCss: '3px solid #FFD541',
    previewAccentColor: '#FFD541',
    previewTextColor: '#FFFDF2',
  },
];

export function resolveDefaultIntroStoryTheme(uiThemeId?: GameUiThemeId): GameIntroStoryThemeId {
  switch (uiThemeId) {
    case 'pixel':
      return 'retro';
    case 'fantasy':
      return 'magic';
    case 'cyber':
      return 'scifi';
    case 'cute':
      return 'cartoon';
    case 'minimal':
      return 'mystery';
    case 'adventure':
    default:
      return 'storybook';
  }
}

export interface GameIntroVisualStyle {
  storyThemeId: GameIntroStoryThemeId;
  uiThemeId: GameUiThemeId;
  uiThemeName: string;
  isLightUi: boolean;
  worldThemeId: ThemeId;
  panelContrast: GameIntroPanelContrast;
  panelPosition: GameIntroPanelPosition;
  decorationKind: GameIntroStoryThemeId;
  fontFamilyCss: string;
  displayFontCss: string;
  titleLetterSpacingCss: string;
  titleFontStyleCss: 'normal' | 'italic';
  eyebrowLetterSpacingCss: string;
  eyebrowTextTransformCss: 'none' | 'uppercase';
  scrimGradientCss: string;
  panelBgCss: string;
  panelPatternCss: string;
  panelPatternSizeCss: string;
  panelBorderCss: string;
  panelLeftBorderCss?: string;
  panelInnerBorderCss: string;
  panelRadiusCss: string;
  panelClipPathCss: string;
  panelShadowCss: string;
  hasLeftSpineAccent: boolean;
  eyebrowColor: string;
  eyebrowBgCss: string;
  eyebrowBorderCss: string;
  titleColor: string;
  textColor: string;
  accentColor: string;
  ctaBgCss: string;
  ctaFgColor: string;
  ctaBorderCss: string;
  ctaShadowCss: string;
  ctaRadiusCss: string;
  skipBgCss: string;
  skipFgColor: string;
  skipBorderCss: string;
  moteColor: string;
  dividerCss: string;
}

function getWorldTint(worldThemeId: ThemeId): {
  topRgba: string;
  midRgba: string;
  bottomRgba: string;
  mote: string;
} {
  switch (worldThemeId) {
    case 'desert':
      return {
        topRgba: 'rgba(28, 16, 8, 0.08)',
        midRgba: 'rgba(28, 16, 8, 0.24)',
        bottomRgba: 'rgba(16, 9, 5, 0.84)',
        mote: 'rgba(253, 211, 112, 0.55)',
      };
    case 'ice':
      return {
        topRgba: 'rgba(9, 22, 38, 0.08)',
        midRgba: 'rgba(9, 22, 38, 0.24)',
        bottomRgba: 'rgba(6, 14, 26, 0.84)',
        mote: 'rgba(147, 229, 255, 0.6)',
      };
    case 'space':
      return {
        topRgba: 'rgba(8, 10, 28, 0.10)',
        midRgba: 'rgba(10, 12, 32, 0.28)',
        bottomRgba: 'rgba(5, 6, 20, 0.86)',
        mote: 'rgba(167, 139, 250, 0.6)',
      };
    case 'cyber':
      return {
        topRgba: 'rgba(6, 14, 28, 0.10)',
        midRgba: 'rgba(6, 14, 28, 0.28)',
        bottomRgba: 'rgba(4, 9, 20, 0.86)',
        mote: 'rgba(34, 211, 238, 0.6)',
      };
    case 'underwater':
      return {
        topRgba: 'rgba(6, 24, 36, 0.08)',
        midRgba: 'rgba(6, 24, 36, 0.24)',
        bottomRgba: 'rgba(4, 15, 24, 0.84)',
        mote: 'rgba(103, 232, 249, 0.55)',
      };
    case 'clouds':
      return {
        topRgba: 'rgba(18, 26, 46, 0.06)',
        midRgba: 'rgba(18, 26, 46, 0.22)',
        bottomRgba: 'rgba(12, 18, 34, 0.82)',
        mote: 'rgba(253, 230, 138, 0.58)',
      };
    default:
      return {
        topRgba: 'rgba(10, 24, 22, 0.08)',
        midRgba: 'rgba(10, 24, 22, 0.24)',
        bottomRgba: 'rgba(6, 15, 15, 0.84)',
        mote: 'rgba(122, 228, 217, 0.55)',
      };
  }
}

function getAlphaByContrast(contrast: GameIntroPanelContrast): number {
  if (contrast === 'soft') return 0.72;
  if (contrast === 'strong') return 0.96;
  return 0.88;
}

export function normalizeIntroContrast(raw?: GameIntroPanelContrast): 'medium' | 'strong' {
  return raw === 'strong' ? 'strong' : 'medium';
}

export function resolveGameIntroVisualStyle(
  uiConfig?: Partial<GameUiConfig>,
  worldThemeId: ThemeId = 'forest',
  panelContrast: GameIntroPanelContrast = 'medium',
  storyThemeId?: GameIntroStoryThemeId,
  panelPosition: GameIntroPanelPosition = 'center',
): GameIntroVisualStyle {
  const cfg = normalizeGameUiConfig(uiConfig, worldThemeId);
  const tokens = resolveGameUiTokens(cfg);
  const uiThemeId = cfg.themeId;
  const light = tokens.isLightPanel;
  const primary = cfg.primaryColor;
  const accent = cfg.accentColor;
  const alpha = getAlphaByContrast(panelContrast);

  const resolvedThemeId: GameIntroStoryThemeId =
    storyThemeId && GAME_INTRO_THEME_PRESETS.some((t) => t.id === storyThemeId)
      ? storyThemeId
      : resolveDefaultIntroStoryTheme(uiThemeId);
  const resolvedPosition: GameIntroPanelPosition = panelPosition === 'left' ? 'left' : 'center';

  const worldTint = getWorldTint(worldThemeId);
  const midStop = panelContrast === 'strong' ? '38%' : panelContrast === 'soft' ? '52%' : '44%';
  const scrimGradientCss =
    resolvedPosition === 'left'
      ? `linear-gradient(90deg, ${worldTint.bottomRgba} 0%, ${worldTint.midRgba} 56%, ${worldTint.topRgba} 100%)`
      : `linear-gradient(180deg, ${worldTint.topRgba} 0%, ${worldTint.midRgba} ${midStop}, ${worldTint.bottomRgba} 100%)`;

  // Guaranteed readable text & secondary colors synced to the active UI palette
  const titleColor = light ? tokens.panelText : uiThemeId === 'adventure' ? '#FFF9EC' : '#FFFFFF';
  const textColor = light
    ? mixHexColors(tokens.panelText, primary, 0.14)
    : mixHexColors(tokens.panelText, '#E2E8F0', 0.12);
  const readableAccentForText = light
    ? isLightHex(accent)
      ? mixHexColors(accent, tokens.panelText, 0.45)
      : accent
    : !isLightHex(accent)
      ? mixHexColors(accent, '#FFFFFF', 0.42)
      : accent;
  const readableAccentBorder = light && isLightHex(accent) ? mixHexColors(accent, tokens.panelText, 0.35) : accent;

  const ctaFgColor = getContrastTextColor(
    accent,
    uiThemeId === 'adventure' ? '#2A180B' : '#111827',
  );
  const darkAnchor = mixHexColors(primary, '#040711', 0.58);
  const comicOutline = light
    ? tokens.panelText
    : mixHexColors(accent, '#FFFFFF', 0.25);

  const patternSoftColor = light ? hexToRgba(readableAccentBorder, 0.11) : hexToRgba(accent, 0.11);
  const patternSubtleLine = light ? hexToRgba(tokens.panelText, 0.055) : 'rgba(255, 255, 255, 0.055)';

  const skipBgCss = light ? 'rgba(255, 255, 255, 0.78)' : 'rgba(255, 255, 255, 0.10)';
  const skipFgColor = light ? tokens.panelText : '#F1F5F9';
  const skipBorderCss = light
    ? `1.5px solid ${hexToRgba(tokens.panelText, 0.24)}`
    : '1px solid rgba(255, 255, 255, 0.26)';

  const baseCommon = {
    uiThemeId,
    uiThemeName: tokens.preset.name,
    isLightUi: light,
    worldThemeId,
    panelContrast,
    panelPosition: resolvedPosition,
    scrimGradientCss,
    titleColor,
    textColor,
    accentColor: readableAccentBorder,
    eyebrowColor: readableAccentForText,
    eyebrowBgCss: hexToRgba(accent, light ? 0.14 : 0.16),
    eyebrowBorderCss: `1px solid ${hexToRgba(readableAccentBorder, 0.4)}`,
    ctaFgColor,
    skipBgCss,
    skipFgColor,
    skipBorderCss,
    moteColor: light ? accent : worldTint.mote,
  };

  if (resolvedThemeId === 'storybook') {
    const startCol = mixHexColors(primary, accent, light ? 0.10 : 0.08);
    const endCol = light ? mixHexColors(primary, '#F5E6D0', 0.25) : mixHexColors(primary, '#140B06', 0.34);
    const ctaEnd = mixHexColors(accent, light ? '#C2410C' : '#0F172A', 0.18);
    return {
      ...baseCommon,
      storyThemeId: 'storybook',
      decorationKind: 'storybook',
      fontFamilyCss: '"Onest", "Manrope", system-ui, sans-serif',
      displayFontCss: 'Georgia, "Times New Roman", "Onest", serif',
      titleLetterSpacingCss: '-0.01em',
      titleFontStyleCss: 'normal',
      eyebrowLetterSpacingCss: '0.04em',
      eyebrowTextTransformCss: 'none',
      panelBgCss: `linear-gradient(145deg, ${hexToRgba(startCol, alpha)} 0%, ${hexToRgba(endCol, alpha)} 100%)`,
      panelPatternCss: `repeating-linear-gradient(180deg, transparent 0 13px, ${patternSubtleLine} 13px 14px)`,
      panelPatternSizeCss: 'auto',
      panelBorderCss: `2px solid ${hexToRgba(readableAccentBorder, 0.85)}`,
      panelInnerBorderCss: `1px solid ${hexToRgba(readableAccentBorder, 0.35)}`,
      panelRadiusCss: '18px',
      panelClipPathCss: 'none',
      panelShadowCss: light
        ? `0 18px 40px ${hexToRgba(tokens.panelText, 0.18)}, inset 0 0 0 4px ${hexToRgba(accent, 0.10)}`
        : `0 22px 48px rgba(8, 5, 3, 0.58), inset 0 0 0 4px ${hexToRgba(accent, 0.12)}`,
      hasLeftSpineAccent: true,
      ctaBgCss: `linear-gradient(135deg, ${accent} 0%, ${ctaEnd} 100%)`,
      ctaBorderCss: `1px solid ${hexToRgba('#FFFFFF', 0.45)}`,
      ctaShadowCss: `0 8px 20px ${hexToRgba(accent, 0.34)}`,
      ctaRadiusCss: '12px',
      dividerCss: `linear-gradient(90deg, ${readableAccentBorder} 0%, ${hexToRgba(readableAccentBorder, 0.25)} 70%, transparent 100%)`,
    };
  }

  if (resolvedThemeId === 'magic') {
    const startCol = mixHexColors(primary, '#FFFFFF', light ? 0.22 : 0.04);
    const endCol = mixHexColors(primary, accent, light ? 0.18 : 0.22);
    const ctaEnd = mixHexColors(accent, '#38BDF8', 0.38);
    return {
      ...baseCommon,
      storyThemeId: 'magic',
      decorationKind: 'magic',
      fontFamilyCss: '"Onest", "Nunito", system-ui, sans-serif',
      displayFontCss: '"Nunito", "Rubik", system-ui, sans-serif',
      titleLetterSpacingCss: '0em',
      titleFontStyleCss: 'normal',
      eyebrowLetterSpacingCss: '0.07em',
      eyebrowTextTransformCss: 'none',
      panelBgCss: `linear-gradient(135deg, ${hexToRgba(startCol, alpha)} 0%, ${hexToRgba(endCol, alpha)} 100%)`,
      panelPatternCss: `radial-gradient(circle at 6px 6px, ${hexToRgba(readableAccentBorder, light ? 0.16 : 0.18)} 1.2px, transparent 1.4px), radial-gradient(circle at 18px 18px, ${patternSubtleLine} 1px, transparent 1.2px)`,
      panelPatternSizeCss: '24px 24px',
      panelBorderCss: `1.5px solid ${hexToRgba(readableAccentBorder, 0.72)}`,
      panelInnerBorderCss: `1px solid ${hexToRgba(light ? accent : '#FFFFFF', 0.22)}`,
      panelRadiusCss: '26px',
      panelClipPathCss: 'none',
      panelShadowCss: light
        ? `0 20px 44px ${hexToRgba(accent, 0.20)}, inset 0 1px 0 rgba(255,255,255,0.65)`
        : `0 22px 50px rgba(6, 4, 20, 0.65), 0 0 28px ${hexToRgba(accent, 0.26)}, inset 0 1px 0 rgba(255,255,255,0.18)`,
      hasLeftSpineAccent: false,
      ctaBgCss: `linear-gradient(135deg, ${accent} 0%, ${ctaEnd} 100%)`,
      ctaBorderCss: `1px solid ${hexToRgba('#FFFFFF', 0.38)}`,
      ctaShadowCss: `0 10px 24px ${hexToRgba(accent, 0.36)}`,
      ctaRadiusCss: '999px',
      dividerCss: `linear-gradient(90deg, ${readableAccentBorder} 0%, ${hexToRgba(ctaEnd, 0.65)} 55%, transparent 100%)`,
    };
  }

  if (resolvedThemeId === 'cartoon') {
    const startCol = mixHexColors(primary, '#FFFFFF', light ? 0.45 : 0.12);
    const endCol = mixHexColors(primary, accent, light ? 0.12 : 0.16);
    const ctaEnd = mixHexColors(accent, '#FFFFFF', 0.16);
    const comicShadow = light ? mixHexColors(tokens.panelText, accent, 0.18) : darkAnchor;
    return {
      ...baseCommon,
      storyThemeId: 'cartoon',
      decorationKind: 'cartoon',
      fontFamilyCss: '"Nunito", "Rubik", system-ui, sans-serif',
      displayFontCss: '"Rubik", "Nunito", system-ui, sans-serif',
      titleLetterSpacingCss: '-0.02em',
      titleFontStyleCss: 'normal',
      eyebrowLetterSpacingCss: '0.03em',
      eyebrowTextTransformCss: 'none',
      panelBgCss: `linear-gradient(160deg, ${hexToRgba(startCol, alpha)} 0%, ${hexToRgba(endCol, alpha)} 100%)`,
      panelPatternCss: `repeating-linear-gradient(-45deg, transparent 0 10px, ${patternSoftColor} 10px 15px)`,
      panelPatternSizeCss: 'auto',
      panelBorderCss: `3px solid ${comicOutline}`,
      panelInnerBorderCss: `2px dashed ${hexToRgba(readableAccentBorder, 0.42)}`,
      panelRadiusCss: '28px',
      panelClipPathCss: 'none',
      panelShadowCss: `0 7px 0 ${comicShadow}, 0 20px 42px rgba(10, 14, 22, 0.38)`,
      hasLeftSpineAccent: false,
      ctaBgCss: `linear-gradient(180deg, ${ctaEnd} 0%, ${accent} 100%)`,
      ctaBorderCss: `2.5px solid ${comicOutline}`,
      ctaShadowCss: `0 4px 0 ${comicShadow}`,
      ctaRadiusCss: '16px',
      skipBorderCss: `2px solid ${comicOutline}`,
      dividerCss: `repeating-linear-gradient(90deg, ${readableAccentBorder} 0 12px, transparent 12px 17px)`,
    };
  }

  if (resolvedThemeId === 'scifi') {
    const startCol = mixHexColors(primary, '#040B16', light ? 0.04 : 0.24);
    const endCol = mixHexColors(primary, accent, light ? 0.15 : 0.18);
    const ctaEnd = mixHexColors(accent, '#0284C7', 0.32);
    return {
      ...baseCommon,
      storyThemeId: 'scifi',
      decorationKind: 'scifi',
      fontFamilyCss: '"Manrope", "Onest", system-ui, sans-serif',
      displayFontCss: '"Manrope", "JetBrains Mono", system-ui, sans-serif',
      titleLetterSpacingCss: '0.01em',
      titleFontStyleCss: 'normal',
      eyebrowLetterSpacingCss: '0.11em',
      eyebrowTextTransformCss: 'uppercase',
      panelBgCss: `linear-gradient(150deg, ${hexToRgba(startCol, alpha)} 0%, ${hexToRgba(endCol, alpha)} 100%)`,
      panelPatternCss: `linear-gradient(90deg, ${patternSubtleLine} 1px, transparent 1px), linear-gradient(0deg, ${patternSubtleLine} 1px, transparent 1px)`,
      panelPatternSizeCss: '20px 20px',
      panelBorderCss: `1.5px solid ${readableAccentBorder}`,
      panelInnerBorderCss: `1px solid ${hexToRgba(readableAccentBorder, 0.24)}`,
      panelRadiusCss: '2px',
      panelClipPathCss:
        'polygon(16px 0, calc(100% - 16px) 0, 100% 16px, 100% calc(100% - 16px), calc(100% - 16px) 100%, 16px 100%, 0 calc(100% - 16px), 0 16px)',
      panelShadowCss: `inset 0 0 24px ${hexToRgba(accent, 0.14)}`,
      hasLeftSpineAccent: false,
      ctaBgCss: `linear-gradient(135deg, ${accent} 0%, ${ctaEnd} 100%)`,
      ctaBorderCss: `1px solid ${hexToRgba('#FFFFFF', 0.55)}`,
      ctaShadowCss: `0 0 18px ${hexToRgba(accent, 0.36)}`,
      ctaRadiusCss: '6px',
      dividerCss: `linear-gradient(90deg, ${readableAccentBorder} 0%, ${readableAccentBorder} 36%, transparent 36%, ${hexToRgba(readableAccentBorder, 0.45)} 40%, ${hexToRgba(readableAccentBorder, 0.45)} 65%, transparent 100%)`,
    };
  }

  if (resolvedThemeId === 'retro') {
    const startCol = mixHexColors(primary, '#070A18', light ? 0.03 : 0.26);
    const endCol = mixHexColors(primary, accent, light ? 0.08 : 0.09);
    const pixelShadow = light ? mixHexColors(tokens.panelText, accent, 0.2) : darkAnchor;
    return {
      ...baseCommon,
      storyThemeId: 'retro',
      decorationKind: 'retro',
      fontFamilyCss: '"JetBrains Mono", "Rubik", monospace',
      displayFontCss: '"JetBrains Mono", "Rubik", monospace',
      titleLetterSpacingCss: '0.02em',
      titleFontStyleCss: 'normal',
      eyebrowLetterSpacingCss: '0.08em',
      eyebrowTextTransformCss: 'uppercase',
      panelBgCss: `linear-gradient(180deg, ${hexToRgba(startCol, alpha)} 0%, ${hexToRgba(endCol, alpha)} 100%)`,
      panelPatternCss: `repeating-linear-gradient(0deg, transparent 0 3px, ${patternSubtleLine} 3px 4px)`,
      panelPatternSizeCss: 'auto',
      panelBorderCss: `3px solid ${readableAccentBorder}`,
      panelInnerBorderCss: `1px solid ${hexToRgba(light ? tokens.panelText : '#FFFFFF', 0.2)}`,
      panelRadiusCss: '2px',
      panelClipPathCss: 'none',
      panelShadowCss: `0 0 0 2px ${pixelShadow}, 0 7px 0 ${pixelShadow}`,
      hasLeftSpineAccent: false,
      ctaBgCss: accent,
      ctaBorderCss: `2px solid ${light ? tokens.panelText : '#FFF8DC'}`,
      ctaShadowCss: `0 4px 0 ${mixHexColors(accent, '#000000', 0.45)}`,
      ctaRadiusCss: '2px',
      skipBorderCss: `2px solid ${hexToRgba(light ? tokens.panelText : '#FFFFFF', 0.35)}`,
      dividerCss: `repeating-linear-gradient(90deg, ${readableAccentBorder} 0 8px, transparent 8px 11px)`,
    };
  }

  // 'mystery' (Карта экспедиции — architectural crisp frame with left border spine & dot map)
  const startCol = mixHexColors(primary, accent, light ? 0.06 : 0.05);
  const endCol = light ? mixHexColors(primary, '#CBD5E1', 0.22) : mixHexColors(primary, '#071117', 0.32);
  const ctaEnd = mixHexColors(accent, '#0F172A', 0.22);
  return {
    ...baseCommon,
    storyThemeId: 'mystery',
    decorationKind: 'mystery',
    fontFamilyCss: tokens.preset.fontFamilyCss,
    displayFontCss: tokens.preset.displayFontCss,
    titleLetterSpacingCss: '-0.01em',
    titleFontStyleCss: 'normal',
    eyebrowLetterSpacingCss: '0.07em',
    eyebrowTextTransformCss: 'uppercase',
    panelBgCss: `linear-gradient(180deg, ${hexToRgba(startCol, alpha)} 0%, ${hexToRgba(endCol, alpha)} 100%)`,
    panelPatternCss: `radial-gradient(${hexToRgba(readableAccentBorder, light ? 0.18 : 0.16)} 1px, transparent 1px)`,
    panelPatternSizeCss: '16px 16px',
    panelBorderCss: `1.5px solid ${hexToRgba(readableAccentBorder, 0.55)}`,
    panelLeftBorderCss: `5px solid ${readableAccentBorder}`,
    panelInnerBorderCss: `1px solid ${hexToRgba(light ? tokens.panelText : '#FFFFFF', 0.14)}`,
    panelRadiusCss: '10px',
    panelClipPathCss: 'none',
    panelShadowCss: light
      ? `0 18px 40px ${hexToRgba(tokens.panelText, 0.16)}, inset 0 1px 0 rgba(255,255,255,0.6)`
      : '0 22px 48px rgba(0, 0, 0, 0.54), inset 0 1px 0 rgba(255,255,255,0.12)',
    hasLeftSpineAccent: false,
    ctaBgCss: `linear-gradient(135deg, ${accent} 0%, ${ctaEnd} 100%)`,
    ctaBorderCss: `1px solid ${hexToRgba('#FFFFFF', 0.4)}`,
    ctaShadowCss: `0 10px 24px ${hexToRgba(accent, 0.30)}`,
    ctaRadiusCss: '8px',
    dividerCss: `linear-gradient(90deg, ${readableAccentBorder} 0%, ${hexToRgba(readableAccentBorder, 0.28)} 65%, transparent 100%)`,
  };
}
