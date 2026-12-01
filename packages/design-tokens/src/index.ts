export interface WellnessColorPalette {
  bgCanvas: string;
  bgSurface: string;
  bgSurfaceAlt: string;
  borderSubtle: string;
  borderStrong: string;
  brandPrimary: string;
  brandPrimaryHover: string;
  brandSage: string;
  brandSageSoft: string;
  accentTerracotta: string;
  accentTerracottaText: string;
  accentTerracottaSoft: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  semanticSuccess: string;
  semanticWarning: string;
  semanticDanger: string;
  semanticHydration: string;
}

export const lightColors: WellnessColorPalette = {
  bgCanvas: '#F8F7F1',
  bgSurface: '#FFFFFF',
  bgSurfaceAlt: '#F1EFE6',
  borderSubtle: '#E4E1D6',
  borderStrong: '#C9C4B5',
  brandPrimary: '#174D3B',
  brandPrimaryHover: '#113B2D',
  brandSage: '#A7BDA8',
  brandSageSoft: '#EBF2EC',
  accentTerracotta: '#D88B69',
  accentTerracottaText: '#9E4F2E',
  accentTerracottaSoft: '#FBF1EC',
  textPrimary: '#252D29',
  textSecondary: '#4D5952',
  textMuted: '#69756E',
  semanticSuccess: '#1F6E4E',
  semanticWarning: '#A65F1E',
  semanticDanger: '#B43C3C',
  semanticHydration: '#1B6B82',
};

export const darkColors: WellnessColorPalette = {
  bgCanvas: '#101714',
  bgSurface: '#17211D',
  bgSurfaceAlt: '#1F2C27',
  borderSubtle: '#2B3B34',
  borderStrong: '#3C5248',
  brandPrimary: '#4E9F80',
  brandPrimaryHover: '#60B393',
  brandSage: '#84A98C',
  brandSageSoft: '#1B2D25',
  accentTerracotta: '#E09A7A',
  accentTerracottaText: '#F0B69C',
  accentTerracottaSoft: '#2E2019',
  textPrimary: '#F2F4F0',
  textSecondary: '#B8C2BC',
  textMuted: '#8D9B93',
  semanticSuccess: '#52B788',
  semanticWarning: '#E5A952',
  semanticDanger: '#E07A7A',
  semanticHydration: '#5CB8D1',
};

export const typography = {
  fontFamily: {
    display: 'Plus Jakarta Sans',
    sans: 'Inter',
    mono: 'JetBrains Mono',
  },
  scale: {
    display: { sizePx: 28, lineHeightPx: 34, weight: 700 },
    h1: { sizePx: 22, lineHeightPx: 28, weight: 600 },
    h2: { sizePx: 18, lineHeightPx: 24, weight: 600 },
    h3: { sizePx: 16, lineHeightPx: 22, weight: 600 },
    body: { sizePx: 16, lineHeightPx: 24, weight: 400 },
    label: { sizePx: 13, lineHeightPx: 18, weight: 600 },
    caption: { sizePx: 12, lineHeightPx: 16, weight: 500 },
  },
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  '2xl': 24,
  '3xl': 32,
  '4xl': 40,
  '5xl': 48,
} as const;

export const radii = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  full: 9999,
} as const;

export const breakpoints = {
  mobileMax: 639,
  tabletMin: 640,
  desktopMin: 1024,
  wideMax: 1280,
} as const;

export const touchTargets = {
  webMinPx: 44,
  iosMinPt: 44,
  androidMinDp: 48,
} as const;

export const wellnessTheme = {
  light: lightColors,
  dark: darkColors,
  typography,
  spacing,
  radii,
  breakpoints,
  touchTargets,
} as const;
