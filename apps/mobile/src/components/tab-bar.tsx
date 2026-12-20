import { Pressable, StyleSheet, Text, View } from 'react-native';
import { t, type Key } from '@/lib/i18n';
import { type as typeScale, useTheme } from '@/theme/tokens';
import { Icon, type IconName } from './icons';

/** The four tabs (owner decision 2026-11-20), in order: route name → label and icon. */
export const TABS: Record<string, { label: Key; icon: IconName }> = {
  index: { label: 'tabHome', icon: 'home' },
  alerts: { label: 'tabAlerts', icon: 'bell' },
  fahrzeuge: { label: 'tabVehicles', icon: 'car' },
  konto: { label: 'tabAccount', icon: 'user' },
};

/** Bar height, its minimum distance from the screen bottom, and the gap kept above it (`ps.css` `.tabbar`). */
const BAR_HEIGHT = 70;
const BAR_MARGIN = 22;
const CONTENT_GAP = 16;
/**
 * Bottom content padding of a tab screen. Its scroll view runs to the screen edge and the bottom inset
 * is added to the content (`scrollEndPadding` in ui.tsx), so `inset + TAB_BAR_SPACE` is the space under
 * the last row.
 */
export const TAB_BAR_SPACE = BAR_HEIGHT + BAR_MARGIN + CONTENT_GAP;
/** Distance of the bar's lower edge from the screen bottom. */
export const barBottom = (inset: number) => Math.max(inset, BAR_MARGIN);
/** Distance of the bar's upper edge from the screen bottom. */
export const barTop = (inset: number) => barBottom(inset) + BAR_HEIGHT;
/** Free space between the last scrolled row and the bar's upper edge. */
export const contentClearance = (inset: number) => inset + TAB_BAR_SPACE - barTop(inset);
const ACTIVE_TINT = 'rgba(96,165,250,0.16)';

/** What expo-router 58 hands a custom tab bar (only the parts this bar uses). */
export interface BrandTabBarProps {
  state: { index: number; routes: { key: string; name: string }[] };
  emitter: {
    emit: (e: { type: 'tabPress'; target: string; canPreventDefault: true }) => {
      defaultPrevented: boolean;
    };
  };
  navigateToTab: (routeKey: string) => void;
  insets: { bottom: number };
  /** Badge counts by route name, e.g. open alerts on `index`. */
  badges?: Record<string, number>;
}

/**
 * The branded bottom tab bar: website icons and colours, labels on one line even at large text sizes,
 * a badge for open alerts. It floats above the content (absolute, 70 pt high, radius 35), clear of the bottom safe area.
 */
export function BrandTabBar({ state, emitter, navigateToTab, insets, badges }: BrandTabBarProps) {
  const c = useTheme();
  return (
    <View
      accessibilityRole="tablist"
      style={[
        s.bar,
        // Solid-ish navy instead of the design's backdrop blur (no blur library in the app).
        { backgroundColor: 'rgba(15,23,42,0.96)', bottom: barBottom(insets.bottom) },
      ]}
    >
      {state.routes.map((route, i) => {
        const tab = TABS[route.name];
        if (!tab) return null;
        const focused = i === state.index;
        const label = t(tab.label);
        const count = badges?.[route.name] ?? 0;
        const badge = count > 99 ? '99+' : count > 0 ? String(count) : null;
        const color = focused ? '#dbeafe' : '#a5b4c8';
        return (
          <Pressable
            key={route.key}
            accessibilityRole="tab"
            accessibilityLabel={badge ? `${label}, ${badge}` : label}
            accessibilityState={{ selected: focused }}
            onPress={() => {
              const e = emitter.emit({
                type: 'tabPress',
                target: route.key,
                canPreventDefault: true,
              });
              if (!focused && !e.defaultPrevented) navigateToTab(route.key);
            }}
            style={({ pressed }) => [
              s.tab,
              focused && { backgroundColor: ACTIVE_TINT },
              { opacity: pressed ? 0.85 : 1 },
            ]}
          >
            <View>
              <Icon name={tab.icon} size={22} color={color} />
              {badge && (
                <View testID="tab-badge" style={[s.badge, { backgroundColor: c.highlightYellow }]}>
                  <Text maxFontSizeMultiplier={1.4} style={[s.badgeText, { color: '#422006' }]}>
                    {badge}
                  </Text>
                </View>
              )}
            </View>
            <Text
              numberOfLines={1}
              adjustsFontSizeToFit
              // Like the system tab bar: labels grow a little with Dynamic Type, then shrink to fit.
              maxFontSizeMultiplier={1.4}
              minimumFontScale={0.7}
              style={[typeScale.caption, { color, fontWeight: focused ? '800' : '600' }]}
            >
              {label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const s = StyleSheet.create({
  bar: {
    position: 'absolute',
    left: 14,
    right: 14,
    height: BAR_HEIGHT,
    borderRadius: 35,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 6,
    shadowColor: '#000',
    shadowOpacity: 0.5,
    shadowRadius: 22,
    shadowOffset: { width: 0, height: 14 },
    elevation: 12,
  },
  tab: {
    flex: 1,
    height: 58,
    borderRadius: 29,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  badge: {
    position: 'absolute',
    top: -6,
    left: 12,
    minWidth: 20,
    minHeight: 20,
    borderRadius: 10,
    paddingHorizontal: 5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: { fontSize: 11, fontWeight: '800' },
});
