import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { LogoMark, Wordmark } from '@/components/icons';
import { Button, Card, P, Screen, Title } from '@/components/ui';
import { getAdChoice, peekAdChoice, setAdChoice, type AdChoice } from '@/lib/ad-measurement';
import { WEBSITE_URL } from '@/lib/config';
import { t, type Key } from '@/lib/i18n';
import { openInBrowser } from '@/lib/portal';

const NOW: Record<AdChoice | 'none', Key> = {
  granted: 'measureNowGranted',
  denied: 'measureNowDenied',
  none: 'measureNowNone',
};

/**
 * Opt-in ad measurement on iOS (design 2026-12-19 §5.2). The routing gate opens it once on the first
 * launch of a fresh install, before the welcome slides; „Datenschutz-Einstellungen“ (welcome slides,
 * sign-in) and Konto → Daten open it later with `from`. Both answers look and weigh the same; nothing is
 * pre-selected and nothing is measured until „Zustimmen“.
 */
export default function Measure() {
  const router = useRouter();
  const { from } = useLocalSearchParams<{ from?: string }>();
  const [current, setCurrent] = useState(peekAdChoice());
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void getAdChoice().then(setCurrent);
  }, []);

  const choose = async (c: AdChoice) => {
    setBusy(true);
    await setAdChoice(c);
    setCurrent(c);
    if (from) router.back();
    else router.replace('/willkommen');
  };

  return (
    <Screen>
      <View testID="measure-logo" style={s.brand}>
        <LogoMark size={30} />
        <Wordmark size={20} />
      </View>
      <Title highlight={t('measureTitleHl')}>{t('measureTitle')}</Title>
      <Card>
        <P>{t('measureText')}</P>
      </Card>
      {from && current !== null && <P muted>{t(NOW[current ?? 'none'])}</P>}
      {/* Equal buttons, stacked full width (never truncate at large text): same style, neither pre-selected. */}
      <View testID="measure-choices" style={s.choices}>
        <View style={s.choice}>
          <Button
            label={t('measureYes')}
            variant="secondary"
            disabled={busy}
            onPress={() => void choose('granted')}
            testID="measure-yes"
          />
        </View>
        <View style={s.choice}>
          <Button
            label={t('measureNo')}
            variant="secondary"
            disabled={busy}
            onPress={() => void choose('denied')}
            testID="measure-no"
          />
        </View>
      </View>
      <Button
        label={t('measurePrivacy')}
        variant="ghost"
        onPress={() => void openInBrowser(`${WEBSITE_URL}/datenschutz#werbemessung`)}
        testID="measure-privacy"
      />
    </Screen>
  );
}

const s = StyleSheet.create({
  brand: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  choices: { flexDirection: 'column', gap: 10 },
  choice: { alignSelf: 'stretch' },
});
