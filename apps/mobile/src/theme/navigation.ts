import type { Theme } from './tokens';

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
