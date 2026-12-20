import { DefaultTheme, type Theme as NavigationTheme } from 'expo-router';
import type { Theme } from './tokens';

/**
 * The navigation theme: the library's default with our navy as the background and the card colour. The
 * native stack paints its container (what shows behind a screen while it slides, e.g. at the rounded
 * corners of iOS's transition) in the theme's background, which was the light default: white corners
 * flashed during every push and pop (owner's recording 2026-12-20). Only the two colours change; `dark`
 * stays as before, so the native header and its back button keep today's look. The native window
 * colour behind everything is set in the native build (not by JavaScript).
 */
export const navTheme = (c: Theme): NavigationTheme => ({
  ...DefaultTheme,
  colors: { ...DefaultTheme.colors, background: c.bg, card: c.bg },
});

/**
 * Header and scene colours for every navigator (root stack and tabs), from the tokens, so screens
 * pushed above the tabs follow dark mode too instead of the navigation library's light default.
 */
export const stackOptions = (c: Theme) => ({
  headerStyle: { backgroundColor: c.bg },
  headerTintColor: c.primary,
  headerTitleStyle: { color: c.fg },
  headerShadowVisible: false,
  contentStyle: { backgroundColor: c.bg },
});

/**
 * A screen without a way back (pay first: „Konto sichern“ while the purchase has no verified e-mail): no
 * back arrow, no swipe back, an empty title. Used by the root stack and by the screen itself.
 */
export const NO_WAY_BACK = {
  title: '',
  headerBackVisible: false,
  headerLeft: () => null,
  gestureEnabled: false,
};
