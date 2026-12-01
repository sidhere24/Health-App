import {
  darkColors,
  lightColors,
  radii,
  spacing,
  touchTargets,
  typography,
} from '../../../../packages/design-tokens/src/index.ts';

export type MobileColorScheme = 'light' | 'dark';

export function getMobileTheme(scheme: MobileColorScheme) {
  return {
    scheme,
    colors: scheme === 'dark' ? darkColors : lightColors,
    radii,
    spacing,
    touchTargets,
    typography,
  };
}
