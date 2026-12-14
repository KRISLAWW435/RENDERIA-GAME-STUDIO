import type {
  GameIntroPanelContrast,
  GameUiConfig,
  GameUiThemeId,
  ThemeId,
} from '../types/project';
import { GAME_UI_THEMES } from './gameUiThemes';

export interface GameIntroVisualStyle {
  uiThemeId: GameUiThemeId;
  worldThemeId: ThemeId;
  panelContrast: GameIntroPanelContrast;
  fontFamilyCss: string;
  displayFontCss: string;
  scrimGradientCss: string;
  panelBgCss: string;
  panelBorderCss: string;
  panelRadiusCss: string;
  panelShadowCss: string;
  eyebrowColor: string;
  eyebrowBgCss: string;
  eyebrowBorderCss: string;
  titleColor: string;
  textColor: string;
  ctaBgCss: string;
  ctaFgColor: string;
  ctaBorderCss: string;
  ctaShadowCss: string;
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
      // forest / custom
      return {
        topRgba: 'rgba(10, 24, 22, 0.08)',
        midRgba: 'rgba(10, 24, 22, 0.24)',
        bottomRgba: 'rgba(6, 15, 15, 0.84)',
        mote: 'rgba(122, 228, 217, 0.55)',
      };
  }
}

function adjustPanelAlpha(rgbaColor: string, contrast: GameIntroPanelContrast): string {
  const alphaByContrast: Record<GameIntroPanelContrast, number> = {
    soft: 0.72,
    medium: 0.88,
    strong: 0.96,
  };
  const nextAlpha = alphaByContrast[contrast];
  return rgbaColor.replace(/,\s*0?\.\d+\)$/, `, ${nextAlpha.toFixed(2)})`);
}

export function resolveGameIntroVisualStyle(
  uiConfig?: Partial<GameUiConfig>,
  worldThemeId: ThemeId = 'forest',
  panelContrast: GameIntroPanelContrast = 'medium',
): GameIntroVisualStyle {
  const uiThemeId: GameUiThemeId = uiConfig?.themeId || 'adventure';
  const preset = GAME_UI_THEMES.find((t) => t.id === uiThemeId) ?? GAME_UI_THEMES[0];
  const worldTint = getWorldTint(worldThemeId);
  const midStop = panelContrast === 'strong' ? '38%' : panelContrast === 'soft' ? '52%' : '44%';
  const scrimGradientCss = `linear-gradient(180deg, ${worldTint.topRgba} 0%, ${worldTint.midRgba} ${midStop}, ${worldTint.bottomRgba} 100%)`;

  if (uiThemeId === 'pixel') {
    const accent = uiConfig?.accentColor || '#FFD541';
    return {
      uiThemeId,
      worldThemeId,
      panelContrast,
      fontFamilyCss: preset.fontFamilyCss,
      displayFontCss: preset.displayFontCss,
      scrimGradientCss,
      panelBgCss: adjustPanelAlpha('rgba(19, 23, 44, 0.92)', panelContrast),
      panelBorderCss: `3px solid ${accent}`,
      panelRadiusCss: '6px',
      panelShadowCss: `0 0 0 3px #0B0E1D, 0 18px 40px rgba(0, 0, 0, 0.55)`,
      eyebrowColor: accent,
      eyebrowBgCss: 'rgba(255, 213, 65, 0.14)',
      eyebrowBorderCss: `1px solid ${accent}66`,
      titleColor: '#FFFDF2',
      textColor: '#D9E2FF',
      ctaBgCss: accent,
      ctaFgColor: '#151932',
      ctaBorderCss: '2px solid #FFF7CC',
      ctaShadowCss: '0 4px 0 #9A7408',
      skipBgCss: 'rgba(255, 255, 255, 0.1)',
      skipFgColor: '#E2E8F0',
      skipBorderCss: '2px solid rgba(255, 255, 255, 0.28)',
      moteColor: accent,
      dividerCss: `linear-gradient(90deg, ${accent} 0%, transparent 100%)`,
    };
  }

  if (uiThemeId === 'fantasy') {
    const accent = uiConfig?.accentColor || '#38BDF8';
    return {
      uiThemeId,
      worldThemeId,
      panelContrast,
      fontFamilyCss: preset.fontFamilyCss,
      displayFontCss: preset.displayFontCss,
      scrimGradientCss,
      panelBgCss: adjustPanelAlpha('rgba(28, 17, 56, 0.88)', panelContrast),
      panelBorderCss: `1.5px solid rgba(192, 132, 252, 0.55)`,
      panelRadiusCss: '22px',
      panelShadowCss: '0 22px 48px rgba(10, 6, 26, 0.62), inset 0 1px 0 rgba(255,255,255,0.18)',
      eyebrowColor: '#FDE68A',
      eyebrowBgCss: 'rgba(168, 85, 247, 0.22)',
      eyebrowBorderCss: '1px solid rgba(216, 180, 254, 0.42)',
      titleColor: '#FFFFFF',
      textColor: '#ECE6FF',
      ctaBgCss: `linear-gradient(135deg, ${accent} 0%, #8B5CF6 100%)`,
      ctaFgColor: '#FFFFFF',
      ctaBorderCss: '1px solid rgba(255, 255, 255, 0.35)',
      ctaShadowCss: '0 10px 24px rgba(56, 189, 248, 0.28)',
      skipBgCss: 'rgba(255, 255, 255, 0.1)',
      skipFgColor: '#E9D5FF',
      skipBorderCss: '1px solid rgba(216, 180, 254, 0.3)',
      moteColor: '#A855F7',
      dividerCss: 'linear-gradient(90deg, #FDE68A 0%, #38BDF8 55%, transparent 100%)',
    };
  }

  if (uiThemeId === 'cyber') {
    const accent = uiConfig?.accentColor || '#22D3EE';
    return {
      uiThemeId,
      worldThemeId,
      panelContrast,
      fontFamilyCss: preset.fontFamilyCss,
      displayFontCss: preset.displayFontCss,
      scrimGradientCss,
      panelBgCss: adjustPanelAlpha('rgba(8, 19, 34, 0.90)', panelContrast),
      panelBorderCss: `1.5px solid ${accent}99`,
      panelRadiusCss: '14px',
      panelShadowCss: `0 0 28px ${accent}2E, 0 20px 44px rgba(0, 0, 0, 0.58)`,
      eyebrowColor: accent,
      eyebrowBgCss: 'rgba(34, 211, 238, 0.12)',
      eyebrowBorderCss: `1px solid ${accent}55`,
      titleColor: '#F0FDFA',
      textColor: '#CBE7F5',
      ctaBgCss: accent,
      ctaFgColor: '#061523',
      ctaBorderCss: '1px solid #A5F3FC',
      ctaShadowCss: `0 0 20px ${accent}55`,
      skipBgCss: 'rgba(15, 36, 58, 0.85)',
      skipFgColor: '#BAE6FD',
      skipBorderCss: '1px solid rgba(56, 189, 248, 0.35)',
      moteColor: accent,
      dividerCss: `linear-gradient(90deg, ${accent} 0%, transparent 100%)`,
    };
  }

  if (uiThemeId === 'cute') {
    const accent = uiConfig?.accentColor || '#FF5C93';
    return {
      uiThemeId,
      worldThemeId,
      panelContrast,
      fontFamilyCss: preset.fontFamilyCss,
      displayFontCss: preset.displayFontCss,
      scrimGradientCss,
      panelBgCss: adjustPanelAlpha('rgba(255, 248, 251, 0.95)', panelContrast === 'soft' ? 'medium' : panelContrast),
      panelBorderCss: `2px solid ${accent}66`,
      panelRadiusCss: '26px',
      panelShadowCss: '0 22px 46px rgba(42, 14, 30, 0.42)',
      eyebrowColor: '#BE185D',
      eyebrowBgCss: 'rgba(255, 92, 147, 0.12)',
      eyebrowBorderCss: '1px solid rgba(255, 92, 147, 0.3)',
      titleColor: '#3B1829',
      textColor: '#5B3146',
      ctaBgCss: `linear-gradient(135deg, ${accent} 0%, #FB7185 100%)`,
      ctaFgColor: '#FFFFFF',
      ctaBorderCss: '1px solid rgba(255, 255, 255, 0.4)',
      ctaShadowCss: '0 8px 20px rgba(255, 92, 147, 0.32)',
      skipBgCss: '#FFFFFF',
      skipFgColor: '#6B3F56',
      skipBorderCss: '1px solid rgba(219, 39, 119, 0.25)',
      moteColor: '#FBBF24',
      dividerCss: `linear-gradient(90deg, ${accent} 0%, #FBBF24 65%, transparent 100%)`,
    };
  }

  if (uiThemeId === 'minimal') {
    const accent = uiConfig?.accentColor || '#20B5A7';
    return {
      uiThemeId,
      worldThemeId,
      panelContrast,
      fontFamilyCss: preset.fontFamilyCss,
      displayFontCss: preset.displayFontCss,
      scrimGradientCss,
      panelBgCss: adjustPanelAlpha('rgba(15, 24, 34, 0.86)', panelContrast),
      panelBorderCss: '1px solid rgba(255, 255, 255, 0.18)',
      panelRadiusCss: '20px',
      panelShadowCss: '0 20px 44px rgba(0, 0, 0, 0.45)',
      eyebrowColor: '#7AE4D9',
      eyebrowBgCss: 'rgba(32, 181, 167, 0.14)',
      eyebrowBorderCss: '1px solid rgba(122, 228, 217, 0.3)',
      titleColor: '#FFFFFF',
      textColor: '#DDE9EE',
      ctaBgCss: accent,
      ctaFgColor: '#FFFFFF',
      ctaBorderCss: '1px solid rgba(255, 255, 255, 0.22)',
      ctaShadowCss: '0 8px 20px rgba(32, 181, 167, 0.28)',
      skipBgCss: 'rgba(255, 255, 255, 0.08)',
      skipFgColor: '#E2EDF0',
      skipBorderCss: '1px solid rgba(255, 255, 255, 0.22)',
      moteColor: worldTint.mote,
      dividerCss: `linear-gradient(90deg, ${accent} 0%, transparent 100%)`,
    };
  }

  // adventure (default)
  const accent = uiConfig?.accentColor || '#F3C54A';
  return {
    uiThemeId,
    worldThemeId,
    panelContrast,
    fontFamilyCss: preset.fontFamilyCss,
    displayFontCss: preset.displayFontCss,
    scrimGradientCss,
    panelBgCss: adjustPanelAlpha('rgba(21, 31, 28, 0.88)', panelContrast),
    panelBorderCss: `1.5px solid ${accent}66`,
    panelRadiusCss: '22px',
    panelShadowCss: '0 22px 48px rgba(0, 0, 0, 0.52), inset 0 1px 0 rgba(255,255,255,0.12)',
    eyebrowColor: accent,
    eyebrowBgCss: 'rgba(243, 197, 74, 0.14)',
    eyebrowBorderCss: `1px solid ${accent}4D`,
    titleColor: '#FFFDF7',
    textColor: '#E5EFEA',
    ctaBgCss: 'linear-gradient(135deg, #20B5A7 0%, #168E86 100%)',
    ctaFgColor: '#FFFFFF',
    ctaBorderCss: '1px solid rgba(122, 228, 217, 0.45)',
    ctaShadowCss: '0 10px 24px rgba(32, 181, 167, 0.30)',
    skipBgCss: 'rgba(255, 255, 255, 0.10)',
    skipFgColor: '#E5EFEA',
    skipBorderCss: '1px solid rgba(255, 255, 255, 0.24)',
    moteColor: worldTint.mote,
    dividerCss: `linear-gradient(90deg, ${accent} 0%, #20B5A7 60%, transparent 100%)`,
  };
}
