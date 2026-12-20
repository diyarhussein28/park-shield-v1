import { TAB_BAR_SPACE } from '@/components/tab-bar';
import { useFocusEffect, useRouter } from 'expo-router';
import { Fragment, useCallback, useState, type ReactNode } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AlertCard, isToday } from '@/components/alert-card';
import { HistoryList } from '@/components/history-list';
import { Collapsible } from '@/components/list';
import { LockedTab } from '@/components/no-plan';
import { isOpen } from '@/components/open-alert-card';
import { PushOffBanner } from '@/components/push-warning';
import { Banner, EmptyState, P } from '@/components/ui';
import { useAlerts } from '@/lib/alerts-store';
import { t } from '@/lib/i18n';
import { usePlanState } from '@/lib/plan-state';
import type { AlertListItem } from '@/lib/types';
import { HEADING_FONT, space, touch, type as typeScale, useTheme } from '@/theme/tokens';

type Filter = 'open' | 'all';

/** The hairline between rows of a group (canvas `.row + .row`). */
const SEPARATOR = 'rgba(255,255,255,0.07)';

/**
 * „Offen · 1“ / „Alle (90 Tage)“ (frame 4.5): the canvas' glass segmented control, the chosen segment
 * a lighter glass. A radio group for screen readers, each segment ≥ 48 pt.
 */
function FilterSwitch({
  value,
  openCount,
  onChange,
}: {
  value: Filter;
  openCount: number;
  onChange: (v: Filter) => void;
}) {
  const c = useTheme();
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={t('alertsShow')}
      style={[s.seg, { backgroundColor: c.glass, borderColor: c.glassBorder }]}
    >
      {(['open', 'all'] as const).map((v) => {
        const on = v === value;
        const label =
          v === 'open' ? t('alertsFilterOpen', { count: openCount }) : t('alertsFilterAll');
        return (
          <Pressable
            key={v}
            testID={`filter-${v}`}
            accessibilityRole="radio"
            accessibilityLabel={label}
            accessibilityState={{ checked: on }}
            onPress={() => onChange(v)}
            style={[s.segment, on && { backgroundColor: 'rgba(255,255,255,0.12)' }]}
          >
            <Text
              style={[
                typeScale.label,
                { color: on ? c.fg : c.muted, textAlign: 'center', fontWeight: '600' },
              ]}
            >
              {label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** One group („Heute“ / „Früher“): its small caps header and the rows in one glass list. */
function Group({
  testID,
  title,
  items,
  render,
}: {
  testID: string;
  title: string;
  items: AlertListItem[];
  render: (a: AlertListItem) => ReactNode;
}) {
  const c = useTheme();
  return (
    <View testID={testID} style={s.group}>
      <Text accessibilityRole="header" style={[s.sec, { color: c.muted }]}>
        {title}
      </Text>
      <View style={[s.list, { backgroundColor: c.glass, borderColor: c.glassBorder }]}>
        {items.map((a, i) => (
          <Fragment key={a.id}>
            {i > 0 && <View style={[s.separator, { backgroundColor: SEPARATOR }]} />}
            {render(a)}
          </Fragment>
        ))}
      </View>
    </View>
  );
}

/**
 * Warnungen (redesign 2027, frame 4.5): the filter „Offen · N“ / „Alle (90 Tage)“ and the alerts in
 * two groups, „Heute“ and „Früher“, open ones first inside each group. Under „Alle“ the 90-day
 * history with delivery details, muted alerts and reports stays one tap away. The tab carries the
 * badge of unopened alerts.
 */
export default function Alerts() {
  const c = useTheme();
  const router = useRouter();
  const { data, error, reload, senderChanged, open } = useAlerts();
  const [filter, setFilter] = useState<Filter>('all');
  const [refreshing, setRefreshing] = useState(false);
  // An account that never had a plan has no alerts yet: a locked tab instead (design 2026-12-15 §A2).
  const { noPlanYet } = usePlanState();
  // Fresh state (block status, seen, badge) every time the tab comes into view.
  useFocusEffect(
    useCallback(() => {
      void reload();
    }, [reload]),
  );
  // Open alerts first; the sort is stable, so each group stays newest first.
  const rank = (a: AlertListItem) => (isOpen(a) ? 0 : 1);
  const alerts = data?.alerts ?? [];
  const shown = filter === 'open' ? alerts.filter(isOpen) : alerts;
  const today = shown.filter((a) => isToday(a.createdAt)).sort((a, b) => rank(a) - rank(b));
  const earlier = shown.filter((a) => !isToday(a.createdAt)).sort((a, b) => rank(a) - rank(b));
  const row = (a: AlertListItem) => (
    <AlertCard
      alert={a}
      onPress={() => router.push({ pathname: '/alerts/[id]', params: { id: a.id } })}
      onSenderChanged={(blocked, until) => senderChanged(a.id, blocked, until)}
    />
  );

  return (
    <SafeAreaView
      style={[s.flex, { backgroundColor: c.bg }]}
      edges={['top', 'left', 'right', 'bottom']}
    >
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={s.body}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={async () => {
              setRefreshing(true);
              await reload();
              setRefreshing(false);
            }}
          />
        }
      >
        <Text accessibilityRole="header" style={[s.title, { color: c.fg }]}>
          {t('alertsTitle')}
        </Text>
        {noPlanYet ? (
          <LockedTab text={t('lockedAlertsText')} testID="locked-alerts" />
        ) : (
          <>
            <PushOffBanner pushReady={data?.pushReady} onChanged={reload} />
            <FilterSwitch value={filter} openCount={open} onChange={setFilter} />
            {error && <Banner tone="err">{t('offline')}</Banner>}
            {today.length > 0 && (
              <Group testID="alerts-today" title={t('alertsToday')} items={today} render={row} />
            )}
            {earlier.length > 0 && (
              <Group
                testID="alerts-earlier"
                title={t('alertsEarlier')}
                items={earlier}
                render={row}
              />
            )}
            {data && alerts.length === 0 && (
              <EmptyState
                illustration="empty-alerts"
                title={t('emptyAlertsTitle')}
                text={t('emptyAlertsText')}
                action={{
                  label: t('emptyAlertsAction'),
                  onPress: () => router.navigate('/fahrzeuge'),
                }}
              />
            )}
            {data && alerts.length > 0 && shown.length === 0 && <P muted>{t('alertsNoneOpen')}</P>}
            {/* The 90-day history (delivery per channel, muted alerts, reports with a reason). */}
            {filter === 'all' && (
              <Collapsible title={t('alertsHistory')} testID="alerts-history">
                <HistoryList />
              </Collapsible>
            )}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  flex: { flex: 1 },
  body: { padding: space.lg, gap: space.lg, paddingBottom: TAB_BAR_SPACE },
  title: { fontFamily: HEADING_FONT, fontSize: 34, lineHeight: 41, paddingTop: space.sm },
  seg: { flexDirection: 'row', borderRadius: 16, borderWidth: 1, padding: 4, gap: 4 },
  segment: {
    flex: 1,
    minHeight: touch.min,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: space.sm,
  },
  group: { gap: 10 },
  sec: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '700',
    letterSpacing: 1.4,
    textTransform: 'uppercase',
    marginHorizontal: space.xs,
  },
  list: { borderRadius: 22, borderWidth: 1, overflow: 'hidden' },
  separator: { height: 1 },
});
