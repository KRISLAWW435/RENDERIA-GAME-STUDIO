import {
  JETBRAINS_CYR_700,
  JETBRAINS_LAT_700,
  MANROPE_CYR_800,
  MANROPE_LAT_800,
  NUNITO_CYR_900,
  NUNITO_LAT_900,
  ONEST_CYR_400,
  ONEST_CYR_700,
  ONEST_CYR_800,
  ONEST_LAT_400,
  ONEST_LAT_700,
  ONEST_LAT_800,
  RUBIK_CYR_800,
  RUBIK_LAT_800,
} from './offlineFontData';

function face(family: string, weight: number, woff2Base64: string, unicodeRange: string): string {
  return `@font-face { font-family: '${family}'; font-style: normal; font-weight: ${weight}; font-display: swap; src: url('data:font/woff2;base64,${woff2Base64}') format('woff2'); unicode-range: ${unicodeRange}; }`;
}

const CYR = 'U+0301, U+0400-045F, U+0490-0491, U+04B0-04B1, U+2116';
const LAT = 'U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+2000-206F, U+2074, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD';

export const OFFLINE_EXPORT_FONT_CSS = [
  face('Onest', 400, ONEST_CYR_400, CYR),
  face('Onest', 400, ONEST_LAT_400, LAT),
  face('Onest', 700, ONEST_CYR_700, CYR),
  face('Onest', 700, ONEST_LAT_700, LAT),
  face('Onest', 800, ONEST_CYR_800, CYR),
  face('Onest', 800, ONEST_LAT_800, LAT),
  face('Rubik', 800, RUBIK_CYR_800, CYR),
  face('Rubik', 800, RUBIK_LAT_800, LAT),
  face('Nunito', 900, NUNITO_CYR_900, CYR),
  face('Nunito', 900, NUNITO_LAT_900, LAT),
  face('Manrope', 800, MANROPE_CYR_800, CYR),
  face('Manrope', 800, MANROPE_LAT_800, LAT),
  face('JetBrains Mono', 700, JETBRAINS_CYR_700, CYR),
  face('JetBrains Mono', 700, JETBRAINS_LAT_700, LAT),
].join('\n');
